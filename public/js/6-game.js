// Ridgeline Cross-Country — Game state, controls, menus, minimap, riding physics.
// Scripts load in order (1-…8) and share one scope; see README.
/* ---------- game state ---------- */
const GEARS = [
  { n: 'Halt', v: 0 },
  { n: 'Walk', v: 1.8 },
  { n: 'Trot', v: 4.5 },
  { n: 'Canter', v: 8.5 },
  { n: 'Gallop', v: 15 },
];
const G = 20;
let mode = 'menu',
  prevMode = 'menu',
  camMode = 0,
  showGhost = true,
  camSnap = true;
const st = {};
// (earlier combination elements faded for a retake: see comboFade)
let fadedCombo = [];
function unfadeCombo() {
  for (const j of fadedCombo) if (FENCES[j]) fenceFade(FENCES[j], false);
  fadedCombo = [];
}
function resetRide() {
  const u = 1 - 8 / LEN,
    p = curve.getPointAt(u),
    t = curve.getTangentAt(u);
  Object.assign(st, {
    x: p.x,
    z: p.z,
    px: p.x,
    pz: p.z,
    yaw: Math.atan2(t.x, t.z),
    speed: 0,
    gear: 0,
    vy: 0,
    jy: 0,
    air: false,
    v0: 7,
    stam: 100,
    next: 0,
    time: 0,
    pen: 0,
    jf: 0,
    rear: 0,
    stumble: 0,
    steer: 0,
    omega: 0,
    inWater: false,
    poop: 0,
    poopN: 0,
    nextPoop: 20 + Math.random() * 40,
    apples: 0,
    blown: false,
    splits: [],
    rec: [],
    recT: 0,
    rp: [],
    rpEv: [],
    rpT: 0,
    rpN: 0,
    count: 3.2,
    finished: false,
    missWarn: -1,
    conf: 70, // the horse's confidence, 0–100 (see 6b-approach)
    ub: 0,
    tk: null,
    landT: -9, // (a landing from the last ride mustn't switch off refusals at the start of this one)
    bumpT: -9,
    rearm: null,
    decided: null,
    fx: [],
    lastF: null,
    wasWet: false,
    hardT: -9,
    steady: null,
    refusedAt: null,
    stops: {},
    waved: [],
    elim: null,
  });
  unfadeCombo();
  horse.root.position.set(st.x, H(st.x, st.z), st.z);
  horse.root.rotation.set(0, st.yaw, 0);
  camSnap = true;
  if (typeof APPLES !== 'undefined')
    for (const a of APPLES) {
      a.live = false;
      a.m.visible = false;
    }
}
resetRide();
const keys = {};
let steerTouch = 0;
// Steadying: at a gallop, one press down with a technical fence coming up (a skinny, a corner, a combination, a bank or
// water: one with a pace limit below the gallop) settles the horse into a collected gallop at that fence's best pace,
// instead of dropping all the way back to a canter. It goes on at the gallop again once that fence is jumped (or with
// a press up). A second press down is the canter.
function techAhead() {
  const F = FENCES[st.next];
  if (!F) return null;
  // (the route the horse is lined up for, where a fence has more than one)
  let best = null,
    bl = 1e9;
  for (const o of F.opts) {
    const d = -((st.x - o.c.x) * o.t.x + (st.z - o.c.z) * o.t.z),
      l = Math.abs((st.x - o.c.x) * o.n.x + (st.z - o.c.z) * o.n.z);
    if (d > 0 && d < 70 && l < bl) {
      best = o;
      bl = l;
    }
  }
  return best && paceMax(best) < gearV(4) - 0.5 ? best : null;
}
function gearUp() {
  if (mode !== 'run') return;
  if (st.steady != null) st.steady = null;
  else st.gear = Math.min(4, st.gear + 1);
}
function gearDn() {
  if (mode !== 'run') return;
  if (st.gear === 4 && st.steady == null && techAhead()) st.steady = st.next;
  else {
    st.steady = null;
    st.gear = Math.max(0, st.gear - 1);
  }
}
// the pace the rider has asked for
function gearPace() {
  if (st.gear === 4 && st.steady != null) {
    if (st.steady !== st.next) st.steady = null;
    else {
      const o = techAhead();
      if (o) return Math.min(gearV(4), paceMax(o) - 0.3);
    }
  }
  return gearV(st.gear);
}
// what happened at each fence, in order (for the fence report's checks and the jump tests)
const EVLOG = [];
function evlog(k, label, x) {
  EVLOG.push(Object.assign({ t: +st.time.toFixed(2), k, label }, x));
  if (EVLOG.length > 400) EVLOG.shift();
}
// (in water a horse can't gallop, but it doesn't jump off its speed there: it gathers itself and pushes off, so it
// jumps as if from a good canter, whatever the water's drag has left it)
// (most of a jump is power, not speed: a fit horse jumps 1.15 m out of a coffin canter of 7.5 m/s, and about 0.9 m
// from a trot; flat out it can find 1.5 m)
const jumpH = v => {
  const u = st.inWater ? Math.max(v, 8.5) : v;
  // (and almost nothing from a walk: there's no impulsion to jump off below a trot)
  return (0.6 + 0.9 * Math.min(1, u / 12)) * Math.min(1, u / 3.8) * breed().st.jump;
};
const gearV = i => {
  const B = breed().st;
  return i === 4 ? B.speed : i === 3 ? (8.5 * B.speed) / 15 : i === 2 && B.tolt ? B.tolt : GEARS[i].v;
};
// a horse sizes its jump to the fence: some spare lift over what the fence needs (more when it's confident, see
// jumpMargin), up to what it can manage at this speed; away from fences, a modest hop
const HPIV = () => 0.6 * ((typeof horse !== 'undefined' && horse && horse.S) || 1);
// (a fence that worries a horse — a ditch under it, tall brush — gets jumped bigger than it needs: o.scare)
// A horse also sizes it to the ground: a fence on rising ground stands that much higher above where it takes off
const riseTo = (o, x = st.x, z = st.z) => (o && o.c ? clamp(groundAt(o.c.x, o.c.z) - groundAt(x, z), 0, 0.6) : 0);
// …and to the spread: over a wide ditch or a deep table it jumps rounder, its arc held above the fence's height all the
// way from its front edge to its back
const spreadOf = o => (o ? (o.corner ? cornerSpread(o) : o.depth || 0) : 0);
const jumpPlan = (v, need, o, r = riseTo(o)) => {
  if (!(need > 0)) return Math.min(jumpH(v), 0.6);
  const tau = spreadOf(o) / 2 / Math.max(1, v);
  return Math.min(
    jumpH(v),
    Math.max(need + jumpMargin() + ((o && o.scare) || 0) + r, need + r + (G / 2) * tau * tau + 0.06),
  );
};
// Where the horse can take off and clear a fence at speed v (metres before its middle line), as the jump is judged:
// its arc from that spot, measured as the judge measures it — height above the ground under it as it crosses the
// fence, over the front, middle and back (a fence that steps up to its back: over its back) — and not so close that
// it's already into the refusal zone. Shown as the jump bar's green zone. null: it can't.
// (the take-off spot's own ground counts, not where the horse is now: on an uphill approach the fence stands far
// higher above a spot 15 m back than above the take-off, and the bar stayed red until the last few strides)
const JW = { m: 0.04, step: 0.3 };
function jumpWindow(o, v) {
  if (v < 1 || !(o.need > 0)) return null;
  const lat = (st.x - o.c.x) * o.n.x + (st.z - o.c.z) * o.n.z,
    spr = (o.corner ? Math.min(cornerSpread(o), 2 * o.corner.d1 * o.corner.th) : o.depth || 0) / 2,
    // (too fast at a technical fence the horse jumps flat and needs more height: see takeoff)
    need = o.need + Math.max(0, v - paceMax(o)) * 0.05 + JW.m,
    backOnly = /^(triple|tbrush)$/.test(o.type),
    gx = x => groundAt(o.c.x + o.t.x * x + o.n.x * lat, o.c.z + o.t.z * x + o.n.z * lat),
    // (judged on the frame after it crosses the middle line: anywhere up to a frame's travel past it)
    xcs = [0, Math.min(JW.step, v / 40)].map(x => [x, gx(x)]),
    bank = isBank(o),
    top = bank ? gx(0.4) : 0,
    // (the refusal zone as it will be when the horse gets there, not as it would be from here)
    zone = refuseAt(o, riseTo(o, o.c.x - o.t.x * 2 + o.n.x * lat, o.c.z - o.t.z * 2 + o.n.z * lat));
  let a = null,
    b = null;
  for (let s = Math.max(0.3, zone); s <= 16; s += 0.05) {
    const g0 = gx(-s),
      // (the horse sizes its jump to the rise it sees from its take-off spot)
      v0 = Math.sqrt(
        2 * G * jumpPlan(v, o.need, o, riseTo(o, o.c.x - o.t.x * s + o.n.x * lat, o.c.z - o.t.z * s + o.n.z * lat)),
      ),
      arc = t => v0 * t - (G / 2) * t * t;
    let ok = true;
    if (bank) {
      // up onto a bank or out of the water: be above the top of its face as it gets there, and nothing more
      const t = s / v;
      if (arc(t) - (top - g0) >= JW.m) {
        if (a === null) a = s;
        b = s;
      } else if (a !== null) break;
      continue;
    }
    for (const [xc, gc] of xcs) {
      const t = (s + xc) / v,
        tt = spr / v,
        h = arc(t) - (gc - g0),
        back = arc(t + tt) - (gc - g0),
        over = backOnly ? back : Math.min(h, arc(t - tt) - (gc - g0), back);
      if (over < need) {
        ok = false;
        break;
      }
    }
    if (ok) {
      if (a === null) a = s;
      b = s;
    } else if (a !== null) break;
  }
  return a === null ? null : [a, b];
}
function fenceAhead() {
  const f = FENCES[st.next];
  if (!f) return null;
  let best = null;
  for (const o of f.opts) {
    const sd = (st.x - o.c.x) * o.t.x + (st.z - o.c.z) * o.t.z,
      lat = Math.abs((st.x - o.c.x) * o.n.x + (st.z - o.c.z) * o.n.z);
    if (sd < 0 && sd > -14 && lat < o.W / 2 + 1.5 && (!best || lat < best.lat)) best = { o, lat };
  }
  return best && best.o;
}
// Re-presenting in a combination: after a stop at B or C, the rules say only that element must be retaken, but the
// rider may jump the earlier ones again on the way back in (they're not judged again). Coming back on a straight line
// means going over A, so the horse jumps it properly — instead of a hop that A would stop it at, which left only a
// sideways approach. This is the earlier element of the current combination the horse is lined up for, if any.
const comboNo = f => ((f && /^(\d+)[a-z]$/.exec(f.label)) || [])[1];
function comboAhead() {
  const no = comboNo(FENCES[st.next]);
  if (!no) return null;
  let best = null,
    bd = 1e9;
  for (let j = st.next - 1; j >= 0 && comboNo(FENCES[j]) === no; j--)
    for (const o of FENCES[j].opts) {
      const sd = (st.x - o.c.x) * o.t.x + (st.z - o.c.z) * o.t.z,
        lat = Math.abs((st.x - o.c.x) * o.n.x + (st.z - o.c.z) * o.n.z);
      if (sd < 0 && sd > -14 && lat < o.W / 2 + 1 && -sd < bd) {
        best = o;
        bd = -sd;
        best.fi = j;
      }
    }
  return best;
}
// after a stop at B or C the earlier elements fade, so it's plain the horse can be ridden back through them
function comboFade() {
  const want = [],
    F = FENCES[st.next],
    no = comboNo(F);
  if (no && mode === 'run' && st.refusedAt === st.next)
    for (let j = st.next - 1; j >= 0 && comboNo(FENCES[j]) === no; j--)
      // (not a bank or a step: those are ground, ridden up onto or off, not through)
      if (!FENCES[j].opts.some(o => /^(bank|step|wout|drop)$/.test(o.type))) want.push(j);
  for (const j of st.waved) if (!want.includes(j)) want.push(j);
  if (want.join() === fadedCombo.join()) return;
  for (const j of fadedCombo) if (!want.includes(j)) fenceFade(FENCES[j], false);
  for (const j of want) if (!fadedCombo.includes(j)) fenceFade(FENCES[j], true);
  fadedCombo = want;
}
function fenceFade(F, on) {
  for (const o of F.opts)
    o.g &&
      o.g.traverse(m => {
        if (!m.isMesh) return;
        if (on) {
          m.userData.mat0 = m.userData.mat0 || m.material;
          const fade = mt => {
            const c = mt.clone();
            c.transparent = true;
            c.opacity = 0.28;
            c.depthWrite = false;
            return c;
          };
          m.material = Array.isArray(m.material) ? m.material.map(fade) : fade(m.material);
        } else if (m.userData.mat0) {
          (Array.isArray(m.material) ? m.material : [m.material]).forEach(mt => mt.dispose());
          m.material = m.userData.mat0;
          m.userData.mat0 = null;
        }
      });
}
function jump() {
  if (mode !== 'run' || st.air || st.rear > 0 || st.speed < 1.2) return;
  const again = comboAhead();
  if (again && again.need > 0) {
    // (no refusal, no judging, no take-off notes: it's not the fence being judged)
    st.tk = null;
    st.v0 = Math.sqrt(2 * G * jumpPlan(st.speed, again.need, again));
    st.vy = st.v0;
    st.air = true;
    st.reFor = again.fi;
    snd('takeoff', 0.8);
    return;
  }
  st.reFor = null;
  const fa = fenceAhead();
  st.tk = null;
  // asked to jump: the horse weighs up the approach, and either goes or stops (with a reason)
  if (fa && !fa.noRefuse && fa.need > 0) {
    const no = takeoff(fa);
    if (no) {
      const dist = -((st.x - fa.c.x) * fa.t.x + (st.z - fa.c.z) * fa.t.z);
      return fault(fa.narrow && no.a > 25 ? 'runout' : 'refusal', fa, dist, no.why);
    }
  }
  const hmax = jumpPlan(st.speed, fa ? fa.need : 0, fa);
  st.v0 = Math.sqrt(2 * G * hmax);
  st.vy = st.v0;
  st.air = true;
  st.jumpFor = st.next; // (which fence it took off for: landing short of that one is 'took off too early')
  snd('takeoff', 0.8);
  if (st.inWater) {
    // taking off from the water throws it up in a sheet
    emit(st.x, WATER_Y + 0.05, st.z, 30, '#e8f4f8', 3.5, 4.5);
    snd('splash', 0.8);
  }
}
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
  if (e.repeat && (k === 'w' || k === 's' || k === 'arrowup' || k === 'arrowdown' || k === ' ')) return;
  keys[k] = true;
  if (k === 'w' || k === 'arrowup') gearUp();
  if (k === 's' || k === 'arrowdown') gearDn();
  if (k === ' ') jump();
  if (k === 'c') cycleCam();
  if (k === 'g') toggleGhost();
  if (k === 'm') toggleSnd();
  if (k === 'h' && (mode === 'run' || mode === 'count' || mode === 'pause')) toggleHairDbg();
  if (k === 'r' && (mode === 'run' || mode === 'count' || mode === 'pause' || mode === 'done')) startRide();
  if (k === 'escape' || k === 'p') {
    if (mode === 'run' || mode === 'count') pause();
    else if (mode === 'pause') resume();
  }
});
addEventListener('keyup', e => {
  keys[e.key.toLowerCase()] = false;
});
function cycleCam() {
  if (mode === 'replay') return rpCycleCam();
  camMode = (camMode + 1) % 5;
  toast(['Chase camera', 'High camera', 'Close camera', 'Between the ears', "Rider's view"][camMode], '#cfe3ff');
}
function toggleGhost() {
  showGhost = !showGhost;
  $('#bGhost').style.opacity = showGhost ? 1 : 0.5;
}
function toggleSnd() {
  muted = !muted;
  $('#bSnd').style.opacity = muted ? 0.5 : 1;
}
// touch
const hold = (id, on, off) => {
  const b = $(id);
  b.addEventListener('pointerdown', e => {
    e.preventDefault();
    b.classList.add('on');
    on();
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave'])
    b.addEventListener(ev, () => {
      b.classList.remove('on');
      off && off();
    });
};
hold(
  '#tL',
  () => (steerTouch = 1),
  () => (steerTouch = 0),
);
hold(
  '#tR',
  () => (steerTouch = -1),
  () => (steerTouch = 0),
);
hold('#tU', gearUp);
hold('#tD', gearDn);
hold('#tJ', jump);
if (matchMedia('(pointer:coarse)').matches) $('#touch').dataset.on = 1;
// gamepad
let padPrev = {};
function pollPad() {
  const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null;
  if (!gp) return 0;
  const b = i => gp.buttons[i] && gp.buttons[i].pressed,
    edge = i => {
      const v = b(i),
        r = v && !padPrev[i];
      padPrev[i] = v;
      return r;
    };
  if (edge(0)) jump();
  if (edge(12) || edge(5) || edge(7)) gearUp();
  if (edge(13) || edge(4) || edge(6)) gearDn();
  if (edge(3)) cycleCam();
  if (edge(9)) mode === 'run' ? pause() : mode === 'pause' && resume();
  const ax = gp.axes[0] || 0;
  return Math.abs(ax) > 0.15 ? -ax : 0;
}

/* ---------- UI ---------- */
const show = (id, on) => $(id).classList.toggle('hide', !on);
const fmt = t => {
  const m = Math.floor(t / 60),
    s = t - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2);
};
function setMode(m) {
  prevMode = mode;
  mode = m;
  if (typeof placeBoard === 'function') placeBoard();
  show('#menu', m === 'menu');
  show('#cust', m === 'custom');
  show('#pause', m === 'pause');
  show('#done', m === 'done');
  show('#rp', m === 'replay');
  show('#photo', m === 'photo');
  show('#walk', m === 'walk');
  if (m !== 'photo') canvas.style.filter = '';
  const ride = m === 'run' || m === 'count' || m === 'pause' || m === 'done';
  show('#hud', ride && m !== 'done');
  show('#touch', (m === 'run' || m === 'count') && !!$('#touch').dataset.on);
  if (m === 'custom') menuSpot();
  if (m === 'menu') {
    menuSpot();
    menuPop(null);
    refreshMenu();
  }
}
function refreshCourseUI() {
  [...$('#cMode').children].forEach(b => b.classList.toggle('on', b.dataset.m === courseSel.mode));
  [...$('#cDiff').children].forEach(b => b.classList.toggle('on', b.dataset.d === courseSel.diff));
  show('#randRow', courseSel.mode === 'random');
  $('#cCode').value = courseSel.seed;
  $('#cInfo').textContent =
    COURSE.name +
    ' · ' +
    NF +
    ' fences · ' +
    (LEN / 1000).toFixed(1) +
    ' km · ' +
    condText() +
    (EV() ? ' · optimum time ' + fmtS(OT()) : '');
  [...$('#cScore').children].forEach(b => b.classList.toggle('on', b.dataset.s === (courseSel.scoring || 'speed')));
}
let building = false;
function changeCourse(patch) {
  if (building) return;
  Object.assign(courseSel, patch);
  try {
    localStorage.setItem(RK('xc-course'), JSON.stringify(courseSel));
  } catch (e) {}
  building = true;
  $('#bRide').disabled = true;
  $('#cInfo').textContent = 'Building course…';
  setTimeout(() => {
    loadCourse(courseSel);
    resetRide();
    ownGhost();
    building = false;
    $('#bRide').disabled = false;
    refreshMenu();
    renderBoard();
  }, 40);
}
function refreshMenu() {
  refreshCourseUI();
  renderQual();
  if (NET.kind === 'crew' && crew) NET.refresh(boardKey());
  else renderBoard();
  $('#rider').value = cfg.rider || '';
  $('#menuHorse').textContent = stableLine();
  renderStable();
  $('#menuBest').innerHTML =
    (best
      ? 'Personal best: ' +
        fmtTotal(best.total) +
        (EV() ? '' : best.pen ? ' (incl. ' + best.pen + ' s penalties)' : ' clean')
      : 'No best time yet — set one!') + medalMenu();
  menuPicks();
}
// The main menu: the dock along the bottom (horse, course, level, scoring, Ride) shows what's chosen; each opens a
// small pop-up above it with the choices. The corner buttons open sheets: leaderboard and crew, settings, how to play.
// The menu itself lets clicks through to the scene, so the horse can be dragged round.
const LEVEL_BLURB = {
  novice: 'Fences up to 0.90 m. Wide corners and narrows, a half coffin, a log into the water.',
  intermediate: 'Fences up to 1.15 m. A coffin, a trakehner, bullfinches, a drop into the water and a step out.',
  advanced: 'Fences up to 1.20 m. Sharp corners, tight narrows, a log in the water.',
};
const SCORE_BLURB = {
  speed: 'Fastest time wins. A knock costs 3 s, a refusal or run-out 5 s.',
  eventing:
    'Fewest penalties, as in real cross-country: 20 for a refusal or run-out, 11 for breaking a frangible pin, and time penalties over the optimum time.',
};
function menuPicks() {
  $('#pkHorse').textContent = cfg.name || 'Your horse';
  $('#pkCourse').textContent =
    { classic: 'Classic', daily: "Today's", random: 'Random · ' + courseSel.seed }[courseSel.mode] || 'Classic';
  $('#pkLevel').textContent = lvOf(courseSel.diff).label;
  $('#pkScore').textContent = EV() ? 'Eventing' : 'Speed';
  $('#lvBlurb').textContent = LEVEL_BLURB[lvKey(courseSel.diff)];
  $('#scBlurb').textContent = SCORE_BLURB[EV() ? 'eventing' : 'speed'];
}
let menuOpen = null;
function menuPop(id) {
  menuOpen = id && menuOpen !== id ? id : null;
  document
    .querySelectorAll('#menu .mpop, #menu .msheet')
    .forEach(e => e.classList.toggle('hide', e.id !== 'pop-' + menuOpen));
  document.querySelectorAll('#menu [data-p]').forEach(b => b.classList.toggle('on', b.dataset.p === menuOpen));
  $('#menu').classList.toggle('sheet', !!menuOpen && $('#pop-' + menuOpen).classList.contains('msheet'));
  const pp = menuOpen && $('#pop-' + menuOpen),
    b = menuOpen && $('#menu .pick[data-p="' + menuOpen + '"]');
  // (a pop-up sits above the choice it belongs to, kept on screen)
  if (pp && b && pp.classList.contains('mpop') && innerWidth > 700) {
    const r = b.getBoundingClientRect(),
      w = pp.offsetWidth;
    pp.style.left = clamp(r.left + r.width / 2 - w / 2, 12, innerWidth - w - 12) + 'px';
  }
}
$('#menu').addEventListener('click', e => {
  const t = e.target.closest('[data-p]');
  if (t && t.closest('.dock, .mtr')) return menuPop(t.dataset.p);
  if (e.target.closest('.mclose')) return menuPop(null);
  // a choice made in one of the single-choice pop-ups closes it (the course one stays open for a random course's code)
  if (e.target.closest('#cDiff button, #cScore button, #cMode button'))
    setTimeout(() => {
      if (!(menuOpen === 'course' && courseSel.mode === 'random')) menuPop(null);
    }, 0);
});
canvas.addEventListener('pointerdown', () => {
  if (mode === 'menu' && menuOpen) menuPop(null);
});
addEventListener('keydown', e => {
  if (e.key === 'Escape' && mode === 'menu' && menuOpen) menuPop(null);
});
// in the menu the horse stands out in the open, just past the start, turned three-quarters on to the camera
function menuSpot() {
  const d = Math.max(4, Math.min(10, fenceU[0] * LEN - 24)),
    u = frac(d / LEN),
    p = curve.getPointAt(u),
    t = curve.getTangentAt(u);
  Object.assign(st, { x: p.x, z: p.z, px: p.x, pz: p.z, yaw: Math.atan2(t.x, t.z) + 0.95, speed: 0, gear: 0 });
}
// knocked rails: the top pole of a rail fence falls, rolls a little and stays down until the next ride
// the last distance before a fence from which a jump could still clear it at this speed: no take-off by then, the horse stops
function refuseAt(o, r) {
  const v = st.speed,
    hm = jumpPlan(v, o.need, o, r),
    v0 = Math.sqrt(2 * G * hm),
    D = v0 * v0 - 2 * G * Math.max(0, o.need);
  // (a horse can get in closer to a bank or a step, which it jumps up onto, or a ditch, than to a fence it must clear)
  const m = (isBank(o) || o.need < 0.5 ? 1 : 1.6) * (horse.S || 1);
  // (and never so close the horse is already up against its front face or standing over its ditch: see reachOf)
  if (D < 0 || v < 1) return Math.max(m, reachOf(o));
  return Math.max(clamp((v * (v0 - Math.sqrt(D))) / G + 0.08, m, 3.2), reachOf(o));
}
// A few strides out the horse makes up its mind: just far enough away to stop comfortably at this speed, it judges
// whether it can make the jump — the pace it will have at take-off (it can still pick up some speed) for the height,
// and whether the line and balance suit its confidence. If not, it refuses there and stops short of the fence. A
// horse that has refused won't be judged again at that fence until it has been taken well away to re-present.
const STOP_DECEL = 7;
function decideAt(f, B) {
  const S = horse.S || 1;
  for (const o of f.opts) {
    if (o.noRefuse || !(o.need > 0) || isBank(o)) continue;
    const c = crossed(o, st.px, st.pz, st.x, st.z),
      ahead = -c.b, // distance still to go to the fence
      dDec = (st.speed * st.speed) / (2 * STOP_DECEL) + 0.4 + Math.max(1.6 * S, reachOf(o));
    if (st.rearm === o) {
      if (ahead > dDec + 8 || ahead < -2) st.rearm = null;
      continue;
    }
    if (st.decided === o) {
      if (ahead > dDec + 3 || ahead < -2) st.decided = null;
      continue;
    }
    if (!(ahead > 0 && ahead <= dDec) || c.lat > o.W / 2 + 0.4 || st.speed < 0.5) continue;
    const vT = Math.max(
        st.speed,
        Math.min(gearPace() * GOING.v, Math.sqrt(st.speed * st.speed + 2 * 2.8 * B.accel * Math.max(0, ahead - 2))),
      ),
      q = approachDoubt(o);
    if (jumpH(vT) < o.need - 0.03) return fault('refusal', o, ahead, 'not enough pace');
    if (q.d > q.tol) return fault(o.narrow && q.a > 25 ? 'runout' : 'refusal', o, ahead, q.why);
    st.decided = o;
  }
}
// fences are solid: other than the one you're riding at (which has its own jump / refusal rules), the horse can't walk
// through any fence, from either side, unless it's in the air high enough to clear it. Checked at the horse's chest.
const SOLID =
  /^(log|rails|coop|hedge|barrels|table|wall|brush|arrow|triple|corner|skinny|trak|bullfinch|tbrush|dbrush|wlog)$/;
function solidFences() {
  // A fence is solid through its whole depth, front face to back. Three points on the horse — chest, middle,
  // quarters — must never be inside one unless the horse is above it. Going over the fence it's riding at, a horse a
  // little low (it will hit it) carries on through; one far too low hits it and stops, held off it a horse-length back
  // (a refusal). Landing short on the back of a fence it has just jumped, it scrambles on off it; walking into any
  // other fence, it's stopped and kept out.
  const S = horse.S || 1,
    fx = Math.sin(st.yaw),
    fz = Math.cos(st.yaw);
  for (let i = 0; i < FENCES.length; i++)
    for (const o of FENCES[i].opts) {
      // (a ditch is solid too, in its way: the horse can't stand over the hole, it would hang in the air)
      if (!(SOLID.test(o.type) || (o.g && o.g.userData.ditch)) || st.jy >= o.need - 0.05) continue;
      // (an earlier element of the combination it's riding — already jumped — is ridden straight through when it
      // comes back in to retake a later one: no stop, no shove, its pace unchanged)
      if (st.waved.includes(i)) continue; // (waved on after an elimination: see eliminate)
      if (
        st.refusedAt === st.next &&
        i < st.next &&
        comboNo(FENCES[i]) &&
        comboNo(FENCES[i]) === comboNo(FENCES[st.next])
      )
        continue;
      const dp = (o.depth || 0.2) / 2 + 0.08,
        fr = Math.max(dp, frontOf(o) + 0.08),
        frC = SOLID.test(o.type) ? dp : -1e9, // (the chest may reach out over a ditch's edge, not into a fence)
        bk = Math.max(dp, backOf(o) + 0.08),
        hw = (o.sW || o.W) / 2 + 0.2,
        cur = i === st.next,
        justOver = i === st.next - 1,
        dx = st.x - o.c.x,
        dz = st.z - o.c.z;
      // (chest, forefeet, middle, quarters)
      for (const d of [1.15 * S, 0.7 * S, 0, -1.0 * S]) {
        const pa = (dx + fx * d) * o.t.x + (dz + fz * d) * o.t.z,
          pl = Math.abs((dx + fx * d) * o.n.x + (dz + fz * d) * o.n.z);
        let dpf = fr,
          dpb = bk;
        if (o.corner) {
          // a corner is solid between its two arms: a V from its point, its depth there the spread
          const K = o.corner,
            dd = K.dc - K.side * ((dx + fx * d) * o.n.x + (dz + fz * d) * o.n.z);
          dpf = dpb = Math.max(0.1, dd * K.th) + 0.08;
          if (dd < -0.25 || dd > K.dEnd || Math.abs(pa) >= dpf) continue;
        } else if (pa <= -(d > 0.9 * S ? frC : fr) || pa >= bk || pl >= hw) continue;
        // over or through it (the chest and quarters reach the fence before and after the middle does: the middle,
        // with the arc it's on, decides)
        if (st.air && (justOver || i === st.reFor || (cur && (d !== 0 || st.jy >= o.need - 0.5)))) continue;
        if (st.air && cur && st.rear <= 0) {
          // far too low in the air: a horse can't stop in mid-air — it hits the fence hard and scrambles up and over
          // it (judged a knock as it crosses), losing most of its pace
          st.jy = Math.max(st.jy, o.need - 0.15);
          st.vy = Math.max(st.vy, 1.2);
          st.speed *= 0.55;
          st.hitHard = o;
          continue;
        }
        // inside it on the ground: put the whole horse clear of it — off the back if it has just gone over it (it
        // landed short and scrambles on), otherwise back out of the front (it walked into it)
        const h = fx * o.t.x + fz * o.t.z,
          ca = dx * o.t.x + dz * o.t.z,
          ef = Math.max(1.15 * S * h, -1.0 * S * h, 0),
          eb = Math.min(1.15 * S * h, -1.0 * S * h, 0),
          fwd = justOver || (!cur && ca > 0),
          shift = fwd ? dpb + 0.02 - (ca + eb) : -dpf - 0.02 - (ca + ef);
        st.x += o.t.x * shift;
        st.z += o.t.z * shift;
        st.px = st.x;
        st.pz = st.z;
        if (fwd) break;
        // ridden up to the fence it's meant to jump and never asked: that's a refusal, always said as one
        if (cur && st.rearm !== o && st.rear <= 0 && !st.air) {
          const rk = st.speed > 3 ? 'stop' : null;
          st.speed = 0;
          fault('refusal', o, 0, 'never asked to jump', rk);
          return;
        }
        if (st.speed > 2 && st.rear <= 0 && !(st.bumpT > st.time - 1)) {
          st.bumpT = st.time;
          snd('knock', 0.6);
          toast('Fence in the way', '#ffcf3f');
        }
        st.speed = 0;
        if (st.air) {
          st.air = false;
          st.jy = 0;
          st.vy = 0;
        }
        return;
      }
    }
}
const FALLEN = [];
function dropRail(o) {
  if (!o.g) return false;
  const r = o.g.children
    .filter(m => m.userData.rail && !m.userData.down)
    .sort((a, b) => b.userData.rail - a.userData.rail)[0];
  if (!r) return false;
  r.userData.down = true;
  r.userData.p0 = r.position.clone();
  r.userData.r0 = r.rotation.clone();
  FALLEN.push({
    r,
    vy: 0,
    vz: (Math.random() < 0.5 ? 1 : -1) * 0.2 + 1.2,
    y: r.position.y,
    z: r.position.z,
    spin: 0,
    t: 0,
  });
  return true;
}
function railTick(dt) {
  for (const f of FALLEN) {
    if (f.t > 3) continue;
    f.t += dt;
    f.vy -= 9.8 * dt;
    f.y += f.vy * dt;
    f.z += f.vz * dt;
    f.vz *= Math.exp(-dt * 2.5);
    if (f.y < 0.09) {
      f.y = 0.09;
      f.vy = Math.abs(f.vy) > 1 ? -f.vy * 0.3 : 0;
    }
    f.spin += (f.vz * dt) / 0.09;
    f.r.position.y = f.y;
    f.r.position.z = f.z;
    f.r.rotation.x = f.spin;
  }
}
function resetRails() {
  for (const f of FALLEN) {
    f.r.position.copy(f.r.userData.p0);
    f.r.rotation.copy(f.r.userData.r0);
    f.r.userData.down = false;
  }
  FALLEN.length = 0;
}
function startRide() {
  audio();
  resetRide();
  resetRails();
  SWEAT = 0;
  renderGears();
  lastHud = '';
  anaSnapshot();
  setMode('count');
  ghost.root.visible = false;
}
function pause() {
  setMode('pause');
}
function resume() {
  setMode(st.count > 0 ? 'count' : 'run');
}
$('#bRide').onclick = startRide;
$('#cScore').onclick = e => {
  const b = e.target.closest('button');
  if (!b || b.dataset.s === (courseSel.scoring || 'speed')) return;
  courseSel.scoring = b.dataset.s;
  try {
    localStorage.setItem(RK('xc-course'), JSON.stringify(courseSel));
  } catch (e) {}
  best = loadBest();
  ownGhost();
  refreshMenu();
};
$('#cMode').onclick = e => {
  const b = e.target.closest('button');
  if (b && b.dataset.m !== courseSel.mode) changeCourse({ mode: b.dataset.m });
};
$('#cDiff').onclick = e => {
  const b = e.target.closest('button');
  if (b && b.dataset.d !== courseSel.diff) changeCourse({ diff: b.dataset.d });
};
$('#bNew').onclick = () => changeCourse({ seed: 1000 + ((Math.random() * 9000) | 0) });
$('#bLoad').onclick = () => {
  const v = parseInt($('#cCode').value, 10);
  if (v > 0 && v < 1e6) changeCourse({ seed: v });
};
$('#cCode').onkeydown = e => {
  if (e.key === 'Enter') $('#bLoad').click();
};
$('#bCustRide').onclick = () => {
  save();
  startRide();
};
$('#bAgain').onclick = startRide;
$('#bCust').onclick = $('#bCust2').onclick = () => {
  resetRide();
  setMode('custom');
  buildCust();
};
$('#bCustBack').onclick = () => {
  save();
  setMode('menu');
};
$('#bMenu2').onclick = $('#bQuit').onclick = () => {
  resetRide();
  setMode('menu');
};
$('#bResume').onclick = resume;
$('#bRestart').onclick = startRide;
$('#bPause').onclick = pause;
$('#bCam').onclick = cycleCam;
$('#bGhost').onclick = toggleGhost;
$('#bSnd').onclick = toggleSnd;
function renderGears() {
  const n = breed().gears;
  $('#gears').innerHTML = GEARS.map((g, i) => '<span>' + (n ? n[i] : g.n) + '</span>').join('');
}
renderGears();
function save() {
  try {
    localStorage.setItem(RK('xc-horse-cfg'), JSON.stringify(cfg));
  } catch (e) {}
  if ((cfg.rider || '') !== RIDER.name) {
    RIDER.name = cfg.rider || '';
    ridersSave();
    if (typeof riderBadge === 'function') riderBadge();
  }
  if (typeof stableSync === 'function') stableSync();
}
let toastT = 0,
  splitT = 0;
function toast(t, c) {
  if (mode === 'run' && st.rpEv) st.rpEv.push(st.rpT, t, c || '#fff');
  const e = $('#toast'),
    // the verdict large ("Refusal", "Clear"), the detail on a smaller line under it (it wraps, never cut off)
    m = /^(.+?)(?: — | · )(.+)$/.exec(t),
    b = document.createElement('b');
  b.textContent = m ? m[1] : t;
  e.replaceChildren(b);
  if (m) {
    const sm = document.createElement('small');
    sm.textContent = m[2];
    e.append(sm);
  }
  e.style.color = c || '#fff';
  e.classList.add('show');
  toastT = 1.6;
}
function split(t, c) {
  const e = $('#split');
  e.textContent = t;
  e.style.color = c;
  e.classList.add('show');
  splitT = 2;
}
// customizer
function chips(el, obj, key, sw) {
  $(el).innerHTML = Object.entries(obj)
    .map(
      ([k, v]) =>
        '<button class="chip' +
        (cfg[key] === k ? ' on' : '') +
        '" data-k="' +
        k +
        '">' +
        (sw ? '<i class="sw" style="background:' + sw(k) + '"></i>' : '') +
        (Array.isArray(v) ? v[0] : v.n || v) +
        '</button>',
    )
    .join('');
  $(el).onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    cfg[key] = b.dataset.k;
    upd();
  };
}
const BSTAT = [
  ['Top speed', b => (b.speed - 13.8) / 2.2],
  ['Acceleration', b => (b.accel - 0.85) / 0.6],
  ['Jumping', b => (b.jump - 0.86) / 0.3],
  ['Agility', b => (b.turn - 0.82) / 0.52],
  ['Stamina', b => ((1.2 - b.drain) / 0.65 + (b.regen - 0.85) / 0.55) / 2],
  ['Power', b => b.power],
];
function buildCust() {
  $('#name').value = cfg.name;
  renderStable();
  $('#cBreed').innerHTML = Object.entries(BREEDS)
    .map(
      ([k, v]) => '<button class="chip' + (cfg.breed === k ? ' on' : '') + '" data-k="' + k + '">' + v.n + '</button>',
    )
    .join('');
  $('#breedBlurb').textContent = breed().blurb;
  $('#breedStats').innerHTML = BSTAT.map(
    ([n, f]) =>
      '<span>' +
      n +
      '</span><span class="bar"><i style="width:' +
      Math.round(12 + 88 * clamp(f(breed().st), 0, 1)) +
      '%"></i></span>',
  ).join('');
  chips('#cCoat', COATS, 'coat', k => COATS[k].sw);
  chips('#cPat', PATTERNS, 'pattern');
  chips('#cFace', FACES, 'face');
  chips(
    '#cHair',
    HAIRS,
    'hair',
    k =>
      HAIRS[k][1] ||
      (k === 'coat'
        ? COATS[cfg.coat].body
        : 'linear-gradient(135deg,' + COATS[cfg.coat].hair + ' 50%,' + COATS[cfg.coat].sw + ' 50%)'),
  );
  $('#cLegs').innerHTML = LEGN.map(
    (n, i) => '<button data-i="' + i + '">' + n + '<small>' + LEGLV[cfg.legs[i]] + '</small></button>',
  ).join('');
  $('#cLegP').innerHTML = [
    ['None', [0, 0, 0, 0]],
    ['Front socks', [2, 2, 0, 0]],
    ['Hind socks', [0, 0, 2, 2]],
    ['Four socks', [2, 2, 2, 2]],
    ['Four stockings', [3, 3, 3, 3]],
  ]
    .map(([n, v]) => '<button class="chip" data-v="' + v + '">' + n + '</button>')
    .join('');
}
function upd() {
  paintHorse(horse, cfg);
  buildCust();
  save();
}
let shaping = false;
$('#cBreed').onclick = e => {
  const b = e.target.closest('button');
  if (!b || shaping || b.dataset.k === cfg.breed) return;
  cfg.breed = b.dataset.k;
  save();
  shaping = true;
  $('#breedBlurb').textContent = 'Shaping your ' + breed().n + '…';
  setTimeout(() => {
    rebuildHorse();
    shaping = false;
    buildCust();
    refreshMenu();
  }, 30);
};
$('#cLegs').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  const i = +b.dataset.i;
  cfg.legs = cfg.legs.slice();
  cfg.legs[i] = (cfg.legs[i] + 1) % 4;
  upd();
};
$('#cLegP').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  cfg.legs = b.dataset.v.split(',').map(Number);
  upd();
};
$('#name').oninput = e => {
  cfg.name = e.target.value.slice(0, 20);
  save();
};
$('#bShuffle').onclick = () => {
  cfg.seed = Math.floor(Math.random() * 999);
  upd();
};
$('#bRandom').onclick = () => {
  const pick = o => {
    const k = Object.keys(o);
    return k[Math.floor(Math.random() * k.length)];
  };
  const nb = pick(BREEDS),
    changed = nb !== cfg.breed;
  cfg.breed = nb;
  cfg.coat = pick(COATS);
  cfg.pattern = Math.random() < 0.45 ? 'solid' : pick(PATTERNS);
  cfg.face = pick(FACES);
  cfg.legs = [0, 0, 0, 0].map(() => (Math.random() < 0.5 ? 0 : 1 + Math.floor(Math.random() * 3)));
  cfg.hair = Math.random() < 0.7 ? 'auto' : pick(HAIRS);
  cfg.seed = Math.floor(Math.random() * 999);
  if (changed) {
    save();
    setTimeout(() => {
      rebuildHorse();
      buildCust();
      refreshMenu();
    }, 30);
  } else upd();
};
// orbit drag
let orbitA = 0,
  drag = null;
