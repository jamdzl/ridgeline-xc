// Ridgeline Cross-Country — Leaderboards, ghosts, crews.
// Scripts load in order (1-…8) and share one scope; see README.
/* ---------- ghost playback ---------- */
function ghostAt(t) {
  const G = ghostSrc;
  if (!G || !G.rec || !G.rec.length) return null;
  const R = G.rec,
    n = R.length / 7,
    f = t / G.dt,
    i = Math.min(n - 2, Math.floor(f));
  if (i < 0 || f > n - 1) return null;
  const k = f - i,
    a = i * 7,
    b = a + 7;
  let dy = R[b + 3] - R[a + 3];
  if (dy > Math.PI) dy -= TAU;
  if (dy < -Math.PI) dy += TAU;
  return {
    x: lerp(R[a], R[b], k),
    y: lerp(R[a + 1], R[b + 1], k),
    z: lerp(R[a + 2], R[b + 2], k),
    yaw: R[a + 3] + dy * k,
    speed: R[a + 4],
    jy: R[a + 5],
    vy: R[a + 6],
    omega: dy / G.dt,
  };
}

/* ---------- online: shared leaderboard + friends' ghosts ----------
   Everything the game shares goes through NET (an adapter). Today it is backed by this artifact's db;
   a standalone build can swap in another backend with the same five calls. */
