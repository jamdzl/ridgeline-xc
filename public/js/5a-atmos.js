// Ridgeline Cross-Country — conditions and life around the course: time of day and weather (seeded per
// course, so everyone on a course rides the same conditions), rain that softens the going, a deer herd
// that bolts when you come close, a hawk overhead, a start box and spectators at the big fences.
let GOING = { v: 1, d: 1, name: 'Good' },
  COND = { tod: 'midday', wx: 'clear' };
const TODS = {
  morning: {
    sun: '#ffe0b8',
    si: 2.0,
    dir: [0.72, 0.36, -0.45],
    sky: ['#6a9cc9', '#c9d8e0', '#f2dcc0'],
    haze: '#d8dcd8',
    hemi: ['#dbe6f0', '#5a6b3a', 1.05],
    exp: 1.05,
    mtn: '#e9ddd3',
  },
  midday: {
    sun: '#fff2d6',
    si: 2.4,
    dir: [-0.45, 0.8, 0.35],
    sky: ['#4f8fc4', '#9cc3dc', '#d6e5ea'],
    haze: '#b9d3e2',
    hemi: ['#cfe6ff', '#5a6b3a', 1.1],
    exp: 1.05,
    mtn: '#ffffff',
  },
  evening: {
    sun: '#ffad6b',
    si: 2.3,
    dir: [-0.78, 0.26, 0.5],
    sky: ['#3d5f93', '#d9a27a', '#f5c48a'],
    haze: '#e0b48e',
    hemi: ['#ffd9b8', '#4a4a30', 0.85],
    exp: 1.0,
    mtn: '#f2b98f',
  },
};
const WXS = {
  clear: { n: 'Clear', sun: 1, hemi: 1, fog: [120, 620], grey: 0 },
  overcast: { n: 'Overcast', sun: 0.35, hemi: 1.3, fog: [90, 480], grey: 0.65, sky: ['#8e9aa3', '#b5bec3', '#cfd4d4'] },
  rain: { n: 'Rain', sun: 0.22, hemi: 1.15, fog: [55, 330], grey: 0.8, sky: ['#6f7a82', '#9aa3a8', '#b3b9ba'], wet: 1 },
  snow: {
    n: 'Snow',
    sun: 0.4,
    hemi: 1.35,
    fog: [60, 380],
    grey: 0.85,
    sky: ['#a3afba', '#d4dade', '#e8ebec'],
    snow: 1,
  },
  mist: { n: 'Morning mist', sun: 0.6, hemi: 1.2, fog: [18, 210], grey: 0.4, sky: ['#a9bccb', '#dfe5e6', '#eceeec'] },
};
const hashStr = s => {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};
function condFor(c) {
  if (c.key === 'classic' || !c.key) return { tod: 'midday', wx: 'clear' };
  const r = mulberry(hashStr(c.key));
  const a = r(),
    b = r();
  const tod = a < 0.3 ? 'morning' : a < 0.68 ? 'midday' : 'evening';
  let wx = b < 0.4 ? 'clear' : b < 0.58 ? 'overcast' : b < 0.75 ? 'rain' : b < 0.87 ? 'snow' : 'mist';
  if (wx === 'mist' && tod !== 'morning') wx = 'overcast';
  return { tod, wx };
}
const condText = () =>
  (COND.tod === 'midday' ? 'Midday' : COND.tod[0].toUpperCase() + COND.tod.slice(1)) +
  ', ' +
  WXS[COND.wx].n.toLowerCase() +
  ' — ' +
  GOING.name.toLowerCase() +
  ' going';
function skyTex(cols) {
  const cv = document.createElement('canvas');
  cv.width = 2;
  cv.height = 256;
  const g = cv.getContext('2d'),
    gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, cols[0]);
  gr.addColorStop(0.55, cols[1]);
  gr.addColorStop(1, cols[2]);
  g.fillStyle = gr;
  g.fillRect(0, 0, 2, 256);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const HEMI = scene.children.find(o => o.isHemisphereLight);
