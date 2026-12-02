// Ridgeline Cross-Country — replay (trackside TV cameras, scrubbing, slow motion) and photo mode.
// A run is recorded at 30 Hz into st.rp while you ride; the replay writes those samples back into st,
// so the normal horse, ghost, dust and sound code draws it exactly as it was ridden.
const RPF = 17,
  RP_CAMS = ['TV', 'Chase', 'Helicopter', 'Head-on'],
  RP_RATES = [1, 0.5, 0.25, 2];
const RP = {
  last: null,
  buf: null,
  ev: [],
  n: 0,
  t: 0,
  lastT: 0,
  dur: 0,
  play: true,
  ri: 0,
  cam: 0,
  saved: null,
  ci: -1,
  cswitch: 0,
  heli: 0,
  cams: [],
  camsKey: '',
};
const PH = { az: 0, el: 0.2, r: 8, lens: 50, look: 0, cap: true, from: 'replay', ptr: new Map(), pinch: 0 };
const LOOKS = [
  { n: 'Natural', f: 'none' },
  { n: 'Golden hour', f: 'sepia(.28) saturate(1.3) brightness(1.04) hue-rotate(-10deg)' },
  { n: 'Vivid', f: 'saturate(1.45) contrast(1.08)' },
  { n: 'Film', f: 'contrast(1.12) saturate(.8) sepia(.18) brightness(1.02)' },
  { n: 'Black & white', f: 'grayscale(1) contrast(1.18)' },
];
const LENSES = [18, 35, 50, 85, 135, 200];

function rpRecord(dt) {
  if (!st.rp) return;
  st.rpT += dt;
  if (st.rpT < st.rpN / 30 || st.rp.length > RPF * 30 * 900) return;
  st.rpN++;
  st.rp.push(
    st.rpT,
    st.time,
    st.x,
    st.z,
    st.jy,
    st.yaw,
    st.omega || 0,
    st.speed,
    st.air ? 1 : 0,
    st.vy || 0,
    st.v0 || 0,
    st.rear,
    st.stumble,
    st.steer,
    st.poop,
    st.inWater ? 1 : 0,
    st.stam,
  );
}
function rpKeep(selfGhost) {
  RP.last = {
    selfGhost,
    buf: st.rp,
    ev: st.rpEv,
    name: cfg.name || 'Your horse',
    breed: breed().n,
    course: COURSE.name,
    when: new Date(),
  };
}

function rpApply(t) {
  const b = RP.buf,
    F = RPF;
  let lo = 0,
    hi = RP.n - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (b[m * F] <= t) lo = m;
    else hi = m;
  }
  const i = lo * F,
    j = hi * F,
    k = hi > lo ? clamp((t - b[i]) / (b[j] - b[i] || 1), 0, 1) : 0,
    L = f => b[i + f] + (b[j + f] - b[i + f]) * k;
  let dy = b[j + 5] - b[i + 5];
  dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  Object.assign(st, {
    time: L(1),
    x: L(2),
    z: L(3),
    jy: L(4),
    yaw: b[i + 5] + dy * k,
    omega: L(6),
    speed: L(7),
    air: !!b[i + 8],
    vy: L(9),
    v0: L(10),
    rear: L(11),
    stumble: L(12),
    steer: L(13),
    poop: L(14),
    inWater: !!b[i + 15],
    stam: L(16),
  });
}

