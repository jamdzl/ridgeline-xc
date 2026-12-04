// Ridgeline Cross-Country — Cross-country fences, after the USEA course design guidelines: timber and boards with
// grain, brush that a horse jumps through the top of (and that rustles and gives when it does), real ditches dug into
// the ground, corners, narrows, trakehners, bullfinches, triple and ditch brushes, and the dressing a course builder
// puts round a fence to help a horse read it (ground lines, flowers and shrubs, wings).
// Scripts load in order (1-…8) and share one scope; see README. Builders here are only called once the world file
// has run (buildFences), so they can use its materials and helpers.

/* ---------- timber ---------- */
// boards: planks with grain along them, about 1 m of texture (five boards) per repeat
const TEX_BOARD = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d'),
    rnd = mulberry(77);
  for (let b = 0; b < 5; b++) {
    const y0 = b * 51.2,
      l = 150 + rnd() * 30;
    x.fillStyle = `rgb(${l | 0},${(l * 0.74) | 0},${(l * 0.5) | 0})`;
    x.fillRect(0, y0, 256, 51.2);
    for (let k = 0; k < 18; k++) {
      const yy = y0 + 2 + rnd() * 47;
      x.strokeStyle = `rgba(60,38,20,${0.1 + rnd() * 0.18})`;
      x.lineWidth = 0.6 + rnd() * 1.4;
      x.beginPath();
      x.moveTo(0, yy);
      x.bezierCurveTo(80, yy + rnd() * 5 - 2.5, 170, yy + rnd() * 5 - 2.5, 256, yy + rnd() * 3 - 1.5);
      x.stroke();
    }
    if (rnd() < 0.6) {
      // a knot
      const kx = 30 + rnd() * 196,
        ky = y0 + 12 + rnd() * 26;
      x.fillStyle = 'rgba(70,42,20,0.55)';
      x.beginPath();
      x.ellipse(kx, ky, 6 + rnd() * 4, 3 + rnd() * 2, 0, 0, TAU);
      x.fill();
    }
    x.fillStyle = 'rgba(25,15,8,0.55)'; // the gap between boards
    x.fillRect(0, y0 + 49.5, 256, 1.7);
    const gr = x.createLinearGradient(0, y0, 0, y0 + 51);
    gr.addColorStop(0, 'rgba(255,240,215,0.10)');
    gr.addColorStop(1, 'rgba(0,0,0,0.12)');
    x.fillStyle = gr;
    x.fillRect(0, y0, 256, 51);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
})();
// round timber (rails, posts): grain running along the length (v), a few checks
const TEX_GRAIN = (() => {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const x = c.getContext('2d'),
    rnd = mulberry(91);
  x.fillStyle = '#c9a274';
  x.fillRect(0, 0, 64, 256);
  for (let k = 0; k < 40; k++) {
    const xx = rnd() * 64;
    x.strokeStyle = `rgba(80,50,25,${0.1 + rnd() * 0.2})`;
    x.lineWidth = 0.5 + rnd() * 1.5;
    x.beginPath();
    x.moveTo(xx, 0);
    x.bezierCurveTo(xx + rnd() * 4 - 2, 90, xx + rnd() * 4 - 2, 170, xx + rnd() * 2 - 1, 256);
    x.stroke();
  }
  for (let k = 0; k < 4; k++) {
    const xx = rnd() * 64,
      y0 = rnd() * 200;
    x.strokeStyle = 'rgba(40,24,12,0.5)';
    x.lineWidth = 1.2;
    x.beginPath();
    x.moveTo(xx, y0);
    x.lineTo(xx + rnd() * 2 - 1, y0 + 20 + rnd() * 40);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 3);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
// dry-stone walling: courses of irregular stones, dark joints, a few lichen spots; about 1 m per repeat
const TEX_STONE = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d'),
    rnd = mulberry(23);
  x.fillStyle = '#3d3a35';
  x.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; ) {
    const ch = 26 + rnd() * 18;
    for (let xx = -rnd() * 40; xx < 256; ) {
      const w = 34 + rnd() * 50,
        l = 120 + rnd() * 50,
        tint = rnd() * 14 - 7;
      x.fillStyle = `rgb(${(l + tint) | 0},${(l * 0.97) | 0},${(l * 0.9 - tint) | 0})`;
      x.beginPath();
      x.roundRect(xx + 2, y + 2, w - 4, ch - 4, 7);
      x.fill();
      x.fillStyle = 'rgba(255,255,255,0.08)';
      x.fillRect(xx + 5, y + 3, w - 10, 3);
      if (rnd() < 0.25) {
        x.fillStyle = `rgba(${150 + rnd() * 40},${150 + rnd() * 30},70,0.35)`;
        x.beginPath();
        x.arc(xx + 8 + rnd() * (w - 16), y + 6 + rnd() * (ch - 12), 3 + rnd() * 5, 0, TAU);
        x.fill();
      }
      xx += w;
    }
    y += ch;
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
})();
const wallM = snowify(new THREE.MeshStandardMaterial({ map: TEX_STONE, roughness: 1 }), 0.8);
const boardM = snowify(new THREE.MeshStandardMaterial({ map: TEX_BOARD, roughness: 0.88 }), 0.9),
  deckM = snowify(new THREE.MeshStandardMaterial({ map: TEX_BOARD, roughness: 0.88, side: THREE.DoubleSide }), 0.9),
  boardDkM = snowify(new THREE.MeshStandardMaterial({ map: TEX_BOARD, color: '#8a7764', roughness: 0.92 }), 0.9),
  mudM = new THREE.MeshStandardMaterial({ color: '#2c2217', roughness: 1, side: THREE.BackSide }),
  pinM = new THREE.MeshStandardMaterial({ color: '#f2c230', roughness: 0.5 }),
  brushCoreM = snowify(new THREE.MeshStandardMaterial({ color: '#5e5040', roughness: 1 }), 0.8),
  dressM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