function applyAtmos() {
  COND = condFor(COURSE);
  const T0 = TODS[COND.tod],
    W = WXS[COND.wx],
    mix = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k);
  const sky = W.sky ? T0.sky.map((c, i) => '#' + mix(c, W.sky[i], W.grey).getHexString()) : T0.sky;
  if (scene.background && scene.background.dispose) scene.background.dispose();
  scene.background = skyTex(sky);
  const haze = W.sky ? mix(T0.haze, W.sky[1], W.grey) : new THREE.Color(T0.haze);
  HAZE.copy(haze);
  scene.fog.color.copy(haze);
  scene.fog.near = W.fog[0];
  scene.fog.far = W.fog[1];
  SUN_DIR.set(...T0.dir).normalize();
  sun.color.set(T0.sun);
  sun.intensity = T0.si * W.sun;
  if (HEMI) {
    HEMI.color.set(T0.hemi[0]);
    HEMI.groundColor.set(T0.hemi[1]);
    HEMI.intensity = T0.hemi[2] * W.hemi;
    if (W.grey) HEMI.color.lerp(new THREE.Color('#d5dade'), W.grey * 0.6);
  }
  renderer.toneMappingExposure = T0.exp * (W.wet ? 0.95 : 1);
  const mt = scene.getObjectByName('mtn');
  if (mt) mt.material.color.set(T0.mtn).lerp(new THREE.Color('#aab2b6'), W.grey * 0.7);
  world.traverse(o => {
    if (o.material && o.material.name === 'terrain') o.material.color.setScalar(W.wet ? 0.78 : 1);
  });
  SNOWU.value = W.snow ? 1 : 0;
  world.traverse(o => {
    if (o.userData && o.userData.snowHide) o.visible = !W.snow;
  });
  if (typeof GRASS !== 'undefined' && GRASS) GRASS.visible = !W.snow;
  GOING = W.snow
    ? { v: 0.93, d: 1.2, name: 'Snowy' }
    : W.wet
      ? { v: 0.95, d: 1.15, name: 'Soft' }
      : COND.wx === 'clear' && COND.tod === 'midday' && COURSE.key !== 'classic'
        ? { v: 1.01, d: 1, name: 'Good to firm' }
        : { v: 1, d: 1, name: 'Good' };
  rain.visible = !!W.wet;
  snow.visible = !!W.snow;
  buildLife();
}

/* ---------- rain ---------- */
const RAIN_N = 1600,
  rainPos = new Float32Array(RAIN_N * 6),
  rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rain = new THREE.LineSegments(
  rainGeo,
  new THREE.LineBasicMaterial({ color: '#cfd8de', transparent: true, opacity: 0.42, fog: false }),
);
rain.frustumCulled = false;
rain.visible = false;
scene.add(rain);
for (let i = 0; i < RAIN_N; i++) {
  rainPos[i * 6] = (Math.random() - 0.5) * 50;
  rainPos[i * 6 + 1] = Math.random() * 26;
  rainPos[i * 6 + 2] = (Math.random() - 0.5) * 50;
}
let rainG = null,
  cheerT = 0;