function rpStart() {
  const L = RP.last;
  if (!L || L.buf.length < RPF * 30) return;
  RP.saved = Object.assign({}, st);
  RP.buf = L.buf;
  RP.ev = L.ev || [];
  RP.n = L.buf.length / RPF;
  RP.dur = RP.buf[(RP.n - 1) * RPF];
  RP.t = RP.lastT = 0;
  RP.play = true;
  RP.ci = -1;
  camSnap = true;
  rpBuildCams();
  setMode('replay');
  rpApply(0);
  rpUI();
}
function rpStop() {
  if (RP.saved) Object.assign(st, RP.saved);
  RP.saved = null;
  setMode('done');
}
function rpSeek(t) {
  RP.t = RP.lastT = clamp(t, 0, RP.dur);
  RP.ci = -1;
  camSnap = true;
  rpApply(RP.t);
  rpUI();
}
function rpCycleCam() {
  RP.cam = (RP.cam + 1) % RP_CAMS.length;
  RP.ci = -1;
  camSnap = true;
  rpUI();
}
// advance the replay clock; returns the animation dt (0 while paused, scaled for slow motion)
function rpTick(dt) {
  if (!RP.play) {
    rpApply(RP.t);
    return 0;
  }
  const rate = RP_RATES[RP.ri];
  RP.t += dt * rate;
  if (RP.t >= RP.dur) {
    RP.t = RP.dur;
    RP.play = false;
    rpUI();
  }
  rpApply(RP.t);
  if (RP.t - RP.lastT < 0.5)
    for (let e = 0; e < RP.ev.length; e += 3)
      if (RP.ev[e] > RP.lastT && RP.ev[e] <= RP.t) rpToast(RP.ev[e + 1], RP.ev[e + 2]);
  RP.lastT = RP.t;
  const sl = $('#rpScrub');
  if (sl && !sl.matches(':active')) sl.value = (RP.t / RP.dur) * 1000;
  $('#rpClock').textContent = fmt(st.time);
  return dt * rate;
}
let rpToastT = 0;
function rpToast(t, c) {
  const e = $('#rpToast');
  e.textContent = t;
  e.style.color = c || '#fff';
  e.classList.add('show');
  clearTimeout(rpToastT);
  rpToastT = setTimeout(() => e.classList.remove('show'), 1500 / RP_RATES[RP.ri]);
}

/* ---------- trackside cameras: one beside every fence, plus a few along the gallops ---------- */
function rpBuildCams() {
  const key = COURSE.key;
  if (RP.camsKey === key) return;
  RP.camsKey = key;
  RP.cams = [];
  const rnd = mulberry(99 + (COURSE.seed || 0));
  const clear = (x, z) => !inPond(x, z) && !TREES.some(t => (t.x - x) ** 2 + (t.z - z) ** 2 < 9) && trackDist(x, z) > 6;
  const add = (p, n, t, side, off, back, y) => {
    for (const s of [side, -side]) {
      const x = p.x + n.x * s * off - t.x * back,
        z = p.z + n.z * s * off - t.z * back;
      if (clear(x, z)) {
        RP.cams.push(new V3(x, H(x, z) + y, z));
        return;
      }
    }
  };
  for (const f of FENCES) {
    const o = f.opts[0];
    add(o.c, o.n, o.t, rnd() < 0.5 ? 1 : -1, 9 + rnd() * 4, -2 + rnd() * 5, 1.2 + rnd() * 1.2);
  }
  for (let d = 30; d < LEN; d += 55) {
    const u = d / LEN,
      p = curve.getPointAt(u),
      t = curve.getTangentAt(u),
      n = new V3(t.z, 0, -t.x).normalize();
    if (FENCES.some(f => f.c.distanceTo(p) < 25)) continue;
    add(p, n, t, rnd() < 0.5 ? 1 : -1, 12 + rnd() * 8, 0, 2 + rnd() * 3);
  }
}
function rpSees(c, p) {
  for (let k = 1; k < 6; k++) {
    const f = k / 6,
      x = c.x + (p.x - c.x) * f,
      z = c.z + (p.z - c.z) * f,
      y = c.y + (p.y - c.y) * f;
    if (H(x, z) > y - 0.3) return false;
  }
  return true;
}
const _rpT = new V3(),
  _rpW = new V3();
