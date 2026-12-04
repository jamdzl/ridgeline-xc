// Ridgeline Cross-Country — Horse motion: gaits, legs (planted hooves, IK), back, neck and head, jumps and refusals, and
// the physics of the tail and mane.
// Scripts load in order (1-…8) and share one scope; see README.
// gait table
const GT = [
  { v: 0, f: 0, duty: 0.62, A: 0, K: 0, off: [0.25, 0.75, 0, 0.5], bob: 0 },
  { v: 1.8, f: 0.95, duty: 0.62, A: 0.3, K: 0.7, off: [0.25, 0.75, 0, 0.5], bob: 0.012 },
  { v: 4.5, f: 1.45, duty: 0.5, A: 0.42, K: 1, off: [0, 0.5, 0.5, 0], bob: 0.02 },
  // canter and gallop stride rates: ~2.3 strides/s for a galloping Thoroughbred (Witte et al. 2006; Parsons et al.)
  { v: 8.5, f: 1.95, duty: 0.45, A: 0.58, K: 1.2, off: [0.66, 0.33, 0, 0.33], bob: 0.025 },
  { v: 15, f: 2.6, duty: 0.4, A: 0.74, K: 1.35, off: [0.6, 0.5, 0, 0.1], bob: 0.022 },
];
const GT0 = Object.assign({}, GT[0], { gal: 0 });
// tölt: four-beat lateral (LH, LF, RH, RF evenly spaced), high front action, almost no bounce.
// flying pace: two-beat lateral pairs with a moment of suspension (legs 0 LF, 1 RF, 2 LH, 3 RH).
const GT_ICE = [
  GT[0],
  GT[1],
  { v: 5.2, f: 2.05, duty: 0.52, A: 0.4, K: 1.45, off: [0.25, 0.75, 0, 0.5], bob: 0.006 },
  GT[3],
  { v: 14.6, f: 2.25, duty: 0.38, A: 0.7, K: 1.15, off: [0, 0.5, 0.05, 0.55], bob: 0.03 },
];
function gp(v, GT_ = GT) {
  const GT = GT_;
  if (v <= 0) return GT0;
  for (let i = 1; i < GT.length; i++)
    if (v <= GT[i].v || i === GT.length - 1) {
      const a = GT[i - 1],
        b = GT[i],
        t = clamp((v - a.v) / (b.v - a.v), 0, 1);
      return {
        f: lerp(a.f, b.f, t),
        duty: lerp(a.duty, b.duty, t),
        A: lerp(a.A, b.A, t),
        K: lerp(a.K, b.K, t),
        bob: lerp(a.bob, b.bob, t),
        off: a.off.map((o, k) => lerp(o, b.off[k], t)),
        gal: sstep(8, 15, v),
        v,
      };
    }
}
// the tail: the first segments are the dock (bone and muscle, sprung as above). The hair below hangs from it as a
// chain of points in the world, pulled by gravity and by air drag, so it streams out behind at speed, trails
// through turns, flips over fences and blows in the wind; each point also keeps some of the bend above it.
const MANE_CL = 12,
  _mq = new THREE.Quaternion(),
  _mx = new THREE.Vector3(1, 0, 0),
  _mz = new THREE.Vector3(0, 0, 1),
  _mp = new THREE.Vector3();
// the mane: every lock is its own little pendulum of hair. It hangs where gravity and the moving air put it (lying on
// the neck at rest, streaming back at speed, blown over by a crosswind), and lags behind the neck's real movement as
// hair does: flying up as the neck drops into each stride, swinging out on a turn, trailing as the horse speeds up,
// floating weightless over a fence. Long locks swing slower than short ones, so it never moves as one sheet.
const _mv = new THREE.Vector3(),
  _ma = new THREE.Vector3(),
  _mb = new THREE.Vector4(),
  _mpq = new THREE.Quaternion(),
  _mi = new THREE.Matrix4(),
  SK = [];