// ghost codec: 10 Hz, 6 fields, zigzag-varint deltas, base64  (~10 KB for a 2-minute run)
function encGhost(rec, srcDt) {
  const step = Math.max(1, Math.round(0.1 / srcDt)),
    B = [],
    prev = [0, 0, 0, 0, 0, 0];
  let yawU = 0,
    lastYaw = null;
  const put = v => {
    v = v < 0 ? (-v << 1) - 1 : v << 1;
    while (v > 127) {
      B.push((v & 127) | 128);
      v >>>= 7;
    }
    B.push(v);
  };
  const N = rec.length / 7,
    idx = [];
  for (let i = 0; i < N; i += step) idx.push(i);
  if (idx[idx.length - 1] !== N - 1) idx.push(N - 1);
  for (const i of idx) {
    const a = i * 7;
    let yw = rec[a + 3];
    if (lastYaw !== null) {
      let d = yw - lastYaw;
      d -= Math.round(d / TAU) * TAU;
      yawU += d;
    } else yawU = yw;
    lastYaw = yw;
    const q = [
      Math.round(rec[a] * 10),
      Math.round(rec[a + 2] * 10),
      Math.round(yawU * 1000),
      Math.round(rec[a + 4] * 10),
      Math.round(rec[a + 5] * 100),
      Math.round(rec[a + 6] * 10),
    ];
    for (let k = 0; k < 6; k++) {
      put(q[k] - prev[k]);
      prev[k] = q[k];
    }
  }
  let s = '';
  for (let i = 0; i < B.length; i += 8192) s += String.fromCharCode.apply(null, B.slice(i, i + 8192));
  return btoa(s);
}
function decGhost(str) {
  const bin = atob(str),
    out = [],
    prev = [0, 0, 0, 0, 0, 0];
  let i = 0;
  const get = () => {
    let v = 0,
      sh = 0,
      b;
    do {
      if (i >= bin.length) throw 0;
      b = bin.charCodeAt(i++);
      v |= (b & 127) << sh;
      sh += 7;
    } while (b & 128 && sh < 35);
    return v & 1 ? -((v + 1) >>> 1) : v >>> 1;
  };
  while (i < bin.length) {
    for (let k = 0; k < 6; k++) prev[k] += get();
    const x = prev[0] / 10,
      z = prev[1] / 10,
      jy = prev[4] / 100;
    out.push(x, groundAt(x, z) + jy, z, prev[2] / 1000, prev[3] / 10, jy, prev[5] / 10);
  }
  return out;
}
// shared data is untrusted: a ghost only counts if it actually rides this course
function validRun(rec, dt, time, total, ev) {
  const n = rec.length / 7;
  if (n < 10 || !(time > 0) || !(ev || total >= time - 0.01)) return false;
  if (Math.abs((n - 1) * dt - time) > 1.2) return false;
  if (time < LEN / 16.4) return false;
  let next = 0;
  for (let i = 1; i < n; i++) {
    const a = (i - 1) * 7,
      b = i * 7,
      d = Math.hypot(rec[b] - rec[a], rec[b + 2] - rec[a + 2]);
    if (d > 16.5 * dt + 0.6 || rec[b + 4] > 16.2) return false;
    const f = FENCES[next] || START,
      fin = next >= NF;
    if (
      (f.opts || [f]).some(o => {
        const c = crossed(o, rec[a], rec[a + 2], rec[b], rec[b + 2]);
        return c.a < 0 && c.b >= (fin ? -0.3 : 0) && c.lat < o.W / 2 + 1.6;
      })
    )
      next++;
  } // any of a fence's routes counts
  return next > NF;
}
const DBNET = {
  kind: 'claude',
  db: null,
  uid: null,
  canWrite: null,
  rows: [],
  me: null,
  status: 'off',
  busy: false,
  async start() {
    if (!window.claude || !claude.use) return;
    this.status = 'loading';
    renderBoard();
    const tm = setTimeout(() => {
      if (this.status === 'loading') {
        this.status = 'slow';
        renderBoard();
      }
    }, 10000);
    try {
      const db = await claude.use('db');
      if (!db) {
        clearTimeout(tm);
        this.status = 'off';
        renderBoard();
        return;
      }
      this.db = db;
      const u = await claude.use('user');
      if (u) {
        this.uid = await u.id();
        try {
          this.canWrite = await u.can('data.write');
        } catch (e) {}
      }
      db.collection('lb').onSnapshot(
        s => {
          clearTimeout(tm);
          this.status = 'ok';
          this.rows = s.docs.map(d => ({ id: d.id, ...(d.data() || {}) }));
          this.me = this.rows.find(r => r.id === this.uid) || null;
          renderBoard();
        },
        e => {
          clearTimeout(tm);
          this.status = 'off';
          renderBoard();
        },
      );
    } catch (e) {
      clearTimeout(tm);
      this.status = 'off';
      renderBoard();
    }
  },
  board(key) {
    return this.rows
      .filter(r => r.best && r.best[key] && typeof r.best[key].total === 'number')
      .map(r => ({
        uid: r.id,
        name: String(r.name || 'Rider').slice(0, 20),
        horse:
          String((r.horse && r.horse.name) || '').slice(0, 20) +
          (r.horse && r.horse.breed ? ' · ' + String(r.horse.breed).slice(0, 14) : ''),
        ...r.best[key],
        mine: r.id === this.uid,
      }))
      .sort((a, b) => a.total - b.total);
  },
  async ghost(uid, key) {
    const d = await this.db.doc('lb/' + uid + '/ghosts/' + key).get();
    if (!d.exists) return null;
    const g = d.data();
    if (typeof g.g !== 'string') return null;
    const rec = decGhost(g.g),
      dt = 0.1;
    return validRun(rec, dt, g.time, g.total, /:ev$/.test(key)) ? { rec, dt, time: g.time, total: g.total } : null;
  },
  async submit(key, run) {
    if (!this.db || !this.uid || this.busy) return 'off';
    this.busy = true;
    try {
      const prof = this.me ? JSON.parse(JSON.stringify(this.me)) : {};
      delete prof.id;
      prof.v = 1;
      prof.name = (cfg.rider || 'Rider').slice(0, 20);
      prof.horse = {
        name: (cfg.name || '').slice(0, 20),
        breed: breed().n,
        coat: cfg.coat,
        pattern: cfg.pattern,
        face: cfg.face,
      };
      prof.best = prof.best || {};
      const prev = prof.best[key];
      if (prev && prev.total <= run.total) {
        this.busy = false;
        return 'slower';
      }
      prof.best[key] = {
        total: +run.total.toFixed(2),
        time: +run.time.toFixed(2),
        pen: run.pen,
        at: new Date().toISOString().slice(0, 10),
      };
      const keys = Object.keys(prof.best);
      if (keys.length > 400)
        keys
          .sort((a, b) => (prof.best[a].at > prof.best[b].at ? 1 : -1))
          .slice(0, keys.length - 400)
          .forEach(k => delete prof.best[k]);
      await this.db
        .doc('lb/' + this.uid + '/ghosts/' + key)
        .set({
          v: 1,
          dt: 0.1,
          time: +run.time.toFixed(2),
          total: +run.total.toFixed(2),
          pen: run.pen,
          g: encGhost(run.rec, 0.05),
        });
      await this.db.doc('lb/' + this.uid).set(prof);
      this.busy = false;
      return 'ok';
    } catch (e) {
      this.busy = false;
      return e && e.code === 'invalid_argument' ? 'noaccess' : e && e.code === 'quota_exceeded' ? 'full' : 'error';
    }
  },
};
// crew backend: a small results server anyone in the crew points at (see xc-worker.js). Used by the downloaded copy.
let crew = null;
try {
  crew = JSON.parse(localStorage.getItem('xc-crew'));
} catch (e) {}
function player() {
  let p = null;
  try {
    p = JSON.parse(localStorage.getItem('xc-player'));
  } catch (e) {}
  if (!p || !p.id) {
    const r = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
    p = { id: r(8), token: r(16) };
    try {
      localStorage.setItem('xc-player', JSON.stringify(p));
    } catch (e) {}
  }
  return p;
}
const CREWNET = {
  kind: 'crew',
  status: 'off',
  uid: null,
  canWrite: true,
  cache: {},
  busy: false,
  async call(params, post) {
    const u = crew.url,
      body = Object.assign({ crew: crew.key }, params);
    const ctl = new AbortController(),
      tm = setTimeout(() => ctl.abort(), 10000);
    try {
      const r = post
        ? await fetch(u, {
            method: 'POST',
            headers: { 'content-type': 'text/plain' },
            body: JSON.stringify(body),
            signal: ctl.signal,
          })
        : await fetch(u + (u.includes('?') ? '&' : '?') + new URLSearchParams(body), { signal: ctl.signal });
      const j = await r.json().catch(() => ({ error: 'bad reply' }));
      if (!r.ok || j.error) throw Object.assign(new Error(j.error || r.status), { status: r.status });
      return j;
    } finally {
      clearTimeout(tm);
    }
  },
  async start() {
    if (!crew) return;
    this.uid = player().id;
    this.status = 'loading';
    renderBoard();
    await this.refresh(boardKey());
  },
  async refresh(key) {
    if (!crew) return;
    try {
      const j = await this.call({ a: 'board', course: key });
      this.cache[key] = Array.isArray(j.rows) ? j.rows : [];
      this.status = 'ok';
    } catch (e) {
      this.status = e.status === 403 ? 'badkey' : 'slow';
    }
    renderBoard();
  },
  board(key) {
    return (this.cache[key] || [])
      .filter(r => r && typeof r.total === 'number')
      .map(r => ({
        uid: String(r.id),
        name: String(r.name || 'Rider').slice(0, 20),
        horse: String(r.horse || '').slice(0, 20) + (r.breed ? ' · ' + String(r.breed).slice(0, 14) : ''),
        total: r.total,
        time: r.time,
        pen: r.pen,
        mine: r.id === this.uid,
      }))
      .sort((a, b) => a.total - b.total);
  },
  async ghost(uid, key) {
    const g = await this.call({ a: 'ghost', course: key, id: uid });
    if (typeof g.g !== 'string') return null;
    const rec = decGhost(g.g);
    return validRun(rec, 0.1, g.time, g.total, /:ev$/.test(key))
      ? { rec, dt: 0.1, time: g.time, total: g.total }
      : null;
  },
  async submit(key, run) {
    if (this.busy) return 'error';
    this.busy = true;
    try {
      const p = player();
      const j = await this.call(
        {
          a: 'submit',
          course: key,
          id: p.id,
          token: p.token,
          name: (cfg.rider || 'Rider').slice(0, 20),
          horse: (cfg.name || '').slice(0, 20),
          breed: breed().n,
          total: +run.total.toFixed(2),
          time: +run.time.toFixed(2),
          pen: run.pen,
          mode: run.ev ? 'ev' : 'speed',
          g: encGhost(run.rec, 0.05),
        },
        true,
      );
      this.busy = false;
      await this.refresh(key);
      return j.slower ? 'slower' : 'ok';
    } catch (e) {
      this.busy = false;
      return e.status === 403 ? 'noaccess' : 'error';
    }
  },
};
let NET = crew ? CREWNET : DBNET;
const enc64 = o =>
  btoa(unescape(encodeURIComponent(JSON.stringify(o))))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const dec64 = s => JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/')))));