function rpCamera(dt) {
  const hp = horse.root.position,
    tgt = _rpT.set(hp.x, hp.y + 1.15, hp.z);
  let fov = 50,
    k = 1 - Math.exp(-dt * 5);
  if (mode === 'photo') {
    const lens = PH.lens;
    fov = (2 * Math.atan(12 / lens) * 180) / Math.PI;
    camera.position.set(
      tgt.x + Math.sin(PH.az) * Math.cos(PH.el) * PH.r,
      tgt.y + Math.sin(PH.el) * PH.r,
      tgt.z + Math.cos(PH.az) * Math.cos(PH.el) * PH.r,
    );
    const mg = H(camera.position.x, camera.position.z) + 0.25;
    if (camera.position.y < mg) camera.position.y = mg;
    look.copy(tgt);
    k = 1;
  } else if (RP.cam === 0) {
    const now = performance.now() / 1000;
    let best = -1,
      bd = 1e9,
      cd = 1e9;
    RP.cams.forEach((c, i) => {
      const d = c.distanceTo(hp);
      if (i === RP.ci) cd = rpSees(c, tgt) ? d : 1e9;
      if (d < bd && d < 70 && rpSees(c, tgt)) {
        bd = d;
        best = i;
      }
    });
    if (best >= 0 && (RP.ci < 0 || cd > 60 || (best !== RP.ci && bd < cd * 0.6 && now - RP.cswitch > 1.2))) {
      RP.ci = best;
      RP.cswitch = now;
      camSnap = true;
    }
    if (RP.ci < 0) {
      RP.cam = 1;
      return rpCamera(dt);
    }
    const c = RP.cams[RP.ci];
    camera.position.copy(c);
    const d = c.distanceTo(tgt);
    fov = clamp((2 * Math.atan(3.6 / Math.min(1, camera.aspect * 1.3) / d) * 180) / Math.PI, 8, 65);
    look.lerp(tgt, camSnap ? 1 : 1 - Math.exp(-dt * 9));
  } else if (RP.cam === 2) {
    RP.heli += dt * 0.1;
    _rpW.set(tgt.x + Math.sin(RP.heli) * 24, tgt.y + 13, tgt.z + Math.cos(RP.heli) * 24);
    camera.position.lerp(_rpW, camSnap ? 1 : k);
    look.lerp(tgt, camSnap ? 1 : 1 - Math.exp(-dt * 8));
    fov = 40;
  } else {
    _rpW.copy(hp).addScaledVector(fw, 8.5 + st.speed * 0.25);
    _rpW.y = hp.y + 1.2;
    camera.position.lerp(_rpW, camSnap ? 1 : k);
    look.lerp(tgt, camSnap ? 1 : 1 - Math.exp(-dt * 8));
    fov = 38;
  }
  if (mode !== 'photo') {
    const mg = H(camera.position.x, camera.position.z) + 0.6;
    if (camera.position.y < mg) camera.position.y = mg;
  }
  camera.fov = camSnap ? fov : lerp(camera.fov, fov, 1 - Math.exp(-dt * 6));
  camera.updateProjectionMatrix();
  camSnap = false;
}

