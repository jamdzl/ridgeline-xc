// Ridgeline Cross-Country — Particles, hoofprints, road apples, audio.
// Scripts load in order (1-…8) and share one scope; see README.
/* ---------- particles: soft dust puffs, dirt clods, water droplets, spray and ripples ----------
   One Points cloud with per-particle size and alpha, drawn with a soft noisy puff texture.
   kind 0 clod (falls fast), 1 dust (light, drifts, grows, fades), 2 droplet (falls), 3 spray mist. */
const PN = 1400,
  pgeo = new THREE.BufferGeometry(),
  ppos = new Float32Array(PN * 3),
  pcol = new Float32Array(PN * 3),
  psz = new Float32Array(PN),
  pal = new Float32Array(PN),
  pv = [];
pgeo.setAttribute('position', new THREE.BufferAttribute(ppos, 3));
pgeo.setAttribute('color', new THREE.BufferAttribute(pcol, 3));
pgeo.setAttribute('size', new THREE.BufferAttribute(psz, 1));
pgeo.setAttribute('alpha', new THREE.BufferAttribute(pal, 1));
for (let i = 0; i < PN; i++) {
  pv.push({ life: 0, max: 1, k: 0, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, s0: 0.1, s1: 0.1, a: 1, rot: 0 });
  ppos[i * 3 + 1] = -999;
}
const PUFF = (() => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d'),
    im = g.createImageData(64, 64);
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      const dx = (x - 31.5) / 31.5,
        dy = (y - 31.5) / 31.5,
        d = Math.sqrt(dx * dx + dy * dy),
        n = fbm(x * 0.11, y * 0.11, 3.3);
      const a = clamp((1 - d) * 1.6 - 0.15 + (n - 0.5) * 0.9, 0, 1) * sstep(1, 0.55, d);
      const o = (y * 64 + x) * 4;
      im.data[o] = im.data[o + 1] = im.data[o + 2] = 255;
      im.data[o + 3] = a * 255;
    }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  return t;
})();
const PU = { uMap: { value: PUFF }, uScale: { value: 400 }, uLight: { value: 1 } };
const pts = new THREE.Points(
  pgeo,
  new THREE.ShaderMaterial({
    uniforms: PU,
    transparent: true,
    depthWrite: false,
    vertexColors: true,
    vertexShader: `attribute float size;attribute float alpha;varying float vA;varying vec3 vC;uniform float uScale;
    void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(size*uScale/-mv.z,1.5,256.);vA=alpha;vC=color;}`,
    fragmentShader: `uniform sampler2D uMap;uniform float uLight;varying float vA;varying vec3 vC;
    void main(){float a=texture2D(uMap,gl_PointCoord).a*vA;if(a<.01)discard;gl_FragColor=vec4(vC*uLight,a);}`,
  }),
);
pts.frustumCulled = false;
scene.add(pts);
let pi = 0;
const _pc = new THREE.Color();
const pQ = () => (typeof qLevel === 'number' ? [0.35, 0.65, 1, 1.3][qLevel] : 1);
function spawn(k, x, y, z, vx, vy, vz, life, s0, s1, a, col) {
  const p = pv[pi],
    i = pi;
  pi = (pi + 1) % PN;
  Object.assign(p, { k, x, y, z, vx, vy, vz, life, max: life, s0, s1, a });
  _pc.set(col);
  const j = (Math.random() - 0.5) * 0.08;
  pcol[i * 3] = clamp(_pc.r + j, 0, 1);
  pcol[i * 3 + 1] = clamp(_pc.g + j, 0, 1);
  pcol[i * 3 + 2] = clamp(_pc.b + j, 0, 1);
}
const R = () => Math.random() - 0.5;
// a hoof strike: dust (more on the dirt track and the faster you go), and a few clods or turf bits
function kick(x, y, z, v, surf, fx, fz) {
  const q = pQ(),
    dirt = surf === 'dirt',
    f = sstep(2, 14, v);
  const nd = Math.round(
      (typeof COND !== 'undefined' && COND.wx === 'snow' ? 2.6 : dirt ? 3 : 1.2) * f * q * 2.2 +
        Math.random() * f * q * 1.5,
    ),
    sn = typeof COND !== 'undefined' && COND.wx === 'snow',
    dust = sn ? '#f4f7fa' : dirt ? '#a8916f' : '#a39f7c',
    clod = sn ? (dirt ? '#b9b3aa' : '#eef2f5') : dirt ? '#6e5538' : '#5b6a35';
  for (let i = 0; i < nd; i++)
    spawn(
      1,
      x + R() * 0.3,
      y + 0.05,
      z + R() * 0.3,
      -fx * v * 0.12 + R() * 1.2,
      0.4 + Math.random() * 0.9 * f,
      -fz * v * 0.12 + R() * 1.2,
      1.4 + Math.random() * 1.6,
      0.25,
      1.1 + f * 1.4,
      (dirt ? 0.32 : 0.16) * (0.6 + 0.4 * f),
      dust,
    );
  const nc = Math.round((1 + f * 3) * Math.min(q, 1) * (Math.random() < 0.7 ? 1 : 0));
  for (let i = 0; i < nc; i++)
    spawn(
      0,
      x + R() * 0.2,
      y + 0.05,
      z + R() * 0.2,
      -fx * v * 0.25 + R() * 1.6,
      1.2 + Math.random() * 2.4 * f,
      -fz * v * 0.25 + R() * 1.6,
      0.5 + Math.random() * 0.4,
      0.05 + Math.random() * 0.04,
      0.05,
      0.95,
      clod,
    );
}
// water: droplets thrown up and back, a short-lived spray cloud, and a ripple ring on the surface
function splash(x, z, v, big) {
  const q = pQ(),
    y = WATER_Y + 0.03,
    n = Math.round((big ? 50 : 10 + v * 1.4) * q),
    m = Math.round((big ? 14 : 2 + v * 0.25) * q);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU,
      s = (big ? 3 : 0.6 + v * 0.12) * Math.random();
    spawn(
      2,
      x + R() * 0.4,
      y,
      z + R() * 0.4,
      Math.cos(a) * s + R(),
      (big ? 3.5 : 1.4 + v * 0.16) * (0.4 + Math.random()),
      Math.sin(a) * s + R(),
      0.5 + Math.random() * 0.6,
      0.06 + Math.random() * 0.06,
      0.05,
      0.9,
      '#eaf6fb',
    );
  }
  for (let i = 0; i < m; i++)
    spawn(
      3,
      x + R() * 0.6,
      y + 0.15,
      z + R() * 0.6,
      R() * 1.5,
      0.5 + Math.random() * (big ? 2 : 1),
      R() * 1.5,
      0.5 + Math.random() * 0.5,
      0.4,
      big ? 2.4 : 1.3,
      big ? 0.35 : 0.22,
      '#f2f8fa',
    );
  ripple(x, z, big ? 2.4 : 0.9 + v * 0.05);
}
// old call sites: dark colours are dust, light ones water
function emit(x, y, z, n, col, spd, up) {
  if (/e8f4f8/i.test(col)) splash(x, z, spd * 2, n > 10);
  else {
    for (let i = 0; i < Math.max(1, n / 3); i++) kick(x + R() * 0.6, y - 0.05, z + R() * 0.6, 10, 'dirt', 0, 0);
  }
}
function stepParticles(dt) {
  const wx = 0.35,
    wz = 0.15;
  for (let i = 0; i < PN; i++) {
    const p = pv[i];
    if (p.life <= 0) {
      if (psz[i]) {
        psz[i] = 0;
        ppos[i * 3 + 1] = -999;
      }
      continue;
    }
    p.life -= dt;
    const t = 1 - p.life / p.max;
    if (p.k === 1) {
      const d = Math.exp(-dt * 2.2);
      p.vx = p.vx * d + wx * dt * 2;
      p.vz = p.vz * d + wz * dt * 2;
      p.vy = p.vy * d + 0.15 * dt;
    } else if (p.k === 3) {
      const d = Math.exp(-dt * 3);
      p.vx *= d;
      p.vz *= d;
      p.vy = p.vy * d - 1.5 * dt;
    } else {
      p.vy -= (p.k === 2 ? 9.8 : 14) * dt;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    if (p.k === 0 || p.k === 2) {
      const gy = p.k === 2 && inPond(p.x, p.z) ? WATER_Y : groundAt(p.x, p.z);
      if (p.y < gy) {
        p.y = gy;
        p.vx *= 0.3;
        p.vz *= 0.3;
        p.vy = 0;
        if (p.k === 2) p.life = Math.min(p.life, 0.05);
      }
    }
    ppos[i * 3] = p.x;
    ppos[i * 3 + 1] = p.y;
    ppos[i * 3 + 2] = p.z;
    psz[i] = lerp(p.s0, p.s1, p.k === 1 ? 1 - (1 - t) * (1 - t) : t);
    pal[i] =
      p.a *
      (p.k === 1 ? sstep(0, 0.12, t) * (1 - t) * (1 - t) * 1.6 : p.k === 3 ? (1 - t) * (1 - t) : 1 - sstep(0.7, 1, t));
  }
  PU.uScale.value = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
  PU.uLight.value = clamp(0.45 + 0.25 * sun.intensity + 0.15 * HEMI_I(), 0.5, 1.1);
  for (const a of ['position', 'color', 'size', 'alpha']) pgeo.attributes[a].needsUpdate = true;
  stepRipples(dt);
}
const HEMI_I = () => {
  const h = scene.children.find(o => o.isHemisphereLight);
  return h ? h.intensity : 1;
};
/* ripples: expanding rings on the pond */
const RIPS = [];
let ripI = 0;
{
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  g.strokeStyle = '#fff';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(32, 32, 28, 0, TAU);
  g.stroke();
  g.globalAlpha = 0.4;
  g.lineWidth = 2;
  g.beginPath();
  g.arc(32, 32, 21, 0, TAU);
  g.stroke();
  const tex = new THREE.CanvasTexture(cv),
    geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  for (let i = 0; i < 24; i++) {
    const m = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ map: tex, color: '#e9f3f6', transparent: true, opacity: 0, depthWrite: false }),
    );
    m.visible = false;
    m.renderOrder = 2;
    scene.add(m);
    RIPS.push({ m, t: 0, s: 1 });
  }
}
function ripple(x, z, s) {
  if (!inPond(x, z)) return;
  const r = RIPS[ripI];
  ripI = (ripI + 1) % RIPS.length;
  r.m.position.set(x, WATER_Y + 0.02, z);
  r.t = 1;
  r.s = s;
  r.m.visible = true;
}
function stepRipples(dt) {
  for (const r of RIPS) {
    if (r.t <= 0) continue;
    r.t -= dt * 0.9;
    const k = 1 - Math.max(0, r.t);
    r.m.scale.setScalar(0.3 + r.s * k * 2);
    r.m.material.opacity = Math.max(0, r.t) * 0.55;
    if (r.t <= 0) r.m.visible = false;
  }
}