/* ---------- snowfall: soft flakes drifting down around the camera ---------- */
const SNOW_N = 2600,
  snowPos = new Float32Array(SNOW_N * 3),
  snowPh = new Float32Array(SNOW_N),
  snowGeo = new THREE.BufferGeometry();
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
for (let i = 0; i < SNOW_N; i++) {
  snowPos[i * 3] = (Math.random() - 0.5) * 60;
  snowPos[i * 3 + 1] = Math.random() * 24;
  snowPos[i * 3 + 2] = (Math.random() - 0.5) * 60;
  snowPh[i] = Math.random() * TAU;
}
const snow = new THREE.Points(
  snowGeo,
  new THREE.PointsMaterial({
    color: '#ffffff',
    size: 0.13,
    map: PUFF,
    transparent: true,
    depthWrite: false,
    opacity: 0.95,
  }),
);
snow.frustumCulled = false;
snow.visible = false;
scene.add(snow);
function snowTick(dt) {
  if (!snow.visible) return;
  const c = camera.position,
    n = Math.round(SNOW_N * (typeof qLevel === 'number' ? [0.35, 0.6, 0.85, 1][qLevel] : 1));
  snowGeo.setDrawRange(0, n);
  for (let i = 0; i < n; i++) {
    const k = i * 3;
    snowPh[i] += dt * (0.8 + (i % 7) * 0.1);
    snowPos[k] += (Math.sin(snowPh[i]) * 0.35 + 0.25) * dt;
    snowPos[k + 2] += Math.cos(snowPh[i] * 0.7) * 0.3 * dt;
    snowPos[k + 1] -= dt * (1 + (i % 5) * 0.12);
    if (snowPos[k + 1] < -3) {
      snowPos[k + 1] += 24;
      snowPos[k] = (Math.random() - 0.5) * 60;
      snowPos[k + 2] = (Math.random() - 0.5) * 60;
    }
  }
  snow.position.set(Math.round(c.x), c.y - 5, Math.round(c.z));
  snowGeo.attributes.position.needsUpdate = true;
}
function rainTick(dt) {
  if (!rain.visible) return;
  const c = camera.position,
    n = Math.round(RAIN_N * (typeof qLevel === 'number' ? [0.35, 0.6, 0.85, 1][qLevel] : 1));
  rainGeo.setDrawRange(0, n * 2);
  for (let i = 0; i < n; i++) {
    const k = i * 6;
    let x = rainPos[k],
      y = rainPos[k + 1] - dt * 17,
      z = rainPos[k + 2];
    if (y < -2) {
      y += 26;
      x = (Math.random() - 0.5) * 50;
      z = (Math.random() - 0.5) * 50;
    }
    rainPos[k] = x;
    rainPos[k + 1] = y;
    rainPos[k + 2] = z;
    rainPos[k + 3] = x + 0.12;
    rainPos[k + 4] = y + 0.55;
    rainPos[k + 5] = z + 0.05;
  }
  rain.position.set(Math.round(c.x), c.y - 6, Math.round(c.z));
  rainGeo.attributes.position.needsUpdate = true;
}
function rainAudio() {
  if (!AC) return;
  if (!rainG) {
    const s = AC.createBufferSource();
    s.buffer = noiseBuf;
    s.loop = true;
    const h = AC.createBiquadFilter();
    h.type = 'highpass';
    h.frequency.value = 1200;
    const l = AC.createBiquadFilter();
    l.type = 'lowpass';
    l.frequency.value = 6500;
    rainG = AC.createGain();
    rainG.gain.value = 0;
    s.connect(h);
    h.connect(l);
    l.connect(rainG);
    rainG.connect(MASTER);
    s.start();
  }
  rainG.gain.setTargetAtTime(rain.visible && !muted ? 0.05 : 0, AC.currentTime, 0.5);
}

/* ---------- wildlife ---------- */
const LIFE = new THREE.Group();
scene.add(LIFE);
const deerM = new THREE.MeshStandardMaterial({ color: '#8a5a34', roughness: 0.9 }),
  deerB = new THREE.MeshStandardMaterial({ color: '#f1e7d6', roughness: 0.9 }),
  deerD = new THREE.MeshStandardMaterial({ color: '#3a2a1e', roughness: 0.9 });