function maneLife(rig, dt, s, T) {
  const M = rig.maneS;
  if (!M || !M.length) return;
  const idt = 1 / Math.max(dt, 1e-3);
  // the neck's acceleration, in the horse's own frame (x across, y up, z forward). Taken from a smoothed velocity and
  // smoothed again: a raw frame-to-frame second difference turns every uneven frame into a jolt, and the hair jittered
  rig.neck.getWorldPosition(_mp);
  _mi.copy(rig.root.matrixWorld).invert();
  _mv.copy(_mp).applyMatrix4(_mi);
  const ac = rig.mac || (rig.mac = [0, 0, 0]);
  if (rig.mnp && dt > 0) {
    // (velocities are in the world: turning the root frame each frame would add a false sideways jolt)
    const ev = 1 - Math.exp(-dt * 14),
      V0 = rig.mnv2 ? rig.mnv2.slice() : null,
      V = rig.mnv2 || [(_mp.x - rig.mnp[0]) * idt, (_mp.y - rig.mnp[1]) * idt, (_mp.z - rig.mnp[2]) * idt];
    V[0] += ((_mp.x - rig.mnp[0]) * idt - V[0]) * ev;
    V[1] += ((_mp.y - rig.mnp[1]) * idt - V[1]) * ev;
    V[2] += ((_mp.z - rig.mnp[2]) * idt - V[2]) * ev;
    const [vx, vy, vz] = V;
    if (V0) {
      const ry = rig.root.rotation.y,
        wx = clamp((vx - V0[0]) * idt, -25, 25),
        wy = clamp((vy - V0[1]) * idt, -25, 25),
        wz = clamp((vz - V0[2]) * idt, -25, 25),
        e = 1 - Math.exp(-dt * 3.5);
      ac[0] += (wx * Math.cos(ry) - wz * Math.sin(ry) - ac[0]) * e;
      ac[1] += (wy - ac[1]) * e;
      ac[2] += (wx * Math.sin(ry) + wz * Math.cos(ry) - ac[2]) * e;
    }
    rig.mnv2 = V;
  }
  rig.mnp = [_mp.x, _mp.y, _mp.z];
  // the skin's bone transforms this frame (only the bones the mane's skin uses)
  const sk = rig.mesh && rig.mesh.skeleton;
  if (sk) {
    rig.root.updateMatrixWorld(true);
    const fr = (rig.mfr = (rig.mfr || 0) + 1);
    for (const m of M)
      if (m.userData.sw)
        for (const [bi] of m.userData.sw)
          if (!SK[bi] || SK[bi].f !== fr) {
            const e = SK[bi] || (SK[bi] = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), f: -1 });
            // (the bones were bound with the body at the origin, so this carries a point of the body at rest to where
            // the skin has taken it in the world)
            e.m.multiplyMatrices(sk.bones[bi].matrixWorld, sk.boneInverses[bi]);
            e.q.setFromRotationMatrix(e.m);
            e.f = fr;
          }
  }
  const air = sstep(1, 10, s.speed),
    W = windAt(T),
    wg = Math.hypot(W[0], W[2]),
    ry = rig.root.rotation.y,
    cw = W[0] * Math.cos(ry) - W[2] * Math.sin(ry), // crosswind, across the horse
    // weightless over a fence: gravity lets go and the hair floats; on landing it settles back in one soft fall
    fly = (rig.mair = lerp(rig.mair || 0, s.air ? 1 : 0, 1 - Math.exp(-dt * (s.air ? 5 : 3)))),
    gk = 1 - 0.85 * fly,
    steps = Math.max(1, Math.ceil(dt / 0.008)),
    h = Math.min(dt, 0.05) / steps;
  for (const m of M) {
    const u = m.userData,
      st =
        u.st ||
        (u.st = { l: 0, vl: 0, b: 0, vb: 0, sx: Math.sign(new THREE.Vector3(0, -1, 0).applyQuaternion(u.q0).x) || 1 }),
      r = u.r,
      f = u.c / (MANE_CL - 1), // 0 at the withers .. 1 at the poll
      // a lock's natural swing: a pendulum, slower the longer it is (~0.9-1.2 Hz), well damped by the air
      len = Math.max(0.05, m.scale.y),
      w0 = Math.sqrt(9.8 / len) * (0.9 + 0.2 * r),
      k = w0 * w0,
      c = 2 * w0 * 0.65,
      // where it hangs: lying on the neck when still (never curled into it: a long mane's tips went under the skin); lifted only a little by the air (gravity
      // holds it down) and streamed back along the crest by it; turbulence in the wind stirs each lock on its own
      tl =
        0.04 * gk +
        air * 0.05 +
        wg * 0.03 +
        0.3 * fly * (0.6 + 0.4 * f) +
        // (only the faintest stir up and down: a slow rise and fall here read as the mane breathing)
        (0.004 + 0.008 * wg) * Math.sin(T * (2.3 + 1.7 * r) + r * 40 + f * 3),
      // streaming back, with the air rippling along it from the poll towards the withers, as a mane at speed does
      tb =
        air * 1.35 +
        wg * 0.06 +
        cw * 0.08 +
        (0.3 * air + 0.08 * wg) * Math.sin(T * (3.4 + 1.6 * air) + f * 4 + r * 0.8) * (0.6 + 0.4 * f),
      // inertia: the neck accelerating one way flings the hair the other (relative to the neck), in proportion to
      // how heavy it feels (lighter in the air)
      // (gently: riding over bumpy ground the neck jolts hard and often, and hair that answered every jolt rocked
      // through ~40° with each stride; it should answer the larger, slower movements)
      // (and the stride's energy goes into the hair sweeping back and forth along the neck, as a mane at speed does,
      // not into it rising and falling, which looked like the mane breathing)
      fl = (-ac[1] * 0.0025 * gk - st.sx * ac[0] * 0.006) * (0.6 + 0.4 * r),
      fb = ac[2] * 0.006 - ac[1] * 0.006 * (0.7 + 0.3 * r);
    for (let i = 0; i < steps; i++) {
      st.vl += (k * (tl - st.l) - c * st.vl + k * fl) * h;
      st.l += st.vl * h;
      st.vb += (k * (tb - st.b) - c * st.vb + k * fb) * h;
      st.b += st.vb * h;
    }
    // (at a limit the lock stops there, rather than being clamped while still moving into it, which made it chatter)
    if (st.l < -0.12) (st.l = -0.12), (st.vl = Math.max(0, st.vl));
    else if (st.l > 0.8) (st.l = 0.8), (st.vl = Math.min(0, st.vl));
    if (st.b < -0.6) (st.b = -0.6), (st.vb = Math.max(0, st.vb));
    else if (st.b > 1.5) (st.b = 1.5), (st.vb = Math.min(0, st.vb));
    // (and it reaches its full stretch only grudgingly: the further out, the harder it pulls back)
    const sl = st.l > 0 ? 0.45 * Math.tanh(st.l / 0.45) : st.l,
      sb = 1.1 * Math.tanh(st.b / 1.1);
    // the hair stays rooted on the crest: the lock bends (more and more towards its tip) rather than swinging from
    // its root, and the short, heavy locks up by the poll lift least
    const pf = 1 - 0.85 * sstep(0.6, 1, f),
      lift = sl < 0 ? sl : sl * pf,
      flow = -sb * u.wf * sstep(0.35, 0.85, u.al == null ? 1 : u.al) * (1 - 0.6 * sstep(0.75, 1, f));
    if (u.sw && sk) {
      // rooted on the skin: where the skin under the root has moved to, and how it has turned (the same blend of bones)
      _mv.set(0, 0, 0);
      _mb.set(0, 0, 0, 0);
      for (const [bi, w] of u.sw) {
        _mv.addScaledVector(_ma.copy(u.pr).applyMatrix4(SK[bi].m), w);
        const q = SK[bi].q,
          // (q and -q are the same turn: keep them all on one side before averaging, or they cancel)
          sg = _mb.x * q.x + _mb.y * q.y + _mb.z * q.z + _mb.w * q.w < 0 ? -w : w;
        _mb.x += q.x * sg;
        _mb.y += q.y * sg;
        _mb.z += q.z * sg;
        _mb.w += q.w * sg;
      }
      m.parent.worldToLocal(m.position.copy(_mv));
      m.parent.getWorldQuaternion(_mpq).invert();
      m.quaternion
        .set(_mb.x, _mb.y, _mb.z, _mb.w)
        .normalize()
        .premultiply(_mpq)
        .multiply(u.q0)
        .multiply(_mq.setFromAxisAngle(_mx, -lift * 0.12))
        .multiply(_mq.setFromAxisAngle(_mz, flow * 0.15));
    } else
      m.quaternion
        .copy(u.q0)
        .multiply(_mq.setFromAxisAngle(_mx, -lift * 0.12))
        .multiply(_mq.setFromAxisAngle(_mz, flow * 0.15));
    if (u.bend) u.bend.set(-lift, flow * 0.9);
  }
  if (HAIRDBG && typeof horse !== 'undefined' && rig === horse) hairDbg(rig, dt, s);
}
// hair debug (H while riding): each mane lock tinted by how far it's bent (blue straight .. red fully bent), and a
// readout of what the hair is doing on this machine: how much it lifts and streams, how fast it swings, how jumpy any
// single lock is from frame to frame, and how evenly frames arrive. A screenshot of it says what the hair is really
// doing, rather than guessing from how it looks.
let HAIRDBG = false;
function toggleHairDbg() {
  HAIRDBG = !HAIRDBG;
  const el = document.getElementById('hairDbg');
  if (el) el.style.display = HAIRDBG ? 'block' : 'none';
  const rig = typeof horse !== 'undefined' ? horse : null;
  if (!HAIRDBG && rig && rig.maneS)
    for (const m of rig.maneS) if (m.userData.c0) (m.material.color = m.userData.c0), delete m.userData.c0;
}
const HD = { dt: [], lift: [], t: 0, jump: 0, jn: 0 };
function hairDbg(rig, dt, s) {
  let el = document.getElementById('hairDbg');
  if (!el) {
    el = document.createElement('pre');
    el.id = 'hairDbg';
    el.style.cssText =
      'position:fixed;left:8px;top:8px;z-index:50;margin:0;padding:8px 10px;background:rgba(0,0,0,.72);color:#dfe;font:12px/1.35 ui-monospace,monospace;border-radius:8px;pointer-events:none';
    document.body.appendChild(el);
  }
  const M = rig.maneS;
  let sl = 0,
    sb = 0,
    mx = 0;
  for (const m of M) {
    const u = m.userData,
      b = u.bend;
    if (!b) continue;
    const L = -b.x,
      F = Math.abs(b.y);
    sl += L;
    sb += F;
    mx = Math.max(mx, L);
    // frame-to-frame jumps of a single lock (a lock that leaps between frames is what reads as flicker)
    if (u.pb) {
      const j = Math.hypot(b.x - u.pb.x, b.y - u.pb.y);
      if (j > 0.15) HD.jump++;
      HD.jn++;
    }
    u.pb = (u.pb || new THREE.Vector2()).copy(b);
    // tint: blue (straight) .. green .. red (fully bent)
    if (!u.c0) u.c0 = m.material.color;
    const k = clamp(Math.hypot(b.x, b.y) / 1.2, 0, 1);
    if (m.material.color === u.c0) m.material.color = new THREE.Color();
    m.material.color.setHSL(0.62 * (1 - k), 0.9, 0.5);
  }
  sl /= M.length;
  sb /= M.length;
  HD.dt.push(dt);
  HD.lift.push(sl);
  if (HD.dt.length > 180) HD.dt.shift(), HD.lift.shift();
  HD.t += dt;
  if (HD.t < 0.25) return;
  HD.t = 0;
  const n = HD.dt.length,
    mdt = HD.dt.reduce((a, b) => a + b, 0) / n,
    sdt = Math.sqrt(HD.dt.reduce((a, b) => a + (b - mdt) ** 2, 0) / n),
    ml = HD.lift.reduce((a, b) => a + b, 0) / n;
  let cross = 0;
  for (let i = 1; i < n; i++) if (HD.lift[i - 1] - ml < 0 !== HD.lift[i] - ml < 0) cross++;
  const span = mdt * n,
    pp = Math.max(...HD.lift) - Math.min(...HD.lift),
    deg = r => (r * 57.3).toFixed(0) + '°';
  el.textContent = [
    'HAIR DEBUG (H to close)',
    `camera ${typeof camMode !== 'undefined' ? ['chase', 'high', 'close', 'ears', 'rider'][camMode] : '?'}   speed ${s.speed.toFixed(1)} m/s${s.air ? '  airborne' : ''}`,
    `frames ${(1 / mdt).toFixed(0)} fps, ${(mdt * 1000).toFixed(1)} ± ${(sdt * 1000).toFixed(1)} ms`,
    `mane lift  mean ${deg(sl)}  max ${deg(mx)}   swing ${deg(pp)} at ${(cross / 2 / span).toFixed(1)}/s`,
    `mane stream back  mean ${deg(sb)}`,
    `locks jumping >9° in one frame: ${((100 * HD.jump) / Math.max(1, HD.jn)).toFixed(2)}%`,
    `neck accel  up ${rig.mac ? rig.mac[1].toFixed(1) : '-'}  side ${rig.mac ? rig.mac[0].toFixed(1) : '-'}  fwd ${rig.mac ? rig.mac[2].toFixed(1) : '-'} m/s²`,
  ].join('\n');
  HD.jump = HD.jn = 0;
}
const DOCK = 4,
  NTS = 14,
  _tq = new THREE.Quaternion(),
  _tq2 = new THREE.Quaternion(),
  _tv = new THREE.Vector3(),
  _tw = new THREE.Vector3(),
  _tDN = new THREE.Vector3(0, -1, 0);