// plants sway in the wind, more the higher up them (aK: height × how loose the part is)
dressM.onBeforeCompile = sh => {
  sh.uniforms.uT = U_TIME;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float aK;uniform float uT;')
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      {float w=uT*2.1+position.x*1.7+position.z*1.3;
       transformed.x+=aK*0.05*sin(w);transformed.z+=aK*0.035*cos(w*1.3);}`,
    );
};
dressM.customProgramCacheKey = () => 'dress';
// boards are mapped in metres, each face on its own plane: so a 5 m table front shows 5 m of boards, not one board
// stretched across it (box and extruded geometry map 0..1 to a face whatever its size)
function uvMeters(geo, s = 1) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  const P = g.attributes.position,
    N = g.attributes.normal,
    uv = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i++) {
    const ax = Math.abs(N.getX(i)),
      ay = Math.abs(N.getY(i)),
      az = Math.abs(N.getZ(i)),
      x = P.getX(i),
      y = P.getY(i),
      z = P.getZ(i);
    if (ay >= ax && ay >= az) uv.set([x * s, z * s], i * 2);
    else if (ax >= az) uv.set([z * s, y * s], i * 2);
    else uv.set([x * s, y * s], i * 2);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
function boards(w, h, d, x, y, z, m = boardM) {
  const g = uvMeters(new THREE.BoxGeometry(w, h, d, w > 2 ? 12 : 1, 1, d > 2 ? 6 : 1)),
    b = new THREE.Mesh(g, m);
  b.position.set(x, y, z);
  b.castShadow = b.receiveShadow = true;
  return b;
}
// a timber profile (in the fence's front-to-back plane: +p is towards the horse) extruded across the fence's width
function profile(pts, W, m = boardM) {
  const s = new THREE.Shape();
  pts.forEach(([p, y], i) => (i ? s.lineTo(p, y) : s.moveTo(p, y)));
  const geo = new THREE.ExtrudeGeometry(s, { depth: W, bevelEnabled: false, steps: Math.max(1, Math.round(W * 2.5)) });
  geo.translate(0, 0, -W / 2);
  geo.rotateY(Math.PI / 2); // (shape p → −z: towards the horse)
  const mm = new THREE.Mesh(uvMeters(geo), m);
  mm.castShadow = mm.receiveShadow = true;
  return mm;
}
// small yellow frangible clips under the ends of a rail: knocked hard, the pin breaks and the rail drops
function pins(g, hw, y, z) {
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.12), pinM);
    p.position.set(s * (hw - 0.02), y - 0.12, z);
    g.add(p);
  }
}

// the sawn ends of a log: growth rings, a few radial checks. Each end is set a hair proud of the log's own end cap and
// sized to that end (a log tapers): flush, the two fought over the same pixels and flickered
const TEX_ENDGRAIN = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d'),
    rnd = mulberry(41);
  x.fillStyle = '#b88a58';
  x.fillRect(0, 0, 128, 128);
  for (let r = 4; r < 62; r += 2.2 + rnd() * 2.5) {
    x.strokeStyle = `rgba(110,68,32,${0.25 + rnd() * 0.35})`;
    x.lineWidth = 0.8 + rnd() * 0.9;
    x.beginPath();
    x.ellipse(64 + rnd() * 1.5, 64 + rnd() * 1.5, r, r * (0.96 + rnd() * 0.06), rnd(), 0, TAU);
    x.stroke();
  }
  for (let k = 0; k < 5; k++) {
    const a = rnd() * TAU;
    x.strokeStyle = 'rgba(50,30,14,0.6)';
    x.lineWidth = 1.3;
    x.beginPath();
    x.moveTo(64 + Math.cos(a) * 30, 64 + Math.sin(a) * 30);
    x.lineTo(64 + Math.cos(a) * 62, 64 + Math.sin(a) * 62);
    x.stroke();
  }
  x.strokeStyle = '#5a3a1e'; // the bark ring
  x.lineWidth = 5;
  x.beginPath();
  x.arc(64, 64, 61.5, 0, TAU);
  x.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
const endM = new THREE.MeshStandardMaterial({
  map: TEX_ENDGRAIN,
  roughness: 0.9,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -2,
});
// a log lying across (a cylinder turned with rotation.z = 90°: its top end, rt, at −x): its two sawn ends
function logEnds(g, len, rt, rb, y, seg = 16, x0 = 0) {
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.CircleGeometry(s < 0 ? rt : rb, seg), endM);
    e.position.set(x0 + s * (len / 2 + 0.004), y, 0);
    e.rotation.y = (s * Math.PI) / 2;
    g.add(e);
  }
}

/* ---------- brush ---------- */
// birch brush: thousands of thin twigs in one mesh. Each twig sways a little in the wind, and the whole fence takes a
// hit when a horse goes through its top: the tips are swept forward and spring back (uHit: time of the hit, how hard)
function twigs(parts, x0, x1, z0, z1, y0, y1, n, rnd, opt = {}) {
  const sp = opt.sparse ? 0.4 : 1;
  for (let i = 0; i < n * sp; i++) {
    const x = lerp(x0, x1, rnd()),
      z = lerp(z0, z1, rnd()),
      top = y1 - rnd() * (opt.ragged || 0.12),
      len = top - y0,
      lean = (rnd() - 0.5) * 0.25,
      leanZ = (rnd() - 0.5) * 0.15 + (opt.lean || 0),
      w = (opt.thin ? 0.03 : 0.075) * (0.7 + rnd() * 0.6),
      a = rnd() * Math.PI,
      ca = Math.cos(a) * w,
      sa = Math.sin(a) * w,
      l = 0.36 + rnd() * 0.16,
      col = opt.green || rnd() < 0.1 ? [0.22 + rnd() * 0.06, 0.33 + rnd() * 0.1, 0.16] : [l * 1.08, l * 0.95, l * 0.74];
    // two triangles: wide at the base, a point at the tip
    const tx = x + lean * len,
      tz = z + leanZ * len;
    parts.push([
      [x - ca, y0, z - sa, 0, x + ca, y0, z + sa, 0, tx, top, tz, 1],
      col,
      [x - sa, y0, z + ca, 0, x + sa, y0, z - ca, 0, tx, top, tz, 1],
    ]);
  }
}
function brushMesh(parts) {
  const P = [],
    C = [],
    K = [];
  for (const [t1, col, t2] of parts)
    for (const t of [t1, t2])
      for (let v = 0; v < 3; v++) {
        P.push(t[v * 4], t[v * 4 + 1], t[v * 4 + 2]);
        K.push(t[v * 4 + 3]);
        const s = 0.75 + 0.25 * t[v * 4 + 3];
        C.push(col[0] * s, col[1] * s, col[2] * s);
      }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 1));
  g.computeVertexNormals();
  const hit = { value: new THREE.Vector2(-99, 0) },
    m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    sh.uniforms.uT = U_TIME;
    sh.uniforms.uHit = hit;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aK;uniform float uT;uniform vec2 uHit;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {float k=aK*aK,t=uT-uHit.x,on=step(0.,t);
         float e=uHit.y*on*exp(-t*2.6),sp=sin(t*13.+position.x*2.3);
         transformed.z+=k*(0.16*e*(0.6+0.4*sp)+0.25*uHit.y*on*exp(-t*0.9));
         transformed.y-=k*0.07*e;
         transformed.x+=k*0.018*sin(uT*1.9+position.x*1.3+position.z*2.);}`,
      );
  };
  m.customProgramCacheKey = () => 'twig';
  snowify(m, 0.7);
  const mesh = new THREE.Mesh(g, m);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.hit = hit;
  return mesh;
}
// a brush box: a timber frame filled with brush, the brush standing about 30 cm proud of the frame. The frame is what
// the horse must clear (the fence's height); the brush above it it can brush through
function brushBox(g, W, h, z0, z1, rnd, opt = {}) {
  const fb = h - 0.14,
    d = z1 - z0,
    zc = (z0 + z1) / 2;
  // the frame: boards front and back (the back a little lower, as a frame is), end caps, a sloped front sill
  g.add(boards(W, fb + 0.3, 0.08, 0, (fb - 0.3) / 2, z0 + 0.04));
  g.add(boards(W, fb + 0.22, 0.08, 0, (fb - 0.38) / 2 - 0.04, z1 - 0.04));
  for (const s of [-1, 1]) g.add(boards(0.1, fb + 0.3, d, (s * W) / 2, (fb - 0.3) / 2, zc, boardDkM));
  g.add(
    profile(
      [
        [0.35, 0],
        [0, 0.32],
        [0, -0.3],
        [0.35, -0.3],
      ].map(([p, y]) => [p - z0, y]),
      W,
      boardDkM,
    ),
  );
  // the packed brush inside the frame (seen between the twigs), then the twigs standing out of it
  const core = new THREE.Mesh(new THREE.BoxGeometry(W - 0.12, 0.3, d - 0.12), brushCoreM);
  core.position.set(0, fb - 0.05, zc);
  g.add(core);
  const parts = [];
  twigs(
    parts,
    -W / 2 + 0.06,
    W / 2 - 0.06,
    z0 + 0.06,
    z1 - 0.06,
    fb - 0.2,
    h + (opt.top || 0.28),
    W * d * 560,
    rnd,
    opt,
  );
  if (opt.bull)
    // a bullfinch: see-through brush standing tall out of the middle of it, only token thick
    twigs(parts, -W / 2 + 0.1, W / 2 - 0.1, zc - 0.15, zc + 0.15, h - 0.1, h + opt.bull, W * 300, rnd, {
      ragged: 0.45,
    });
  const bm = brushMesh(parts);
  g.add(bm);
  (g.userData.brush = g.userData.brush || []).push(bm.userData.hit);
  return bm;
}