/* ---------- photo mode ---------- */
function photoStart() {
  if (mode !== 'replay' && mode !== 'pause') return;
  PH.from = mode;
  if (mode === 'replay') {
    RP.play = false;
    rpUI();
  }
  const hp = horse.root.position,
    d = new V3().subVectors(camera.position, new V3(hp.x, hp.y + 1.15, hp.z));
  PH.r = clamp(d.length(), 2.5, 40);
  PH.az = Math.atan2(d.x, d.z);
  PH.el = clamp(Math.asin(d.y / (d.length() || 1)), -0.05, 1.4);
  const f = camera.fov;
  PH.lens = LENSES.reduce(
    (b, l) =>
      Math.abs((2 * Math.atan(12 / l) * 180) / Math.PI - f) < Math.abs((2 * Math.atan(12 / b) * 180) / Math.PI - f)
        ? l
        : b,
    50,
  );
  setMode('photo');
  photoUI();
}
function photoEnd() {
  canvas.style.filter = '';
  setMode(PH.from);
  if (PH.from === 'replay') rpUI();
}
function photoUI() {
  $('#phLens').innerHTML = LENSES.map(
    l => '<button class="chip' + (l === PH.lens ? ' on' : '') + '" data-l="' + l + '">' + l + ' mm</button>',
  ).join('');
  $('#phLook').innerHTML = LOOKS.map(
    (l, i) => '<button class="chip' + (i === PH.look ? ' on' : '') + '" data-k="' + i + '">' + l.n + '</button>',
  ).join('');
  $('#phCap').classList.toggle('on', PH.cap);
  canvas.style.filter = LOOKS[PH.look].f === 'none' ? '' : LOOKS[PH.look].f;
}
canvas.addEventListener('pointerdown', e => {
  if (mode !== 'photo') return;
  PH.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
  PH.pinch = 0;
});
addEventListener('pointermove', e => {
  if (mode !== 'photo' || !PH.ptr.has(e.pointerId)) return;
  const p = PH.ptr.get(e.pointerId);
  if (PH.ptr.size === 1) {
    PH.az -= (e.clientX - p.x) * 0.006;
    PH.el = clamp(PH.el + (e.clientY - p.y) * 0.005, -0.05, 1.4);
  }
  p.x = e.clientX;
  p.y = e.clientY;
  if (PH.ptr.size === 2) {
    const [a, b] = [...PH.ptr.values()],
      d = Math.hypot(a.x - b.x, a.y - b.y);
    if (PH.pinch) PH.r = clamp((PH.r * PH.pinch) / d, 2.5, 150);
    PH.pinch = d;
  }
});
addEventListener('pointerup', e => {
  PH.ptr.delete(e.pointerId);
  PH.pinch = 0;
});
addEventListener('pointercancel', e => {
  PH.ptr.delete(e.pointerId);
  PH.pinch = 0;
});
canvas.addEventListener(
  'wheel',
  e => {
    if (mode !== 'photo') return;
    e.preventDefault();
    PH.r = clamp(PH.r * Math.exp(e.deltaY * 0.0012), 2.5, 150);
  },
  { passive: false },
);

function drawCaption(x, w, h) {
  const L = RP.last,
    s = h / 900,
    pad = 34 * s;
  const g = x.createLinearGradient(0, h - 170 * s, 0, h);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,.55)');
  x.fillStyle = g;
  x.fillRect(0, h - 170 * s, w, 170 * s);
  const name = (L && PH.from === 'replay' ? L.name : cfg.name) || 'Your horse',
    sub = [
      L && PH.from === 'replay' ? L.breed : breed().n,
      L && PH.from === 'replay' ? L.course : COURSE.name,
      fmt(st.time),
    ].join(' · ');
  x.fillStyle = '#fff';
  x.shadowColor = 'rgba(0,0,0,.5)';
  x.shadowBlur = 6 * s;
  x.font = Math.round(54 * s) + "px 'Alfa Slab One',serif";
  x.fillText(name, pad, h - pad - 34 * s);
  x.font = '600 ' + Math.round(28 * s) + 'px Barlow,sans-serif';
  x.fillText(sub, pad, h - pad);
  x.textAlign = 'right';
  x.globalAlpha = 0.8;
  x.fillText('Ridgeline Cross-Country', w - pad, h - pad);
  x.globalAlpha = 1;
  x.textAlign = 'left';
  x.shadowBlur = 0;
}
let shotURL = null,
  shotBlob = null;
function photoSnap() {
  const pr = renderer.getPixelRatio();
  renderer.setPixelRatio(Math.min(3, Math.max(2, pr)));
  resize();
  renderer.render(scene, camera);
  const src = renderer.domElement,
    c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const x = c.getContext('2d');
  const f = LOOKS[PH.look].f;
  if (f !== 'none' && 'filter' in x) x.filter = f;
  x.drawImage(src, 0, 0);
  x.filter = 'none';
  if (PH.cap) drawCaption(x, c.width, c.height);
  renderer.setPixelRatio(pr);
  resize();
  snd('beep', 0.6);
  return new Promise(res =>
    c.toBlob(
      b => {
        shotBlob = b;
        if (shotURL) URL.revokeObjectURL(shotURL);
        shotURL = URL.createObjectURL(b);
        $('#shotImg').src = shotURL;
        const file = new File([b], shotName(), { type: 'image/jpeg' });
        show('#bShotShare', !!(navigator.canShare && navigator.canShare({ files: [file] })));
        show('#shot', true);
        res(b.size);
      },
      'image/jpeg',
      0.92,
    ),
  );
}
const shotName = () =>
  'ridgeline-' +
  (cfg.name || 'horse').replace(/[^\w-]+/g, '-').toLowerCase() +
  '-' +
  new Date().toISOString().slice(0, 10) +
  '.jpg';