canvas.addEventListener('pointerdown', e => {
  if (mode === 'custom' || mode === 'menu') drag = e.clientX;
});
addEventListener('pointermove', e => {
  if (drag !== null) {
    orbitA -= (e.clientX - drag) * 0.008;
    drag = e.clientX;
  }
});
addEventListener('pointerup', () => (drag = null));
// riding: drag on the scene to swing the chase, high or close camera round the horse and tilt it, the wheel to come in
// closer or stand further off. Let go and it eases back behind the horse after a couple of seconds (zoom stays).
// (Touch steering has its own buttons, which aren't the scene, so a drag here never steers.)
const GORB = { yaw: 0, pitch: 0, zoom: 1, ptr: null, x: 0, y: 0, rel: -9 };
const orbitOK = () => (mode === 'run' || mode === 'count' || mode === 'done') && camMode < 3;
canvas.addEventListener('pointerdown', e => {
  if (!orbitOK()) return;
  GORB.ptr = e.pointerId;
  GORB.x = e.clientX;
  GORB.y = e.clientY;
});
addEventListener('pointermove', e => {
  if (GORB.ptr !== e.pointerId) return;
  GORB.yaw = clamp(GORB.yaw - (e.clientX - GORB.x) * 0.008, -Math.PI, Math.PI);
  GORB.pitch = clamp(GORB.pitch + (e.clientY - GORB.y) * 0.005, -0.25, 1.1);
  GORB.x = e.clientX;
  GORB.y = e.clientY;
});
for (const ev of ['pointerup', 'pointercancel'])
  addEventListener(ev, e => {
    if (GORB.ptr === e.pointerId) {
      GORB.ptr = null;
      GORB.rel = performance.now() / 1000;
    }
  });