function windAt(T) {
  const w =
      typeof COND !== 'undefined'
        ? { clear: 1.6, overcast: 2.6, rain: 3.4, snow: 2.2, mist: 0.5 }[COND.wx] || 1.5
        : 1.5,
    g = w * (0.55 + 0.3 * Math.sin(T * 0.31) + 0.2 * Math.sin(T * 0.83 + 1.3) + 0.12 * Math.sin(T * 2.1));
  return [g * 0.9, 0, g * 0.42];
}
function tailHair(rig, dt, T) {
  const G_ = rig.tail,
    n = G_.length,
    seg = -G_[n - 1].position.y;
  if (n - DOCK < 3) return;
  G_[DOCK].updateWorldMatrix(true, false);
  const pin = _tv.set(0, -seg, 0).applyMatrix4(G_[DOCK].matrixWorld);
  const m = n - 1 - DOCK; // points: 0 = pinned root of the hair, m = tip
  let C = rig.tc;
  if (!C || Math.hypot(C.p[0] - pin.x, C.p[1] - pin.y, C.p[2] - pin.z) > 0.4 + 30 * dt) {
    C = rig.tc = { p: [], v: [] };
    for (let j = 0; j <= m; j++) {
      C.p.push(pin.x, pin.y - j * seg, pin.z);
      C.v.push(0, 0, 0);
    }
  }
  const P = C.p,
    V = C.v,
    W = windAt(T),
    steps = Math.min(10, Math.max(1, Math.ceil(dt / 0.005))),
    h = Math.min(dt, 0.06) / steps;
  // how fast the dock itself is moving through the air: drives the flutter (never the hair's own jiggle, which would feed itself)
  const P0 = C.pin ? C.pin.slice() : [pin.x, pin.y, pin.z],
    idt = 1 / Math.max(dt, 1e-3),
    PV = C.pin ? [(pin.x - C.pin[0]) * idt, (pin.y - C.pin[1]) * idt, (pin.z - C.pin[2]) * idt] : [0, 0, 0],
    pv = Math.hypot(PV[0], PV[2]);
  C.pin = [pin.x, pin.y, pin.z];
  C.sp = lerp(C.sp || 0, Math.min(pv, 20), 1 - Math.exp(-dt * 4));
  const fl = sstep(1, 12, C.sp);
  G_[DOCK].getWorldQuaternion(_tq);
  const dd = _tw.copy(_tDN).applyQuaternion(_tq); // direction the dock points
  // the hair's natural shape: carrying on from the dock, curving to hang the way gravity and the oncoming air
  // together pull it (straight down at a halt, streaming back at speed). Each point is drawn toward that shape (a
  // fixed target, so the spring can't pump energy in), stiffest near the dock.
  const R = C.r || (C.r = new Float32Array(3 * (m + 1)));
  R[0] = pin.x;
  R[1] = pin.y;
  R[2] = pin.z;
  // (from the horse's smoothed travel through the air, not the dock's every sway: a rest shape that swung with each
  // step of the hips set the hair circling)
  const VS = C.vs || (C.vs = [PV[0], 0, PV[2]]),
    ev = 1 - Math.exp(-dt * 1.5);
  VS[0] += (PV[0] - VS[0]) * ev;
  VS[2] += (PV[2] - VS[2]) * ev;
  let hx = -VS[0],
    hy = -9.8,
    hz = -VS[2];
  {
    const l = Math.hypot(hx, hy, hz);
    hx /= l;
    hy /= l;
    hz /= l;
  }
  for (let j = 1; j <= m; j++) {
    const w = sstep(0, 1.15, j / m) * 0.9 + 0.05;
    let ux = dd.x * (1 - w) + hx * w,
      uy = dd.y * (1 - w) + hy * w,
      uz = dd.z * (1 - w) + hz * w;
    const L = Math.hypot(ux, uy, uz) || 1;
    R[j * 3] = R[j * 3 - 3] + (ux / L) * seg;
    R[j * 3 + 1] = R[j * 3 - 2] + (uy / L) * seg;
    R[j * 3 + 2] = R[j * 3 - 1] + (uz / L) * seg;
  }
  for (let s = 0; s < steps; s++) {
    const e = (s + 1) / steps;
    P[0] = P0[0] + (pin.x - P0[0]) * e;
    P[1] = P0[1] + (pin.y - P0[1]) * e;
    P[2] = P0[2] + (pin.z - P0[2]) * e; // the dock moves smoothly through the sub-stepsV[0]=PV[0];V[1]=PV[1];V[2]=PV[2];
    const O = P.slice();
    for (let j = 1; j <= m; j++) {
      const f = j / m,
        kd = lerp(0.55, 1.0, f),
        i = j * 3,
        ks = lerp(2.5, 260, Math.pow(1 - f, 3)),
        // the top of the hair grows from the dock and is carried by it: gravity takes hold further down, so the hair
        // leaves the dock in one line instead of folding down at the joint
        gv = 9.8 * sstep(0, 0.5, f),
        pa = i - 3;
      const tx = W[0] + Math.sin(T * 6.3 + j * 1.7) * 0.7 * fl,
        ty = Math.sin(T * 4.7 + j * 2.3) * 0.4 * fl,
        tz = W[2] + Math.sin(T * 5.6 + j * 1.1) * 0.7 * fl;
      V[i] += (kd * (tx - V[i]) + ks * (R[i] - P[i]) - 9 * (V[i] - V[pa])) * h;
      V[i + 1] +=
        (-gv +
          kd * (ty - V[i + 1]) +
          ks * (R[i + 1] - P[i + 1]) -
          9 * (V[i + 1] - V[pa + 1]) -
          4 * (V[i + 1] - PV[1])) *
        h;
      V[i + 2] += (kd * (tz - V[i + 2]) + ks * (R[i + 2] - P[i + 2]) - 9 * (V[i + 2] - V[pa + 2])) * h;
      P[i] += V[i] * h;
      P[i + 1] += V[i + 1] * h;
      P[i + 2] += V[i + 2] * h;
    }
    for (let j = 1; j < m; j++) {
      const i = j * 3;
      for (let c = 0; c < 3; c++) P[i + c] += ((P[i - 3 + c] + P[i + 3 + c]) * 0.5 - P[i + c]) * 0.07;
    } // even out the bend: one smooth sweep, no zigzag
    for (let j = 0; j < m; j++) {
      const a = j * 3,
        b = a + 3; // hold each segment's length
      let dx = P[b] - P[a],
        dy = P[b + 1] - P[a + 1],
        dz = P[b + 2] - P[a + 2];
      const L = Math.hypot(dx, dy, dz) || 1;
      P[b] = P[a] + (dx / L) * seg;
      P[b + 1] = P[a + 1] + (dy / L) * seg;
      P[b + 2] = P[a + 2] + (dz / L) * seg;
    }
    for (let j = 1; j <= m; j++) {
      const i = j * 3;
      for (let c = 0; c < 3; c++) V[i + c] = (P[i + c] - O[i + c]) / h;
      const sp = Math.hypot(V[i], V[i + 1], V[i + 2]);
      if (sp > 30) {
        V[i] *= 30 / sp;
        V[i + 1] *= 30 / sp;
        V[i + 2] *= 30 / sp;
      }
    }
  }
  // turn the chain back into rotations, each in its parent's frame
  for (let j = 0; j < m; j++) {
    const g = G_[DOCK + 1 + j],
      a = j * 3;
    _tv
      .set(P[a + 3] - P[a], P[a + 4] - P[a + 1], P[a + 5] - P[a + 2])
      .normalize()
      .applyQuaternion(_tq2.copy(_tq).invert());
    g.quaternion.setFromUnitVectors(_tDN, _tv);
    _tq.multiply(g.quaternion);
    // moving air spreads the hair sideways into a fan, widest toward the end
    const fan = 1 + (0.3 * fl + 0.12 * sstep(1, 6, C.sp)) * sstep(0, 1, (j + 1) / m);
    for (const c of g.children) {
      if (c.userData.cyl) {
        c.scale.x = fan;
      } else if (c.userData.bx != null) {
        c.position.x = c.userData.bx * fan;
        c.rotation.z = c.userData.bz + Math.sign(c.userData.bx) * (fan - 1) * 0.5;
      }
    }
  }
}
// jump poses through the flight: [u, hip, knee, fetlock]
const JF = [
    [0, -0.75, 1.45, 0.65],
    [0.18, -1.15, 2.2, 0.95],
    [0.55, -1.15, 2.25, 0.95],
    [0.8, -0.75, 0.9, 0.35],
    [1, -0.42, 0.12, -0.05],
  ],
  JH = [
    [0, 0.72, 0.6, 0.5],
    [0.3, 0.62, 0.5, 0.5],
    [0.52, 0.2, -0.4, 0.6],
    [0.72, 0.05, -1.1, 0.65],
    [1, 0.28, -0.95, 0.6],
  ],
  JL = [0.28, -0.95, 0.6],
  JU = [-0.38, -0.3, 0.15],
  LANDT = 0.26; // hind legs at front touchdown, and swung under for their own landing;