/* ---------- ditches ---------- */
// A ditch dug into the ground, open to the sky. The ground can't have a hole in it, so its opening is drawn as a
// "hole" in two passes: first the opening marks the stencil wherever the ground in front of it doesn't hide it, then
// it pushes the depth back to the far plane on just those pixels (a shader that writes its own depth is tested on the
// depth it writes, so that pass can't use the ordinary depth test, hence the stencil). The inside of the ditch
// (revetted walls, a muddy bottom) then draws into the hole, and everything after it is depth-tested as normal. The
// ground draws first of all (renderOrder).
const holeM = [
  new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
    stencilWrite: true,
    stencilRef: 1,
    stencilFunc: THREE.AlwaysStencilFunc,
    stencilZPass: THREE.ReplaceStencilOp,
  }),
  new THREE.ShaderMaterial({
    vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'void main(){gl_FragDepth=1.;}',
    colorWrite: false,
    depthFunc: THREE.AlwaysDepth,
    stencilWrite: true,
    stencilRef: 1,
    stencilFunc: THREE.EqualStencilFunc,
  }),
];
const LIP = 0.06; // the opening sits this far above the ground (the terrain mesh is a little coarser than H)
function ditchPit(g, W, z0, z1, dd, revet = true) {
  const d = z1 - z0,
    zc = (z0 + z1) / 2,
    hg = new THREE.PlaneGeometry(W, d, Math.max(2, Math.round(W * 2)), Math.max(1, Math.round(d * 2)));
  hg.rotateX(-Math.PI / 2);
  holeM.forEach((m, k) => {
    const hole = new THREE.Mesh(k ? hg.clone() : hg, m);
    hole.position.set(0, LIP, zc);
    hole.renderOrder = -2.5 + k * 0.5;
    g.add(hole);
  });
  const wallM = revet ? revetM(W, dd) : mudM.clone();
  if (revet) wallM.side = THREE.BackSide;
  wallM.userData.own = true;
  const endM = revet ? revetM(d, dd) : wallM;
  if (revet) endM.side = THREE.BackSide;
  const inv = new THREE.MeshBasicMaterial({ visible: false }),
    bx = new THREE.Mesh(
      new THREE.BoxGeometry(W, dd + LIP, d, Math.max(2, Math.round(W * 2)), 2, Math.max(1, Math.round(d * 2))),
      [endM, endM, inv, mudM, wallM, wallM],
    );
  bx.position.set(0, (LIP - dd) / 2, zc);
  bx.renderOrder = -1;
  bx.receiveShadow = true;
  g.add(bx);
  // a little water lying in the bottom of a deep one
  if (dd > 0.45) {
    const wt = new THREE.Mesh(
      new THREE.PlaneGeometry(W - 0.02, d - 0.02, Math.max(2, Math.round(W * 2)), 1),
      new THREE.MeshStandardMaterial({ color: '#2d3a33', roughness: 0.1, metalness: 0.2 }),
    );
    wt.rotation.x = -Math.PI / 2;
    wt.position.set(0, -dd + 0.06, zc);
    wt.renderOrder = -1;
    g.add(wt);
  }
  g.userData.ditch = { z0, z1, dd };
}