canvas.addEventListener(
  'wheel',
  e => {
    if (!orbitOK()) return;
    e.preventDefault();
    GORB.zoom = clamp(GORB.zoom * Math.exp(e.deltaY * 0.001), 0.55, 2.2);
  },
  { passive: false },
);

/* ---------- minimap ---------- */
const mapC = $('#map'),
  mx = mapC.getContext('2d'),
  MS = 300 / 480;
const mapBG = document.createElement('canvas');
mapBG.width = mapBG.height = 300;
function drawMapBG() {
  const g = mapBG.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, 300, 300);
  g.translate(150, 150);
  g.strokeStyle = 'rgba(255,255,255,.85)';
  g.lineWidth = 5;
  g.lineJoin = 'round';
  g.beginPath();
  SAMP.forEach((s, i) => (i ? g.lineTo(s[0] * MS, s[1] * MS) : g.moveTo(s[0] * MS, s[1] * MS)));
  g.closePath();
  g.stroke();
  g.lineWidth = 3;
  g.setLineDash([7, 6]);
  for (const A of ALTS) {
    g.beginPath();
    A.pts.forEach((p, i) => (i ? g.lineTo(p[0] * MS, p[1] * MS) : g.moveTo(p[0] * MS, p[1] * MS)));
    g.stroke();
  }
  g.setLineDash([]);
  g.fillStyle = '#5fb3d1';
  g.beginPath();
  g.arc(pondC.x * MS, pondC.z * MS, POND_R * MS * 1.2, 0, TAU);
  g.fill();
}
function drawMap() {
  if (window.__mapDirty) {
    window.__mapDirty = false;
    drawMapBG();
  }
  mx.clearRect(0, 0, 300, 300);
  mx.save();
  mx.beginPath();
  mx.arc(150, 150, 150, 0, TAU);
  mx.clip();
  mx.drawImage(mapBG, 0, 0);
  mx.translate(150, 150);
  FENCES.forEach(f => {
    if (f.type === 'drop') return;
    mx.fillStyle = f.i === st.next ? '#ffcf3f' : f.i < st.next ? 'rgba(255,255,255,.35)' : '#d7263d';
    for (const o of f.opts) {
      mx.beginPath();
      mx.arc(o.c.x * MS, o.c.z * MS, (f.i === st.next ? 9 : 6) * (o.alt ? 0.7 : 1), 0, TAU);
      mx.fill();
    }
  });
  mx.fillStyle = '#fff';
  mx.fillRect(START.c.x * MS - 8, START.c.z * MS - 3, 16, 6);
  if (ghost.root.visible) {
    mx.fillStyle = '#8fd3ff';
    mx.beginPath();
    mx.arc(ghost.root.position.x * MS, ghost.root.position.z * MS, 6, 0, TAU);
    mx.fill();
  }
  mx.translate(st.x * MS, st.z * MS);
  mx.rotate(-st.yaw);
  mx.fillStyle = '#fff';
  mx.strokeStyle = '#123a2a';
  mx.lineWidth = 3;
  mx.beginPath();
  mx.moveTo(0, 14);
  mx.lineTo(9, -9);
  mx.lineTo(-9, -9);
  mx.closePath();
  mx.stroke();
  mx.fill();
  mx.restore();
}