/* ---------- UI ---------- */
function rpUI() {
  $('#rpPlay').textContent = RP.play ? '❚❚' : '▶';
  $('#rpPlay').title = RP.play ? 'Pause (Space)' : 'Play (Space)';
  $('#rpRate').textContent = RP_RATES[RP.ri] < 1 ? (RP_RATES[RP.ri] === 0.5 ? '½×' : '¼×') : RP_RATES[RP.ri] + '×';
  $('#rpCam').textContent = 'Cam: ' + RP_CAMS[RP.cam];
  $('#rpName').textContent = RP.last ? RP.last.name : '';
}
$('#rpPlay').onclick = () => {
  if (!RP.play && RP.t >= RP.dur) rpSeek(0);
  RP.play = !RP.play;
  rpUI();
};
$('#rpBack').onclick = () => rpSeek(RP.t - 5);
$('#rpRate').onclick = () => {
  RP.ri = (RP.ri + 1) % RP_RATES.length;
  rpUI();
};
$('#rpCam').onclick = rpCycleCam;
$('#rpPhoto').onclick = photoStart;
$('#rpDone').onclick = rpStop;
$('#rpScrub').oninput = e => rpSeek((e.target.value / 1000) * RP.dur);
$('#bReplay').onclick = rpStart;
$('#bPhoto').onclick = photoStart;
$('#phLens').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  const l = +b.dataset.l;
  PH.lens = l;
  photoUI();
}; // a real zoom: the camera stays put, only the field of view changes
$('#phLook').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  PH.look = +b.dataset.k;
  photoUI();
};
$('#phCap').onclick = () => {
  PH.cap = !PH.cap;
  photoUI();
};
$('#phSnap').onclick = photoSnap;
$('#phBack').onclick = photoEnd;
// saving: inside the Claude app the page asks the viewer through its downloads capability; elsewhere a normal download link
let DL = null;
if (window.claude && claude.use)
  claude
    .use('downloads')
    .then(d => {
      DL = d;
    })
    .catch(() => {});
$('#bShotSave').onclick = () => {
  if (DL) {
    DL.save({ filename: shotName(), data: shotBlob }).catch(e => {
      if (e && e.code !== 'declined')
        $('#shot .hint').textContent = "Couldn't save here — right-click or long-press the picture to save it.";
    });
    return;
  }
  const a = document.createElement('a');
  a.href = shotURL;
  a.download = shotName();
  document.body.appendChild(a);
  a.click();
  a.remove();
};
$('#bShotShare').onclick = () =>
  navigator
    .share({ files: [new File([shotBlob], shotName(), { type: 'image/jpeg' })], title: 'Ridgeline Cross-Country' })
    .catch(() => {});
$('#bShotClose').onclick = () => show('#shot', false);
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
  if (mode === 'replay') {
    if (k === ' ') $('#rpPlay').click();
    else if (k === 'arrowleft') rpSeek(RP.t - 2);
    else if (k === 'arrowright') rpSeek(RP.t + 2);
    else if (k === 'p') photoStart();
    else if (k === 'escape') rpStop();
    else if (k === 's' || k === 'arrowdown') $('#rpRate').click();
  } else if (mode === 'photo') {
    if (k === 'escape') $('#shot').classList.contains('hide') ? photoEnd() : show('#shot', false);
    else if (k === ' ' || k === 'enter') photoSnap();
  } else if (mode === 'pause' && k === 'f') photoStart();
});