// The hind leg's pose is worked out as if it had one bone from hip to hock (the gait paths, jump poses and solver are
// all built that way); this re-poses it on its real bones. The fetlock stays exactly where it was, but the stifle and
// hock now flex together as the reciprocal apparatus makes them: the hock lifts up and back, the cannon stays parallel
// to the thigh, and the thigh itself swings from the hip, so the whole quarter works with each step.
function hindFlex(L) {
  const hx = L.hip.rotation.x,
    kx = L.knee.rotation.x,
    fx = L.fet.rotation.x,
    ck = Math.cos(kx),
    sk = Math.sin(kx),
    y0 = L.v2[0] * ck - L.v2[1] * sk + L.v1[0],
    z0 = L.v2[0] * sk + L.v2[1] * ck + L.v1[1],
    py = y0 * Math.cos(hx) - z0 * Math.sin(hx),
    pz = y0 * Math.sin(hx) + z0 * Math.cos(hx),
    D = Math.hypot(py, pz),
    T = L.cpl,
    n = T.d.length;
  // the flex whose leg length matches (lengths fall as flex rises)
  let j = 0;
  while (j < n - 2 && T.d[j + 1] > D) j++;
  const t = clamp((T.d[j] - D) / (T.d[j] - T.d[j + 1] || 1), 0, 1),
    c = lerp(T.c[j], T.c[j + 1], t),
    phi = lerp(T.phi[j], T.phi[j + 1], t),
    th = Math.atan2(pz, py) - phi;
  L.hip.rotation.x = th;
  L.stifle.rotation.x = c;
  L.knee.rotation.x = -c * RECIP;
  L.fet.rotation.x = hx + kx + fx - th - c + c * RECIP;
}
// The foreleg's pose is likewise worked out with one bone from the elbow area to the knee; this re-poses it on the
// real limb, with the knee and everything below exactly where they were. The shoulder blade swings on the chest wall
// with the leg (about a point near its top, a share of the leg's swing, within a real blade's range), and the upper
// arm and forearm reach from the point of shoulder to the knee, bending at the elbow (whose point is behind): so as
// the knee comes up and forward towards the chest, the elbow folds and the forearm lifts towards level, as a horse's
// does in a big stride or over a fence.
const SCAP_K = 0.4; // the shoulder blade's share of the leg's swing
// How far a planted hoof travels under the horse (touch-down to lift-off), at most, in body heights: galloping horses
// sweep ~1.2-1.35 m per stance (Witte et al. 2006: 131 ms at 9 m/s, 77 ms at 17 m/s), landing well out in front
const STANCE_REACH = 1.25,
  STANCE_REACH_H = 0.8, // hind legs: they reach less far than a foreleg (no free-swinging shoulder blade)
  // a foreleg reaches with the whole limb, its shoulder and elbow opening and the blade swinging: the one-bone solver
  // lets its upper leg stretch by up to this much (body heights) to show that, and foreFlex finds the real pose
  FORE_STRETCH = 0.16,
  FORE_FOLD = 0.1;