/* ---------- dressing ---------- */
// What a course builder plants round a fence so a horse reads it: shrubs, conifers, planters and beds of flowers at the
// wings, flowers along the foot of a solid face (it shows the horse where the ground is). Each plant is built up from
// its parts — stems, leaves, petals, needles — and they sway a little in the wind. One merged mesh per fence.
const PLANT = {
  leaf: [
    [0.16, 0.34, 0.13],
    [0.2, 0.4, 0.15],
    [0.25, 0.46, 0.18],
    [0.13, 0.28, 0.11],
  ],
  // flowers: petal colour, centre colour, petals, petal length, cup (petals tilt up)
  kinds: [
    { p: [0.96, 0.95, 0.9], c: [0.98, 0.78, 0.1], n: 11, l: 0.05, cup: 0.15 }, // daisy
    { p: [0.98, 0.45, 0.08], c: [0.35, 0.2, 0.05], n: 4, l: 0.05, cup: 0.7 }, // poppy
    { p: [0.85, 0.12, 0.16], c: [0.95, 0.8, 0.3], n: 5, l: 0.04, cup: 0.35 }, // geranium red
    { p: [0.98, 0.82, 0.12], c: [0.8, 0.45, 0.05], n: 8, l: 0.042, cup: 0.3 }, // marigold
    { p: [0.95, 0.55, 0.7], c: [0.98, 0.9, 0.4], n: 7, l: 0.045, cup: 0.25 }, // pink cosmos
  ],
};
// a leaf or a petal: a pointed diamond, its base at the origin pointing along +x, tilted up by `up`
function leafTri(len, wid, yaw, up, x, y, z) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    cu = Math.cos(up),
    su = Math.sin(up),
    P = (a, b) => {
      // a: along the leaf, b: across it
      const ax = a * cu,
        ay = a * su;
      return [x + ax * c - b * s, y + ay, z - ax * s - b * c];
    },
    tip = P(len, 0),
    l = P(len * 0.45, wid / 2),
    r = P(len * 0.45, -wid / 2),
    o = P(0, 0);
  return [...o, ...l, ...tip, ...o, ...tip, ...r];
}
function dressParts(parts, kind, x, z, rnd, s = 1) {
  // tri: flat triangles (x,y,z…), a colour, how much they sway
  const tris = (P, col, sw = 1) => parts.push({ P, col, sw });
  const geo = (g, col, px, py, pz, sx = 1, sy = 1, sz = 1, sw = 0, jit = 0) => {
    g = g.index ? g.toNonIndexed() : g;
    const a = g.attributes.position,
      P = [];
    for (let i = 0; i < a.count; i++) {
      const j = jit ? 1 + (rnd() - 0.5) * jit : 1;
      P.push(px + a.getX(i) * sx * j, py + a.getY(i) * sy * j, pz + a.getZ(i) * sz * j);
    }
    tris(P, col, sw);
  };
  const leafy = (n, cx, cy, cz, r, ry) => {
    // leaves scattered over the surface of a rounded bush, pointing outwards
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU,
        e = (rnd() - 0.2) * 1.2,
        px = cx + Math.cos(a) * Math.cos(e) * r,
        pz = cz + Math.sin(a) * Math.cos(e) * r,
        py = cy + Math.sin(e) * ry;
      tris(leafTri(0.07 + rnd() * 0.05, 0.035, -a, e + 0.3, px, py, pz), PLANT.leaf[(rnd() * 4) | 0], 0.6);
    }
  };
  const flower = (fx, fz, h, K) => {
    // a stem, two leaves, the head: petals round a centre
    const lean = (rnd() - 0.5) * 0.12,
      tx = fx + lean,
      tz = fz + (rnd() - 0.5) * 0.12;
    tris(
      [fx - 0.005, 0, fz, fx + 0.005, 0, fz, tx, h, tz, fx, 0, fz - 0.005, fx, 0, fz + 0.005, tx, h, tz],
      [0.22, 0.4, 0.16],
      1,
    );
    for (let k = 0; k < 2; k++)
      tris(leafTri(0.08, 0.03, rnd() * TAU, 0.5, fx + lean * 0.3, h * 0.3, fz), PLANT.leaf[(rnd() * 4) | 0], 1);
    const yaw0 = rnd() * TAU;
    for (let k = 0; k < K.n; k++)
      tris(leafTri(K.l * (0.9 + rnd() * 0.2), K.l * 0.6, yaw0 + (k / K.n) * TAU, K.cup, tx, h, tz), K.p, 1);
    geo(new THREE.OctahedronGeometry(K.l * 0.35, 0), K.c, tx, h + 0.006, tz, 1, 0.6, 1, 1);
  };
  const clump = (cx, cz, n, rad, hmin, hmax) => {
    const K = PLANT.kinds[(rnd() * PLANT.kinds.length) | 0];
    // a low mound of foliage under the flowers
    for (let i = 0; i < n * 2; i++)
      tris(
        leafTri(0.14, 0.06, rnd() * TAU, 0.25 + rnd() * 0.5, cx + (rnd() - 0.5) * rad, 0.01, cz + (rnd() - 0.5) * rad),
        PLANT.leaf[(rnd() * 4) | 0],
        0.5,
      );
    for (let i = 0; i < n; i++) flower(cx + (rnd() - 0.5) * rad, cz + (rnd() - 0.5) * rad, lerp(hmin, hmax, rnd()), K);
  };
  if (kind === 'shrub') {
    // boxwood: two or three rounded bushes, each a lumpy core thick with leaves
    const n = 2 + ((rnd() * 2) | 0);
    for (let i = 0; i < n; i++) {
      const r = 0.38 * s * (0.75 + rnd() * 0.45),
        bx = x + (rnd() - 0.5) * 0.7 * s,
        bz = z + (rnd() - 0.5) * 0.6 * s;
      geo(new THREE.IcosahedronGeometry(r * 0.92, 1), PLANT.leaf[3], bx, r * 0.75, bz, 1, 0.85, 1, 0.15, 0.28);
      leafy(110, bx, r * 0.75, bz, r, r * 0.8);
    }
    clump(x, z - 0.55 * s, 7, 0.5, 0.15, 0.3);
  } else if (kind === 'conifer') {
    // a clipped conifer: a short trunk, tiers of jagged needled cones, darker inside, lighter at the tips
    geo(new THREE.CylinderGeometry(0.05, 0.07, 0.35, 6), [0.3, 0.2, 0.12], x, 0.17, z);
    const T = 5;
    for (let t = 0; t < T; t++) {
      const y0 = 0.2 + t * 0.28 * s,
        r = 0.5 * s * (1 - t / (T + 0.6)),
        col = t % 2 ? [0.1, 0.25, 0.14] : [0.13, 0.3, 0.17];
      geo(new THREE.ConeGeometry(r, 0.55 * s, 11, 2, true), col, x, y0 + 0.27 * s, z, 1, 1, 1, 0.25 * (t + 1), 0.22);
      for (let k = 0; k < 26; k++) {
        const a = rnd() * TAU;
        tris(
          leafTri(0.1 * s, 0.025, -a, -0.5, x + Math.cos(a) * r * 0.85, y0 + 0.05, z + Math.sin(a) * r * 0.85),
          [0.16, 0.36 + rnd() * 0.08, 0.2],
          0.3 * (t + 1),
        );
      }
    }
    clump(x + 0.4, z - 0.45, 5, 0.35, 0.1, 0.22);
  } else if (kind === 'planter') {
    // a timber planter (boards with dark joints, corner posts), dark soil, geraniums and trailing ivy over the front
    const wd = 0.9,
      dp = 0.55,
      ht = 0.4,
      wood = [0.5, 0.35, 0.21],
      dark = [0.32, 0.22, 0.13];
    for (let b = 0; b < 3; b++) {
      const y = 0.07 + b * 0.13;
      for (const [sx, sz, w, d] of [
        [0, -dp / 2, wd, 0.04],
        [0, dp / 2, wd, 0.04],
        [-wd / 2, 0, 0.04, dp],
        [wd / 2, 0, 0.04, dp],
      ])
        geo(new THREE.BoxGeometry(w, 0.115, d), b % 2 ? wood : [0.55, 0.38, 0.23], x + sx, y, z + sz);
    }
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        geo(new THREE.BoxGeometry(0.07, ht + 0.04, 0.07), dark, x + (sx * wd) / 2, (ht + 0.04) / 2, z + (sz * dp) / 2);
    geo(new THREE.BoxGeometry(wd - 0.06, 0.02, dp - 0.06), [0.17, 0.12, 0.08], x, ht - 0.04, z);
    const K = PLANT.kinds[2 + ((rnd() * 3) | 0)];
    for (let i = 0; i < 14; i++) {
      const fx = x + (rnd() - 0.5) * (wd - 0.15),
        fz = z + (rnd() - 0.5) * (dp - 0.15);
      for (let k = 0; k < 3; k++)
        tris(leafTri(0.09, 0.07, rnd() * TAU, 0.3, fx, ht - 0.02, fz), PLANT.leaf[(rnd() * 3) | 0], 0.8);
      flower(fx, fz, ht + 0.1 + rnd() * 0.12, K);
    }
    // ivy: strings of small leaves spilling over the front and sides
    for (let i = 0; i < 7; i++) {
      let px = x + (rnd() - 0.5) * wd,
        pz = z - dp / 2 - 0.02,
        py = ht;
      for (let k = 0; k < 6; k++) {
        tris(leafTri(0.05, 0.04, rnd() * TAU, -1.2 + rnd() * 0.6, px, py, pz), [0.12, 0.3 + rnd() * 0.08, 0.12], 0.6);
        py -= 0.05 + rnd() * 0.03;
        pz -= 0.008;
        px += (rnd() - 0.5) * 0.04;
      }
    }
  } else if (kind === 'grasses') {
    // ornamental grass: a fountain of arching blades, a few plumes
    for (let i = 0; i < 70; i++) {
      const a = rnd() * TAU,
        l = (0.45 + rnd() * 0.35) * s,
        bx = x + (rnd() - 0.5) * 0.15,
        bz = z + (rnd() - 0.5) * 0.15,
        mx = bx + Math.cos(a) * l * 0.25,
        mz = bz + Math.sin(a) * l * 0.25,
        tx = bx + Math.cos(a) * l * 0.6,
        tz = bz + Math.sin(a) * l * 0.6,
        w = 0.012,
        col = [0.42 + rnd() * 0.1, 0.5 + rnd() * 0.1, 0.25];
      tris(
        [bx - w, 0, bz, bx + w, 0, bz, mx, l * 0.75, mz, mx - w, l * 0.75, mz, mx + w, l * 0.75, mz, tx, l * 0.55, tz],
        col,
        1,
      );
    }
    for (let i = 0; i < 6; i++)
      geo(
        new THREE.ConeGeometry(0.03, 0.18, 5),
        [0.85, 0.78, 0.6],
        x + (rnd() - 0.5) * 0.3,
        0.75 * s,
        z + (rnd() - 0.5) * 0.3,
        1,
        1,
        1,
        1.2,
      );
  } else if (kind === 'flowers') clump(x, z, 11, 0.45, 0.18, 0.42);
}
function dressMesh(parts) {
  const P = [],
    C = [],
    K = [];
  for (const { P: p, col, sw } of parts)
    for (let i = 0; i < p.length; i += 3) {
      P.push(p[i], p[i + 1], p[i + 2]);
      // a little shade at the bottom of each plant (it's darker in among the leaves)
      const sh = 0.72 + 0.28 * Math.min(1, Math.max(0, p[i + 1]) / 0.5);
      C.push(col[0] * sh, col[1] * sh, col[2] * sh);
      K.push(sw * Math.max(0, p[i + 1]));
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 1));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, dressM);
  m.castShadow = m.receiveShadow = true;
  return m;
}
// dress a fence: wings at each end, flowers along the foot of the take-off side of a solid fence
function dress(g, type, W, front, rnd) {
  const parts = [],
    pick = rnd(),
    wing = pick < 0.3 ? 'shrub' : pick < 0.55 ? 'planter' : pick < 0.8 ? 'conifer' : 'grasses';
  for (const s of [-1, 1]) {
    const wx = s * (W / 2 + 1.05);
    dressParts(parts, wing, wx, 0.2, rnd, 0.9 + rnd() * 0.3);
    // and a few flowers at its foot, towards the track
    if (wing !== 'planter') dressParts(parts, 'flowers', wx - s * 0.2, -0.45, rnd);
  }
  if (/^(table|wall|coop|skinny|log|barrels|hedge|corner)$/.test(type) && rnd() < 0.75) {
    // a bed along the foot of the face: clumps every 60 cm or so, in two staggered rows
    const n = Math.max(3, Math.round(W / 0.6));
    for (let i = 0; i < n; i++)
      dressParts(parts, 'flowers', -W / 2 + 0.3 + ((W - 0.6) * i) / (n - 1), front - 0.22 - (i % 2) * 0.22, rnd);
  }
  if (parts.length) g.add(dressMesh(parts));
}

