// Ridgeline Cross-Country — Graphics quality, main loop, start-up.
// Scripts load in order (1-…8) and share one scope; see README.
/* ---------- graphics quality: Auto steps down until the frame rate is smooth ---------- */
const QUAL = [
  { n: 'Low', dpr: 0.75, grass: 0.12, shadow: 0 },
  { n: 'Medium', dpr: 1, grass: 0.35, shadow: 1024 },
  { n: 'High', dpr: 1.5, grass: 0.7, shadow: 2048 },
  { n: 'Ultra', dpr: 2, grass: 1, shadow: 2048 },
];
let qualPref = 'auto';
try {
  qualPref = localStorage.getItem('xc-quality') || 'auto';
} catch (e) {}
let qLevel = qualPref === 'auto' ? (matchMedia('(pointer:coarse)').matches ? 2 : 3) : +qualPref;
function applyQuality() {
  const q = QUAL[qLevel];
  renderer.setPixelRatio(Math.min(devicePixelRatio, q.dpr));
  if (typeof resize === 'function') resize();
  GR_Q.value = q.grass; // (grass density, applied per tile by distance in grassTick)
  const sh = q.shadow > 0;
  sun.castShadow = sh;
  if (sh && sun.shadow.mapSize.x !== q.shadow) {
    sun.shadow.mapSize.set(q.shadow, q.shadow);
    if (sun.shadow.map) {
      sun.shadow.map.dispose();
      sun.shadow.map = null;
    }
  }
  renderQual();
}
function renderQual() {
  const el = $('#cQual');
  if (!el) return;
  [...el.children].forEach(b => {
    b.classList.toggle('on', b.dataset.q === qualPref);
    if (b.dataset.q === 'auto') b.textContent = qualPref === 'auto' ? 'Auto (' + QUAL[qLevel].n + ')' : 'Auto';
  });
}
$('#cQual').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  qualPref = b.dataset.q;
  try {
    localStorage.setItem('xc-quality', qualPref);
  } catch (e) {}
  if (qualPref !== 'auto') qLevel = +qualPref;
  else qLevel = matchMedia('(pointer:coarse)').matches ? 2 : 3;
  fpsWin = { t: 0, n: 0, bad: 0 };
  applyQuality();
};
let fpsWin = { t: 0, n: 0, bad: 0 };
function qualityTick(realDt) {
  if (qualPref !== 'auto' || qLevel === 0 || document.hidden) return;
  if (realDt > 3) {
    fpsWin = { t: 0, n: 0, bad: 0 };
    return;
  }
  fpsWin.t += realDt;
  fpsWin.n++;
  if (fpsWin.t < 2.5) return;
  const fps = fpsWin.n / fpsWin.t;
  fpsWin.bad = fps < 42 ? fpsWin.bad + 1 : 0;
  fpsWin.t = 0;
  fpsWin.n = 0;
  if (fpsWin.bad >= 2) {
    qLevel--;
    fpsWin.bad = 0;
    applyQuality();
  }
}
window.__qready = true;
applyQuality();
// installable + offline when served from its own site
if (HOSTED && isSecureContext && 'serviceWorker' in navigator)
  try {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  } catch (e) {}

/* ---------- loop ---------- */
let last = performance.now(),
  T = 0;
const look = new V3(),
  want = new V3(),
  tmp = new V3(),
  camBase = new V3();