// the shoulder blade's angle: its usual share of the swing, unless the knee is further away than the upper arm and
// forearm can reach from there; then the blade swings just far enough to put the point of shoulder within reach (as a
// galloping horse's does at full stretch), within the blade's real range
function foreBlade(A, ky, kz, sc0, Lr) {
  const ay = A.S[0] - A.P[0],
    az = A.S[1] - A.P[1],
    la = Math.hypot(ay, az),
    uy = ky - A.P[0],
    uz = kz - A.P[1],
    du = Math.hypot(uy, uz),
    a0 = Math.atan2(az, ay),
    sy = A.P[0] + ay * Math.cos(sc0) - az * Math.sin(sc0),
    sz = A.P[1] + ay * Math.sin(sc0) + az * Math.cos(sc0);
  if (Math.hypot(ky - sy, kz - sz) <= Lr) return sc0;
  const g = Math.acos(clamp((la * la + du * du - Lr * Lr) / (2 * la * du), -1, 1)),
    au = Math.atan2(uz, uy),
    w = a => Math.atan2(Math.sin(a), Math.cos(a)),
    c1 = w(au + g - a0),
    c2 = w(au - g - a0);
  return clamp(Math.abs(c1 - sc0) < Math.abs(c2 - sc0) ? c1 : c2, -0.42, 0.22);
}
// The foreleg's pose is worked out as if it had one bone from just above the elbow to the knee; this re-poses it on
// its real bones. The fetlock stays exactly where it was and the knee keeps the bend it was given (straight, through
// the stance and as the leg reaches out to land): the upper arm and forearm swing beneath the shoulder blade to put it
// there, the blade rotating with about 30% of the arm's swing (a horse's shoulder joint opens ~30-35° through a
// stride, its blade swings ~25°), so the knee never kinks backwards and the arm stays tucked against the chest.
function foreFlex(L) {
  const A = L.fa,
    ang = (y, z) => Math.atan2(z, y),
    wrap = a => Math.atan2(Math.sin(a), Math.cos(a)),
    rot = (y, z, a) => [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)],
    th = L.hip.rotation.x,
    kn = L.knee.rotation.x,
    // the fetlock where the one-bone pose put it
    st = L.l1s || 1,
    [ry, rz] = rot((A.K[0] - A.J0[0]) * st, (A.K[1] - A.J0[1]) * st, th),
    [cy, cz] = rot(L.v2[0], L.v2[1], th + kn),
    ty = A.J0[0] + ry + cy,
    tz = A.J0[1] + rz + cz,
    sc0 = clamp(SCAP_K * wrap(th), -0.3, 0.2),
    hy = A.E[0] - A.S[0], // upper arm at rest
    hz = A.E[1] - A.S[1],
    // elbow to fetlock: the forearm, then the cannon at the knee's bend
    [ky2, kz2] = rot(L.v2[0], L.v2[1], kn),
    fy = A.K[0] - A.E[0] + ky2,
    fz = A.K[1] - A.E[1] + kz2,
    lh = Math.hypot(hy, hz),
    lf = Math.hypot(fy, fz),
    side = Math.sign(wrap(ang(hy, hz) - ang(fy + hy, fz + hz)) || 1);
  let sc = foreBlade(A, ty, tz, sc0, lh + lf - 0.006),
    ha = 0,
    dr = 0,
    d = 0,
    shy = 0,
    shz = 0;
  for (let n = 0; n < 4; n++) {
    const [sy, sz] = rot(A.S[0] - A.P[0], A.S[1] - A.P[1], sc);
    shy = A.P[0] + sy; // point of shoulder, carried by the blade
    shz = A.P[1] + sz;
    dr = Math.hypot(ty - shy, tz - shz);
    d = clamp(dr, Math.abs(lh - lf) + 0.005, lh + lf - 0.005);
    ha =
      ang(ty - shy, tz - shz) +
      side * Math.acos(clamp((lh * lh + d * d - lf * lf) / (2 * lh * d), -1, 1)) -
      ang(hy, hz);
    if (n < 3) sc = clamp(lerp(sc, sc0 + 0.3 * wrap(ha), 0.8), -0.42, 0.22);
  }
  // (the shoulder joint opens only so far: the upper arm reaches at most ~40° forward of the blade, so it stays
  // tucked into the chest; reaching out in the swing, the hoof falls a little short of the planned path instead)
  ha = Math.max(ha, sc - (L.swing ? 0.7 : 0.8));
  const [ey, ez] = rot(hy, hz, ha),
    fr = ang(ty - shy - ey, tz - shz - ez) - ang(fy, fz);
  L.kerr = dr - d; // how far the fetlock falls short of where the pose wanted it (0 when it reaches)
  L.scap.rotation.x = sc;
  L.hum.rotation.x = wrap(ha - sc);
  L.hip.rotation.x = wrap(fr - ha);
  L.knee.rotation.x = kn;
  // (the cannon now hangs at a slightly different angle: turn the pastern back to where it was meant to be)
  L.fet.rotation.x += wrap(th - fr);
}
// how far a horse leans into a turn: the angle that balances the turn (tan = speed x turn rate / g), up to about 29°
const LEAN_MAX = 0.5;
function leanFor(v, om) {
  return -clamp(Math.atan2(v * (om || 0), 9.8), -LEAN_MAX, LEAN_MAX);
}
function animHorse(rig, dt, s, onStep) {
  // s:{speed,air,vy,v0,time,rear,stumble,idle,steer}
  const g = gp(s.speed, rig.B && rig.B.gt === 'iceland' ? GT_ICE : GT),
    Bs = (rig.B && rig.B.st) || {},
    KN = Bs.knee || 1;
  const fr = g.f * (Bs.stride || 1);
  rig.phase += fr * dt;
  // each leg keeps its own place in the stride (rig.lp), always running forwards and drawn towards where the gait
  // puts it over a stride or so. (Read straight off the blended gait, a change of gait could run a leg's stride
  // backwards: slowing from trot to walk the near hind moonwalked, dragging its hoof and stamping a trail of prints.)
  if (!rig.lp) rig.lp = g.off.map(o => frac(rig.phase + o));
  for (let i = 0; i < 4; i++) {
    const d = frac(rig.phase + g.off[i] - rig.lp[i] + 0.5) - 0.5;
    rig.lp[i] = frac(rig.lp[i] + fr * dt * (1 + clamp(d * 3, -0.6, 0.9)));
  }
  const T = s.time;
  const air = (rig.airB = lerp(rig.airB || 0, s.air ? 1 : 0, 1 - Math.exp(-dt * 14))),
    k = clamp(s.vy / (s.v0 || 7), -1, 1),
    kk = (k + 1) / 2;
  if (s.rear > 0 && !(rig.prear > 0)) rig.rk = s.rk || (s.speed > 6.5 ? 'stop' : 'rear');
  rig.prear = s.rear;
  const rt = s.rear > 0 ? 1.6 - s.rear : 0,
    rr =
      s.rear > 0 && rig.rk === 'rear' ? sstep(0.25, 0.5, rt) * sstep(1.6, 1.3, rt) * (1 - sstep(1, 2.5, s.speed)) : 0,
    sk =
      s.rear > 0 && rig.rk !== 'rear'
        ? sstep(0, 0.12, rt) * sstep(1.35, 0.9, rt)
        : s.rear > 0
          ? sstep(0, 0.1, rt) * sstep(0.35, 0.2, rt)
          : 0,
    mv = sstep(0.5, 3, s.speed); // sk: braced skid
  const ph = rig.phase * TAU;
  if (rig.wasAir && !s.air) {
    rig.landT = 0;
    rig.landK = clamp((s.v0 || 5) / 6, 0.6, 1.2);
    rig.phase = frac(0.04 - g.off[0]);
    rig.lp = g.off.map(o => frac(rig.phase + o)); // (landing: every leg starts afresh)
  }
  rig.wasAir = !!s.air;
  rig.landT = rig.landT == null ? 9 : rig.landT + dt;
  const lp = clamp(rig.landT / (LANDT * (rig.landK || 1)), 0, 1);
  const cg = sstep(5, 11, s.speed) * (rig.B && rig.B.gt === 'iceland' && s.speed < 8 ? 0.25 : 1);
  rig.cg = cg; // canter and gallop: the rocking gaits (the tölt stays level)
  // the body rides on its legs: how much weight each hoof is taking right now (rising through its stance and easing
  // off as it lifts; the forehand carries about 58% of a horse's weight). The body sinks as the hooves load, is
  // thrown up as they push off and floats in the moment when none is down; it tips onto the forehand as the front
  // hooves land and rises as the hind ones drive; at the walk it sways over whichever side is holding it up.
  const sup = (() => {
    const fs0 = g.f * (Bs.stride || 1),
      du0 = L =>
        fs0 > 0 && s.speed > 0
          ? Math.min(g.duty, ((L.front ? STANCE_REACH : STANCE_REACH_H) * (rig.S || 1) * fs0) / s.speed)
          : g.duty;
    let F = 0,
      Hn = 0,
      side = 0;
    rig.legs.forEach((L, i) => {
      const p = rig.lp[i],
        d0 = du0(L),
        w = p < d0 ? Math.sin((Math.PI * p) / d0) * (L.front ? 0.58 : 0.42) : 0;
      if (L.front) F += w;
      else Hn += w;
      side += w * Math.sign(L.J[0][0]);
    });
    return { F, H: Hn, t: F + Hn, side };
  })();
  {
    const e = 1 - Math.exp(-dt * 1.2);
    rig.lm = rig.lm == null ? sup.t : lerp(rig.lm, sup.t, e);
    rig.pm = rig.pm == null ? sup.F - sup.H : lerp(rig.pm, sup.F - sup.H, e);
  }
  const moving = mv * (1 - air) * (s.speed > 0.3 ? 1 : 0),
    bT = -1.3 * g.bob * (Bs.bob || 1) * ((sup.t - rig.lm) / Math.max(rig.lm, 0.3)) * moving,
    pT = 0.09 * (0.3 + 0.7 * cg) * (sup.F - sup.H - rig.pm) * moving,
    wT = 0.025 * (rig.S || 1) * (1 - cg) * sstep(0.3, 1.2, s.speed) * (sup.side / Math.max(sup.t, 0.25)) * moving,
    eS = 1 - Math.exp(-dt * 18);
  rig.bs = lerp(rig.bs || 0, bT, eS);
  rig.ps = lerp(rig.ps || 0, pT, eS);
  rig.sw = lerp(rig.sw || 0, wT, 1 - Math.exp(-dt * 8));
  let pitch = rig.ps - air * k * 0.28 + (s.slope || 0) + 0.12 * (1 - sstep(0.2, 1, lp)) * (lp < 1 ? 1 : 0),
    bob = rig.bs + 0.6 * g.bob * (Bs.bob || 1);
  if (rr > 0) {
    pitch -= rr * 0.5;
    bob += rr * 0.3;
  }
  if (sk > 0) {
    pitch -= sk * 0.07;
    bob -= sk * 0.07;
  } // skidding stop: sits back on the haunches, forehand up
  if (s.stumble > 0) pitch += Math.sin(s.stumble * 12) * 0.06 * s.stumble;
  // when a planted leg can't quite reach (hoof out in front or behind), the body settles down onto it, as a real horse's does
  {
    // (deeper when leaning into a turn: the outside legs, leaning with the body, need the body lower to reach)
    const nd = s.air
      ? 0
      : Math.min(
          (0.09 +
            (0.02 + 0.06 * sstep(0.04, 0.15, Math.abs(s.roll || 0))) * cg +
            0.3 * Math.abs(Math.sin(s.roll || 0))) *
            (rig.S || 1),
          rig.need || 0,
        );
    // sink smoothly (over ~50 ms) rather than snapping down in a frame, and rise back more slowly still
    const d0 = rig.drop || 0;
    rig.drop = Math.max(nd, d0 * Math.exp(-dt * 5));
    // (but never lower than a planted foreleg can fold to carry it: one pressed to its limit holds the body up,
    // taking the bottom off the stride's bounce rather than buckling at the knee)
    // (a hoof about to land asks the body down to meet it; a planted foreleg already folded to its limit wins)
    if ((rig.over || 0) > (rig.up || 0) * 0.5) rig.drop *= Math.exp(-dt * 25);
    rig.up = s.air ? 0 : Math.max(rig.over || 0, (rig.up || 0) * Math.exp(-dt * 8));
  }
  rig.need = 0;
  rig.over = 0;
  rig.body.rotation.x = pitch;
  // the settling (down to meet a hoof, up off a folded leg) is eased through a well-damped spring, so the body moves
  // smoothly rather than in jolts that would shake the camera and set the tail swinging (the legs take up the lag)
  {
    // (leaning into a turn, the inside legs fold under the body: they don't hold it up off the outside ones)
    const T2 = (rig.up || 0) * (1 - sstep(0.04, 0.15, Math.abs(s.roll || 0))) - rig.drop,
      w = 20,
      // (in small fixed steps: one big step on a long frame overshot, and grew each frame until the horse flew apart)
      ns = Math.max(1, Math.ceil(Math.min(dt, 0.1) / 0.008)),
      h = Math.min(dt, 0.1) / ns;
    rig.cv = rig.cv || 0;
    rig.cy = rig.cy || 0;
    for (let i = 0; i < ns; i++) {
      rig.cv += (w * w * (T2 - rig.cy) - 2 * w * rig.cv) * h;
      rig.cy += rig.cv * h;
    }
    if (s.air || s.speed < 0.3) (rig.cy = T2), (rig.cv = 0);
  }
  rig.body.position.y = rig.by + bob - (s.speed > 0 ? 0.02 : 0) + rig.cy;
  rig.body.position.x = rig.sw;
  rig.camBob = s.air ? 0 : bob;
  rig.camPitch = s.air ? 0 : rig.ps * 0.7;
  // standing a while: rest a hind hoof on its toe and let that hip drop
  const still = s.idle && s.speed < 0.05 && !s.air && rr <= 0;
  rig.idleT = still ? (rig.idleT || 0) + dt : 0;
  if (!still) rig.restLeg = null;
  else if (rig.restLeg == null) rig.restLeg = Math.random() < 0.5 ? 2 : 3;
  const rw = still ? sstep(3, 4.2, rig.idleT) : 0,
    rl = rig.restLeg;
  rig.body.rotation.z = (rl === 2 ? -1 : 1) * 0.025 * rw;
  // legs: each hoof follows a footfall path and a two-bone solver bends the leg to reach it. In stance the hoof
  // moves back exactly as fast as the horse moves forward, so it stays planted, and it sits on the ground under it.
  // the back: rounds as the hind legs come under and push (gathered), lengthens as they trail behind (extended);
  // over a fence it rounds over the top
  {
    const p2 = rig.lp[2],
      A = 0.006 * mv + 0.07 * cg + 0.02 * g.gal,
      fg = -A * Math.cos(TAU * (p2 - 0.3 * g.duty)),
      fa = -0.06 * (1 - Math.abs(k));
    rig.flex = lerp(rig.flex || 0, lerp(fg, fa, air) * (1 - rr), 1 - Math.exp(-dt * 14));
    rig.loin.rotation.x = rig.flex;
    // the hips roll a little with each hind step (most at the walk); the hind legs counter it to stay upright
    const pr =
      (0.035 * sstep(0.3, 1.2, s.speed) * (1 - 0.5 * sstep(2.5, 5, s.speed)) * (1 - cg) + 0.015 * cg) *
      (1 - air) *
      Math.sin(TAU * (p2 - 0.25));
    rig.loin.rotation.z = pr;
    // and swivel: as a hind leg swings forward, its side of the pelvis comes forward with it (most at the walk), so
    // the stride starts up in the hip rather than at the stifle
    rig.loin.rotation.y =
      0.06 *
      sstep(0.3, 1.2, s.speed) *
      (1 - 0.55 * sstep(2.5, 5, s.speed)) *
      (1 - 0.6 * cg) *
      (1 - air) *
      -Math.cos(TAU * (p2 - (1 + g.duty) / 2)); // fully forward mid-swing (negative turns the +x side forward)
  }
  const flex = rig.flex,
    cl = Math.cos(flex),
    sl = Math.sin(flex);
  // a planted hoof must stay put: the ground it covers in stance (speed x stance time) can't exceed what the leg
  // can reach, so as speed rises each hoof spends a smaller part of the stride on the ground (more time in the air)
  const fs = g.f * (Bs.stride || 1),
    SS = rig.S || 1,
    // (forelegs and hind legs each sweep as far as they can reach: see STANCE_REACH)
    duF = fs > 0 && s.speed > 0 ? Math.min(g.duty, (STANCE_REACH * SS * fs) / s.speed) : g.duty,
    duH = fs > 0 && s.speed > 0 ? Math.min(g.duty, (STANCE_REACH_H * SS * fs) / s.speed) : g.duty,
    cp = Math.cos(pitch),
    sp = Math.sin(pitch),
    byy = rig.body.position.y,
    bzz = rig.body.position.z,
    lf = sstep(0.3, 4, s.speed),
    om = s.omega || 0,
    roll = s.roll || 0,
    sR = Math.sin(roll),
    cR = Math.cos(roll),
    // how much of a turn this is for the legs to show: tight turns at slow paces most (a gallop turn is mostly lean)
    ta = clamp(Math.abs(om) / 1.1, 0, 1) * (1 - 0.6 * cg) * sstep(0.2, 1, s.speed);
  rig.lat = rig.lat || [0, 0, 0, 0];
  rig.legs.forEach((L, i) => {
    const p = rig.lp[i],
      du = L.front ? duF : duH,
      Ls = fs > 0 ? (s.speed * du) / fs : 0,
      st = p < du,
      q = st ? p / du : (p - du) / (1 - du);
    const strike = L.lastP > p;
    if (onStep && s.speed > 0.3 && !s.air && strike) onStep(i, g);
    // and as it leaves the ground (push-off): onStep(i, g, true)
    if (onStep && s.speed > 0.3 && !s.air && L.wasSt && !st) onStep(i, g, true);
    L.wasSt = st;
    L.lastP = p;
    // each front hoof landing nods the head: a push spread over ~80 ms (not an instant jolt), so the nod is smooth
    if (strike && L.front && s.speed > 3 && !s.air) rig.nf = (rig.nf || 0) + (0.4 + 0.6 * cg + 0.2 * g.gal) * 12;
    if (strike && !L.front && s.speed > 6 && !s.air) rig.tkick = (rig.tkick || 0) + 0.07 + 0.12 * g.gal; // front hooves landing nod the head
    // in a turn each hoof travels its own arc: the outside legs cover more ground than the inside ones, so their
    // strides are longer (and a planted hoof still moves back exactly as fast as its own patch of ground)
    const xi = L.J[0][0] + rig.lat[i],
      Li = s.speed > 0.3 ? Ls * clamp(1 - (om * xi) / s.speed, 0.55, 1.45) : Ls,
      side = Math.sign(xi),
      inside = om * side > 0;
    // at the canter and gallop a foreleg lands well out in front and leaves the ground not far behind the vertical:
    // its planted path sits forward of the shoulder (fb), rather than centred under it
    const fb = L.front ? 0.22 * Li * cg : 0;
    let fz,
      lift = 0,
      a3;
    if (st) {
      fz = L.hz + fb + Li * (0.5 - q);
      const load = Math.sin(Math.PI * q);
      // (and as the stride ends the heel lifts and the hoof breaks over its toe: the pastern tips up to follow the
      // cannon, rather than the fetlock bending back over a hoof still flat on the ground)
      a3 = L.p3 - load * 0.38 * sstep(3, 15, s.speed) + (L.front ? 0.55 : 0) * sstep(0.6, 1, q) * lf;
    } // fetlock sinks under load
    else {
      // the swing leaves the ground still moving back with the stride, reaches forward, and draws back again to meet
      // the ground at ground speed (a Hermite curve whose end slopes match the planted hoof's speed), lifted
      // clear the whole way: no skimming or dragging into the next step
      const m = -Math.min(Li * ((1 - du) / Math.max(du, 0.05)) * 0.5, 2.2 * Li),
        q2 = q * q,
        q3 = q2 * q,
        reach = Math.sin(Math.PI * q) ** 2 * (L.front ? 0.12 : 0.1) * Li;
      fz =
        L.hz +
        fb +
        (2 * q3 - 3 * q2 + 1) * (-Li / 2) +
        (q3 - 2 * q2 + q) * m +
        (-2 * q3 + 3 * q2) * (Li / 2) +
        (q3 - q2) * m +
        reach;
      // the hoof is snatched up soon after it leaves the ground (lift peaks early in the swing), then lowered to land
      lift = Math.sin(Math.PI * Math.pow(q, 0.7)) ** 0.9 * (L.front ? 0.17 * KN : 0.16) * SS * lf * (1 + 0.5 * g.gal);
      a3 = L.p3 + Math.sin(Math.PI * q) ** 0.8 * (L.front ? 1.35 : 1.05) * lf;
    } // hoof flips up in the swing
    if (i === rl && rw > 0) {
      fz += 0.07 * SS * rw;
      lift += 0.035 * SS * rw;
      a3 += 0.85 * rw;
    }
    if (sk > 0) {
      fz = lerp(fz, L.hz + (L.front ? 0.34 : 0.3) * SS, sk);
      lift *= 1 - sk;
      a3 = lerp(a3, L.p3 + (L.front ? -0.15 : 0.1), sk);
    }
    // sideways: where under the body this hoof goes (see legLateral), and the ground beneath it. The body leans into a
    // turn, so the ground is tilted in the body's frame: the inside hooves meet it higher, the outside ones lower
    const blE = Math.max(air, rr, !L.front && lp < 1 ? 1 - sstep(0.7, 1, lp) : 0);
    {
      const Tst = fs > 0 ? du / fs : 0.5,
        // the body turns about its hindquarters (s.pivot behind the root): a planted hoof sweeps sideways by its
        // distance from that pivot, so the hind hooves barely shift and the forelegs step round
        half = -(L.hz + (s.pivot || 0)) * om * Tst * 0.5,
        lim = 0.24 * SS,
        // a planted hoof stays put while the body swings round above it: in the body's frame it drifts sideways
        // through the stance (front and hind legs opposite ways), then the swing steps it back under
        drift =
          clamp(st ? half * (2 * q - 1) : lerp(half, -half, q * q * (3 - 2 * q)), -lim, lim) *
          sstep(0.05, 0.3, Math.abs(om) + s.speed * 0.1),
        // leaning into the turn: the legs lean with the body, the inside ones a little less (tucked in under it,
        // taking the weight), so the hooves stay close together under the horse. vert is how far in the body's frame a hoof must move to be straight under
        // its hip in the world
        vert = -L.J[0][1] * sR,
        brace = inside ? 0.25 * vert : 0,
        // stepping round a tight turn, the outside legs reach across in front of the inside ones
        cross = !st && !inside ? Math.sign(om) * Math.sin(Math.PI * q) * 0.07 * SS * ta : 0;
      rig.lat[i] = lerp(rig.lat[i], (drift + brace + cross) * (1 - blE), 1 - Math.exp(-dt * 25));
    }
    // the sole sits along the (sideways-tilted) leg below the fetlock, so a leg angled in under a leaning body puts
    // its hoof a little further in, where the tilted ground is higher: find the ground under the sole itself
    const abP = L.abP || 0,
      Lp = Lj => {
        const a3 = Lj,
          pv = L.l3 * Math.cos(a3),
          hx = L.J[0][0] + rig.lat[i] + pv * Math.sin(abP),
          fy = (s.gnd ? (s.gnd(hx, fz) - hx * sR) / cR : 0) + lift;
        // fetlock target in the root frame, then into the hip's frame (through the body's bob and pitch)
        const Ty = fy + pv * Math.cos(abP),
          Tz = fz + L.l3 * Math.sin(a3),
          qy = Ty - byy,
          qz = Tz - bzz;
        let ly = qy * cp + qz * sp,
          lz = -qy * sp + qz * cp;
        if (!L.front) {
          const dy = ly - rig.loin.position.y,
            dz = lz - rig.loin.position.z;
          ly = dy * cl + dz * sl;
          lz = -dy * sl + dz * cl;
          // and undo the pelvis's swivel, so a planted hind hoof stays put while the hips swing round above it
          const yw = rig.loin.rotation.y;
          lz = (L.J[0][0] + rig.lat[i] - rig.body.position.x) * Math.sin(yw) + lz * Math.cos(yw);
        }
        ly -= L.o0[0];
        lz -= L.o0[1];

        // the leg swings out sideways from the hip to reach its hoof's place: solve the bend in the leg's own (tilted)
        // plane, where the hoof is that much further away
        // (forelegs swing out from the shoulder blade's pivot, abH above the solver's pivot)
        // (and the body may have swayed sideways over its supporting legs: the hoof stays where it is on the ground)
        const lx = rig.lat[i] - rig.body.position.x,
          dep = Math.max(0.3, -ly) + L.abH,
          ab = Math.atan2(lx, dep);
        return [-(Math.hypot(lx, dep) - L.abH), lz, ab];
      };
    let [ly, lz, ab] = Lp(a3);
    L.abP = ab;
    // a standing horse locks its forelegs: small shortfalls are taken up by the hoof settling, not by bending the knee
    if (L.front && s.speed < 0.5 && !s.air) {
      const D0 = Math.hypot(ly, lz),
        df = (L.l1 + L.l2) * 0.998 - D0;
      // take up the shortfall smoothly (all of it up to 1.5 cm, easing off to none by 4 cm): no threshold to flicker across
      const take = df > 0 ? Math.min(df, 0.015) * (1 - sstep(0.015, 0.04, df)) : 0;
      if (take > 0) {
        ly *= (D0 + take) / D0;
        lz *= (D0 + take) / D0;
      }
    }
    // only while moving: a standing horse just locks its legs (and its body stays still)
    // (and as a hoof comes down at the end of its swing, the body starts to settle for it in advance, so the drop
    // ramps in rather than snapping down the moment the hoof lands)
    // (judged from where the hoof will land, not where it is now: late in the swing a foreleg is still reaching out
    // past its landing spot, and settling the body for that held it low through the whole stride)
    const wN = st ? 1 : sstep(0.55, 1, q);
    if (wN > 0 && !s.air && s.speed > 0.6) {
      let dl;
      if (st) dl = Math.hypot(ly, lz);
      else {
        const f0 = fz,
          l0 = lift;
        fz = L.hz + fb + Li / 2;
        lift = 0;
        const r = Lp(L.p3);
        fz = f0;
        lift = l0;
        dl = Math.hypot(r[0], r[1]);
      }
      const sh = dl - (L.l1 + L.l2 + (L.front ? FORE_STRETCH * SS : 0)) * 0.995;
      if (sh > 0) rig.need = Math.max(rig.need || 0, (rig.drop || 0) + sh * 1.05 * wN);
    }
    if (L.front && st && !s.air && s.speed > 0.6)
      rig.over = Math.max(
        rig.over || 0,
        (rig.up || 0) + ((L.l1 + L.l2 - FORE_FOLD * (1 + 0.3 * cg) * SS) * 0.999 - Math.hypot(ly, lz)) * 1.1,
      );
    const sg = L.front ? 1 : -1,
      Dh = Math.hypot(ly, lz),
      // (and a planted foreleg is a locked column: its knee doesn't buckle under the weight; where the body comes down
      // closer than the straight leg, the shoulder and elbow fold a little to take it, as a horse's do)
      l1 =
        L.l1 +
        (L.front
          ? clamp(Dh - (L.l1 + L.l2) * 0.999, st && !s.air ? -FORE_FOLD * (1 + 0.3 * cg) * SS : 0, FORE_STRETCH * SS)
          : 0),
      l2 = L.l2,
      D = clamp(Dh, Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.999),
      tau = Math.atan2(-lz, -ly);
    L.l1s = l1 / L.l1; // (foreFlex: how far the upper leg was stretched)
    const al = Math.acos(clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1)),
      be = Math.PI - Math.acos(clamp((l1 * l1 + l2 * l2 - D * D) / (2 * l1 * l2), -1, 1));
    const t1 = tau - sg * al,
      bk = sg * be,
      th = t1 - L.p1,
      kn = bk + L.p1 - L.p2,
      fe = a3 - pitch - (L.front ? 0 : flex) - L.p3 - t1 - bk + L.p2;
    // over a fence, by how far through the flight we are (u: 0 take-off .. 1 landing): the forelegs snap up and fold
    // tight, then unfold and reach for the ground, the leading leg first; the hind legs leave pushing out behind,
    // fold up under the quarters over the top, then swing under to land
    const u = clamp((1 - k) / 2 + (i === 0 || i === 2 ? -0.03 : 0.03), 0, 1),
      KF = L.front ? JF : JH;
    let jth = 0,
      jkn = 0,
      jfe = 0;
    for (let a = 0; a < KF.length - 1; a++) {
      const A = KF[a],
        B = KF[a + 1];
      if (u <= B[0] || a === KF.length - 2) {
        const t = sstep(0, 1, clamp((u - A[0]) / (B[0] - A[0]), 0, 1));
        jth = lerp(A[1], B[1], t);
        jkn = lerp(A[2], B[2], t);
        jfe = lerp(A[3], B[3], t);
        break;
      }
    }
    if (L.front && u > 0.6) {
      const e = sstep(0.6, 1, u);
      if (i === 0) {
        jth -= 0.12 * e;
        jkn -= 0.1 * e;
      } else {
        jth += 0.18 * e;
        jkn += 0.45 * e;
        jfe += 0.2 * e;
      }
    } // leading foreleg reaches for the ground, the other still unfolding
    if (rr > 0) {
      if (L.front) {
        jth = -1;
        jkn = 1.9;
        jfe = 0.7;
      } else {
        jth = -0.35;
        jkn = -0.45;
        jfe = 0.1;
      }
    }
    let bl = Math.max(air, rr);
    // landing: the forelegs take the weight first; the hind legs, still folded up behind, swing under and land a beat later
    if (!L.front && lp < 1) {
      const e = sstep(0, 0.85, lp);
      jth = lerp(JL[0], JU[0], e);
      jkn = lerp(JL[1], JU[1], e);
      jfe = lerp(JL[2], JU[2], e);
      bl = Math.max(bl, 1 - sstep(0.7, 1, lp));
    }
    L.hip.rotation.x = lerp(th, jth, bl);
    L.knee.rotation.x = lerp(kn, jkn, bl);
    // a swinging foreleg's fetlock folds as a joint, to about 60-70° (more at a gallop), most of it early in the
    // swing with the knee, then opens out again so the hoof comes down flat: shaped on the joint itself, since the
    // cannon swings through ~80° beneath it
    let fs2 = fe;
    if (L.front && !st) {
      const w = Math.sqrt(Math.sin(Math.PI * q)),
        tj = (1.05 + 0.25 * g.gal) * KN * lf * Math.sin(Math.PI * Math.pow(q, 0.75));
      fs2 = fe + w * (tj - fe);
    }
    L.fet.rotation.x = lerp(fs2, jfe, bl);
    L.swing = !st && bl < 0.5;
    if (L.stifle) hindFlex(L);
    else foreFlex(L);
    L.ab.rotation.z = (i >= 2 ? -rig.loin.rotation.z : 0) + ab;
  });
  // head and neck as a damped pendulum, kicked by the front hooves; stretched forward over a fence
  rig.na = rig.na || 0;
  rig.nv = rig.nv || 0;
  {
    const h = Math.min(dt, 0.05);
    rig.nv += (-70 * rig.na - 8 * rig.nv + (rig.nf || 0)) * h;
    rig.nf = (rig.nf || 0) * Math.exp(-h * 12);
    rig.na = clamp(rig.na + rig.nv * h, -0.25, 0.25);
  }
  const nk =
    0.1 * g.gal +
    rig.na * 0.9 +
    Math.sin(ph + 1) * (0.05 * cg + 0.03 * mv) +
    air * (k * 0.12 + (1 - Math.abs(k)) * 0.16) +
    (s.idle ? Math.sin(T * 0.6) * 0.05 + 0.04 : 0) -
    rr * 0.3 -
    sk * 0.32;
  // the neck bends as an S, not a hinge: the base carries most of each nod and the middle and upper neck follow a
  // moment later (a wave running up to the poll). Over a fence the base drops and the poll opens as the neck reaches
  // forward; at the gallop the poll opens a little too. Turning and looking round curve all three together.
  const N = rig.necks || [rig.neck],
    // turning on the spot (or near it), a horse leads with its head: neck and head bend well round into the turn
    pv = (1 - sstep(0.5, 3, s.speed)) * clamp((s.omega || 0) * 1.8, -0.65, 0.65),
    yt =
      (s.idle && !pv ? Math.sin(T * 0.23) * 0.12 : (s.steer || 0) * 0.16 * (0.4 + 0.6 * Math.min(1, s.speed / 8))) + pv;
  rig.ny = lerp(rig.ny || 0, yt, 1 - Math.exp(-dt * 6));
  if (N.length === 3) {
    rig.nk1 = lerp(rig.nk1 == null ? nk : rig.nk1, nk, 1 - Math.exp(-dt * 16));
    rig.nk2 = lerp(rig.nk2 == null ? nk : rig.nk2, rig.nk1, 1 - Math.exp(-dt * 12));
    const reach = air * (1 - Math.abs(k)) + 0.4 * g.gal;
    N[0].rotation.x = 0.55 * nk + 0.07 * reach;
    N[1].rotation.x = 0.3 * rig.nk1;
    N[2].rotation.x = 0.15 * rig.nk2 - 0.07 * reach;
    N[0].rotation.y = 0.4 * rig.ny;
    N[1].rotation.y = 0.35 * rig.ny;
    N[2].rotation.y = 0.25 * rig.ny;
  } else {
    rig.neck.rotation.x = nk;
    rig.neck.rotation.y = rig.ny;
  }
  rig.head.rotation.x = -nk * 0.45 + (s.idle ? Math.sin(T * 0.9 + 1) * 0.05 : 0) + 0.05 * g.gal;
  rig.head.rotation.y = 0.35 * rig.ny; // the head carries on the neck's turn
  // tail: a chain of damped springs. Each segment chases its resting carriage (higher with speed, lifted for
  // droppings, swishing at a halt) while turns fling it outward, take-off whips it down then up, and every
  // hind-hoof strike at the canter/gallop bounces it.
  // the dock (skinned to the body) lifts only part of the way; the rest of the carriage is in the hair chain below
  // it, so the skin at the tail root never balloons out into a knob
  const tLift = sstep(0, 13, s.speed) * 0.75 + air * 0.25 + (s.lift || 0) * 0.9;
  rig.tail[0].rotation.x = tLift * 0.35;
  {
    const n = rig.tail.length,
      TP = rig.tp || (rig.tp = rig.tail.map(() => ({ x: 0, z: 0, vx: 0, vz: 0 })));
    const om = s.omega || 0,
      vy = s.air ? s.vy || 0 : 0,
      ay = clamp((vy - (rig.pvy || 0)) / Math.max(dt, 1e-3), -60, 60);
    rig.pvy = vy;
    // walking and trotting, the hips roll with each hind step and the tail swings side to side with them
    const sw = sstep(0.3, 1.2, s.speed) * (0.03 - 0.018 * sstep(2.5, 5, s.speed)) * (1 - cg) * (1 - air);
    const yawAcc = clamp((om - (rig.pom || 0)) / Math.max(dt, 1e-3), -20, 20);
    rig.pom = om;
    const kick = rig.tkick || 0;
    rig.tkick = 0;
    if (kick) for (let i = 1; i < n; i++) TP[i].vx -= kick * (0.5 + i / (n - 1)) * 1.5;
    const steps = Math.max(1, Math.ceil(dt / 0.016)),
      h = dt / steps;
    for (let st = 0; st < steps; st++)
      for (let i = 1; i <= DOCK; i++) {
        const P = TP[i],
          f = i / (n - 1),
          k = lerp(70, 22, f),
          c = 2 * Math.sqrt(k) * 0.32;
        const dk = 2 / (DOCK - 1),
          tx =
            (i === 1
              ? 0.42 + ((rig.B && rig.B.tailHigh) || 0) + (s.lift || 0) * 0.5 + tLift * 0.4
              : (0.025 - (s.lift || 0) * 0.06) * dk) +
            sstep(2, 14, s.speed) * (i === 1 ? 0.25 : 0.11 * dk) +
            air * 0.06 * (i === 1 ? 1 : dk);
        const tz =
          Math.sin(T * (s.idle ? 2 : 3.4) - i * 0.45) *
            (s.idle ? 0.035 + 0.06 * Math.max(0, Math.sin(T * 0.4)) : 0.012) +
          sw * Math.sin(TAU * rig.lp[2] - i * 0.35);
        const fx = -ay * 0.012 * (0.4 + f),
          fz = (-om * s.speed * 0.13 - yawAcc * 0.06) * (0.3 + f);
        P.vx += (k * (tx - P.x) - c * P.vx + fx) * h;
        P.vz += (k * (tz - P.z) - c * P.vz + fz) * h;
        P.x += P.vx * h;
        P.z = clamp(P.z + P.vz * h, -0.5, 0.5);
      }
    for (let i = 1; i <= DOCK; i++) {
      rig.tail[i].rotation.x = TP[i].x;
      rig.tail[i].rotation.z = TP[i].z;
    }
  }
  tailHair(rig, dt, T);
  maneLife(rig, dt, s, T);
  // ears: one tracks the next fence, the other flicks back now and then; pinned flat on a refusal or stumble
  rig.ears.forEach((e, i) => {
    let ex,
      ey = 0;
    if (rr > 0 || sk > 0.3 || s.stumble > 0.2) ex = -1.1;
    else {
      ex = s.idle ? Math.max(0, Math.sin(T * 1.3 + i * 2)) ** 8 * -0.5 : 0.15 * g.gal;
      if (s.look != null && !s.idle) {
        const back = Math.max(0, Math.sin(T * 0.7 + i * 2.3)) ** 12;
        ey = clamp(s.look, -1.2, 1.2) * 0.8 * (1 - back);
        ex -= back * 0.9;
      }
    }
    e.rotation.x = lerp(e.rotation.x, ex, 1 - Math.exp(-dt * 10));
    e.rotation.y = lerp(e.rotation.y, ey, 1 - Math.exp(-dt * 6));
    e.rotation.z = (i ? 1 : -1) * 0.08;
  });
  // blink every few seconds
  if (rig.eyes) {
    rig.blinkT = (rig.blinkT == null ? 2 : rig.blinkT) - dt;
    if (rig.blinkT < -0.14) rig.blinkT = 2 + Math.random() * 5;
    const bk = rig.blinkT < 0 ? 1 - Math.abs(rig.blinkT + 0.07) / 0.07 : 0;
    for (const m of rig.eyes) m.scale.y = m.userData.sy * (1 - 0.85 * bk);
  }
  // flanks rise and fall: slow at rest, deep and quick when tired
  if (rig.breathU) {
    const ti = clamp(s.tired || 0, 0, 1);
    rig.bph = (rig.bph || 0) + dt * TAU * (0.28 + 1.0 * ti);
    rig.breathU.value = Math.sin(rig.bph) * (0.004 + 0.017 * ti) * SS * (1 - 0.8 * g.gal);
  }
}