/* ---------- the fences ---------- */
// a ground line: a pole lying on the ground in front of an upright, so the horse can judge where to take off
function groundLine(g, W, z, r = 0.09) {
  const l = cyl(r, r, W + 0.2, wood2, 10);
  l.rotation.z = Math.PI / 2;
  l.position.set(0, r * 0.75, z);
  g.add(l);
}
// Corner: two timber arms meeting at a point, jumped across the narrow end, square to the line that bisects them, close
// to the flag. Its spread grows the further from the point it's jumped: too wide and the horse can't make the spread,
// past the flag it runs out. The fence's centre and width (W) are the jumpable stretch, between the flag (at the spread
// the level allows) and where the spread gets bigger than a horse can stand off and jump.
function cornerDims(deg, lv) {
  const th = Math.tan(((deg / 2) * Math.PI) / 180),
    d0 = lv.cSpread[0] / (2 * th),
    d1 = lv.cSpread[1] / (2 * th);
  return { th, d0, d1, dEnd: d1 + 1.8, W: d1 - d0 };
}
function buildCorner(h, ex, lv, rnd) {
  const g = new THREE.Group(),
    C = cornerDims(ex.deg, lv),
    dc = (C.d0 + C.d1) / 2,
    side = ex.side,
    ax = side * dc, // the point
    boarded = ex.deg < 40; // Novice corners are boarded in (a solid top), higher levels open timber
  const arm = (zs, top) => {
    // from the point (d = 0) out to the arm's end
    const ex0 = side * (dc - C.dEnd),
      ez = zs * C.dEnd * C.th,
      len = Math.hypot(ex0 - ax, ez),
      ang = Math.atan2(ez, ex0 - ax);
    for (const [y, r] of top
      ? [
          [h - 0.09, 0.1],
          [h * 0.5, 0.085],
        ]
      : [[h - 0.09, 0.1]]) {
      const rl = cyl(r, r, len + 0.15, wood2, 10);
      rl.rotation.set(0, -ang, Math.PI / 2);
      rl.position.set((ax + ex0) / 2, y, ez / 2);
      g.add(rl);
    }
    for (const t of [0.5, 1]) {
      const p = cyl(0.1, 0.11, h + 0.1, wood, 8);
      p.position.set(lerp(ax, ex0, t), (h + 0.1) / 2 - 0.05, ez * t);
      g.add(p);
    }
    return { ex0, ez, len, ang };
  };
  const A = arm(-1, !boarded),
    B = arm(1, !boarded);
  const pt = cyl(0.13, 0.14, h + 0.15, wood, 8);
  pt.position.set(ax, (h + 0.15) / 2 - 0.05, 0);
  g.add(pt);
  if (boarded) {
    // a solid deck between the arms, the front and back faces boarded, a ground rail along the front
    const s = new THREE.Shape();
    s.moveTo(ax, 0);
    s.lineTo(A.ex0, A.ez);
    s.lineTo(B.ex0, B.ez);
    s.closePath();
    const top = new THREE.ShapeGeometry(s);
    top.rotateX(Math.PI / 2);
    const tm = new THREE.Mesh(uvMeters(top), deckM);
    tm.position.y = h - 0.02;
    tm.receiveShadow = tm.castShadow = true;
    g.add(tm);
    for (const R of [A, B]) {
      const f = boards(R.len, h, 0.06, 0, h / 2 - 0.05, 0, boardDkM);
      f.rotation.y = -R.ang;
      f.position.set((ax + R.ex0) / 2, h / 2 - 0.05, R.ez / 2);
      g.add(f);
    }
  } else {
    // a ground line under the front arm
    const gl = cyl(0.09, 0.09, A.len, wood2, 10);
    gl.rotation.set(0, -A.ang, Math.PI / 2);
    gl.position.set((ax + A.ex0) / 2, 0.08, A.ez / 2 - 0.25);
    g.add(gl);
  }
  // a shrub filling the point (it also stops a horse trying to jump the very tip)
  const parts = [];
  dressParts(parts, 'shrub', ax + side * 0.6, 0, rnd, 1.1);
  dressParts(parts, 'flowers', ax - side * 0.4, -0.5, rnd);
  g.add(dressMesh(parts));
  g.userData.corner = { side, d0: C.d0, d1: C.d1, dEnd: C.dEnd, th: C.th, dc };
  return g;
}
// an arrowhead: a narrow brush with a boarded wedge in front of it, pointing at the horse
function buildArrow(h, W, rnd) {
  const g = new THREE.Group(),
    fb = h - 0.14,
    z0 = -0.5,
    tip = z0 - Math.min(1.3, 0.6 + W * 0.3),
    lo = 0.3;
  brushBox(g, W, h, -0.5, 0.5, rnd);
  const v = [
      [0, -0.3, tip - 0.08], // 0 tip, foot
      [0, lo, tip], // 1 tip, top
      [-W / 2, -0.3, z0], // 2
      [-W / 2, fb, z0], // 3
      [W / 2, -0.3, z0], // 4
      [W / 2, fb, z0], // 5
    ],
    tri = [
      [0, 2, 3],
      [0, 3, 1],
      [0, 1, 5],
      [0, 5, 4],
      [1, 3, 5],
    ],
    P = [];
  for (const t of tri) for (const k of t) P.push(...v[k]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  const m = new THREE.Mesh(uvMeters(geo), deckM);
  m.castShadow = m.receiveShadow = true;
  g.add(m);
  return g;
}
// a hedge: clipped green, its top and faces shaggy with leafy shoots
function buildHedge(g, W, h, rnd) {
  g.add(box(W, h + 0.2, 1.3, hedgeM, 0, (h - 0.2) / 2, 0));
  const parts = [];
  twigs(parts, -W / 2 + 0.05, W / 2 - 0.05, -0.6, 0.6, h - 0.25, h + 0.12, W * 260, rnd, { green: true, ragged: 0.15 });
  for (const zs of [-1, 1])
    twigs(parts, -W / 2 + 0.05, W / 2 - 0.05, zs * 0.62, zs * 0.68, 0, h, W * 90, rnd, {
      green: true,
      lean: zs * 0.25,
      ragged: 0.3,
    });
  const bm = brushMesh(parts);
  g.add(bm);
  (g.userData.brush = g.userData.brush || []).push(bm.userData.hit);
}
// a narrow round-top ("skinny") with brush shoulders flaring back from each side, so the horse lines up on it
function buildSkinny(h, W, rnd) {
  const g = new THREE.Group(),
    pts = [];
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI;
    pts.push([Math.cos(a) * 0.75, h - 0.35 + Math.sin(a) * 0.35]);
  }
  g.add(profile([[0.85, -0.3], ...pts, [-0.85, -0.3]], W));
  const parts = [];
  for (const s of [-1, 1])
    twigs(parts, s * (W / 2 + 0.05), s * (W / 2 + 0.9), -0.4, 0.6, 0, 0.75, 90, rnd, { green: true, ragged: 0.25 });
  g.add(brushMesh(parts));
  return g;
}
// Trakehner: a big log (at least 45 cm thick) slung across between trestles over a ditch, a ground line at the ditch's
// front edge defining the take-off. At Novice the ditch is just a scoop.
function buildTrak(h, W, ex) {
  const g = new THREE.Group(),
    r = 0.25;
  const lg = cyl(r, r * 0.93, W + 0.6, barkM, 16);
  lg.rotation.z = Math.PI / 2;
  lg.position.y = h - r;
  g.add(lg);
  logEnds(g, W + 0.6, r, r * 0.93, h - r);
  for (const s of [-1, 1]) {
    // a trestle: two legs in an A each side, the log in its crook
    for (const zs of [-1, 1]) {
      const leg = cyl(0.08, 0.09, h + 0.4, wood, 8);
      leg.position.set(s * (W / 2 + 0.05), (h + 0.4) / 2 - 0.2, zs * 0.3);
      leg.rotation.x = zs * 0.32;
      g.add(leg);
    }
  }
  ditchPit(g, W + 0.2, -ex.dw / 2, ex.dw / 2, ex.dd, ex.dd > 0.4);
  groundLine(g, W, -ex.dw / 2 - 0.15, 0.11);
  return g;
}
// triple brush: three brush boxes stepping up and widening from front to back (two at Novice), an arrowhead to a horse
// coming at it; jumped over its back (the fence's width), and so a narrow
function buildTBrush(h, lv, rnd) {
  const g = new THREE.Group(),
    [wf, wb] = lv.tbrush,
    n = lv === LEVELS.novice ? 2 : 3,
    bs = lv === LEVELS.novice ? 0.9 : lv === LEVELS.advanced ? 1.83 : 1.68;
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 1 : i / (n - 1),
      w = lerp(wf, wb, t),
      hh = lerp(0.45, h, t),
      z = lerp(-bs / 2, bs / 2, t);
    const sub = new THREE.Group();
    brushBox(sub, w, hh, z - 0.3, z + 0.3, rnd, { top: 0.22 });
    g.add(sub);
    (g.userData.brush = g.userData.brush || []).push(...sub.userData.brush);
  }
  return g;
}
// ditch and brush (a Weldon's wall): a brush fence with a ditch in front of it
function buildDBrush(h, W, lv, rnd) {
  const g = new THREE.Group(),
    nov = lv === LEVELS.novice,
    dw = nov ? 0.5 : 1.2;
  brushBox(g, W, h, -0.45, 0.45, rnd);
  ditchPit(g, W, -0.5 - dw, -0.55, nov ? 0.3 : 0.6, !nov);
  groundLine(g, W, -0.65 - dw, 0.1);
  return g;
}
// a log in the water: a stout log on low trestles, jumped from the water and landing in it
function buildWLog(h, W) {
  const g = new THREE.Group(),
    r = 0.22;
  const lg = cyl(r, r * 0.94, W, barkM, 14);
  lg.rotation.z = Math.PI / 2;
  lg.position.y = h - r;
  g.add(lg);
  logEnds(g, W, r, r * 0.94, h - r, 14);
  for (const s of [-1, 1]) {
    const p = box(0.22, h, 0.22, wood, s * (W / 2 - 0.3), h / 2 - 0.1, 0);
    g.add(p);
  }
  return g;
}
// what the HUD calls a fence
const FENCE_NAMES = {
  triple: 'triple bar',
  arrow: 'arrowhead',
  trak: 'trakehner',
  tbrush: 'triple brush',
  dbrush: 'ditch & brush',
  wout: 'step out of the water',
  wlog: 'log in the water',
  step: 'drop into the water',
  ditch: 'open ditch',
};
const fenceName = f =>
  f.coffin ? (f.type === 'ditch' ? 'coffin ditch' : 'coffin rails') : FENCE_NAMES[f.type] || f.type;
// how deep a fence is, front to back, at the height the horse must clear: it has to be over all of it
function fenceDepth(type, h, lv) {
  return (
    {
      table: 1.6,
      triple: 1.5,
      hedge: 1.2,
      wall: 0.7,
      brush: 0.8,
      bullfinch: 0.8,
      dbrush: 0.8,
      arrow: 0.8,
      skinny: 0.9,
      coop: 0.3,
      trak: 0.45,
      wlog: 0.4,
      log: h * 0.8,
      barrels: h * 0.8,
      tbrush: lv === LEVELS.novice ? 0.9 : lv === LEVELS.advanced ? 1.83 : 1.68,
    }[type] || 0
  );
}