function makeDeer(s) {
  const g = new THREE.Group(),
    body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), deerM);
  body.scale.set(0.62, 0.62, 1.25);
  body.position.y = 1.05;
  g.add(body);
  const neck = new THREE.Group();
  neck.position.set(0, 1.25, 0.5);
  g.add(neck);
  const nk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.7, 6), deerM);
  nk.position.y = 0.3;
  nk.rotation.x = 0.35;
  neck.add(nk);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 6), deerM);
  head.position.set(0, 0.66, 0.16);
  head.rotation.x = 1.7;
  neck.add(head);
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 4), deerM);
    e.position.set(sx * 0.1, 0.78, 0.05);
    e.rotation.z = -sx * 0.6;
    neck.add(e);
  }
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 4), deerB);
  tail.position.set(0, 1.2, -0.6);
  g.add(tail);
  const legs = [];
  for (const [x, z] of [
    [-0.17, 0.42],
    [0.17, 0.42],
    [-0.17, -0.42],
    [0.17, -0.42],
  ]) {
    const L = new THREE.Group();
    L.position.set(x, 0.95, z);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.035, 0.95, 5), deerM);
    m.position.y = -0.47;
    L.add(m);
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.08, 5), deerD);
    h.position.y = -0.93;
    L.add(h);
    g.add(L);
    legs.push(L);
  }
  g.scale.setScalar(s);
  g.traverse(o => {
    if (o.isMesh) o.castShadow = true;
  });
  return { g, neck, legs, ph: Math.random() * TAU, state: 'graze', vx: 0, vz: 0, graze: Math.random() * 4 };
}
const hawkM = new THREE.MeshStandardMaterial({ color: '#5b4433', roughness: 0.9, side: THREE.DoubleSide });
function makeHawk() {
  const g = new THREE.Group(),
    b = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.7, 6), hawkM);
  b.rotation.x = Math.PI / 2;
  g.add(b);
  const wings = [];
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(
      new THREE.BufferGeometry().setAttribute(
        'position',
        new THREE.Float32BufferAttribute([0, 0, 0.15, 0, 0, -0.2, s * 0.75, 0, -0.05], 3),
      ),
      hawkM,
    );
    w.geometry.computeVertexNormals();
    g.add(w);
    wings.push(w);
  }
  const t = new THREE.Mesh(
    new THREE.BufferGeometry().setAttribute(
      'position',
      new THREE.Float32BufferAttribute([0, 0, -0.3, -0.16, 0, -0.55, 0.16, 0, -0.55], 3),
    ),
    hawkM,
  );
  g.add(t);
  g.scale.setScalar(1.6);
  return { g, wings, a: 0, cx: 0, cz: 0, h: 45, nextCry: 20 };
}
const SPEC_COL = ['#c8203a', '#2f6fb0', '#e2b33c', '#2f6b45', '#7a4f9a', '#e07b39', '#1d2b22', '#9fb7c9', '#d7d2c4'],
  SKIN = ['#f1c9a5', '#d9a37e', '#a86f4c', '#6b4430', '#e8b893'];
let herds = [],
  hawk = null,
  crowds = [],
  startBox = null;