/* ---------- hoofprints ---------- */
const UP = new V3(0, 1, 0),
  _hv = new V3(),
  _hn = new V3(),
  _hq = new THREE.Quaternion();
const PRINTS = [];
let printI = 0;
{
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  g.fillStyle = '#000';
  g.beginPath();
  g.ellipse(32, 34, 22, 26, 0, 0, TAU);
  g.fill();
  g.globalCompositeOperation = 'destination-out';
  g.beginPath();
  g.ellipse(32, 40, 11, 16, 0, 0, TAU);
  g.fill();
  g.fillRect(26, 44, 12, 20);
  const tex = new THREE.CanvasTexture(cv),
    geo = new THREE.PlaneGeometry(0.17, 0.19).rotateX(-Math.PI / 2);
  for (let i = 0; i < 260; i++) {
    const m = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({
        map: tex,
        color: '#2b2016',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    );
    m.visible = false;
    m.renderOrder = 1;
    scene.add(m);
    PRINTS.push(m);
  }
}
function hoofPrint(x, z, yaw, op) {
  const m = PRINTS[printI];
  printI = (printI + 1) % PRINTS.length;
  const y = groundAt(x, z);
  const e = 0.4;
  m.position.set(x, y + 0.012, z);
  _hn.set(H(x - e, z) - H(x + e, z), 2 * e, H(x, z - e) - H(x, z + e)).normalize();
  m.quaternion.setFromUnitVectors(UP, _hn).multiply(_hq.setFromAxisAngle(UP, yaw + Math.PI));
  m.material.opacity = op;
  m.visible = true;
}
/* ---------- road apples ---------- */
const APPLES = [],
  _ap = new V3();
let appleI = 0;
{
  const geo = new THREE.DodecahedronGeometry(0.05, 1),
    mat = new THREE.MeshStandardMaterial({ color: '#5e4b2b', roughness: 0.8 });
  for (let i = 0; i < 64; i++) {
    const m = new THREE.Mesh(geo, mat);
    m.visible = false;
    m.castShadow = true;
    scene.add(m);
    APPLES.push({ m, v: new V3(), live: false });
  }
}
function dropApple(p, vx, vz) {
  const a = APPLES[appleI];
  appleI = (appleI + 1) % APPLES.length;
  a.m.position.copy(p);
  a.v.set(vx + (Math.random() - 0.5) * 0.4, -0.4, vz + (Math.random() - 0.5) * 0.4);
  a.live = true;
  a.m.visible = true;
  a.m.scale.setScalar(0.85 + Math.random() * 0.35);
  a.m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
}
function stepApples(dt) {
  for (const a of APPLES) {
    if (!a.live) continue;
    a.v.y -= 12 * dt;
    a.m.position.addScaledVector(a.v, dt);
    const g = groundAt(a.m.position.x, a.m.position.z) + 0.04 * a.m.scale.x;
    if (a.m.position.y <= g) {
      a.m.position.y = g;
      if (a.v.y < -1.5) snd('plop', Math.min(1, -a.v.y / 5));
      a.v.set(a.v.x * 0.25, -a.v.y * 0.15, a.v.z * 0.25);
      if (Math.abs(a.v.y) < 0.35) {
        a.live = false;
        a.m.scale.y *= 0.8;
      }
    }
  }
}
/* ---------- audio: layered, surface-aware hoofbeats + breath, wind and birds ---------- */
let AC = null,
  muted = false,
  noiseBuf = null,
  MASTER = null,
  VERB = null,
  windG = null,
  wadeG = null,
  wadeF = null,
  windF = null,
  nextBird = 0,
  nextSnort = 0;
function audio() {
  if (AC) return;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    const L = AC.sampleRate * 2;
    noiseBuf = AC.createBuffer(1, L, AC.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < L; i++) d[i] = Math.random() * 2 - 1;
    const comp = AC.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3;
    // and a limiter after it: whatever piles up (hooves, splashes, a whinny, the crowd), the output never clips
    const lim = AC.createDynamicsCompressor();
    lim.threshold.value = -3;
    lim.knee.value = 0;
    lim.ratio.value = 20;
    lim.attack.value = 0.001;
    lim.release.value = 0.12;
    comp.connect(lim);
    lim.connect(AC.destination);
    MASTER = AC.createGain();
    MASTER.gain.value = muted ? 0 : 0.9;
    // (nothing below ~40 Hz: the deepest end of the hoof thumps is felt more than heard, and small speakers can't make
    // it, so it only made them distort)
    const hp = AC.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 40;
    hp.Q.value = 0.7;
    MASTER.connect(hp);
    hp.connect(comp);
    // short outdoor reflection tail
    const ir = AC.createBuffer(2, (AC.sampleRate * 0.7) | 0, AC.sampleRate);
    for (let c = 0; c < 2; c++) {
      const b = ir.getChannelData(c);
      for (let i = 0; i < b.length; i++) b[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / b.length, 3.2) * 0.6;
    }
    VERB = AC.createConvolver();
    VERB.buffer = ir;
    const vg = AC.createGain();
    vg.gain.value = 0.16;
    VERB.connect(vg);
    vg.connect(MASTER);
    decodeSamples();
    // wind bed, rises with speed
    const ws = AC.createBufferSource();
    ws.buffer = noiseBuf;
    ws.loop = true;
    windF = AC.createBiquadFilter();
    windF.type = 'lowpass';
    windF.frequency.value = 300;
    windF.Q.value = 0.4;
    windG = AC.createGain();
    windG.gain.value = 0.015;
    ws.connect(windF);
    windF.connect(windG);
    windG.connect(MASTER);
    ws.start();
    // wading: the water churning round the legs, a low rushing slosh that swells with pace while in the water
    const wd = AC.createBufferSource();
    wd.buffer = noiseBuf;
    wd.loop = true;
    wadeF = AC.createBiquadFilter();
    wadeF.type = 'bandpass';
    wadeF.frequency.value = 520;
    wadeF.Q.value = 0.8;
    const wl = AC.createBiquadFilter();
    wl.type = 'lowpass';
    wl.frequency.value = 1400;
    wadeG = AC.createGain();
    wadeG.gain.value = 0;
    wd.connect(wadeF);
    wadeF.connect(wl);
    wl.connect(wadeG);
    out(wadeG, 0.3);
    wd.start(0, Math.random() * 1.5);
  } catch (e) {
    AC = null;
  }
}
function out(node, wet = 0.5, pan = 0) {
  let n = node;
  if (AC.createStereoPanner && pan) {
    const p = AC.createStereoPanner();
    p.pan.value = clamp(pan, -1, 1);
    n.connect(p);
    n = p;
  }
  n.connect(MASTER);
  if (wet && VERB) {
    const w = AC.createGain();
    w.gain.value = wet;
    n.connect(w);
    w.connect(VERB);
  }
}
function env(g, t, a, peak, dec) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
}
function noiseHit(t, type, f, q, peak, dec, pan = 0, wet = 0.4, a = 0.003) {
  const s = AC.createBufferSource();
  s.buffer = noiseBuf;
  const fl = AC.createBiquadFilter();
  fl.type = type;
  fl.frequency.value = f;
  fl.Q.value = q;
  const g = AC.createGain();
  s.connect(fl);
  fl.connect(g);
  out(g, wet, pan);
  env(g, t, a, peak, dec);
  s.start(t, Math.random() * 1.5);
  s.stop(t + a + dec + 0.05);
  return fl;
}
// a hoof in water: the slap and hollow "bloop" of the hoof going in, droplets pattering back down (each a tiny rising
// bubble note), and the wash of displaced water
function waterStep(t, v, r = 1, pan = 0) {
  noiseHit(t, 'lowpass', 1400 * r, 0.8, 0.32 * v, 0.07, pan, 0.45, 0.002);
  tone(t, 'sine', (280 + 80 * Math.random()) * r, 110 * r, 0.28 * v, 0.09, pan, 0.4, 0.002);
  const n = Math.round(5 + v * 9);
  for (let i = 0; i < n; i++) {
    const u = Math.random(),
      tt = t + 0.04 + u * u * 0.38,
      f = (900 + Math.random() * 2600) * r;
    tone(
      tt,
      'sine',
      f,
      f * (1.5 + Math.random() * 0.6),
      (0.035 + 0.03 * Math.random()) * v * (1 - u * 0.6),
      0.018 + Math.random() * 0.03,
      pan + (Math.random() - 0.5) * 0.4,
      0.45,
      0.001,
    );
  }
  noiseHit(t + 0.02, 'bandpass', 800 * r, 0.7, 0.12 * v, 0.32, pan, 0.55, 0.035);
}
function tone(t, type, f0, f1, peak, dec, pan = 0, wet = 0.3, a = 0.004) {
  const o = AC.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + a + dec);
  const g = AC.createGain();
  o.connect(g);
  out(g, wet, pan);
  env(g, t, a, peak, dec);
  o.start(t);
  o.stop(t + a + dec + 0.05);
}
// one hoof strike: deep body thump + surface layer (packed dirt crunch, soft turf, or water)
function hoof(surface, I, front) {
  if (!AC || muted) return;
  const mw = typeof SH !== 'undefined' ? SH.S ** 3 * (SH.bulk || 1) * (SH.legT || 1) : 1,
    hw = Math.pow(mw, -0.45); // a heavy horse lands deeper and harder
  const t = AC.currentTime + Math.random() * 0.012,
    r = (1 + (Math.random() - 0.5) * 0.16) * hw,
    // (about 40% quieter than they were: four hooves overlapping at a gallop drove the output into clipping)
    v = 0.6 * I * (0.85 + Math.random() * 0.3) * Math.pow(mw, 0.25),
    pan = (Math.random() - 0.5) * 0.2;
  if (surface === 'water') {
    // a horse's hoof in water is heavy: a deep plunge and the hollow rising "gloop" of the air it drags under, then
    // the spray (a recorded splash, pitched well down for a half-tonne animal; synthesised if the recording isn't
    // there) and the slosh of the water closing back round the leg
    tone(t, 'sine', 120 * r, 42 * hw, 0.7 * v, 0.13 / hw, pan, 0.25, 0.008);
    tone(t + 0.02, 'sine', 210 * r, 520 * r, 0.14 * v, 0.07, pan, 0.4, 0.004);
    if (
      !playSample('splash', {
        gain: 0.28 + 0.4 * Math.min(1, v),
        rate: 0.66 * r,
        pan,
        vary: 0.1,
        at: t + 0.015,
        wet: 0.4,
      })
    )
      waterStep(t, v, r, pan);
    noiseHit(t + 0.05, 'lowpass', 650 * r, 0.7, 0.17 * v, 0.3, pan, 0.45, 0.03);
    return;
  }
  tone(t, 'sine', (front ? 96 : 84) * r, (front ? 58 : 52) * hw, 0.95 * v, 0.15 / hw, pan, 0.25, 0.008); // chest-deep thump
  tone(t, 'triangle', 190 * r, 110, 0.18 * v, 0.06, pan, 0.2);
  if (surface === 'dirt') {
    noiseHit(t, 'bandpass', 420 * r, 1.1, 0.55 * v, 0.09, pan);
    noiseHit(t, 'highpass', 2600 * r, 0.5, 0.1 * v, 0.03, pan, 0.2);
  } // packed track: knock + grit
  else {
    noiseHit(t, 'bandpass', 260 * r, 0.9, 0.45 * v, 0.11, pan);
    noiseHit(t + 0.008, 'bandpass', 1300 * r, 0.6, 0.05 * v, 0.07, pan, 0.2);
  } // turf: soft thud + grass swish
}
// breathing at canter/gallop, a breath out every second stride and in on the stride between. A galloping horse's breath out is a deep "whuff" through the nostrils, carrying a low flutter from
// the soft folds inside them vibrating ("high blowing"); the breath in is quieter. Lower and longer for a bigger horse.
function breath(I, exhale) {
  if (!AC || muted) return;
  const t = AC.currentTime,
    lo = typeof SH !== 'undefined' ? Math.pow(SH.S ** 3 * (SH.bulk || 1), -0.3) : 1;
  if (typeof camMode !== 'undefined' && camMode >= 3) I *= 1.4; // right there, between the ears
  I = Math.min(I, 2.6);
  if (exhale) {
    noiseHit(t, 'bandpass', 145 * lo, 0.9, 0.34 * I, 0.7, 0, 0.15, 0.085);
    noiseHit(t + 0.01, 'bandpass', 380 * lo, 1.3, 0.08 * I, 0.56, 0, 0.1, 0.085);
    // the flutter: the rush of air itself pulsing ~30 times a second as the nostril folds vibrate (breathy noise,
    // smoothly wobbled; a sawtooth that slow was heard as a train of separate clicks, popping)
    {
      const src = AC.createBufferSource(),
        f = AC.createBiquadFilter(),
        am = AC.createGain(),
        lfo = AC.createOscillator(),
        lg = AC.createGain(),
        g = AC.createGain();
      src.buffer = noiseBuf;
      f.type = 'bandpass';
      f.frequency.value = 240 * lo;
      f.Q.value = 1.2;
      am.gain.value = 0.55;
      lfo.frequency.setValueAtTime(32 * lo, t);
      lfo.frequency.linearRampToValueAtTime(25 * lo, t + 0.63);
      lg.gain.value = 0.45;
      lfo.connect(lg);
      lg.connect(am.gain);
      src.connect(f);
      f.connect(am);
      am.connect(g);
      out(g, 0.08);
      env(g, t + 0.02, 0.12, 0.16 * I, 0.56);
      src.start(t, Math.random() * 1.2);
      lfo.start(t);
      src.stop(t + 0.85);
      lfo.stop(t + 0.85);
    }
    if (I > 0.9) tone(t, 'sine', 78 * lo, 56 * lo, 0.1 * (I - 0.6), 0.31, 0, 0.1, 0.05); // chest grunt at full gallop
  } else noiseHit(t, 'bandpass', 475 * lo, 1.1, 0.05 * I, 0.42, 0, 0.1, 0.13);
}
// recorded sounds (see 5s-samples and tools/sounds): decoded once when audio starts, then played with a little
// variation each time (pitch, level), lower for a bigger horse, so a repeated clip never sounds identical
const SBUF = {},
  SLAST = {};