/* ---------- ride update ---------- */
const fw = new V3();
function crossed(o, px, pz, x, z) {
  const a = (px - o.c.x) * o.t.x + (pz - o.c.z) * o.t.z,
    b = (x - o.c.x) * o.t.x + (z - o.c.z) * o.t.z;
  return { a, b, lat: Math.abs((x - o.c.x) * o.n.x + (z - o.c.z) * o.n.z) };
}
function ride(dt, steerIn) {
  if (st.count > 0) {
    const before = Math.ceil(st.count);
    st.count -= dt;
    const after = Math.ceil(st.count);
    $('#count').textContent = st.count > 0 ? after : 'Go!';
    if (after !== before) snd(after > 0 ? 'beep' : 'go');
    if (st.count <= 0) {
      setMode('run');
      st.gear = Math.max(st.gear, 2);
    }
    return;
  }
  if (!st.finished) st.time += dt;
  if (mode === 'run') rpRecord(dt);
  st.steer = lerp(st.steer, steerIn, 1 - Math.exp(-dt * 4.5));
  // stamina
  const B = breed().st,
    gal = st.speed > 11;
  st.stam = clamp(
    st.stam + (gal ? -3.2 * B.drain * GOING.d : (st.speed > 6 ? 1.2 : st.speed > 2.5 ? 5 : 9) * B.regen) * dt,
    0,
    100,
  );
  if (st.stam <= 0 && !st.blown) {
    st.blown = true;
    toast('Out of puff!', '#ffcf3f');
    snd('blown');
  }
  if (st.blown && st.stam > 30) st.blown = false;
  let target = gearPace() * GOING.v;
  if (st.blown && st.gear === 4) target = gearV(3);
  st.inWater = !st.air && inPond(st.x, st.z);
  if (st.inWater) target = Math.min(target, 4.5 + 3 * B.power);
  // a horse short of confidence backs off a fence that worries it (a ditch, a drop into water), coming in shorter
  {
    const F = FENCES[st.next];
    if (F && !st.air)
      for (const o of F.opts) {
        if (!o.scare) continue;
        const ah = -((st.x - o.c.x) * o.t.x + (st.z - o.c.z) * o.t.z),
          lt = Math.abs((st.x - o.c.x) * o.n.x + (st.z - o.c.z) * o.n.z);
        if (ah > 1 && ah < 14 && lt < o.W / 2 + 3)
          target *= 1 - o.scare * 1.3 * clamp(1 - st.conf / 100, 0, 1) * sstep(14, 6, ah);
      }
  }
  // hills: everyone slows climbing; more power = less slowdown (but a steadied horse, held together for a technical
  // fence, is ridden up to its pace: it's well below what it could gallop at)
  if (!(st.steady != null && st.gear === 4)) {
    const sx = Math.sin(st.yaw) * 1.5,
      sz = Math.cos(st.yaw) * 1.5,
      grade = (H(st.x + sx, st.z + sz) - H(st.x - sx, st.z - sz)) / 3;
    if (grade > 0) target *= 1 - clamp(grade * 2.5, 0, 0.35) * (1 - B.power);
  }
  // refusing: the horse brakes to a stop short of the fence (see fault), plants and either skids or rears
  if (st.rear > 0) {
    st.rear -= dt;
    target = 0;
    st.speed = Math.max(0, st.speed - (st.rdec || 40) * dt);
  }
  // nature calls: every so often the tail lifts and a few road apples drop behind
  if (!st.finished) {
    st.nextPoop -= dt;
    if (st.nextPoop <= 0 && st.poop <= 0 && !st.air && st.rear <= 0 && st.speed < 10.5) {
      st.poop = 2.4;
      st.poopN = 0;
      st.nextPoop = 45 + Math.random() * 60;
      st.apples++;
      toast('Road apples!', '#e6cf98');
    }
  }
  if (st.poop > 0) {
    st.poop -= dt;
    const e = 2.4 - st.poop,
      fx = Math.sin(st.yaw),
      fz = Math.cos(st.yaw);
    if (st.poopN < 7 && e > 0.55 + st.poopN * 0.16) {
      st.poopN++;
      horse.tail[1].getWorldPosition(_ap);
      _ap.x -= fx * 0.08;
      _ap.z -= fz * 0.08;
      _ap.y -= 0.06;
      dropApple(_ap, fx * st.speed * 0.85, fz * st.speed * 0.85);
    }
  }
  if (st.stumble > 0) st.stumble -= dt;
  // a galloping horse takes a few strides to come back (and the rider who leaves it late unbalances it: approachTick)
  let dv = 0;
  if (!st.air) {
    dv = clamp(target - st.speed, -(st.speed > 9 ? 5 : 7) * dt, (st.speed < 8 ? 4.5 : 2.8) * B.accel * dt);
    st.speed += dv;
  }
  approachTick(dt, dv);
  // steering
  const rate = (st.speed < 0.4 ? 1.3 : lerp(1.75, 0.95, st.speed / 15)) * B.turn; // a horse carries momentum: the turn builds and unwinds over a moment, more slowly the faster it's going
  {
    const want = st.steer * rate * (st.air ? 0.3 : 1),
      resp = st.air ? 1.5 : lerp(5.5, 2.6, clamp(st.speed / 15, 0, 1));
    st.omega = lerp(st.omega || 0, want, 1 - Math.exp(-dt * resp));
  }
  st.yaw += st.omega * dt;
  const g0 = groundAt(st.x, st.z);
  st.px = st.x;
  st.pz = st.z;
  // a horse steers with its front end: it turns about its hindquarters (as a bicycle turns about its back wheel), so
  // its middle swings towards the inside of the turn as it goes. HPIV: how far behind the middle that pivot is
  const sw = st.omega * HPIV();
  st.x += (Math.sin(st.yaw) * st.speed + Math.cos(st.yaw) * sw) * dt;
  st.z += (Math.cos(st.yaw) * st.speed - Math.sin(st.yaw) * sw) * dt;
  // trees
  const bx = Math.floor(st.x / TB),
    bz = Math.floor(st.z / TB);
  for (let a = -1; a < 2; a++)
    for (let b = -1; b < 2; b++) {
      const L = tgrid.get(bx + a + ',' + (bz + b));
      if (L)
        for (const t of L) {
          const dx = st.x - t.x,
            dz = st.z - t.z,
            d = Math.hypot(dx, dz),
            r = t.r + 0.9;
          if (d < r && d > 0) {
            st.x = t.x + (dx / d) * r;
            st.z = t.z + (dz / d) * r;
            st.speed *= 0.96;
          }
        }
    }
  // spectator ropes: the horse is held back from them (it won't go through a rope, or jump it into a crowd)
  for (const r of ROPES) {
    const ex = r.bx - r.ax,
      ez = r.bz - r.az,
      t = clamp(((st.x - r.ax) * ex + (st.z - r.az) * ez) / (ex * ex + ez * ez), 0, 1),
      dx = st.x - (r.ax + ex * t),
      dz = st.z - (r.az + ez * t),
      d = Math.hypot(dx, dz),
      rr = 0.9;
    if (d < rr && d > 1e-4) {
      st.x += (dx / d) * (rr - d);
      st.z += (dz / d) * (rr - d);
      st.speed *= 0.9;
    } else if (d <= 1e-4) {
      st.x = st.px;
      st.z = st.pz;
    }
  }
  const R = Math.hypot(st.x, st.z);
  if (R > 300) {
    st.x *= 300 / R;
    st.z *= 300 / R;
  }
  // ground steps: walk off a drop and you fall; a step up you didn't jump stops you
  let bumped = false;
  {
    const g1 = groundAt(st.x, st.z);
    if (!st.air) {
      if (g1 > g0 + 0.35) {
        st.x = st.px;
        st.z = st.pz;
        st.speed = 0;
        bumped = true;
      } else if (g1 < g0 - 0.3) {
        st.air = true;
        st.vy = 0;
        st.jy = g0 - g1;
        st.v0 = st.v0 || 6;
      }
    } else {
      st.jy += g0 - g1;
      if (st.jy < -0.25) {
        st.jy -= g0 - g1;
        st.x = st.px;
        st.z = st.pz;
        st.speed *= 0.3;
        st.vy = Math.min(st.vy, 0);
        bumped = true;
      } else if (st.jy < 0) st.jy = 0;
    }
  }
  // vertical
  if (st.air) {
    // (stepped exactly along the arc: the old step lost a little height every frame, more at a low frame rate, so a
    // jump was a few cm lower than the horse planned on a phone than on a fast desktop)
    st.jy += st.vy * dt - (G / 2) * dt * dt;
    st.vy -= G * dt;
    if (st.jy <= 0) {
      st.jy = 0;
      st.vy = 0;
      st.air = false;
      snd('thud', 0.8);
      const gy = groundAt(st.x, st.z);
      const wet = inPond(st.x, st.z);
      st.landT = st.time;
      emit(st.x, wet ? WATER_Y + 0.05 : gy + 0.1, st.z, wet ? 24 : 14, wet ? '#e8f4f8' : '#9a7b55', 3, wet ? 4 : 2.5);
      if (wet) {
        snd('splash');
        toast('Splash!', '#bfe6ff');
      }
      landed(wet);
    }
  }
  // fences: any of a fence's options counts (the direct line or the long route)
  const f = FENCES[st.next];
  if (f && st.rear <= 0 && !st.air) decideAt(f, B);
  if (f) {
    let done = false;
    for (const o of f.opts) {
      const c = crossed(o, st.px, st.pz, st.x, st.z);
      // a corner can be jumped wide of its stretch, on the side away from the point: the spread there is bigger than
      // the horse can make (the further out, the bigger)
      let inW = c.lat < o.W / 2 + 0.4,
        wide = 0;
      if (!inW && o.corner) {
        const sl = (st.x - o.c.x) * o.n.x + (st.z - o.c.z) * o.n.z,
          K = o.corner;
        if (Math.sign(sl) !== K.side && c.lat < K.dEnd - K.dc) {
          inW = true;
          wide = Math.max(0.2, 2 * (K.dc + c.lat) * K.th - 2 * K.d1 * K.th);
        }
      }
      const dR = refuseAt(o);
      if (
        !o.noRefuse &&
        st.rearm !== o && // (just refused here: not again until it's been taken away to re-present)
        inW &&
        c.b >= -dR && // (on the ground inside the refusal zone, however it got there: rode in, or jumped early
        c.b < 0 && //   and landed short)
        !st.air &&
        st.rear <= 0 &&
        !(st.time - (st.landT || -9) < 0.2)
      ) {
        const q = approachDoubt(o);
        fault(
          'refusal',
          o,
          -c.b,
          st.time - (st.landT || -9) < 0.6 && st.jumpFor === st.next
            ? 'took off too early'
            : q.d > q.tol
              ? q.why
              : 'never asked to jump',
        );
        done = true;
        break;
      }
      // a horse that is stopping (it has refused) never carries on over the fence: it's held short of it
      if (st.rear > 0 && inW && c.a < 0 && c.b >= -0.5 * (horse.S || 1)) {
        st.x = st.px;
        st.z = st.pz;
        st.speed = 0;
        done = true;
        break;
      }
      if (c.a < 0 && c.b >= 0 && inW) {
        // the horse must be over the whole fence, front to back, not just its middle: its height where the front and
        // the back of the fence were, from the arc it's on (a spread jumped off a poor spot catches the front or back)
        // (a corner jumped wide is charged for its spread below, as `wide`: here only the spread it's built to)
        const spr = o.corner ? Math.min(cornerSpread(o), 2 * o.corner.d1 * o.corner.th) : o.depth || 0,
          tt = spr / 2 / Math.max(0.5, st.speed),
          back = st.jy + st.vy * tt - (G / 2) * tt * tt,
          // (a fence that steps up to its back — a triple bar, a triple brush — is judged at its back, its highest)
          over = !st.air
            ? st.jy
            : /^(triple|tbrush)$/.test(o.type)
              ? back
              : Math.min(st.jy, st.jy - st.vy * tt - (G / 2) * tt * tt, back);
        // an angled or flat (too fast) jump needs more height than the fence itself
        const req = o.need + (st.tk && st.tk.o === o ? st.tk.extra : 0) + wide * 0.45,
          clean = isBank(o) || o.need <= 0 || over >= req;
        // nowhere near high enough at a solid fence: the horse can't go through it — it stops (a refusal), held off
        // it a horse-length back, never inside it
        if (
          !clean &&
          !st.air &&
          !wide &&
          SOLID.test(o.type) &&
          over < req - 0.45 &&
          !(o.g && o.g.userData.brush && over > o.need - 0.6)
        ) {
          const off = spr / 2 + 1.1 * (horse.S || 1),
            lt = (st.x - o.c.x) * o.n.x + (st.z - o.c.z) * o.n.z;
          st.x = o.c.x - o.t.x * off + o.n.x * lt;
          st.z = o.c.z - o.t.z * off + o.n.z * lt;
          st.px = st.x;
          st.pz = st.z;
          st.speed = 0;
          fault('refusal', o, 0, 'never asked to jump', 'stop');
          done = true;
          break;
        }
        const vd = fenceVerdict(o, clean, f.label);
        if (wide) {
          vd.note = 'too wide on the corner';
          vd.perfect = false;
        } else if (!clean && (st.hitHard === o || over < req - 0.45)) {
          // (a scramble: it hit the fence hard, and comes down off it stumbling)
          vd.note = 'hit it hard';
          vd.perfect = false;
          st.stumbleHard = 1;
          if (st.air && st.jy < o.need - 0.15) {
            st.jy = o.need - 0.15;
            st.vy = Math.max(st.vy, 1.2);
          }
        } else if (!clean && spr > 0.6 && over < st.jy - 0.05 && !vd.note) vd.note = "didn't make the spread";
        st.hitHard = null;
        evlog(clean ? (vd.perfect ? 'perfect' : 'clear') : 'knock', f.label, {
          over: +over.toFixed(2),
          req: +req.toFixed(2),
        });
        if (typeof crowdCheer === 'function') crowdCheer(f, clean, vd.perfect);
        // brush: the horse goes through the top of it, and the twigs sweep forward and spring back
        if (o.g && o.g.userData.brush) {
          const k = clamp((o.h + 0.3 - st.jy) / 0.5, 0.12, 1);
          for (const hu of o.g.userData.brush) hu.value.set(U_TIME.value, k);
          if (clean && k > 0.35) snd('brushHit', 0.25 + 0.35 * k);
        }
        st.lastF = { type: o.type, t: st.time, perfect: !!vd.perfect };
        if (o.need > 0) {
          // a perfect jump is straight, balanced, at the right pace and from a good take-off spot
          if (vd.perfect) {
            toast('Perfect!', '#9ef0a8');
            snd('go', 0.5);
          } else if (clean) {
            toast((o.alt ? 'Clear — long route' : 'Clear') + (vd.note ? ' · ' + vd.note : '!'), '#9ef0a8');
            snd('go', 0.5);
          } else {
            st.pen += 3;
            st.speed *= 0.45 + 0.4 * B.power;
            st.stumble = (st.stumbleHard ? 1.2 : 0.7) * (1 - 0.5 * B.power);
            if (st.stumbleHard) st.speed *= 0.6;
            st.stumbleHard = 0;
            st.stam = Math.max(0, st.stam - 8); // hitting a fence costs pace, rhythm and breath
            const rail = (o.type === 'rails' || o.type === 'triple') && dropRail(o);
            // eventing scores it as cross-country does: hitting a fence costs nothing in itself (only the time it
            // loses), but breaking a frangible pin, so the rail drops, is 11 penalties
            if (EV() && rail) st.jf += 11;
            toast(
              (EV()
                ? rail
                  ? 'Frangible pin broke — 11 penalties'
                  : 'Hit it — no penalty, but it cost pace'
                : 'Clipped it +3 s' + (rail ? ' (pin broke, rail down)' : '')) + (vd.note ? ' · ' + vd.note : ''),
              '#ffcf3f',
            );
            snd(
              rail
                ? 'rail'
                : o.type === 'wall'
                  ? 'stone'
                  : o.type === 'hedge' || o.type === 'brush'
                    ? 'brushHit'
                    : 'knock',
              1.1,
            );
          }
        }
        const sp = st.time + (EV() ? 0 : st.pen);
        st.splits[st.next] = sp;
        const bs = best && best.splits && best.splits[st.next];
        if (bs != null) {
          const d = sp - bs;
          split((d < 0 ? '−' : '+') + Math.abs(d).toFixed(2) + ' vs best', d < 0 ? '#9ef0a8' : '#ff9c9c');
        }
        st.next++;
        done = true;
        break;
      }
    }
    if (!done && bumped && isBank(f.opts[0]) && st.rear <= 0 && st.rearm !== f.opts[0]) {
      fault('refusal', f.opts[0], 1.8, 'never asked to jump');
      done = true;
    }
    if (!done) {
      const o = f.opts[0],
        c = crossed(o, st.px, st.pz, st.x, st.z);
      if (c.a < 0 && c.b >= 0 && c.lat >= o.W / 2 + 0.4) {
        if (o.narrow && c.lat < o.W / 2 + 3.5)
          fault(
            'runout',
            o,
            1.8,
            o.corner ? 'ran out past the flag' : 'missed ' + (NARROW_NAME[o.type] || 'the skinny'),
          );
        else if (c.lat < 30 && f.type !== 'drop')
          toast('Missed fence ' + f.label + ' — circle back', '#ffcf3f'), snd('bad');
      }
    }
  } else if (!st.finished) {
    const c = crossed(START, st.px, st.pz, st.x, st.z);
    if (c.a < 0 && c.b >= 0 && c.lat < START.W / 2 + 1) finish();
  }
  solidFences();
  comboFade();
  // water splashes
  // record ghost
  while (!st.finished && st.time >= (st.rec.length / 7) * 0.05)
    st.rec.push(
      +st.x.toFixed(2),
      +(groundAt(st.x, st.z) + st.jy).toFixed(2),
      +st.z.toFixed(2),
      +st.yaw.toFixed(3),
      +st.speed.toFixed(2),
      +st.jy.toFixed(2),
      +st.vy.toFixed(2),
    );
  if (st.finished) {
    st.gear = Math.min(st.gear, 1);
  }
}
// how far a fence reaches in front of and behind its middle line: its depth, or a ditch dug before or under it
function frontOf(o) {
  if (o.corner) return cornerSpread(o) / 2;
  const D = o.g && o.g.userData.ditch;
  return Math.max((o.depth || 0) / 2, D ? -D.z0 : 0);
}
function backOf(o) {
  const D = o.g && o.g.userData.ditch;
  return Math.max((o.depth || 0) / 2, D ? D.z1 : 0);
}
// how close the horse's middle can come to a fence's middle line on the ground: its chest up to the front face, or
// its middle up to the near edge of a ditch dug in front of or under it (its forefeet can be at the lip)
function reachOf(o) {
  const S = horse.S || 1,
    D = o.g && o.g.userData.ditch,
    face = o.corner ? cornerSpread(o) / 2 : (o.depth || 0) / 2;
  return Math.max(SOLID.test(o.type) ? face + 1.25 * S : 0, D ? -D.z0 + 0.8 * S : 0);
}
// a corner's spread where the horse is crossing it (it grows away from the point)
function cornerSpread(o) {
  const K = o.corner,
    sl = (st.x - o.c.x) * o.n.x + (st.z - o.c.z) * o.n.z;
  return 2 * Math.max(0, K.dc - K.side * sl) * K.th;
}
// (rk: how the refusal looks — 'stop', a sliding stop, when the horse arrives at speed; otherwise chosen by speed)
function fault(kind, o, dist, why, rk) {
  st.refusedAt = st.next;
  const ev = EV();
  st.rearKind = rk || null;
  evlog(kind === 'runout' ? 'run-out' : 'refusal', FENCES[st.next] ? FENCES[st.next].label : '', { why });
  st.rear = 1.6;
  st.pen += 5;
  st.jf += 20;
  // the horse brakes to a stop a horse-length short of the fence (a natural stop when it decided a few strides out;
  // a slide when the rider leaves it to the last moment), and stands there at a halt: no reset, the rider turns away
  // and circles to present again. Until it has been taken well away, this fence won't count another refusal.
  st.gear = 0;
  // (it stops short of the fence whatever happens: left very late, that's a hard sliding stop)
  const keep = reachOf(o) + 0.1; // (chest clear of the fence's front face, middle clear of a ditch's edge)
  st.rdec = clamp((st.speed * st.speed) / (2 * Math.max(0.25, (dist || 1.8) - keep)), 2.5, 30);
  st.rearm = o;
  st.decided = null;
  toast(
    (kind === 'runout' ? 'Run-out' : 'Refusal') + (why ? ' — ' + why : '') + (ev ? ' · 20 faults' : ' · +5 s'),
    '#ff8a8a',
  );
  refusalNoted(kind === 'runout' ? 'run-out' : 'refusal', FENCES[st.next] ? FENCES[st.next].label : '', why);
  snd('bad');
  snd('snort');
  if (st.speed > 5 && st.rdec > 9) snd('skid', Math.min(1.2, st.speed / 9)); // only a late stop skids
  renderGears();
  st.jy = 0;
  st.air = false;
  st.vy = 0;
  st.stops[st.next] = (st.stops[st.next] || 0) + 1;
  if (st.stops[st.next] >= 3) eliminate();
}
// Three refusals or run-outs at one fence: eliminated, as in real eventing. Rather than end the ride (or leave the
// rider circling a fence the horse won't jump), it's waved on: that fence fades and can be ridden through, the ride
// goes on for fun, and it doesn't count as a result — no best, no leaderboard, not a clear in the stable.
function eliminate() {
  const F = FENCES[st.next];
  if (!F) return;
  if (!st.elim) st.elim = F.label;
  evlog('eliminated', F.label);
  st.waved.push(st.next);
  st.rearm = null;
  st.refusedAt = null;
  st.decided = null;
  st.steady = null;
  st.next++;
  setTimeout(() => {
    if (mode === 'run') toast('Eliminated at ' + F.label + ' — ride on for fun', '#ffcf3f');
  }, 1400);
}
function finish() {
  const fx = Math.sin(st.yaw) * 0.3,
    fz = Math.cos(st.yaw) * 0.3;
  st.rec.push(
    +(st.x + fx).toFixed(2),
    +(groundAt(st.x, st.z) + st.jy).toFixed(2),
    +(st.z + fz).toFixed(2),
    +st.yaw.toFixed(3),
    +st.speed.toFixed(2),
    +st.jy.toFixed(2),
    +st.vy.toFixed(2),
  );
  st.finished = true;
  st.splits[NF] = st.time + (EV() ? 0 : st.pen);
  const sc = score(),
    total = sc.total,
    elim = st.elim,
    md = medalRide(sc);
  snd(elim ? 'bad' : 'win');
  let isBest = false;
  if (!elim && (!best || total < best.total)) {
    isBest = true;
    best = { total, time: st.time, pen: st.pen, splits: st.splits.slice(), rec: st.rec, dt: 0.05 };
    saveBest(best);
    if (!ghostSrc || ghostSrc.own) ownGhost();
  }
  stableRide(!elim && (EV() ? st.jf === 0 : st.pen === 0), LEN);
  rpKeep(isBest && !!ghostSrc && !!ghostSrc.own);
  if (!elim) postRun({ total, time: st.time, pen: EV() ? st.jf : st.pen, rec: st.rec, ev: EV() });
  toast(elim ? 'Home — eliminated at ' + elim : isBest ? 'New best!' : 'Finished!', isBest ? '#9ef0a8' : '#fff');
  setTimeout(() => {
    if (mode !== 'run' || !st.finished) return;
    $('#doneTitle').textContent = elim ? 'Eliminated' : isBest ? 'New personal best!' : 'Finished!';
    medalShow(md);
    const ev = EV();
    $('#doneSub').textContent = elim
      ? COURSE.name +
        ' — ' +
        (cfg.name || 'Your horse') +
        ' stopped three times at ' +
        elim +
        ' — it doesn’t count as a result.'
      : COURSE.name +
        (ev ? ' (eventing)' : '') +
        ' — ' +
        (cfg.name || 'Your horse') +
        ((ev ? st.jf : st.pen)
          ? ev
            ? ' had ' + st.jf + ' jump penalties.'
            : ' picked up ' + st.pen + ' s of penalties.'
          : ev
            ? ' jumped clear.'
            : ' went clear — every fence clean.');
    $('#rTime').innerHTML = fmt(st.time) + (ev ? '<small>optimum ' + fmtS(sc.ot) + '</small>' : '');
    $('#lPen').textContent = ev ? 'Faults' : 'Penalties';
    $('#rPen').innerHTML = ev
      ? st.jf +
        ' + ' +
        (sc.tf + sc.sf).toFixed(1) +
        '<small>jumping + ' +
        (sc.sf > 0 ? 'too fast' : 'time') +
        '</small>'
      : '+' + st.pen + ' s';
    $('#rApples').textContent = st.apples;
    $('#lTot').textContent = ev ? 'Score' : 'Final';
    $('#rTot').textContent = elim ? 'E' : fmtTotal(total);
    $('#rBest').textContent = best ? fmtTotal(best.total) : '—';
    try {
      fenceReport();
    } catch (e) {
      console.warn(e);
    }
    try {
      anaRender();
    } catch (e) {
      console.warn(e);
      $('#ana').classList.add('hide');
    }
    setMode('done');
  }, 1800);
}
function score() {
  if (!EV()) return { total: st.time + st.pen };
  const ot = OT(),
    tf = Math.max(0, st.time - ot) * 0.4,
    sf = Math.max(0, ot - 15 - st.time) * 0.4;
  return { total: Math.round((st.jf + tf + sf) * 10) / 10, tf, sf, ot };
}