function clearSpot(x, z, r) {
  return (
    !inPond(x, z) &&
    !TREES.some(t => (t.x - x) ** 2 + (t.z - z) ** 2 < r * r) &&
    trackDist(x, z) > 8 &&
    Math.hypot(x, z) < 280
  );
}
function buildLife() {
  LIFE.traverse(o => {
    if (o.geometry && o !== LIFE) o.geometry.dispose();
  });
  LIFE.clear();
  herds = [];
  crowds = [];
  const rnd = mulberry(hashStr(COURSE.key || 'c') + 17);
  // deer: two small herds in open meadows away from the track
  for (let h = 0; h < 2; h++) {
    let p = null;
    for (let k = 0; k < 60 && !p; k++) {
      const u = rnd(),
        q = curve.getPointAt(u),
        t = curve.getTangentAt(u),
        n = new V3(t.z, 0, -t.x).normalize(),
        s = rnd() < 0.5 ? 1 : -1,
        d = 50 + rnd() * 40,
        x = q.x + n.x * s * d,
        z = q.z + n.z * s * d;
      if (clearSpot(x, z, 6)) p = { x, z };
    }
    if (!p) continue;
    const herd = { x: p.x, z: p.z, deer: [] };
    for (let i = 0; i < 2 + Math.floor(rnd() * 3); i++) {
      const d = makeDeer(0.85 + rnd() * 0.3);
      d.x = p.x + (rnd() - 0.5) * 10;
      d.z = p.z + (rnd() - 0.5) * 10;
      d.yaw = rnd() * TAU;
      d.home = { x: d.x, z: d.z };
      LIFE.add(d.g);
      herd.deer.push(d);
    }
    herds.push(herd);
  }
  hawk = makeHawk();
  hawk.cx = 0;
  hawk.cz = 0;
  LIFE.add(hawk.g);
  // start box: an open-fronted timber pen around the start position
  {
    const u = 1 - 8 / LEN,
      p = curve.getPointAt(u),
      t = curve.getTangentAt(u).setY(0).normalize(),
      n = new V3(t.z, 0, -t.x),
      g = new THREE.Group(),
      wood = new THREE.MeshStandardMaterial({ color: '#8a6a45', roughness: 0.9 });
    const post = (a, b) => {
      const x = p.x + n.x * a + t.x * b,
        z = p.z + n.z * a + t.z * b,
        m = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.5, 0.14), wood);
      m.position.set(x, H(x, z) + 0.75, z);
      m.castShadow = true;
      g.add(m);
    };
    const rail = (a0, b0, a1, b1, y) => {
      const x0 = p.x + n.x * a0 + t.x * b0,
        z0 = p.z + n.z * a0 + t.z * b0,
        x1 = p.x + n.x * a1 + t.x * b1,
        z1 = p.z + n.z * a1 + t.z * b1,
        L = Math.hypot(x1 - x0, z1 - z0),
        m = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, L), wood);
      m.position.set((x0 + x1) / 2, (H(x0, z0) + H(x1, z1)) / 2 + y, (z0 + z1) / 2);
      m.rotation.y = Math.atan2(x1 - x0, z1 - z0);
      m.castShadow = true;
      g.add(m);
    };
    for (const a of [-2.4, 2.4]) for (const b of [-3.2, 3.2]) post(a, b);
    for (const y of [0.6, 1.2]) {
      rail(-2.4, -3.2, -2.4, 3.2, y);
      rail(2.4, -3.2, 2.4, 3.2, y);
    }
    startBox = g;
    LIFE.add(g);
  }
  // spectators behind a rope at a few of the bigger fences
  const picks = FENCES.filter(f => f.type !== 'drop')
    .map(f => ({ f, r: rnd() }))
    .sort((a, b) => a.r - b.r)
    .slice(0, Math.min(4, FENCES.length));
  for (const { f } of picks) {
    const o = f.opts[0],
      side = f.opts.length > 1 ? -1 : rnd() < 0.5 ? 1 : -1;
    let ok = false,
      base;
    for (const s of [side, -side]) {
      base = { x: o.c.x + o.n.x * s * 12, z: o.c.z + o.n.z * s * 12, s };
      if (
        clearSpot(base.x, base.z, 3) ||
        (!TREES.some(t => (t.x - base.x) ** 2 + (t.z - base.z) ** 2 < 9) && !inPond(base.x, base.z))
      ) {
        ok = true;
        break;
      }
    }
    if (!ok) continue;
    const crowd = { x: o.c.x, z: o.c.z, people: [], f };
    const rope = new THREE.Mesh(
        new THREE.BoxGeometry(0.03, 0.03, 14),
        new THREE.MeshBasicMaterial({ color: '#e8e2cf' }),
      ),
      rx = o.c.x + o.n.x * base.s * 9.5,
      rz = o.c.z + o.n.z * base.s * 9.5;
    rope.position.set(rx, H(rx, rz) + 0.9, rz);
    rope.rotation.y = Math.atan2(o.t.x, o.t.z);
    LIFE.add(rope);
    for (const k of [-7, 0, 7]) {
      const px = rx + o.t.x * k,
        pz = rz + o.t.z * k,
        m = new THREE.Mesh(
          new THREE.CylinderGeometry(0.04, 0.04, 1, 5),
          new THREE.MeshStandardMaterial({ color: '#e8e2cf' }),
        );
      m.position.set(px, H(px, pz) + 0.5, pz);
      LIFE.add(m);
    }
    const n = 5 + Math.floor(rnd() * 7);
    for (let i = 0; i < n; i++) {
      const along = (rnd() - 0.5) * 13,
        back = 10.3 + rnd() * 2.5,
        x = o.c.x + o.n.x * base.s * back + o.t.x * along,
        z = o.c.z + o.n.z * base.s * back + o.t.z * along,
        g = new THREE.Group(),
        sc = 0.85 + rnd() * 0.25;
      const jacket = new THREE.MeshStandardMaterial({
        color: SPEC_COL[Math.floor(rnd() * SPEC_COL.length)],
        roughness: 0.85,
      });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.75, 8), jacket);
      body.position.y = 1.05;
      g.add(body);
      const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.7, 8), deerD);
      legs.position.y = 0.35;
      g.add(legs);
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 10, 8),
        new THREE.MeshStandardMaterial({ color: SKIN[Math.floor(rnd() * SKIN.length)], roughness: 0.8 }),
      );
      head.position.y = 1.58;
      g.add(head);
      if (rnd() < 0.4) {
        const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.1, 8), jacket);
        hat.position.y = 1.7;
        g.add(hat);
      }
      if (COND.wx === 'snow' && rnd() < 0.7) {
        const sc2 = new THREE.Mesh(
          new THREE.CylinderGeometry(0.215, 0.215, 0.12, 8),
          new THREE.MeshStandardMaterial({ color: SPEC_COL[Math.floor(rnd() * SPEC_COL.length)], roughness: 0.9 }),
        );
        sc2.position.y = 1.38;
        g.add(sc2);
      }
      if (COND.wx === 'rain' && rnd() < 0.6) {
        const um = new THREE.Mesh(
          new THREE.ConeGeometry(0.6, 0.3, 8, 1, true),
          new THREE.MeshStandardMaterial({
            color: SPEC_COL[Math.floor(rnd() * SPEC_COL.length)],
            side: THREE.DoubleSide,
            roughness: 0.7,
          }),
        );
        um.position.y = 2.05;
        g.add(um);
      }
      g.scale.setScalar(sc);
      g.position.set(x, H(x, z), z);
      g.rotation.y = Math.atan2(o.c.x - x, o.c.z - z) + (rnd() - 0.5) * 0.6;
      g.traverse(m => {
        if (m.isMesh) m.castShadow = true;
      });
      LIFE.add(g);
      crowd.people.push({
        g,
        ph: rnd() * TAU,
        jump: 0,
        y0: g.position.y,
        x0: x,
        z0: z,
        r0: g.rotation.y,
        vx: 0,
        vz: 0,
        fear: 0,
        nerve: 0.7 + rnd() * 0.6,
      });
    }
    crowds.push(crowd);
  }
}