function decodeSamples() {
  if (typeof SAMPLES === 'undefined') return;
  for (const [k, takes] of Object.entries(SAMPLES)) {
    SBUF[k] = [];
    takes.forEach(b64 => {
      const bin = atob(b64),
        u = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      AC.decodeAudioData(u.buffer).then(
        b => SBUF[k].push(b),
        () => {},
      );
    });
  }
}
// play one take of a recorded sound (never the same take twice running), a little different every time
function playSample(name, { gain = 1, pan = 0, wet = 0.3, vary = 0.06, rate = 1, at = 0 } = {}) {
  const T = SBUF[name];
  if (!AC || !T || !T.length) return false;
  let i = (Math.random() * T.length) | 0;
  if (T.length > 1 && i === SLAST[name]) i = (i + 1) % T.length;
  SLAST[name] = i;
  const b = T[i],
    s = AC.createBufferSource(),
    g = AC.createGain(),
    big = typeof SH !== 'undefined' ? Math.pow(SH.S ** 3 * (SH.bulk || 1), -0.12) : 1;
  s.buffer = b;
  s.playbackRate.value = rate * big * (1 + (Math.random() * 2 - 1) * vary);
  g.gain.value = gain * (0.85 + Math.random() * 0.3);
  s.connect(g);
  out(g, wet, pan);
  s.start(Math.max(AC.currentTime + 0.005, at));
  return true;
}
function snort() {
  if (!AC || muted) return;
  if (playSample('snort', { gain: 0.75 })) return; // a real snort; the synthesised one below is the fallback
  const t = AC.currentTime;
  for (let i = 0; i < 6; i++)
    noiseHit(t + i * 0.035, 'bandpass', 520 + Math.random() * 200, 1, 0.22 * (1 - i / 7), 0.05, 0, 0.3, 0.005);
  noiseHit(t + 0.2, 'bandpass', 300, 0.7, 0.15, 0.35, 0, 0.3, 0.02);
}
function whinny(kind) {
  if (!AC || muted) return;
  // both are recordings (a real horse's two-toned neigh; a pony's low, pulsing nicker, pitched down a little for a
  // horse), synthesised below if the recordings aren't there
  if (kind !== 'nicker' && playSample('neigh', { gain: 0.6, rate: 0.95, vary: 0.05, wet: 0.4 })) return;
  if (kind === 'nicker' && playSample('nicker', { gain: 0.8, rate: 0.9, vary: 0.05, wet: 0.25 })) return;
  const t = AC.currentTime + 0.02,
    mw = typeof SH !== 'undefined' ? SH.S ** 3 * (SH.bulk || 1) : 1,
    // (the neigh sits about five semitones below a pony's: a big horse's voice; its resonances drop with it)
    p = Math.pow(mw, -0.3) * (0.92 + Math.random() * 0.16) * (kind !== 'nicker' ? 0.76 : 1);
  const neigh = kind !== 'nicker',
    dur = neigh ? 1.1 + Math.random() * 0.5 : 0.55,
    N = 64,
    cv = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const u = i / (N - 1),
      base = neigh
        ? u < 0.12
          ? lerp(700, 1150, u / 0.12)
          : lerp(1150, 520, Math.pow((u - 0.12) / 0.88, 0.8)) - 60 * Math.floor(u * 5)
        : lerp(170, 120, u),
      vib = neigh ? 1 + 0.07 * Math.sin(u * dur * TAU * 9.5) : 1 + 0.25 * Math.max(0, Math.sin(u * dur * TAU * 11));
    cv[i] = base * vib * p;
  }
  const o = AC.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueCurveAtTime(cv, t, dur);
  const f1 = AC.createBiquadFilter(),
    f2 = AC.createBiquadFilter(),
    g = AC.createGain(),
    m = AC.createGain();
  f1.type = 'bandpass';
  f1.frequency.value = (neigh ? 1050 : 420) * p;
  f1.Q.value = 2.2;
  f2.type = 'bandpass';
  f2.frequency.value = (neigh ? 2500 : 900) * p;
  f2.Q.value = 3;
  o.connect(f1);
  o.connect(f2);
  f1.connect(m);
  f2.connect(m);
  m.gain.value = 0.6;
  m.connect(g);
  out(g, 0.4, (Math.random() - 0.5) * 0.2);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(neigh ? 0.22 : 0.16, t + 0.05);
  g.gain.setValueAtTime(neigh ? 0.22 : 0.16, t + dur * 0.6);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.start(t);
  o.stop(t + dur + 0.05);
  noiseHit(t, 'bandpass', neigh ? 1400 : 500, 1, neigh ? 0.05 : 0.08, dur * 0.8, 0, 0.3, 0.05);
} // and the breath through it
function bird() {
  if (!AC || muted) return;
  const t = AC.currentTime,
    pan = (Math.random() - 0.5) * 1.6,
    b = 2600 + Math.random() * 1600,
    n = (2 + Math.random() * 4) | 0;
  for (let i = 0; i < n; i++)
    tone(t + i * 0.11, 'sine', b * (1 + (i % 2) * 0.18), b * (0.85 + Math.random() * 0.4), 0.025, 0.07, pan, 0.6, 0.01);
}
function audioTick(dt, speed, idle, riding) {
  if (!AC) return;
  MASTER.gain.value = muted ? 0 : 0.9;
  const t = AC.currentTime;
  windG.gain.setTargetAtTime(riding ? 0.007 + sstep(2, 15, speed) * 0.06 : 0, t, riding ? 0.3 : 0.15); // rushing air only while actually riding: silent when paused or after the finish
  windF.frequency.setTargetAtTime(250 + speed * 55, t, 0.3);
  const wading = riding && typeof st !== 'undefined' && st.inWater;
  wadeG.gain.setTargetAtTime(wading ? 0.02 + 0.07 * sstep(0.5, 7, speed) : 0, t, wading ? 0.15 : 0.35);
  wadeF.frequency.setTargetAtTime(420 + speed * 45, t, 0.3);
  if (T > nextBird) {
    nextBird = T + 3 + Math.random() * 7;
    if (!riding || speed < 9) bird();
  }
  // now and then the red-tailed hawk circling overhead calls, high and far off
  if (T > (audioTick.hawk || (audioTick.hawk = T + 20 + Math.random() * 30))) {
    audioTick.hawk = T + 40 + Math.random() * 60;
    // from where the hawk circling overhead actually is (left or right of the view)
    let pan = (Math.random() < 0.5 ? -1 : 1) * 0.6;
    if (typeof hawk !== 'undefined' && hawk && hawk.g) {
      const v = new THREE.Vector3().subVectors(hawk.g.position, camera.position).normalize(),
        r = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      pan = clamp(v.dot(r) * 1.2, -0.9, 0.9);
    }
    playSample('hawk', { gain: 0.2, wet: 0.75, vary: 0.04, pan });
  }
  if (idle && T > nextSnort) {
    if (nextSnort) snort();
    nextSnort = T + 7 + Math.random() * 8;
  }
}
// UI / event sounds
function snd(type, vol = 1) {
  if (!AC || muted) return;
  const t = AC.currentTime;
  if (type === 'takeoff') {
    tone(t, 'sine', 80, 40, 1.1 * vol, 0.2);
    noiseHit(t, 'bandpass', 300, 0.8, 0.5 * vol, 0.12);
  } else if (type === 'thud') {
    tone(t, 'sine', 70, 34, 1.3 * vol, 0.26);
    noiseHit(t, 'lowpass', 380, 0.7, 0.7 * vol, 0.2);
    noiseHit(t, 'bandpass', 1200, 0.6, 0.12 * vol, 0.06);
  } else if (type === 'rail') {
    tone(t, 'triangle', 230, 160, 0.55 * vol, 0.12);
    noiseHit(t, 'bandpass', 1000, 2, 0.45 * vol, 0.08); // pole knocked off its cups, then hitting the ground and bouncing
    tone(t + 0.32, 'triangle', 180, 120, 0.5 * vol, 0.14);
    noiseHit(t + 0.32, 'bandpass', 700, 1.5, 0.4 * vol, 0.1);
    tone(t + 0.5, 'triangle', 170, 130, 0.22 * vol, 0.08);
    noiseHit(t + 0.62, 'bandpass', 800, 2, 0.12 * vol, 0.05);
  } else if (type === 'stone') {
    tone(t, 'sine', 90, 45, 1.1 * vol, 0.18);
    noiseHit(t, 'lowpass', 600, 0.8, 0.6 * vol, 0.14);
    noiseHit(t + 0.02, 'bandpass', 2600, 3, 0.12 * vol, 0.05);
  } else if (type === 'brushHit') {
    noiseHit(t, 'bandpass', 1800, 0.7, 0.5 * vol, 0.25);
    noiseHit(t + 0.05, 'highpass', 3000, 0.5, 0.25 * vol, 0.2);
    tone(t, 'sine', 80, 50, 0.5 * vol, 0.12);
  } else if (type === 'applause' && playSample('applause', { gain: 0.45 * vol, vary: 0.03, wet: 0.35 })) {
    // a real crowd (the synthesised clapping below is the fallback)
  } else if (type === 'applause') {
    // a crowd applauding: each person claps at their own steady pace with their own hand tone; they join, then drop out
    for (let c = 0; c < 26; c++) {
      const rate = 3.8 + Math.random() * 1.6,
        f = 850 + Math.random() * 1500,
        pan = Math.random() * 1.6 - 0.8,
        start = Math.random() * 0.45,
        end = 1.3 + Math.random() * 1.6,
        g = (0.045 + Math.random() * 0.035) * vol;
      for (let tt = start; tt < end; tt += (1 / rate) * (0.92 + Math.random() * 0.16)) {
        const fade = 1 - sstep(end - 0.6, end, tt);
        noiseHit(
          t + tt,
          'bandpass',
          f * (0.94 + Math.random() * 0.12),
          1.1,
          g * fade,
          0.016 + Math.random() * 0.01,
          pan,
          0.55,
          0.0012,
        );
      }
    }
    noiseHit(t + 0.15, 'bandpass', 1100, 0.5, 0.018 * vol, 1.8, 0, 0.6, 0.3);
  } // and a murmur of cheering underneath
  else if (type === 'knock') {
    tone(t, 'triangle', 210, 150, 0.5 * vol, 0.12);
    noiseHit(t, 'bandpass', 900, 2, 0.4 * vol, 0.08);
    tone(t + 0.04, 'sine', 70, 40, 0.8 * vol, 0.2);
  } else if (type === 'splash') {
    if (!playSample('splash', { gain: 0.9 * vol, rate: 0.7, at: t, wet: 0.5 })) waterStep(t, 1.6 * vol, 0.8);
    if (!playSample('splash', { gain: 0.7 * vol, rate: 0.85, at: t + 0.07, wet: 0.5 }))
      waterStep(t + 0.06, 1.1 * vol, 1);
    noiseHit(t, 'lowpass', 700, 0.6, 0.45 * vol, 0.6, 0, 0.6, 0.01);
  } // landing in water: a big double splash
  else if (type === 'snort') snort();
  else if (type === 'blown') {
    // out of puff: heavy, labouring breaths (a deep exhale with a groan, a rasping in-breath), then a blowing snort
    const lo = typeof SH !== 'undefined' ? Math.pow(SH.S ** 3 * (SH.bulk || 1), -0.3) : 1;
    for (let i = 0; i < 3; i++) {
      const b = t + i * 0.72;
      noiseHit(b, 'bandpass', 300 * lo, 0.7, 0.5 * vol, 0.42, 0, 0.3, 0.04);
      tone(b, 'sine', 92 * lo, 54 * lo, 0.3 * vol, 0.38, 0, 0.25, 0.03);
      noiseHit(b + 0.46, 'bandpass', 950, 1.1, 0.16 * vol, 0.24, 0, 0.2, 0.06);
    }
    setTimeout(() => snort(), 2300);
  } else if (type === 'whinny') whinny('neigh');
  else if (type === 'nicker') whinny('nicker');
  else if (type === 'plop') {
    tone(t, 'sine', 150, 70, 0.35 * vol, 0.09, 0, 0.2);
    noiseHit(t, 'lowpass', 500, 0.7, 0.18 * vol, 0.08, 0, 0.2);
  } else {
    const f = type === 'go' ? 880 : type === 'win' ? 660 : type === 'bad' ? 180 : 440,
      L = type === 'win' ? 0.5 : 0.18;
    tone(t, 'triangle', f, f * (type === 'bad' ? 0.8 : 1), 0.22 * vol, L, 0, 0.2, 0.01);
    if (type === 'win') {
      tone(t + 0.15, 'triangle', 880, 880, 0.2, 0.3, 0, 0.3);
      tone(t + 0.3, 'triangle', 1100, 1100, 0.2, 0.45, 0, 0.3);
    }
  }
}