// the chase camera rides the horse's motion: a lift with each beat of the gait, a nod at the canter, a dip on landing
const CAMF = { y: 0, v: 0, air: false, off: 0, still: matchMedia('(prefers-reduced-motion: reduce)').matches };
function resize() {
  const w = innerWidth,
    h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();
let lastHud = '';
// ground height under a point given in the horse's own frame (x across, z forward), relative to the horse's origin
// direction to the next fence (or the finish) relative to where the horse faces
function lookAngle() {
  if (!(mode === 'run' || mode === 'count' || mode === 'replay')) return null;
  const t = FENCES[st.next] || START;
  let a = Math.atan2(t.c.x - st.x, t.c.z - st.z) - st.yaw;
  return Math.atan2(Math.sin(a), Math.cos(a));
}
// the horse's voice: now and then a snort or a soft nicker while standing or walking, occasionally a full whinny;
// sometimes a call at the start box, and one after the finish
const VOICE = { t: 8 + Math.random() * 10, last: '', fin: false, cnt: false };
function voiceTick(dt) {
  if (typeof AC === 'undefined' || !AC || mode === 'pause' || mode === 'photo' || mode === 'replay') return;
  const calm = st.speed < 2.2 && !st.air;
  if (mode === 'count' && !VOICE.cnt) {
    VOICE.cnt = true;
    if (Math.random() < 0.35) setTimeout(() => snd('whinny'), 400 + Math.random() * 900);
  }
  if (mode !== 'count') VOICE.cnt = false;
  if (st.finished && !VOICE.fin) {
    VOICE.fin = true;
    setTimeout(() => snd(Math.random() < 0.6 ? 'whinny' : 'snort'), 1200 + Math.random() * 1500);
  }
  if (!st.finished) VOICE.fin = false;
  if (!calm) return;
  VOICE.t -= dt;
  if (VOICE.t > 0) return;
  const r = Math.random(),
    k = r < 0.55 ? 'snort' : r < 0.85 ? 'nicker' : 'whinny';
  snd(k);
  VOICE.t = (k === 'whinny' ? 30 : 12) + Math.random() * 25;
}
// chase camera: its heading lags the horse's (see the camera code in frame); 1 = normal, 0.5 = tighter, 1.5 = looser
const CAM_LAG = 1,
  _cf = new THREE.Vector3();
let camYaw = 0;
// contact shadows: a soft dark patch under each hoof, darkest when it's planted and fading as it lifts. The sun's
// shadow is too soft to show a hoof touching the ground; this is what makes it read as standing on it
const CONTACT = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d'),
    gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,1)');
  gr.addColorStop(0.45, 'rgba(0,0,0,0.55)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = gr;
  x.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c),
    geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  return [0, 1, 2, 3].map(() => {
    const m = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({
        map: tex,
        color: 0x000000,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    );
    m.renderOrder = 2;
    scene.add(m);
    return m;
  });
})();
const _sole = new THREE.Vector3();
function contactShadows(rig, show) {
  rig.legs.forEach((L, i) => {
    const m = CONTACT[i];
    m.visible = show && rig.root.visible;
    if (!m.visible) return;
    L.fet.localToWorld(_sole.set(0, 0.005 - L.J[2][1], L.hz - L.J[2][2]));
    const g = groundAt(_sole.x, _sole.z),
      h = Math.max(0, _sole.y - g),
      S = rig.S || 1;
    m.position.set(_sole.x, g + 0.012, _sole.z);
    m.rotation.y = rig.root.rotation.y;
    m.scale.set(0.3 * S * (1 + h * 1.6), 1, 0.36 * S * (1 + h * 1.6));
    m.material.opacity = 0.42 * (1 - sstep(0, 0.35, h)) * (st.inWater ? 0.3 : 1);
  });
}
function groundFn(x, z, yaw, y0) {
  const sy = Math.sin(yaw),
    cy = Math.cos(yaw);
  // (a hoof never steps up more than a step above where the horse stands: turning beside a bank, the front feet stay on
  // the ground below its face instead of climbing onto the top and dragging the body half up after them)
  return (lx, lz) => Math.min(0.35, groundAt(x + sy * lz + cy * lx, z + cy * lz - sy * lx) - y0);
}
// (tests that drive the ride themselves switch the game's own loop off: no frames rendered behind them)
let FREEZE = false;
function frame(now) {
  requestAnimationFrame(frame);
  if (FREEZE) {
    last = now;
    return;
  }
  const rdt = (now - last) / 1000,
    dt = Math.min(0.05, rdt);
  last = now;
  T += dt;
  U_TIME.value = T;
  qualityTick(rdt);
  const pad = pollPad();
  const steerIn = clamp(
    (keys.a || keys.arrowleft ? 1 : 0) - (keys.d || keys.arrowright ? 1 : 0) + steerTouch + pad,
    -1,
    1,
  );
  if (mode === 'run' || mode === 'count') ride(dt, steerIn);
  const adt = mode === 'replay' ? rpTick(dt) : mode === 'pause' || mode === 'photo' ? 0 : dt,
    frozen = adt === 0;
  const riding =
    mode === 'run' || mode === 'count' || mode === 'pause' || mode === 'done' || mode === 'replay' || mode === 'photo';
  // horse transform
  const gy = groundAt(st.x, st.z);
  fw.set(Math.sin(st.yaw), 0, Math.cos(st.yaw));
  const hf = H(st.x + fw.x * 1.1, st.z + fw.z * 1.1),
    hb = H(st.x - fw.x * 1.1, st.z - fw.z * 1.1);
  {
    const want = leanFor(st.speed, st.omega);
    st.roll = lerp(
      st.roll || 0,
      mode === 'run' || mode === 'done' || mode === 'replay' || mode === 'photo' ? want : 0,
      1 - Math.exp(-adt * 6),
    );
  }
  horse.root.position.set(st.x, gy + st.jy, st.z);
  horse.root.rotation.set(0, st.yaw, st.roll, 'YXZ');
  // after the finish the horse pulls up and stands; turning on the spot steps the legs round
  if (mode === 'done') st.speed = Math.max(0, st.speed - dt * 3);
  const pivot =
      st.speed < 1.2 && !st.air && st.rear <= 0 && (mode === 'run' || mode === 'count' || mode === 'replay')
        ? Math.abs(st.omega || 0) * 1.5
        : 0,
    aspd = Math.max(st.speed, pivot);
  const quiet = mode === 'done' || (st.finished && mode === 'run');
  if (!frozen) {
    animHorse(
      horse,
      adt,
      {
        lift: st.poop > 0 ? sstep(0, 0.45, 2.4 - st.poop) * sstep(0, 0.5, st.poop) : 0,
        speed: aspd,
        air: st.air,
        vy: st.vy,
        v0: st.v0,
        time: T,
        rear: st.rear,
        rk: st.rearKind,
        stumble: st.stumble,
        steer: st.steer,
        idle: aspd < 0.3,
        slope: -Math.atan2(hf - hb, 2.2),
        gnd: groundFn(st.x, st.z, st.yaw, gy + st.jy),
        omega: st.omega,
        pivot: HPIV(),
        roll: horse.root.rotation.z,
        look: lookAngle(),
        tired: Math.max(1 - st.stam / 100, SWEAT * 0.8),
      },
      (i, g, off) => {
        const v = g.v > 11 ? 1 : g.v > 6 ? 0.8 : g.v > 3 ? 0.55 : 0.35,
          surf = st.inWater ? 'water' : trackDist(st.x, st.z) < 3.8 && COND.wx !== 'snow' ? 'dirt' : 'grass';
        if (quiet) return;
        // push-off: at a canter or gallop the hind toes flick a little dirt back as they drive
        if (off) {
          if (i >= 2 && g.v > 6 && !st.inWater && mode !== 'replay') {
            const tp = horse.legs[i].fet.getWorldPosition(_hv);
            kick(tp.x, groundAt(tp.x, tp.z) + 0.02, tp.z, g.v * 0.5, surf, fw.x, fw.z);
          }
          return;
        }
        hoof(surf, v * (i < 2 ? 1 : 0.85) * (pivot > st.speed ? 0.6 : 1), i < 2);
        {
          const tired = 1 - st.stam / 100;
          // (a breath out every second stride, and in on the stride between)
          if (g.v > 6 && i === 0) {
            horse.brN = (horse.brN || 0) + 1;
            if (horse.brN % 2) breath(0.75 + g.gal * 0.75 + tired * 0.6, true);
            else breath(0.6 + g.gal * 0.6 + tired * 0.4, false);
          } else if (g.v <= 6 && i === 0 && st.stam < 70 && st.speed > 0.5) breath(0.25 + tired * 0.6, true);
        }
        const hp = horse.legs[i].fet.getWorldPosition(_hv);
        if (!st.inWater && mode !== 'replay')
          hoofPrint(hp.x + fw.x * 0.03, hp.z + fw.z * 0.03, st.yaw, surf === 'dirt' ? 0.62 : 0.3);
        if (st.inWater) splash(hp.x, hp.z, g.v, false);
        else if (g.v > 2.5) kick(hp.x, groundAt(hp.x, hp.z) + 0.02, hp.z, g.v, surf, fw.x, fw.z);
      },
    );
  }
  contactShadows(horse, true);
  // sweat builds as stamina is spent and dries off slowly
  if (mode === 'run' || mode === 'replay') {
    const tg = clamp((1 - st.stam / 100) * 1.4, 0, 1);
    SWEAT += (tg - SWEAT) * Math.min(1, adt * (tg > SWEAT ? 0.35 : 0.03));
  } else if (mode === 'menu' || mode === 'custom') SWEAT = Math.max(0, SWEAT - dt * 0.3);
  if (horse.sweatU) horse.sweatU.value = SWEAT;
  // ghost
  if (
    riding &&
    showGhost &&
    ghostSrc &&
    mode !== 'count' &&
    !((mode === 'replay' || (mode === 'photo' && PH.from === 'replay')) && RP.last && RP.last.selfGhost)
  ) {
    const g = ghostAt(st.time);
    ghost.root.visible = !!g;
    if (g) {
      ghost.root.position.set(g.x, g.y, g.z);
      ghost.roll = lerp(ghost.roll || 0, leanFor(g.speed, g.omega), 1 - Math.exp(-adt * 6));
      ghost.root.rotation.set(0, g.yaw, ghost.roll, 'YXZ');
      if (!frozen)
        animHorse(ghost, adt, {
          speed: g.speed,
          air: g.jy > 0,
          vy: g.vy,
          v0: 7,
          time: T,
          rear: 0,
          stumble: 0,
          steer: 0,
          omega: g.omega || 0,
          pivot: HPIV(),
          roll: ghost.roll || 0,
          gnd: g.jy > 0 ? null : groundFn(g.x, g.z, g.yaw, g.y),
        });
    }
  } else ghost.root.visible = false;
  if (!frozen) {
    stepParticles(adt);
    stepApples(adt);
  }
  lifeTick(adt, riding);
  railTick(adt);
  voiceTick(adt);
  audioTick(
    dt,
    st.speed,
    st.speed < 0.3 && (mode === 'run' || mode === 'menu' || mode === 'custom'),
    mode === 'run' || (mode === 'replay' && !frozen),
  );
  // camera
  const hp = horse.root.position;
  const chase = riding && !(mode === 'photo' || (mode === 'replay' && RP.cam !== 1));
  if (!chase && riding) rpCamera(dt);
  else if (riding && camMode === 3) {
    // between the ears: right over the horse's head, riding with every nod of its neck
    horse.ears[0].getWorldPosition(tmp);
    want.copy(tmp);
    horse.ears[1].getWorldPosition(tmp);
    want.add(tmp).multiplyScalar(0.5);
    const S = horse.S || 1;
    tmp.copy(want).addScaledVector(fw, 14);
    tmp.y = want.y - 1.1;
    want.addScaledVector(fw, -0.38 * S);
    // (a little higher over the mane, and following the head's up-and-down a touch more gently than its other
    // movement: so close above the crest, every sharp nod swung the viewing angle and the mane seemed to flap from
    // lying flat to standing at 45° twice a stride)
    want.y += 0.27 * S;
    if (camSnap) camBase.copy(want);
    else {
      const ky = 1 - Math.exp(-dt * 10);
      camBase.x = lerp(camBase.x, want.x, 1 - Math.exp(-dt * 22));
      camBase.z = lerp(camBase.z, want.z, 1 - Math.exp(-dt * 22));
      camBase.y = lerp(camBase.y, want.y, ky);
    }
    look.lerp(tmp, camSnap ? 1 : 1 - Math.exp(-dt * 10));
    camera.position.copy(camBase);
    camera.fov = lerp(camera.fov, 70 + st.speed * 0.6, 1 - Math.exp(-dt * 3));
    camera.updateProjectionMatrix();
    camSnap = false;
    CAMF.off = 0;
  } else if (riding && camMode === 4) {
    // the rider's view: from the saddle, over the horse's head, moving with its neck
    horse.ears[0].getWorldPosition(tmp);
    want.copy(tmp);
    horse.ears[1].getWorldPosition(tmp);
    want.add(tmp).multiplyScalar(0.5);
    const S = horse.S || 1;
    // (a little above and behind the ears, so the head and neck don't fill the view)
    want.addScaledVector(fw, -0.5 * S);
    want.y += 0.36 * S;
    // a rider's head soaks up most of the horse's bounce: follow the ears closely across and along, but settle
    // their up-and-down over about a quarter of a second, and aim from that steadied height (no nodding view)
    if (camSnap) camBase.copy(want);
    else {
      const k = 1 - Math.exp(-dt * 12);
      camBase.x += (want.x - camBase.x) * k;
      camBase.z += (want.z - camBase.z) * k;
      camBase.y += (want.y - camBase.y) * (1 - Math.exp(-dt * 4.5));
    }
    tmp.copy(camBase).addScaledVector(fw, 14);
    tmp.y = camBase.y - 1.3;
    look.lerp(tmp, camSnap ? 1 : 1 - Math.exp(-dt * 6));
    camera.position.copy(camBase);
    camera.fov = lerp(camera.fov, 70 + st.speed * 0.6, 1 - Math.exp(-dt * 3));
    camera.updateProjectionMatrix();
    camSnap = false;
    CAMF.off = 0;
  } else if (riding) {
    const C = [
      [6.6, 2.5, 58],
      [10.5, 3.8, 55],
      [3.9, 1.95, 64],
    ][camMode];
    // the camera rides on a lagging arm: it follows the horse's direction of travel a moment behind (longer at
    // speed, as a following rider would), and looks where the horse is heading. So in a turn the horse swings out
    // across the frame and shows its side before the camera comes round after it. CAM_LAG scales the lag
    if (camSnap) camYaw = st.yaw;
    else {
      let d = st.yaw - camYaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      camYaw += d * (1 - Math.exp(-dt * (lerp(4.2, 2.4, clamp(st.speed / 15, 0, 1)) / CAM_LAG)));
    }
    // (the rider's own orbit: let go, and after a couple of seconds it eases back behind the horse)
    if (GORB.ptr === null && performance.now() / 1000 - GORB.rel > 2) {
      const k2 = 1 - Math.exp(-dt * 1.6);
      GORB.yaw -= GORB.yaw * k2;
      GORB.pitch -= GORB.pitch * k2;
    }
    _cf.set(Math.sin(camYaw + GORB.yaw), 0, Math.cos(camYaw + GORB.yaw));
    const arm = (C[0] + st.speed * 0.13) * GORB.zoom;
    want.copy(hp).addScaledVector(_cf, -arm * Math.cos(GORB.pitch * 0.8));
    // (on a phone held upright the view is tall and narrow: from the usual height the horse fills the middle and hides
    // the fence, so the camera rides higher and looks further ahead, putting the horse low in the frame)
    const tall = camera.aspect < 0.9 && camMode < 3;
    want.y = hp.y + C[1] * GORB.zoom * (tall ? 1.55 : 1) + arm * Math.sin(GORB.pitch * 0.8) + st.jy * -0.2;
    // looks where the horse is heading; swung round it, it looks more at the horse itself
    const ok = Math.min(1, Math.abs(GORB.yaw) * 1.4 + Math.max(0, GORB.pitch) * 0.6);
    tmp
      .copy(hp)
      .addScaledVector(_cf, 2.4 * (1 - ok))
      .addScaledVector(fw, (tall ? 9 : 3.6) * (1 - ok));
    tmp.y = hp.y + 1.4 - 0.3 * ok;
    const k = camSnap ? 1 : 1 - Math.exp(-dt * 5);
    if (camSnap) camBase.copy(want);
    else camBase.lerp(want, k);
    look.lerp(tmp, camSnap ? 1 : 1 - Math.exp(-dt * 8));
    const mg = H(camBase.x, camBase.z) + 0.8;
    if (camBase.y < mg) camBase.y = mg;
    if (CAMF.air && !st.air) CAMF.v -= Math.min(1, (st.v0 || 6) / 8) * 1.5;
    CAMF.air = st.air;
    CAMF.v += (-140 * CAMF.y - 15 * CAMF.v) * dt;
    CAMF.y += CAMF.v * dt;
    if (camSnap) {
      CAMF.y = CAMF.v = 0;
    }
    const amp = CAMF.still ? 0 : [1, 0.8, 1.4][camMode];
    CAMF.off = ((horse.camBob || 0) * 1.15 + CAMF.y) * amp;
    camera.position.copy(camBase);
    camera.position.y += CAMF.off;
    camera.fov = lerp(camera.fov, C[2] + st.speed * 1.0, 1 - Math.exp(-dt * 3));
    camera.updateProjectionMatrix();
    camSnap = false;
  } else if (mode === 'walk') {
    walkCamera(dt);
  } else if (mode === 'menu') {
    // the menu: the horse three-quarters on, in the open part of the screen above the dock; it sways a little, and
    // can be dragged round
    const portrait = innerWidth < 700,
      a = st.yaw + orbitA + (portrait ? 1.25 : 1.15) + (drag === null ? Math.sin(T * 0.15) * 0.22 : 0),
      R = portrait ? 11 : 6;
    camera.position.set(hp.x + Math.sin(a) * R, hp.y + (portrait ? 2.4 : 1.6), hp.z + Math.cos(a) * R);
    look.set(hp.x, hp.y + (portrait ? -0.9 : 0.75), hp.z);
    camera.fov = 55;
    camera.updateProjectionMatrix();
    camSnap = true;
  } else {
    const portrait = innerWidth < 700,
      r = mode === 'custom' ? (portrait ? 10 : 5.4) : 8.5,
      a = orbitA + (drag === null ? T * 0.12 : 0) + (mode === 'custom' ? 0.95 : 2.6);
    const off = mode === 'custom' && innerWidth > 700 ? -0.9 : 0;
    camera.position.set(
      hp.x + Math.sin(st.yaw + a) * r,
      hp.y + (mode === 'custom' ? 1.6 : 2.6),
      hp.z + Math.cos(st.yaw + a) * r,
    );
    look.set(hp.x, hp.y + (mode === 'custom' ? (portrait ? -0.9 : 1.15) : 1.1), hp.z);
    if (off) {
      tmp.subVectors(look, camera.position).normalize();
      const side = new V3(tmp.z, 0, -tmp.x);
      look.addScaledVector(side, off);
    }
    camera.fov = mode === 'custom' ? 45 : 55;
    camera.updateProjectionMatrix();
    camSnap = true;
  }
  if (window.__camOv) {
    const o = window.__camOv,
      h = horse.root.position;
    camera.position.set(h.x + o[0], h.y + o[1], h.z + o[2]);
    look.set(h.x + o[3], h.y + o[4], h.z + o[5]);
    camera.fov = o[6] || 30;
    camera.updateProjectionMatrix();
  }
  if (chase && !window.__camOv && camMode >= 3) {
    camera.lookAt(look);
    camera.rotateZ(-(st.roll || 0) * 0.8);
  } else if (chase && !window.__camOv) {
    look.y += CAMF.off * 0.45;
    camera.lookAt(look);
    look.y -= CAMF.off * 0.45;
    camera.rotateZ(-(st.roll || 0) * 0.3);
    if (!CAMF.still) camera.rotateX((horse.camPitch || 0) * 0.22 * [1, 0.8, 1.4][camMode]);
  } else camera.lookAt(look);
  sun.position.copy(hp).addScaledVector(SUN_DIR, 90);
  sun.target.position.copy(hp);
  sun.target.updateMatrixWorld();
  // HUD
  if (mode === 'run' || mode === 'count' || mode === 'pause') {
    $('#time').textContent = fmt(st.time);
    const tgt = FENCES[st.next] || START,
      dx = tgt.c.x - st.x,
      dz = tgt.c.z - st.z,
      ang = Math.atan2(dx, dz) - st.yaw;
    $('#arrow').style.transform = 'rotate(' + -ang + 'rad)';
    $('#dist').textContent = Math.round(Math.hypot(dx, dz)) + ' m';
    const h = st.next + '|' + st.pen + '|' + st.jf + '|' + st.gear + '|' + (st.blown ? 1 : 0);
    if (h !== lastHud) {
      lastHud = h;
      $('#fence').textContent =
        st.next < NF
          ? 'Fence ' + FENCES[st.next].label + ' (' + (st.next + 1) + ' of ' + NF + ') · ' + fenceName(FENCES[st.next])
          : 'To the finish!';
      $('#pen').textContent =
        (EV() ? 'Faults ' + st.jf + ' · optimum ' + fmtS(OT()) : 'Penalties ' + st.pen + ' s') +
        (st.elim ? ' · eliminated' : '');
      [...$('#gears').children].forEach((e, i) => {
        e.classList.toggle('on', i === st.gear);
        // (steadying for a technical fence: the top gear reads 'Steady')
        if (i === 4) {
          e.dataset.n = e.dataset.n || e.textContent;
          e.textContent = st.steady != null && st.gear === 4 ? 'Steady' : e.dataset.n;
        }
        e.style.textDecoration = st.blown && i === 4 ? 'line-through' : '';
      });
    }
    $('#stam').style.width = st.stam + '%';
    $('#stam').style.background = st.blown ? '#ff7a7a' : '';
    $('#spd').textContent = Math.round(st.speed * 3.6) + ' km/h' + (st.inWater ? ' · water' : '');
    // jump timing bar: shows where to take off for a clean jump at current speed
    {
      const again = comboAhead(),
        F = again ? FENCES[again.fi] : FENCES[st.next],
        jb = $('#jbar');
      let on = false;
      const f =
        again ||
        (F &&
          F.opts.reduce(
            (b, o) =>
              Math.abs((st.x - o.c.x) * o.n.x + (st.z - o.c.z) * o.n.z) <
              Math.abs((st.x - b.c.x) * b.n.x + (st.z - b.c.z) * b.n.z)
                ? o
                : b,
            F.opts[0],
          ));
      if (f && f.need > 0 && !st.air && st.rear <= 0 && st.speed > 1) {
        const sd = (st.x - f.c.x) * f.t.x + (st.z - f.c.z) * f.t.z,
          lat = Math.abs((st.x - f.c.x) * f.n.x + (st.z - f.c.z) * f.n.z);
        if (sd < -1 && sd > -16 && lat < f.W / 2 + 1) {
          on = true;
          // (the same window the jump is judged by: front to back of the fence, rising ground, the refusal zone)
          const Wn = jumpWindow(f, st.speed),
            R = 16,
            X = d => (1 - d / R) * 100;
          $('#jcur').style.left = X(-sd) + '%';
          const z = $('#jzone');
          if (!Wn) {
            z.className = 'bad';
            jb.querySelector('span').textContent = noZoneHint(f);
            jb.querySelector('span').className = 'warn';
          } else {
            const [d1, d2] = Wn;
            z.className = '';
            z.style.left = X(Math.min(R, d2)) + '%';
            z.style.width = Math.max(2, X(d1) - X(Math.min(R, d2))) + '%';
            const inZ = -sd <= d2 && -sd >= d1,
              hint = approachHint(f),
              sp = jb.querySelector('span');
            sp.textContent = again
              ? (inZ ? 'JUMP!' : 'Jump zone') + ' · ' + F.label + ' again'
              : hint || (inZ ? 'JUMP!' : 'Jump zone');
            sp.className = hint ? 'warn' : '';
          }
        }
      }
      jb.classList.toggle('show', on);
    }
    drawMap();
  }
  if (toastT > 0) {
    toastT -= dt;
    if (toastT <= 0) $('#toast').classList.remove('show');
  }
  if (splitT > 0) {
    splitT -= dt;
    if (splitT <= 0) $('#split').classList.remove('show');
  }
  if (mode !== 'count') $('#count').textContent = '';
  grassTick(camera);
  treeTick(camera);
  renderer.render(scene, camera);
}
// No green zone at this speed: say what would help. Faster (up to the horse's top speed) lengthens the arc but takes
// off further out, lower down an uphill approach; slower takes off closer. Some fences are too big for some horses
// whatever the pace. (Worked out a few times a second, not every frame: it tries every pace the horse has.)
let nzH = { f: null, t: -9, v: 0, msg: '' };
function noZoneHint(f) {
  if (nzH.f === f && st.time - nzH.t < 0.3 && Math.abs(st.speed - nzH.v) < 0.5) return nzH.msg;
  const top = gearV(4);
  let up = false,
    down = false;
  for (let v = 4; v <= top + 0.01; v += 0.5) {
    if (Math.abs(v - st.speed) < 0.25 || !jumpWindow(f, v)) continue;
    if (v > st.speed) up = true;
    else down = true;
  }
  const msg = up
    ? 'Too slow to clear — speed up!'
    : down
      ? 'Too fast to clear — steady!'
      : "Too big for this horse — it'll knock it";
  nzH = { f, t: st.time, v: st.speed, msg };
  return msg;
}
// build stamp: written by CI when a tested build is promoted (version.json), or embedded in the single-file copies
const BUILD_EMBED = null;
function showBuild(v) {
  $('#build').textContent =
    v && v.build
      ? 'Build ' + v.build + ' · ' + v.sha + (v.date ? ' · ' + v.date : '') + (v.where ? ' · ' + v.where : '')
      : 'Preview build';
}
if (BUILD_EMBED) showBuild(BUILD_EMBED);
else
  fetch('version.json', { cache: 'no-store' })
    .then(r => (r.ok ? r.json() : null))
    .then(showBuild)
    .catch(() => showBuild(null));