function cheer() {
  if (!AC || muted) return;
  const t = AC.currentTime;
  for (let i = 0; i < 7; i++) {
    const f = 500 + Math.random() * 700;
    noiseHit(t + i * 0.03, 'bandpass', f, 3, 0.12, 0.7 + Math.random() * 0.4, (Math.random() - 0.5) * 1.4, 0.6, 0.08);
  }
  for (let i = 0; i < 3; i++)
    tone(
      t + 0.05 + i * 0.12,
      'sawtooth',
      900 + Math.random() * 500,
      1300 + Math.random() * 400,
      0.015,
      0.25,
      Math.random() - 0.5,
      0.5,
      0.03,
    );
}
function hawkCry(pan) {
  if (!AC || muted) return;
  const t = AC.currentTime;
  tone(t, 'sawtooth', 2900, 1900, 0.045, 0.75, pan, 0.8, 0.06);
  tone(t, 'sine', 2950, 1950, 0.05, 0.75, pan, 0.8, 0.06);
}
let lastNext = -1;
function lifeTick(dt, riding) {
  rainTick(dt);
  snowTick(dt);
  if (AC) rainAudio();
  if (startBox) startBox.visible = !(riding && st.time > 12);
  const hx = horse.root.position.x,
    hz = horse.root.position.z,
    mv = riding && st.speed > 0.5;
  for (const h of herds)
    for (const d of h.deer) {
      const dx = d.x - hx,
        dz = d.z - hz,
        dist = Math.hypot(dx, dz);
      if (d.state !== 'flee' && mv && dist < 34 + st.speed * 1.5) {
        d.state = 'flee';
        d.vx = dx / dist;
        d.vz = dz / dist;
        d.run = 0;
      } else if (d.state === 'graze' && mv && dist < 70) d.state = 'alert';
      else if (d.state === 'alert' && (!mv || dist > 90)) d.state = 'graze';
      if (d.state === 'flee') {
        d.run += dt;
        const sp = Math.min(11, d.run * 9);
        const ty = Math.atan2(d.vx, d.vz);
        let a = ty - d.yaw;
        a = Math.atan2(Math.sin(a), Math.cos(a));
        d.yaw += a * Math.min(1, dt * 5);
        let nx = d.x + Math.sin(d.yaw) * sp * dt,
          nz = d.z + Math.cos(d.yaw) * sp * dt;
        if (Math.hypot(nx, nz) > 290 || inPond(nx, nz)) {
          d.vx = -d.vx * 0.3 + (Math.random() - 0.5);
          d.vz = -d.vz * 0.3 + (Math.random() - 0.5);
          const l = Math.hypot(d.vx, d.vz) || 1;
          d.vx /= l;
          d.vz /= l;
          nx = d.x;
          nz = d.z;
        }
        d.x = nx;
        d.z = nz;
        d.ph += dt * sp * 1.3;
        const b = Math.abs(Math.sin(d.ph));
        d.g.position.set(d.x, H(d.x, d.z) + b * 0.55 * Math.min(1, sp / 6), d.z);
        d.legs.forEach((L, i) => (L.rotation.x = Math.sin(d.ph + (i < 2 ? 0 : Math.PI)) * 0.9));
        d.neck.rotation.x = -0.2;
        if (dist > 150 && d.run > 4) {
          d.state = 'graze';
          d.home = { x: d.x, z: d.z };
        }
      } else {
        d.graze -= dt;
        if (d.graze < 0) d.graze = 3 + Math.random() * 5;
        const down = d.state === 'graze' && d.graze > 1.5;
        d.neck.rotation.x = lerp(d.neck.rotation.x, down ? 1.5 : -0.15, 1 - Math.exp(-dt * 3));
        if (d.state === 'alert') {
          let a = Math.atan2(hx - d.x, hz - d.z) - d.yaw;
          a = Math.atan2(Math.sin(a), Math.cos(a));
          d.neck.rotation.y = clamp(a, -1.2, 1.2);
        } else d.neck.rotation.y *= 0.95;
        d.legs.forEach(L => (L.rotation.x *= 0.9));
        d.g.position.set(d.x, H(d.x, d.z), d.z);
      }
      d.g.rotation.y = d.yaw;
    }
  if (hawk) {
    const k = 1 - Math.exp(-dt * 0.08);
    hawk.cx = lerp(hawk.cx, hx, k);
    hawk.cz = lerp(hawk.cz, hz, k);
    hawk.a += dt * 0.22;
    const R = 38;
    const x = hawk.cx + Math.sin(hawk.a) * R,
      z = hawk.cz + Math.cos(hawk.a) * R;
    hawk.g.position.set(x, H(x, z) + hawk.h + Math.sin(hawk.a * 0.7) * 4, z);
    hawk.g.rotation.set(0, hawk.a + Math.PI / 2, 0.35);
    const flap = Math.sin(hawk.a * 3) > 0.85 ? Math.sin(T * 14) * 0.5 : 0;
    hawk.wings[0].rotation.z = -0.08 + flap;
    hawk.wings[1].rotation.z = 0.08 - flap;
    hawk.nextCry -= dt;
    if (hawk.nextCry < 0) {
      hawk.nextCry = 25 + Math.random() * 30;
      if (COND.wx !== 'rain' && COND.wx !== 'snow') hawkCry(clamp((x - camera.position.x) / 60, -1, 1));
    }
  }
  // spectators: shuffle, and cheer when you clear their fence
  if (riding && st.next !== lastNext) {
    const cleared = FENCES[st.next - 1];
    if (lastNext >= 0 && st.next === lastNext + 1)
      for (const c of crowds)
        if (c.f === cleared) {
          c.people.forEach(p => (p.jump = 0.8 + Math.random() * 0.4));
          if (Math.hypot(c.x - hx, c.z - hz) < 40) cheer();
        }
    lastNext = st.next;
  }
  if (!riding) lastNext = -1;
  // ride at them and they scatter: anyone close to the horse, or ahead of it and in its path, runs clear,
  // then wanders back to their spot behind the rope once the horse has gone
  const sp = riding ? st.speed : 0,
    fx = Math.sin(st.yaw),
    fz = Math.cos(st.yaw);
  for (const c of crowds)
    for (const p of c.people) {
      p.ph += dt;
      const G = p.g,
        dx = G.position.x - hx,
        dz = G.position.z - hz,
        d = Math.hypot(dx, dz) || 0.01,
        ahead = dx * fx + dz * fz,
        side = Math.abs(dx * fz - dz * fx);
      const threat = sp > 1.5 && (d < 3.5 || (ahead > 0 && ahead < 5 + sp * 0.9 && side < 2.6)) ? 1 : 0;
      if (threat) p.fear = Math.min(1.6, p.fear + (dt * 4) / p.nerve);
      else p.fear = Math.max(0, p.fear - dt * 0.35);
      let tvx = 0,
        tvz = 0,
        run = 0;
      if (p.fear > 0.25) {
        // away from the horse, and sideways out of its line
        const sx = Math.sign(dx * fz - dz * fx) || 1,
          ax = (dx / d) * 0.6 + fz * sx * 0.8,
          az = (dz / d) * 0.6 - fx * sx * 0.8,
          al = Math.hypot(ax, az) || 1;
        run = Math.min(1, p.fear) * (3.2 + 1.2 * p.nerve);
        tvx = (ax / al) * run;
        tvz = (az / al) * run;
      } else {
        const hx0 = p.x0 - G.position.x,
          hz0 = p.z0 - G.position.z,
          hd = Math.hypot(hx0, hz0);
        if (hd > 0.15 && d > 12) {
          tvx = (hx0 / hd) * Math.min(1.1, hd);
          tvz = (hz0 / hd) * Math.min(1.1, hd);
        }
      }
      const k = 1 - Math.exp(-dt * (run ? 6 : 3));
      p.vx += (tvx - p.vx) * k;
      p.vz += (tvz - p.vz) * k;
      G.position.x += p.vx * dt;
      G.position.z += p.vz * dt;
      const v = Math.hypot(p.vx, p.vz),
        gy = H(G.position.x, G.position.z);
      if (v > 0.25) {
        G.rotation.y = lerpAng(G.rotation.y, Math.atan2(p.vx, p.vz), 1 - Math.exp(-dt * 8));
      } else if (Math.hypot(p.x0 - G.position.x, p.z0 - G.position.z) < 0.3)
        G.rotation.y = lerpAng(G.rotation.y, p.r0, 1 - Math.exp(-dt * 2));
      const bob = v > 0.25 ? Math.abs(Math.sin(p.ph * (v > 2 ? 11 : 6))) * Math.min(0.12, v * 0.03) : 0;
      if (p.jump > 0) {
        p.jump -= dt;
        G.position.y = gy + Math.abs(Math.sin(p.jump * 9)) * 0.28 * Math.min(1, p.jump * 3);
      } else G.position.y = gy + bob;
      G.rotation.z = Math.sin(p.ph * 0.7) * 0.03;
      G.rotation.x = v > 2 ? 0.18 : v * 0.06;
    }
}
const lerpAng = (a, b, t) => {
  let d = ((((b - a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
  return a + d * t;
};
applyAtmos();