const HOSTED = !window.claude && /^https?:$/.test(location.protocol),
  SAME_API = HOSTED ? location.origin + '/api' : '';
const inviteCode = () =>
  crew
    ? 'XC1-' + enc64(crew.url === SAME_API ? { k: crew.key, n: crew.name } : { u: crew.url, k: crew.key, n: crew.name })
    : '';
const inviteText = () =>
  crew
    ? HOSTED && crew.url === SAME_API
      ? location.origin + location.pathname + '#join=' + inviteCode()
      : inviteCode()
    : '';
function parseInvite(v) {
  v = String(v || '').trim();
  const m = v.match(/#join=(.+)$/);
  if (m) v = decodeURIComponent(m[1]);
  if (!v.startsWith('XC1-')) return null;
  const o = dec64(v.slice(4));
  const url = o.u || SAME_API;
  if (!o.k || !url || !(/^https:\/\//.test(url) || url === SAME_API)) return null;
  return { url, key: String(o.k), name: String(o.n || 'Crew').slice(0, 24) };
}
let joinedMsg = '';
if (location.hash.startsWith('#join=')) {
  try {
    const c = parseInvite(location.hash);
    if (c) {
      crew = c;
      localStorage.setItem('xc-crew', JSON.stringify(c));
      NET = CREWNET;
      joinedMsg = 'Joined ' + c.name + '.';
    }
  } catch (e) {}
  history.replaceState(null, '', location.pathname + location.search);
}
function crewErr(e) {
  const msg = String((e && e.message) || '');
  if (e && e.status === 403)
    return "The server is up but didn't accept that crew key. Check it matches the CREW_KEY secret in Cloudflare exactly.";
  if (/no crew key/.test(msg))
    return 'The server is running, but no CREW_KEY secret is set on it yet. Add it in Cloudflare (Settings → Variables and Secrets, type Secret).';
  if (/storage not connected/.test(msg)) return "The server is running, but its leaderboard storage isn't connected.";
  return "Couldn't reach that server.";
}
function joinCrew(c) {
  crew = c;
  try {
    localStorage.setItem('xc-crew', JSON.stringify(c));
  } catch (e) {}
  NET = CREWNET;
  CREWNET.cache = {};
  CREWNET.start();
  setupCrewUI();
}
function setupCrewUI() {
  const local = !window.claude;
  show('#crewRow', local);
  if (!local) return;
  $('#joinLbl').textContent = HOSTED
    ? 'Join with an invite link (or, if you run this site, its crew key)'
    : 'Join with an invite link or code';
  $('#crewName').textContent = crew
    ? 'Crew: ' + (crew.name || 'My crew')
    : 'Not in a crew — times stay on this device.';
  $('#bCrew').textContent = crew ? 'Crew settings' : 'Join or set up a crew';
  $('#crewCode').value = inviteText();
  if (HOSTED && !crew) $('#crewSetup').open = true;
  if (HOSTED && !$('#cUrl').value) $('#cUrl').value = SAME_API;
  $('#crewHaveLbl').textContent =
    HOSTED && crew && crew.url === SAME_API
      ? 'Invite link — send this to friends'
      : 'Invite code — send this to friends';
  show('#crewHave', !!crew);
}
// ghost being raced: your own local best by default, or a friend's
let ghostSrc = null;
function ownGhost() {
  ghostSrc = best && best.rec ? { rec: best.rec, dt: best.dt || 0.05, name: 'Your best', own: true } : null;
  setGhostLabel();
}
const ghostTag = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
ghostTag.scale.set(2.4, 0.4, 1);
ghostTag.position.y = 2.75;
ghost.root.add(ghostTag);
function setGhostLabel() {
  const cv = document.createElement('canvas');
  cv.width = 480;
  cv.height = 80;
  const g = cv.getContext('2d');
  const t = ghostSrc ? ghostSrc.name : '';
  g.font = 'bold 44px Barlow, sans-serif';
  const w = Math.min(470, g.measureText(t).width + 40);
  g.fillStyle = 'rgba(18,58,42,.75)';
  if (g.roundRect) {
    g.beginPath();
    g.roundRect(240 - w / 2, 6, w, 68, 34);
    g.fill();
  } else g.fillRect(240 - w / 2, 6, w, 68);
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(t, 240, 42);
  const tx = new THREE.CanvasTexture(cv);
  tx.colorSpace = THREE.SRGBColorSpace;
  if (ghostTag.material.map) ghostTag.material.map.dispose();
  ghostTag.material.map = tx;
  ghostTag.material.needsUpdate = true;
  ghostTag.visible = !!t;
}
async function raceFriend(uid, name) {
  if (NET.status !== 'ok') return;
  $('#lbNote').textContent = 'Loading ' + name + "'s ghost…";
  try {
    const g = await NET.ghost(uid, boardKey());
    if (!g) {
      $('#lbNote').textContent = "That ghost didn't check out on this course, so it was skipped.";
      return;
    }
    ghostSrc = { rec: g.rec, dt: g.dt, name: name + "'s ghost", uid };
    setGhostLabel();
    showGhost = true;
    $('#bGhost').style.opacity = 1;
    renderBoard();
  } catch (e) {
    $('#lbNote').textContent = "Couldn't load that ghost right now.";
  }
}
function placeBoard() {
  const box = $('#lbBox'),
    slot = $(mode === 'done' ? '#lbSlotDone' : '#lbSlotMenu');
  if (box && slot && box.parentNode !== slot) slot.appendChild(box);
  show('#lbDone', NET.status !== 'off' || !!window.claude);
}
function boardSummary() {
  const el = $('#lbSum');
  if (!el) return;
  let t = 'Leaderboard';
  if (NET.status === 'ok') {
    const b = NET.board(boardKey()),
      i = b.findIndex(r => r.mine);
    t += b.length
      ? i >= 0
        ? " · you're #" + (i + 1) + ' of ' + b.length
        : ' · ' + b.length + ' rider' + (b.length > 1 ? 's' : '')
      : ' · no times yet';
  }
  el.textContent = t;
}
function renderBoard() {
  const el = $('#lb');
  if (!el) return;
  const note = $('#lbNote');
  if (NET.status === 'off') {
    el.innerHTML = '';
    note.textContent = window.claude
      ? 'The shared leaderboard needs you signed in to Claude with access to this game.'
      : "Join a crew to share times and race friends' ghosts.";
    return;
  }
  if (NET.status === 'badkey') {
    el.innerHTML = '';
    note.textContent = "The crew's results server didn't accept this crew key.";
    return;
  }
  if (NET.status === 'loading' || NET.status === 'slow') {
    el.innerHTML = '';
    note.textContent = NET.status === 'slow' ? "The leaderboard can't be reached right now." : 'Loading leaderboard…';
    return;
  }
  boardSummary();
  const rows = NET.board(boardKey()).slice(0, 10);
  el.innerHTML = '';
  if (!rows.length) {
    note.textContent = 'No times posted for this course yet — be the first.';
  } else note.textContent = ghostSrc ? 'Racing: ' + ghostSrc.name : 'Pick a ghost to race.';
  rows.forEach((r, i) => {
    const tr = document.createElement('div');
    tr.className = 'lbrow' + (r.mine ? ' me' : '');
    const c = (t, cls) => {
      const s = document.createElement('span');
      s.textContent = t;
      if (cls) s.className = cls;
      tr.appendChild(s);
      return s;
    };
    c(i + 1, 'rk');
    c(r.name + (r.mine ? ' (you)' : ''), 'nm');
    {
      const hs = c('', 'hs'),
        parts = String(r.horse).split(' · '),
        nb = document.createElement('b'),
        sm = document.createElement('small');
      nb.textContent = parts[0] || '';
      sm.textContent = parts[1] || '';
      hs.append(nb, sm);
    }
    c(fmtTotal(r.total), 'tm');
    const b = document.createElement('button');
    b.className = 'chip';
    const on = r.mine ? !!(ghostSrc && ghostSrc.own) : !!(ghostSrc && ghostSrc.uid === r.uid);
    b.textContent = on ? 'Racing' : 'Race';
    b.onclick = () => {
      if (r.mine && best) {
        ownGhost();
        renderBoard();
      } else raceFriend(r.uid, r.name);
    };
    tr.appendChild(b);
    el.appendChild(tr);
  });
}

let pendingRun = null;
const rankMsg = () => {
  const b = NET.board(boardKey()),
    i = b.findIndex(r => r.mine);
  return i >= 0 ? "Posted — you're #" + (i + 1) + ' of ' + b.length + ' on this course.' : 'Posted to the leaderboard.';
};
async function postRun(run) {
  pendingRun = run;
  const m = $('#netMsg');
  m.textContent = '';
  show('#postRow', false);
  if (NET.status !== 'ok' || !NET.uid) return;
  if (NET.canWrite === false) {
    m.textContent =
      "Your access to this game is view-only, so times can't be posted. The owner can make you a Contributor.";
    return;
  }
  if (!cfg.rider) {
    show('#postRow', true);
    $('#rider2').value = '';
    m.textContent = 'Add a rider name to post this time to the leaderboard.';
    return;
  }
  m.textContent = 'Posting to the leaderboard…';
  const r = await NET.submit(boardKey(), run);
  if (r === 'ok')
    setTimeout(() => {
      m.textContent = rankMsg();
    }, 700);
  else
    m.textContent =
      r === 'slower'
        ? 'Your posted best on this course is still faster.'
        : r === 'noaccess'
          ? "Your access is view-only, so times can't be posted. The owner can make you a Contributor."
          : r === 'full'
            ? 'The shared leaderboard is full.'
            : "Couldn't post right now — your time is still saved on this device.";
}
$('#bPost').onclick = () => {
  const v = $('#rider2').value.trim().slice(0, 20);
  if (!v) return;
  cfg.rider = v;
  save();
  if (pendingRun) postRun(pendingRun);
};
$('#rider').oninput = e => {
  cfg.rider = e.target.value.trim().slice(0, 20);
  save();
};
$('#bCrew').onclick = () => {
  $('#crewPanel').classList.toggle('hide');
  $('#crewMsg').textContent = '';
};
$('#bCopy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(inviteText());
    $('#crewMsg').textContent = 'Invite code copied.';
  } catch (e) {
    $('#crewCode').select();
    $('#crewMsg').textContent = 'Select the code and copy it.';
  }
};
$('#bLeave').onclick = () => {
  crew = null;
  try {
    localStorage.removeItem('xc-crew');
  } catch (e) {}
  NET = DBNET;
  NET.status = 'off';
  setupCrewUI();
  renderBoard();
};
$('#bJoin').onclick = async () => {
  const m = $('#crewMsg');
  let c = null;
  try {
    c = parseInvite($('#joinCode').value);
  } catch (e) {}
  if (!c && HOSTED) {
    const k = $('#joinCode').value.trim();
    if (k.length >= 8) {
      m.textContent = 'Checking…';
      const prev = crew;
      crew = { url: SAME_API, key: k, name: $('#cName').value.trim().slice(0, 24) || 'My crew' };
      try {
        await CREWNET.call({ a: 'ping' });
        joinCrew(crew);
        m.textContent = 'Crew ready. Send friends the invite link above.';
        return;
      } catch (e) {
        crew = prev;
        m.textContent = e.status === 403 ? "That isn't this site's crew key or an invite link." : crewErr(e);
        return;
      }
    }
  }
  if (!c) {
    m.textContent = HOSTED
      ? "Paste an invite link, or this site's crew key (at least 8 characters)."
      : "That doesn't look like an invite link or code.";
    return;
  }
  joinCrew(c);
  m.textContent = 'Joined ' + c.name + '.';
};
$('#bMake').onclick = async () => {
  const m = $('#crewMsg'),
    url = $('#cUrl').value.trim(),
    key = $('#cKey').value.trim(),
    name = $('#cName').value.trim().slice(0, 24) || 'My crew';
  if (!/^https:\/\//.test(url) && url !== SAME_API && !/^http:\/\/(localhost|127\.0\.0\.1)/.test(url)) {
    m.textContent = 'The URL should start with https://';
    return;
  }
  if (key.length < 8) {
    m.textContent = 'Use a crew key of at least 8 characters.';
    return;
  }
  m.textContent = 'Checking the server…';
  const prev = crew;
  crew = { url, key, name };
  try {
    await CREWNET.call({ a: 'ping' });
    joinCrew(crew);
    m.textContent =
      'Crew ready. Send friends the invite ' + (HOSTED && crew.url === SAME_API ? 'link' : 'code') + ' above.';
  } catch (e) {
    crew = prev;
    m.textContent = crewErr(e);
  }
};
ownGhost();
NET.start();
setupCrewUI();
if (joinedMsg) {
  $('#crewMsg').textContent = joinedMsg;
  show('#crewPanel', true);
}