setMode('menu');
requestAnimationFrame(frame);
window.__game = {
  freeze: on => (FREEZE = !!on),
  jumpWindow,
  paceMax,
  EVLOG,
  SOLID,
  RP,
  PH,
  rpStart,
  rpStop,
  rpSeek,
  photoStart,
  photoEnd,
  photoSnap,
  SAMP,
  groundAt,
  jumpH,
  jumpPlan,
  approachDoubt,
  approachAngle,
  HGEO_count: () => HGEO.attributes.position.count,
  get horseRig() {
    return horse;
  },
  rebuildHorse,
  NET,
  encGhost,
  decGhost,
  validRun,
  get ghostSrc() {
    return ghostSrc;
  },
  raceFriend,
  get START() {
    return START;
  },
  genCourse,
  changeCourse,
  get COURSE() {
    return COURSE;
  },
  get NF() {
    return NF;
  },
  poopNow: () => {
    st.nextPoop = 0;
  },
  audioTest: () => {
    audio();
    hoof('dirt', 1, true);
    hoof('grass', 1, false);
    hoof('water', 1, true);
    breath(1, true);
    breath(1, false);
    snort();
    bird();
    for (const t of ['thud', 'knock', 'takeoff', 'splash', 'win', 'go', 'beep', 'bad', 'snort']) snd(t);
    audioTick(0.016, 10, true, true);
    return AC.state + ' ' + AC.sampleRate;
  },
  HGEO,
  orbit: v => {
    orbitA = v;
  },
  ride,
  FENCES,
  horse,
  st,
  setMode,
  startRide,
  jump,
  gearUp,
  gearDn,
  comboAhead,
  keys,
  get mode() {
    return mode;
  },
  cfg: () => cfg,
  upd: () => upd(),
  setCfg: o => {
    Object.assign(cfg, o);
    paintHorse(horse, cfg);
  },
};
