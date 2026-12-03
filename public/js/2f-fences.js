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
  dressM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });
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
// what a course builder plants round a fence: a shrub or a planter of flowers at each wing, flowers along the foot of a
// solid face (it shows the horse where the ground is), so it reads the fence. One merged mesh per fence.
function dressParts(parts, kind, x, z, rnd, s = 1) {
  const add = (geo, col, px, py, pz, sx = 1, sy = 1, sz = 1) => {
    geo.scale(sx, sy, sz);
    geo.translate(px, py, pz);
    parts.push([geo, col]);
  };
  const FLOW = [
    [0.86, 0.17, 0.2],
    [0.98, 0.78, 0.2],
    [0.95, 0.95, 0.92],
    [0.62, 0.38, 0.85],
    [0.95, 0.5, 0.15],
  ];
  if (kind === 'shrub') {
    const n = 2 + ((rnd() * 2) | 0);
    for (let i = 0; i < n; i++)
      add(
        new THREE.IcosahedronGeometry(0.42 * s * (0.8 + rnd() * 0.4), 0),
        [0.18 + rnd() * 0.06, 0.34 + rnd() * 0.08, 0.14],
        x + (rnd() - 0.5) * 0.6 * s,
        0.3 * s,
        z + (rnd() - 0.5) * 0.6 * s,
        1,
        0.85,
        1,
      );
  } else if (kind === 'conifer') {
    add(new THREE.ConeGeometry(0.42 * s, 1.5 * s, 7), [0.12, 0.27, 0.15], x, 0.75 * s, z);
  } else if (kind === 'planter') {
    add(new THREE.BoxGeometry(0.8, 0.35, 0.55), [0.45, 0.31, 0.19], x, 0.17, z);
    const col = FLOW[(rnd() * FLOW.length) | 0];
    for (let i = 0; i < 9; i++)
      add(
        new THREE.IcosahedronGeometry(0.09, 0),
        i % 3 ? col : [0.25, 0.45, 0.2],
        x + (rnd() - 0.5) * 0.65,
        0.4 + rnd() * 0.08,
        z + (rnd() - 0.5) * 0.4,
      );
  } else if (kind === 'flowers') {
    const col = FLOW[(rnd() * FLOW.length) | 0];
    add(new THREE.IcosahedronGeometry(0.16, 0), [0.24, 0.42, 0.18], x, 0.08, z, 1.3, 0.6, 1);
    for (let i = 0; i < 3; i++)
      add(new THREE.IcosahedronGeometry(0.06, 0), col, x + (rnd() - 0.5) * 0.3, 0.16, z + (rnd() - 0.5) * 0.2);
  }
}
function dressMesh(parts) {
  const P = [],
    N = [],
    C = [];
  for (const [g0, col] of parts) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    g.computeVertexNormals();
    const p = g.attributes.position,
      n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      P.push(p.getX(i), p.getY(i), p.getZ(i));
      N.push(n.getX(i), n.getY(i), n.getZ(i));
      C.push(col[0], col[1], col[2]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  const m = new THREE.Mesh(g, dressM);
  m.castShadow = m.receiveShadow = true;
  return m;
}
// dress a fence: wings at each end, flowers along the foot of the take-off side of a solid fence
function dress(g, type, W, front, rnd) {
  const parts = [],
    wing = rnd() < 0.5 ? 'shrub' : rnd() < 0.5 ? 'planter' : 'conifer';
  for (const s of [-1, 1]) dressParts(parts, wing, s * (W / 2 + 1.05), 0.2, rnd, 0.9 + rnd() * 0.3);
  if (/^(table|wall|coop|skinny|log|barrels|hedge|corner)$/.test(type) && rnd() < 0.7) {
    const n = Math.max(2, Math.round(W / 1.1));
    for (let i = 0; i < n; i++)
      dressParts(parts, 'flowers', -W / 2 + 0.4 + ((W - 0.8) * i) / (n - 1), front - 0.25, rnd);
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
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.CircleGeometry(r, 16), wood2);
    e.position.set(s * (W / 2 + 0.3), h - r, 0);
    e.rotation.y = (s * Math.PI) / 2;
    g.add(e);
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
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.CircleGeometry(r, 14), wood2);
    e.position.set((s * W) / 2, h - r, 0);
    e.rotation.y = (s * Math.PI) / 2;
    g.add(e);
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
