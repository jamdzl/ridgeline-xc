// Ridgeline Cross-Country — Horse shape: the sculpted distance field, breed reshaping (warps and thickness), anatomy
// labels, skin weights, the surface mesh, and where hair and eyes sit.
// Scripts load in order (1-…8) and share one scope; see README.
// base horse space -> breed space. region: 'b' body/legs/tail, 'n' neck, 'h' head
// The sculpted horse (tools/horse-sculpt) arrives as a baked distance field with body-part labels, in base
// coordinates; ?horse=classic keeps the older horse built from rounded primitives, for comparison.
const SCULPT = typeof HFIELD !== 'undefined' && !/horse=classic/.test(location.search);
const LEG_Y = 1.02,
  NECK0 = SCULPT ? [0, 1.35, 0.45] : [0, 1.3, 0.55],
  POLL = SCULPT ? [0, 2.1, 1.0] : [0, 1.98, 0.98];
let SH = BREEDS.thoroughbred.sh;
// base-coordinate landmarks that differ between the two horses
const KA = SCULPT
  ? {
      earY: [2.12, 2.18],
      headZ: [0.92, 1.02],
      nk0: [1.35, 0.45],
      nkD: [0.806, 0.591],
      nkL: 0.93,
      eye: [0.09, 1.975, 1.09],
      earTip: [2.19, 2.26],
      mane: [0.12, 1.0, 1.6, 2.14, 0.94],
      eyeP: [0.25, 1.975, 1.09],
      fore: [0, 2.14, 1.05],
      tailR: [0, 1.46, -0.95],
      hoofZ: [0.462, -0.665],
      FP: [0, 2.09, 1.02],
      FM: [0, 1.72, 1.29],
    }
  : {
      earY: [2.05, 2.11],
      headZ: [0.9, 1.02],
      nk0: [1.3, 0.55],
      nkD: [0.6, 0.4],
      nkL: 0.524,
      eye: [0.09, 1.935, 1.105],
      earTip: [2.17, 2.25],
      mane: [0.38, 0.98, 1.62, 2.06, 0.93],
      eyeP: [0.25, 1.935, 1.105],
      fore: [0, 2.05, 1.0],
      tailR: [0, 1.47, -0.92],
      hoofZ: [0.59, -0.66],
      FP: [0, 1.99, 1.0],
      FM: [0, 1.61, 1.46],
    };
function Wp(p, rg) {
  let x = p[0],
    y = p[1],
    z = p[2];
  if (rg !== 'b') {
    const k = SH.neckL;
    let q = [NECK0[0] + (x - NECK0[0]) * k, NECK0[1] + (y - NECK0[1]) * k, NECK0[2] + (z - NECK0[2]) * k];
    if (rg === 'h') {
      const pl = [
          NECK0[0] + (POLL[0] - NECK0[0]) * k,
          NECK0[1] + (POLL[1] - NECK0[1]) * k,
          NECK0[2] + (POLL[2] - NECK0[2]) * k,
        ],
        h = SH.headL;
      q = [pl[0] + (x - POLL[0]) * h, pl[1] + (y - POLL[1]) * h, pl[2] + (z - POLL[2]) * h];
    }
    x = q[0];
    y = q[1];
    z = q[2];
  }
  const xs = rg === 'b' ? SH.wid : rg === 'n' ? Math.sqrt(SH.wid) : 1,
    yy = y <= LEG_Y ? y * SH.leg : LEG_Y * SH.leg + (y - LEG_Y);
  return [x * xs * SH.S, yy * SH.S, z * SH.len * SH.S];
}
function Winv(p, rg) {
  let x = p[0] / SH.S,
    y = p[1] / SH.S,
    z = p[2] / SH.S / SH.len;
  const xs = rg === 'b' ? SH.wid : rg === 'n' ? Math.sqrt(SH.wid) : 1;
  x /= xs;
  y = y <= LEG_Y * SH.leg ? y / SH.leg : y - LEG_Y * SH.leg + LEG_Y;
  if (rg !== 'b') {
    const k = SH.neckL;
    if (rg === 'h') {
      const pl = [
          NECK0[0] + (POLL[0] - NECK0[0]) * k,
          NECK0[1] + (POLL[1] - NECK0[1]) * k,
          NECK0[2] + (POLL[2] - NECK0[2]) * k,
        ],
        h = SH.headL;
      x = POLL[0] + (x - pl[0]) / h;
      y = POLL[1] + (y - pl[1]) / h;
      z = POLL[2] + (z - pl[2]) / h;
    } else {
      x = NECK0[0] + (x - NECK0[0]) / k;
      y = NECK0[1] + (y - NECK0[1]) / k;
      z = NECK0[2] + (z - NECK0[2]) / k;
    }
  }
  return [x, y, z];
}
// a smooth version of the region warps (neck and head pivot on NECK0/POLL), so a single field can be reshaped per breed without seams
// the neck lengthens along its own axis without thickening, and the body-to-neck blend runs over a wide band so
// breeds whose body and neck scale differently still flow into each other with no ring at the base of the neck
const wNeck = q => sstep(-0.22, 0.26, q[1] - 1.6 + (q[2] - 0.05) * 0.9),
  wHead = q => sstep(0.94, 1.0, q[2]),
  NAX = [0, 0.806, 0.591];
function neckMap(q) {
  const k = SH.neckL,
    r = [q[0] - NECK0[0], q[1] - NECK0[1], q[2] - NECK0[2]],
    al = r[1] * NAX[1] + r[2] * NAX[2];
  return [q[0], q[1] + NAX[1] * al * (k - 1), q[2] + NAX[2] * al * (k - 1)];
}
function WpS(q) {
  const wn = wNeck(q);
  let m = q;
  if (wn > 0) {
    const n = neckMap(q),
      wh = wHead(q);
    let t = n;
    if (wh > 0) {
      const pl = neckMap(POLL),
        h = SH.headL,
        hh = [pl[0] + (q[0] - POLL[0]) * h, pl[1] + (q[1] - POLL[1]) * h, pl[2] + (q[2] - POLL[2]) * h];
      t = n.map((v, i) => v + (hh[i] - v) * wh);
    }
    m = q.map((v, i) => v + (t[i] - v) * wn);
  }
  const xn = SH.wid + (Math.sqrt(SH.wid) - SH.wid) * sstep(0.1, 0.5, q[1] - 1.6 + (q[2] - 0.05) * 0.9),
    xs = xn + (1 - xn) * wHead(q),
    y = m[1],
    yy = y <= LEG_Y ? y * SH.leg : LEG_Y * SH.leg + (y - LEG_Y);
  return [m[0] * xs * SH.S, yy * SH.S, m[2] * SH.len * SH.S];
}
function WinvS(p) {
  let q = Winv(p, 'b');
  for (let it = 0; it < 8; it++) {
    const w = WpS(q),
      e0 = w[0] - p[0],
      e1 = w[1] - p[1],
      e2 = w[2] - p[2];
    if (Math.abs(e0) + Math.abs(e1) + Math.abs(e2) < 2e-5) break;
    q = [q[0] - e0 / (SH.S * SH.wid), q[1] - e1 / (SH.S * (q[1] < LEG_Y ? SH.leg : 1)), q[2] - e2 / (SH.S * SH.len)];
  }
  return q;
}
const W_ = (p, rg) => (SCULPT ? WpS(p) : Wp(p, rg));
// the baked field: run-length decoded once at load
const HF = SCULPT
  ? (() => {
      const H = HFIELD,
        N = H.nx * H.ny * H.nz,
        un = s => {
          const r = atob(s),
            u = new Uint8Array(r.length);
          for (let i = 0; i < r.length; i++) u[i] = r.charCodeAt(i);
          return u;
        };
      const D = new Int8Array(N),
        L = new Uint8Array(N),
        d = un(H.d),
        l = un(H.l);
      let i = 0,
        o = 0;
      while (i < d.length) {
        const b = d[i++];
        if (b === 0 || b === 254) {
          const n = d[i] | (d[i + 1] << 8);
          i += 2;
          D.fill(b === 0 ? 126 : -126, o, o + n);
          o += n;
        } else D[o++] = b - 127;
      }
      i = 0;
      o = 0;
      while (i < l.length) {
        const v = l[i],
          n = l[i + 1] | (l[i + 2] << 8);
        i += 3;
        L.fill(v, o, o + n);
        o += n;
      }
      return { x0: H.x0, y0: H.y0, z0: H.z0, nx: H.nx, ny: H.ny, nz: H.nz, h: H.h, D, L };
    })()
  : null;
const HPART = [
  'body',
  'neck',
  'head',
  'muzzle',
  'nostril',
  'ear',
  'tail',
  'leg',
  'leg',
  'leg',
  'leg',
  'hoof',
  'hoof',
  'hoof',
  'hoof',
];
function hfD(x, y, z) {
  const H = HF,
    fx = (x - H.x0) / H.h,
    fy = (y - H.y0) / H.h,
    fz = (z - H.z0) / H.h;
  if (fx < 0 || fy < 0 || fz < 0 || fx >= H.nx - 1 || fy >= H.ny - 1 || fz >= H.nz - 1) return 0.063;
  const i = fx | 0,
    j = fy | 0,
    k = fz | 0,
    a = fx - i,
    b = fy - j,
    c = fz - k,
    nx = H.nx,
    nxy = nx * H.ny,
    o = i + nx * j + nxy * k,
    D = H.D;
  const v = (D[o] * (1 - a) + D[o + 1] * a) * (1 - b) + (D[o + nx] * (1 - a) + D[o + nx + 1] * a) * b,
    w =
      (D[o + nxy] * (1 - a) + D[o + nxy + 1] * a) * (1 - b) + (D[o + nxy + nx] * (1 - a) + D[o + nxy + nx + 1] * a) * b;
  return (v * (1 - c) + w * c) * 0.0005;
}
function hfL(x, y, z) {
  const H = HF,
    i = clamp(Math.round((x - H.x0) / H.h), 0, H.nx - 1),
    j = clamp(Math.round((y - H.y0) / H.h), 0, H.ny - 1),
    k = clamp(Math.round((z - H.z0) / H.h), 0, H.nz - 1);
  let v = H.L[i + H.nx * (j + H.ny * k)];
  if (v === 255) {
    let bd = 9,
      bv = 0;
    for (let dk = -2; dk <= 2; dk++)
      for (let dj = -2; dj <= 2; dj++)
        for (let di = -2; di <= 2; di++) {
          const ii = i + di,
            jj = j + dj,
            kk = k + dk;
          if (ii < 0 || jj < 0 || kk < 0 || ii >= H.nx || jj >= H.ny || kk >= H.nz) continue;
          const u = H.L[ii + H.nx * (jj + H.ny * kk)],
            dd = di * di + dj * dj + dk * dk;
          if (u !== 255 && dd < bd) {
            bd = dd;
            bv = u;
          }
        }
    v = bv;
  }
  return v;
}
const regionOf = part =>
  part === 'head' || part === 'muzzle' || part === 'ear' || part === 'nostril' ? 'h' : part === 'neck' ? 'n' : 'b';
// radius scale per role: x (side-to-side), y, z
function rk(role, rg, yc) {
  const s = SH,
    S = s.S;
  let kx = 1,
    ky = 1,
    kz = 1;
  if (rg === 'h') {
    kx = ky = kz = s.headL;
  } else if (rg === 'n') {
    kx = ky = kz = s.bulk * (role === 'crest' ? s.crest || 1 : 1);
    kx *= Math.sqrt(s.wid);
  } else if (role === 'leg') {
    kx = kz = s.legT;
    ky = yc < LEG_Y ? s.leg : 1;
  } else {
    kx = s.wid * s.bulk;
    ky = s.bulk;
    kz = s.bulk * s.len;
    if (role === 'hq') {
      kx *= s.hq;
      ky *= s.hq;
      kz *= s.hq;
    }
  }
  return [kx * S, ky * S, kz * S];
}
let gT,
  gN,
  gH,
  gE0,
  gE1,
  gTl,
  gL,
  NOS,
  NOSZ,
  BW,
  LEGJ,
  MANE,
  EYES,
  FORELOCK,
  TAILROOT,
  FEATHER = [];
function defineAnatomy(B) {
  SH = B.sh;
  GRP.length = 0;
  PR.length = 0;
  gT = grp(0.13);
  gN = grp(0.09);
  gH = grp(0.06);
  gE0 = grp(0.02);
  gE1 = grp(0.02);
  gTl = grp(0.04);
  gL = [0, 1, 2, 3].map(() => grp(0.045));
  const E = (g, tag, c, r, role) => {
    const rg = regionOf(tag.part),
      k = rk(role || tag.part, rg, c[1]),
      cc = Wp(c, rg),
      rr = [r[0] * k[0], r[1] * k[1], r[2] * k[2]];
    addP(g, {
      t: 0,
      tag,
      c: cc,
      r: rr,
      lo: [cc[0] - rr[0], cc[1] - rr[1], cc[2] - rr[2]],
      hi: [cc[0] + rr[0], cc[1] + rr[1], cc[2] + rr[2]],
    });
  };
  const C = (g, tag, a, b, r1, r2, sx = 1, role) => {
    const rg = regionOf(tag.part),
      k = rk(role || tag.part, rg, (a[1] + b[1]) / 2),
      kr = (k[0] + k[2]) / 2,
      A = Wp(a, rg),
      Bb = Wp(b, rg),
      R1 = r1 * kr,
      R2 = r2 * kr,
      R = Math.max(R1, R2),
      ba = [Bb[0] - A[0], Bb[1] - A[1], Bb[2] - A[2]];
    addP(g, {
      t: 1,
      tag,
      a: A,
      b: Bb,
      r1: R1,
      r2: R2,
      sx: (sx * k[0]) / kr,
      ba,
      bb2: ba[0] ** 2 + ba[1] ** 2 + ba[2] ** 2,
      lo: [0, 1, 2].map(i => Math.min(A[i], Bb[i]) - R),
      hi: [0, 1, 2].map(i => Math.max(A[i], Bb[i]) + R),
    });
  };
  const b = tg('body');
  E(gT, b, [0, 1.28, 0], [0.3, 0.36, 0.62]);
  E(gT, b, [0, 1.25, 0.47], [0.27, 0.37, 0.34]);
  E(gT, b, [0, 1.1, 0.61], [0.19, 0.2, 0.17]);
  E(gT, b, [0, 1.5, 0.4], [0.12, 0.15, 0.3]);
  E(gT, b, [0, 1.45, -0.12], [0.22, 0.14, 0.48]);
  E(gT, b, [0, 1.39, -0.55], [0.3, 0.29, 0.35], 'hq');
  E(gT, b, [0, 1.21, -0.7], [0.26, 0.3, 0.22], 'hq');
  E(gT, b, [0, 1.04, -0.02], [0.26, 0.21, 0.5]);
  for (const s of [-1, 1]) E(gT, b, [s * 0.13, 1.3, 0.47], [0.13, 0.3, 0.17]); // shoulders
  const n = tg('neck');
  C(gN, n, [0, 1.3, 0.55], [0, 1.9, 0.95], 0.27, 0.115, 0.62);
  C(gN, n, [0, 1.58, 0.44], [0, 2.0, 0.88], 0.11, 0.072, 0.55, 'crest');
  const h = tg('head'),
    m = tg('muzzle'),
    dish = (SH.dish || 0) * 1.6;
  C(gH, h, [0, 1.99, 1.0], [0, 1.62, 1.46], 0.112, 0.08 - 0.016 * dish, 0.74);
  E(gH, h, [0, 1.86, 1.0], [0.1, 0.125, 0.12]);
  E(gH, h, [0, 1.965, 1.085], [0.098 + 0.012 * dish, 0.075 + 0.014 * dish, 0.1 + 0.012 * dish]);
  C(gH, h, [0, 1.79, 1.05], [0, 1.555, 1.39], 0.085, 0.062 - 0.008 * dish, 0.82);
  E(gH, m, [0, 1.575, 1.47], [0.068 * (1 - 0.1 * dish), 0.088 * (1 - 0.12 * dish), 0.092 * (1 - 0.1 * dish)]);
  E(gH, m, [0, 1.51, 1.425], [0.05, 0.042, 0.068 * (1 - 0.1 * dish)]);
  C(gE0, tg('ear'), [0.058, 2.05, 0.99], [0.085, 2.24, 0.962], 0.036, 0.01, 0.75);
  C(gE1, tg('ear'), [-0.058, 2.05, 0.99], [-0.085, 2.24, 0.962], 0.036, 0.01, 0.75);
  C(gTl, tg('tail'), [0, 1.6, -0.74], [0, 1.47, -0.92], 0.068, 0.045);
  [0, 1, 2, 3].forEach(i => {
    const s = i % 2 ? -1 : 1,
      g = gL[i],
      L = tg('leg', i),
      hf = tg('hoof', i);
    if (i < 2) {
      const x = s * 0.17;
      E(g, L, [x, 1.0, 0.47], [0.085, 0.1, 0.1]);
      C(g, L, [x, 1.05, 0.53], [x, 0.56, 0.545], 0.1, 0.06);
      E(g, L, [x, 0.86, 0.535], [0.074, 0.17, 0.088]);
      E(g, L, [x, 0.53, 0.55], [0.057, 0.07, 0.062]);
      C(g, L, [x, 0.5, 0.548], [x, 0.19, 0.537], 0.047, 0.042);
      E(g, L, [x, 0.165, 0.533], [0.052, 0.058, 0.062]);
      C(g, L, [x, 0.16, 0.536], [x, 0.078, 0.57], 0.041, 0.045);
      C(g, hf, [x, 0.07, 0.578], [x, 0.02, 0.6], 0.054, 0.07);
    } else {
      const x = s * 0.18;
      E(g, L, [x * 0.92, 1.12, -0.55], [0.13, 0.25, 0.2], 'hq');
      C(g, L, [x, 1.02, -0.6], [x, 0.6, -0.7], 0.095, 0.052);
      E(g, L, [x, 0.86, -0.655], [0.075, 0.14, 0.09], 'hq');
      E(g, L, [x, 0.575, -0.708], [0.05, 0.062, 0.06]);
      E(g, L, [x, 0.6, -0.748], [0.026, 0.04, 0.026]);
      C(g, L, [x, 0.55, -0.708], [x, 0.19, -0.702], 0.047, 0.043);
      E(g, L, [x, 0.165, -0.7], [0.052, 0.058, 0.062]);
      C(g, L, [x, 0.16, -0.7], [x, 0.078, -0.672], 0.041, 0.045);
      C(g, hf, [x, 0.07, -0.668], [x, 0.02, -0.648], 0.053, 0.067);
    }
  });
  NOS = [
    [0.043, 1.588, 1.548],
    [-0.043, 1.588, 1.548],
  ].map(p => Wp(p, 'h'));
  NOSZ = NOS[0][2] - 0.25 * SH.S;
  const BW0 = SCULPT
    ? {
        body: [0, 1.2, 0],
        neck: [0, 1.45, 0.45],
        head: [0, 2.1, 1.0],
        ear0: [0.06, 2.13, 1.03],
        ear1: [-0.06, 2.13, 1.03],
        tail: [0, 1.5, -0.86], // the dock's root, on its own axis (so lifting the tail turns the dock in place)
      }
    : {
        body: [0, 1.2, 0],
        neck: [0, 1.42, 0.6],
        head: [0, 1.98, 0.98],
        ear0: [0.06, 2.06, 0.99],
        ear1: [-0.06, 2.06, 0.99],
        tail: [0, 1.6, -0.74],
      };
  BW = {
    body: W_(BW0.body, 'b'),
    neck: W_(BW0.neck, 'n'),
    // the neck's middle and upper joints, along the sculpt's neck axis (41% and 72% of the way from base to poll)
    neck1: W_(neckAxis(0.41), 'n'),
    neck2: W_(neckAxis(0.72), 'n'),
    head: W_(BW0.head, 'h'),
    ear0: W_(BW0.ear0, 'h'),
    ear1: W_(BW0.ear1, 'h'),
    tail: W_(BW0.tail, 'b'),
    loin: W_([0, 1.42, -0.36], 'b'),
  };
  LEGJ = LEGJ0.map(J => J.map(p => Wp(p, 'b')));
}
// a point a fraction t along the neck's axis (base to poll), in base horse space
function neckAxis(t) {
  return [0, KA.nk0[0] + KA.nkD[0] * KA.nkL * t, KA.nk0[1] + KA.nkD[1] * KA.nkL * t];
}
// how the neck's skin shares between its three bones (base 1, middle 25, upper 26) at a fraction t along it
const NECK_T = [0.09, 0.41, 0.72];
function neckShare(t) {
  const a = sstep(NECK_T[0], NECK_T[1], t),
    b = sstep(NECK_T[1], NECK_T[2], t);
  return [1 - a, a * (1 - b), a * b];
}
const LEGJ0 = [0, 1, 2, 3].map(i => {
  const s = i % 2 ? -1 : 1;
  if (SCULPT)
    return i < 2
      ? [
          [s * 0.165, 1.12, 0.4],
          [s * 0.165, 0.5, 0.464],
          [s * 0.165, 0.165, 0.455],
          // the upper foreleg, from the sculpt's landmarks: elbow joint (just in front of the point of elbow), point
          // of shoulder, the shoulder blade's pivot (a third of the way down from its top) and its top by the withers
          [s * 0.165, 1.05, 0.415],
          [s * 0.175, 1.18, 0.565],
          [s * 0.165, 1.38, 0.345],
          [s * 0.14, 1.5, 0.23],
        ]
      : [
          [s * 0.17, 1.33, -0.6],
          [s * 0.18, 0.575, -0.72],
          [s * 0.18, 0.165, -0.71],
          [s * 0.19, 1.0, -0.44], // stifle: the hind leg's true knee, at the front of the thigh by the flank
        ];
  return i < 2
    ? [
        [s * 0.17, 1.12, 0.52],
        [s * 0.17, 0.53, 0.55],
        [s * 0.17, 0.165, 0.535],
        [s * 0.17, 1.05, 0.535],
        [s * 0.18, 1.18, 0.685],
        [s * 0.17, 1.38, 0.465],
        [s * 0.14, 1.5, 0.35],
      ]
    : [
        [s * 0.18, 1.22, -0.56],
        [s * 0.18, 0.57, -0.708],
        [s * 0.18, 0.165, -0.7],
        [s * 0.19, 0.93, -0.4],
      ];
});
function SDF(x, y, z) {
  if (SCULPT) return SDFs(x, y, z);
  let A = smin(gd(gT, x, y, z), gd(gN, x, y, z), 0.12);
  let h = gd(gH, x, y, z);
  h = smin(h, gd(gE0, x, y, z), 0.035);
  h = smin(h, gd(gE1, x, y, z), 0.035);
  A = smin(A, h, 0.08);
  A = smin(A, gd(gTl, x, y, z), 0.05);
  const L = smin(smin(A, gd(gL[0], x, y, z), 0.1), gd(gL[2], x, y, z), 0.12),
    R = smin(smin(A, gd(gL[1], x, y, z), 0.1), gd(gL[3], x, y, z), 0.12);
  return Math.max(Math.min(L, R), -y);
}
// breed build on top of the sculpt: finer or sturdier legs, heavier body, rounder quarters, a fuller crest
// the Arabian's dished face: a shallow hollow in the profile just below the eyes, with the forehead a touch fuller above
function dishOff(q) {
  const dy = q[1] - 1.87,
    dz = q[2] - 1.236,
    al = (dy * -0.887 + dz * 0.461) / 0.075,
    pp = dy * 0.461 + dz * 0.887,
    ax = Math.exp(-((q[0] / 0.05) ** 2)) * sstep(-0.07, -0.01, pp);
  return -ax * (0.0105 * Math.exp(-al * al) - 0.0035 * Math.exp(-(((al + 2.1) / 0.8) ** 2)));
} // negative: hollow in
// the throatlatch: a defined hollow where the jaw meets the underside of the neck, slightly narrower at the sides,
// with the round of the jowl just in front of it (negative = hollow in)
function throatOff(q) {
  const g = (c, r) => Math.exp(-(((q[0] - c[0]) ** 2 + (q[1] - c[1]) ** 2 + (q[2] - c[2]) ** 2) / (r * r)));
  return (
    -0.013 * g([0, 1.735, 0.945], 0.055) -
    0.006 * (g([0.075, 1.79, 0.95], 0.045) + g([-0.075, 1.79, 0.95], 0.045)) +
    0.005 * g([0, 1.7, 1.035], 0.04)
  );
}
function SDFs(x, y, z) {
  const q = WinvS([x, y, z]),
    lw = sstep(1.02, 0.86, q[1]),
    wn = wNeck(q),
    hq = sstep(-0.42, -0.62, q[2]) * (1 - lw) * sstep(0.95, 1.15, q[1]);
  const td = 1 - sstep(-0.8, -0.9, q[2]) * sstep(1.22, 1.36, q[1]); // the tail dock keeps its own size: breed bulk doesn't swell it
  // breed bulk: slimming applies to the dock along with the body; only extra bulk (thickening) is kept off it
  const bo = (SH.bulk - 1) * 0.15 * (1 - lw) * (1 - wn * 0.55) + (SH.hq - 1) * 0.07 * hq;
  const off =
    (SH.legT - 1) * 0.035 * lw +
    (bo > 0 ? bo * td : bo) +
    ((SH.crest || 1) - 1) * 0.04 * wn * (1 - wHead(q)) +
    (SH.dish ? dishOff(q) * SH.dish : 0) +
    throatOff(q);
  return Math.max((hfD(q[0], q[1], q[2]) - off) * SH.S, -y);
}
function tagAt(x, y, z) {
  if (SCULPT) {
    const q = WinvS([x, y, z]),
      v = hfL(q[0], q[1], q[2]);
    // anything down at leg height belongs to the nearest leg (a few hoof-sole points sit just outside the labels)
    if ((HPART[v] || 'body') === 'body' && q[1] < 0.3) {
      let L = 0,
        bd = 1e9;
      for (let i = 0; i < 4; i++) {
        const J = LEGJ0[i][2],
          d = Math.hypot(q[0] - J[0], q[2] - J[2]);
        if (d < bd) {
          bd = d;
          L = i;
        }
      }
      return tg(q[1] < 0.08 ? 'hoof' : 'leg', L);
    }
    return tg(HPART[v] || 'body', v >= 11 ? v - 11 : v >= 7 ? v - 7 : -1);
  }
  if (z > NOSZ)
    for (const n of NOS) if (Math.hypot(x - n[0], (y - n[1]) * 0.67, z - n[2]) < 0.03 * SH.S) return tg('nostril');
  let best = 1e9,
    t = null;
  for (const p of PR) {
    const d = pd(p, x, y, z);
    if (d < best) {
      best = d;
      t = p.tag;
    }
  }
  return t;
}
// skin weights are decided in the base horse's coordinates (so breeds share one rig layout)
function skinW(x, y, z, tag) {
  const W = [],
    add = (b, w) => {
      if (w > 1e-3) W.push([b, w]);
    },
    p = tag.part,
    L = tag.leg;
  if (p === 'ear') {
    const w = sstep(KA.earY[0], KA.earY[1], y);
    add(x > 0 ? 3 : 4, w);
    add(2, 1 - w);
  } else if (p === 'head' || p === 'muzzle' || p === 'nostril') {
    const w = sstep(KA.headZ[0], KA.headZ[1], z);
    add(2, w);
    add(1, 1 - w);
  } else if (p === 'neck') {
    const t = clamp(((y - KA.nk0[0]) * KA.nkD[0] + (z - KA.nk0[1]) * KA.nkD[1]) / KA.nkL, 0, 1),
      wN = sstep(0, 0.35, t),
      wH = sstep(0.82, 1.05, t) * 0.7,
      sh = neckShare(t);
    add(0, 1 - wN);
    add(1, wN * (1 - wH) * sh[0]);
    add(25, wN * (1 - wH) * sh[1]);
    add(26, wN * (1 - wH) * sh[2]);
    add(2, wN * wH);
  } else if (p === 'tail') {
    const w = SCULPT ? sstep(-0.86, -0.94, z) : sstep(-0.76, -0.84, z);
    add(5, w);
    add(18, 1 - w);
  } else if (L >= 0) {
    const J = LEGJ0[L],
      b = 6 + L * 3,
      wf = sstep(J[2][1] + 0.025, J[2][1] - 0.025, y),
      wk = sstep(J[1][1] + 0.04, J[1][1] - 0.04, y) - wf,
      wh = 1 - wk - wf;
    // hind legs: the thigh is carried by the hip almost to the top (only the last few cm blend into the croup), so
    // the whole quarter moves with the leg; forelegs blend into the shoulder lower down
    // forelegs are carried by the upper arm up to the point of shoulder
    let wb = L >= 2 ? sstep(J[0][1] - 0.14, J[0][1] + 0.04, y) : sstep(J[4][1] - 0.04, J[4][1] + 0.1, y);
    // up where the leg joins the barrel, skin off the line of the leg (stifle fold, elbow, girth) stays with the body, so the belly never stretches
    {
      const t = clamp((y - J[1][1]) / (J[0][1] - J[1][1]), 0, 1),
        az = lerp(J[1][2], J[0][2], t);
      wb = Math.max(
        wb,
        sstep(L < 2 ? 0.13 : 0.09, L < 2 ? 0.22 : 0.17, Math.abs(z - az)) *
          sstep(J[0][1] - 0.45, J[0][1] - 0.22, y) *
          // (a hind leg's only at the front, at the stifle fold: behind, the hamstring is part of the leg and swings with
          // it, as the buttock above does; held back, it opened a pocket at the back of the thigh as the leg reached)
          (L >= 2 ? sstep(-0.02, 0.04, z - az) : 1),
      );
    }
    wb *= wh;
    // hind: below the stifle the gaskin goes with the stifle bone (it swings forward and up as the leg flexes)
    // fore: above the elbow the arm goes with the upper arm
    const wg =
      (L >= 2 ? sstep(J[3][1] + 0.06, J[3][1] - 0.1, y) : sstep(J[3][1] - 0.05, J[3][1] + 0.07, y)) * (wh - wb);
    add(b + 2, wf);
    add(b + 1, wk);
    add(b, wh - wb - wg);
    if (wg) add(L >= 2 ? 17 + L : 23 + L, wg);
    add(L >= 2 ? 18 : 0, wb);
  } else {
    let rest = 1;
    // the shoulder: skin over the upper arm (and the triceps behind it) moves with the arm; over the blade, with the
    // blade (less towards its top, where it meets the withers)
    for (let i = 0; i < 2; i++) {
      const J = LEGJ0[i];
      if (Math.abs(x) > 0.02 && Math.sign(x) !== Math.sign(J[0][0])) continue;
      const seg = (a, b2) => {
          const vy = b2[1] - a[1],
            vz = b2[2] - a[2],
            t = clamp(((y - a[1]) * vy + (z - a[2]) * vz) / (vy * vy + vz * vz), 0, 1);
          return Math.hypot(y - a[1] - vy * t, z - a[2] - vz * t);
        },
        side = sstep(0.09, 0.16, Math.abs(x)),
        // (and the breast in front of the arm, towards the middle of the chest, goes partly with it too, so as the arm
        // reaches forward the chest comes with it instead of the leg sliding out from under a ledge of chest)
        sideB =
          sstep(0.0, 0.12, Math.abs(x)) *
          sstep(J[3][1] - 0.2, J[3][1] - 0.02, y) *
          sstep(J[4][1] + 0.12, J[4][1] - 0.02, y),
        wH = Math.max(
          (1 - sstep(0.07, 0.16, seg(J[4], J[3]))) * 0.9 * side,
          (1 - sstep(0.1, 0.3, seg(J[4], J[3]))) * 0.75 * sideB * (z > J[3][2] - 0.05 ? 1 : 0),
        ),
        wS = (1 - sstep(0.06, 0.15, seg(J[6], J[4]))) * sstep(J[6][1] + 0.02, J[5][1] - 0.04, y) * 0.8 * side;
      if (wH > 0) {
        add(23 + i, wH * rest);
        rest -= wH * rest;
      }
      if (wS > 0) {
        add(21 + i, wS * rest);
        rest -= wS * rest;
      }
    }
    for (let i = 2; i < 4; i++) {
      const J = LEGJ0[i][0];
      if (Math.abs(x) > 0.02 && Math.sign(x) !== Math.sign(J[0])) continue;
      const w =
        (1 - (z < J[2] ? sstep(0.2, 0.46, J[2] - z) : sstep(0.1, 0.3, z - J[2]))) *
        sstep(1.54, 1.14, y) *
        (z < J[2] ? 1 : 0.85) * // behind the hip, all of it where it meets the leg (no crease at the hamstring)
        sstep(0.08, 0.16, Math.abs(x));
      /* the thigh, buttock and quarter muscles swing with the hind leg (more behind the hip joint than in front of it,
         where the flank must stay with the barrel) */ if (w > 0) {
        add(6 + i * 3, w * rest);
        rest -= w * rest;
      }
    }
    const wl = sstep(-0.16, -0.52, z);
    add(0, rest * (1 - wl));
    add(18, rest * wl);
  }
  W.sort((a, b) => b[1] - a[1]);
  W.length = Math.min(4, W.length);
  const s = W.reduce((a, b) => a + b[1], 0);
  return W.map(w => [w[0], w[1] / s]);
}
// Each vertex takes its weights from the body part its label says it's in, and the labels come from a voxel grid,
// so where two parts meet (thigh and flank, arm and girth, neck and withers) neighbouring vertices can be carried by
// entirely different bones. Along that staircase the skin split open as the leg moved (worst turning, when the legs
// swing out). Here, around every such jump, the weights are blended across the surface so the skin stays whole.
// (Hooves, eyes and ears keep theirs: they're rigid.)
const SEAM = { jump: 0.2, rings: 4, iters: 8 };
function smoothSeams(nv, idx, si, sw, parts) {
  const NB = 32,
    W = new Float32Array(nv * NB);
  for (let q = 0; q < nv; q++) for (let k = 0; k < 4; k++) W[q * NB + si[q * 4 + k]] += sw[q * 4 + k];
  // neighbours, as a compact list
  const deg = new Uint32Array(nv + 1);
  for (let t = 0; t < idx.length; t++) deg[idx[t] + 1] += 2;
  for (let q = 0; q < nv; q++) deg[q + 1] += deg[q];
  const nb = new Uint32Array(deg[nv]),
    fill = deg.slice(0, nv);
  for (let t = 0; t < idx.length; t += 3)
    for (let e = 0; e < 3; e++) {
      const a = idx[t + e],
        b = idx[t + ((e + 1) % 3)];
      nb[fill[a]++] = b;
      nb[fill[b]++] = a;
    }
  const fixed = p => p === 'hoof' || p === 'eye' || p === 'ear' || p === 'nostril',
    jump = (a, b) => {
      let s = 0;
      for (let k = 0; k < NB; k++) s += Math.abs(W[a * NB + k] - W[b * NB + k]);
      return s / 2;
    };
  // the vertices either side of a jump, then a few rings around them
  let ring = new Uint8Array(nv);
  for (let a = 0; a < nv; a++)
    for (let j = deg[a]; j < deg[a + 1]; j++)
      if (jump(a, nb[j]) > SEAM.jump) {
        ring[a] = 1;
        break;
      }
  for (let r = 0; r < SEAM.rings; r++) {
    const nx = ring.slice();
    for (let a = 0; a < nv; a++) if (ring[a]) for (let j = deg[a]; j < deg[a + 1]; j++) nx[nb[j]] = 1;
    ring = nx;
  }
  const live = [];
  for (let a = 0; a < nv; a++) if (ring[a] && !fixed(parts[a])) live.push(a);
  const T = new Float32Array(NB);
  for (let it = 0; it < SEAM.iters; it++) {
    const out = new Float32Array(live.length * NB);
    live.forEach((a, n) => {
      T.fill(0);
      const c = deg[a + 1] - deg[a];
      for (let j = deg[a]; j < deg[a + 1]; j++) for (let k = 0; k < NB; k++) T[k] += W[nb[j] * NB + k];
      for (let k = 0; k < NB; k++) out[n * NB + k] = 0.5 * W[a * NB + k] + (0.5 * T[k]) / c;
    });
    live.forEach((a, n) => W.set(out.subarray(n * NB, n * NB + NB), a * NB));
  }
  // back to the four strongest bones
  for (const a of live) {
    const top = [];
    for (let k = 0; k < NB; k++) if (W[a * NB + k] > 1e-3) top.push([k, W[a * NB + k]]);
    top.sort((x, y) => y[1] - x[1]);
    top.length = Math.min(4, top.length);
    const s = top.reduce((x, y) => x + y[1], 0);
    for (let k = 0; k < 4; k++) {
      si[a * 4 + k] = top[k] ? top[k][0] : 0;
      sw[a * 4 + k] = top[k] ? top[k][1] / s : 0;
    }
  }
}
function buildHorseGeo() {
  const h = 0.02,
    bb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  if (SCULPT) {
    const S = SH.S,
      hx = Math.ceil((0.4 * S * SH.wid) / h) * h;
    bb.splice(0, 6, -hx, 0, -1.02 * S * SH.len, hx, 2.36 * S, 1.42 * S * SH.len * Math.max(1, SH.neckL));
  } else
    for (const g of GRP)
      for (let i = 0; i < 3; i++) {
        bb[i] = Math.min(bb[i], g.bb[i]);
        bb[i + 3] = Math.max(bb[i + 3], g.bb[i + 3]);
      }
  const x0 = bb[0] - 0.06,
    y0 = -0.02,
    z0 = bb[2] - 0.06,
    nx = Math.ceil((bb[3] + 0.06 - x0) / h) + 1,
    ny = Math.ceil((bb[4] + 0.06 - y0) / h) + 1,
    nz = Math.ceil((bb[5] + 0.06 - z0) / h) + 1,
    N = nx * ny * nz,
    F = new Float32Array(N);
  let i = 0;
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++) for (let a = 0; a < nx; a++) F[i++] = SDF(x0 + a * h, y0 + j * h, z0 + k * h);
  const I = (a, j, k) => a + nx * (j + ny * k),
    vid = new Int32Array(N).fill(-1),
    P = [];
  const CO = [
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
      [0, 0, 1],
      [1, 0, 1],
      [0, 1, 1],
      [1, 1, 1],
    ],
    ED = [
      [0, 1],
      [2, 3],
      [4, 5],
      [6, 7],
      [0, 2],
      [1, 3],
      [4, 6],
      [5, 7],
      [0, 4],
      [1, 5],
      [2, 6],
      [3, 7],
    ],
    v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let a = 0; a < nx - 1; a++) {
        let m = 0;
        for (let c = 0; c < 8; c++) {
          v[c] = F[I(a + CO[c][0], j + CO[c][1], k + CO[c][2])];
          if (v[c] < 0) m |= 1 << c;
        }
        if (m === 0 || m === 255) continue;
        let sx = 0,
          sy = 0,
          sz = 0,
          n = 0;
        for (const [e0, e1] of ED) {
          if (v[e0] < 0 === v[e1] < 0) continue;
          const t = v[e0] / (v[e0] - v[e1]);
          sx += CO[e0][0] + (CO[e1][0] - CO[e0][0]) * t;
          sy += CO[e0][1] + (CO[e1][1] - CO[e0][1]) * t;
          sz += CO[e0][2] + (CO[e1][2] - CO[e0][2]) * t;
          n++;
        }
        vid[I(a, j, k)] = P.length / 3;
        P.push(x0 + (a + sx / n) * h, y0 + (j + sy / n) * h, z0 + (k + sz / n) * h);
      }
  const idx = [];
  const quad = (q0, q1, q2, q3) => {
    if (q0 < 0 || q1 < 0 || q2 < 0 || q3 < 0) return;
    idx.push(q0, q1, q2, q0, q2, q3);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let a = 1; a < nx - 1; a++) {
        const f0 = F[I(a, j, k)] < 0;
        if (f0 !== F[I(a + 1, j, k)] < 0)
          quad(vid[I(a, j - 1, k - 1)], vid[I(a, j, k - 1)], vid[I(a, j, k)], vid[I(a, j - 1, k)]);
        if (f0 !== F[I(a, j + 1, k)] < 0)
          quad(vid[I(a - 1, j, k - 1)], vid[I(a, j, k - 1)], vid[I(a, j, k)], vid[I(a - 1, j, k)]);
        if (f0 !== F[I(a, j, k + 1)] < 0)
          quad(vid[I(a - 1, j - 1, k)], vid[I(a, j - 1, k)], vid[I(a, j, k)], vid[I(a - 1, j, k)]);
      }
  // project vertices onto the true surface and take smooth normals from the field gradient
  const nv = P.length / 3,
    pos = new Float32Array(P),
    nor = new Float32Array(nv * 3),
    e = 0.003;
  for (let q = 0; q < nv; q++) {
    let x = pos[q * 3],
      y = pos[q * 3 + 1],
      z = pos[q * 3 + 2],
      gx = 0,
      gy = 0,
      gz = 0;
    for (let it = 0; it < 3; it++) {
      const d = SDF(x, y, z);
      gx = SDF(x + e, y, z) - SDF(x - e, y, z);
      gy = SDF(x, y + e, z) - SDF(x, y - e, z);
      gz = SDF(x, y, z + e) - SDF(x, y, z - e);
      const g2 = (gx * gx + gy * gy + gz * gz) / (4 * e * e);
      if (g2 < 1e-6) break;
      const s = d / g2 / (2 * e);
      if (it < 2) {
        x -= gx * s;
        y -= gy * s;
        z -= gz * s;
      }
    }
    const gl = Math.hypot(gx, gy, gz) || 1;
    pos.set([x, y, z], q * 3);
    nor.set([gx / gl, gy / gl, gz / gl], q * 3);
  }
  for (let t = 0; t < idx.length; t += 3) {
    const A = idx[t] * 3,
      B = idx[t + 1] * 3,
      Cc = idx[t + 2] * 3;
    const ux = pos[B] - pos[A],
      uy = pos[B + 1] - pos[A + 1],
      uz = pos[B + 2] - pos[A + 2],
      wx = pos[Cc] - pos[A],
      wy = pos[Cc + 1] - pos[A + 1],
      wz = pos[Cc + 2] - pos[A + 2];
    const fx = uy * wz - uz * wy,
      fy = uz * wx - ux * wz,
      fz = ux * wy - uy * wx;
    if (
      fx * (nor[A] + nor[B] + nor[Cc]) +
        fy * (nor[A + 1] + nor[B + 1] + nor[Cc + 1]) +
        fz * (nor[A + 2] + nor[B + 2] + nor[Cc + 2]) <
      0
    ) {
      const s = idx[t + 1];
      idx[t + 1] = idx[t + 2];
      idx[t + 2] = s;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
  const si = new Uint16Array(nv * 4),
    sw = new Float32Array(nv * 4),
    parts = [],
    legs = new Int8Array(nv),
    base = new Float32Array(nv * 3);
  for (let q = 0; q < nv; q++) {
    const x = pos[q * 3],
      y = pos[q * 3 + 1],
      z = pos[q * 3 + 2],
      t = tagAt(x, y, z),
      bp = SCULPT ? WinvS([x, y, z]) : Winv([x, y, z], regionOf(t.part));
    parts.push(t.part);
    legs[q] = t.leg;
    base.set(bp, q * 3);
    skinW(bp[0], bp[1], bp[2], t).forEach(([b, w], k) => {
      si[q * 4 + k] = b;
      sw[q * 4 + k] = w;
    });
  }
  smoothSeams(nv, idx, si, sw, parts);
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  // muscle shading: occlusion from the shape itself (step out along the normal; nearby surface = a crease)
  const ao = new Float32Array(nv),
    sweat = new Float32Array(nv),
    S = SH.S,
    AD = [0.03, 0.07, 0.13, 0.22].map(d => d * S),
    AW = [1, 0.75, 0.5, 0.3];
  for (let q = 0; q < nv; q++) {
    const x = pos[q * 3],
      y = pos[q * 3 + 1],
      z = pos[q * 3 + 2],
      nx = nor[q * 3],
      ny = nor[q * 3 + 1],
      nz = nor[q * 3 + 2];
    let o = 0;
    for (let k = 0; k < 4; k++) {
      const d = AD[k];
      o += (AW[k] * Math.max(0, d - SDF(x + nx * d, y + ny * d, z + nz * d))) / d;
    }
    ao[q] = clamp(1 - o * 0.42 * (regionOf(parts[q]) === 'h' ? 0.35 : 1), 0, 1);
    // where sweat shows first: neck sides, chest, girth, between the hind legs
    const bx = base[q * 3],
      by = base[q * 3 + 1],
      bz = base[q * 3 + 2],
      part = parts[q],
      L = legs[q],
      inner = nx * Math.sign(bx || 1) < -0.15;
    let m = 0;
    if (part === 'neck') m = 0.55 * (1 - sstep(0.5, 0.9, ny));
    else if (part === 'body')
      m = Math.max(
        0.8 * sstep(0.28, 0.46, bz) * sstep(1.45, 1.28, by),
        0.65 * Math.exp(-(((bz - 0.28) / 0.2) ** 2)) * sstep(1.28, 1.08, by),
        0.9 * sstep(-0.36, -0.5, bz) * sstep(0.17, 0.07, Math.abs(bx)) * sstep(1.34, 1.18, by),
        0.3 * sstep(1.16, 0.98, by),
        0.12 * (1 - sstep(0.2, 0.8, ny)),
      );
    else if (L >= 2 && by > 0.72 && inner) m = 0.85;
    else if (L >= 0 && L < 2 && by > 0.85 && inner) m = 0.6;
    sweat[q] = m * (0.55 + 0.7 * noise3(bx * 13, by * 13, bz * 13));
  }
  g.setAttribute('aSweat', new THREE.BufferAttribute(sweat, 1));
  const flank = new Float32Array(nv);
  for (let q = 0; q < nv; q++) {
    if (parts[q] !== 'body') continue;
    const bx = base[q * 3],
      by = base[q * 3 + 1],
      bz = base[q * 3 + 2];
    flank[q] =
      sstep(0.48, 0.22, bz) *
      sstep(-0.5, -0.2, bz) *
      sstep(0.88, 1.05, by) *
      sstep(1.48, 1.3, by) *
      (0.35 + 0.65 * Math.abs(nor[q * 3]));
  }
  g.setAttribute('aFlank', new THREE.BufferAttribute(flank, 1));
  const kind = new Float32Array(nv);
  for (let q = 0; q < nv; q++)
    kind[q] = parts[q] === 'hoof' ? 3 : parts[q] === 'muzzle' || parts[q] === 'nostril' ? 1 : 0;
  g.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
  g.setAttribute('aBase', new THREE.BufferAttribute(base, 3));
  g.userData = { parts, legs, base, ao };
  g.computeBoundingSphere();
  return g;
}
// surface probes for placing hair and eyes (base coordinates in, breed coordinates out)
function probe(x, y, z, dx, dy, dz) {
  for (let s = 0; s < 0.6; s += 0.004)
    if (SDF(x + dx * s, y + dy * s, z + dz * s) < 0) return [x + dx * s, y + dy * s, z + dz * s];
  return [x, y, z];
}
function placeHair(B) {
  MANE = [];
  const mk = B.maneK || 1;
  const NM = mk > 1.5 ? 180 : 110;
  for (let i = 0; i < NM; i++) {
    const s = i / (NM - 1),
      M = KA.mane,
      bz = lerp(M[0], M[1], s) + (hash3(i, 9, 1) - 0.5) * 0.012,
      top = W_([0, lerp(M[2], M[3], s) + 0.25, bz], s > 0.93 ? 'h' : 'n'),
      c = probe(top[0], top[1], top[2], 0, -1, 0);
    // most of the mane falls to the right; a long, thick mane (and the hair just behind the poll) falls to both sides
    const sd = (mk > 1.5 && hash3(i, 5, 5) < 0.4) || (s > 0.84 && hash3(i, 6, 2) < 0.45) ? -1 : 1;
    const L = lerp(0.17, 0.23, Math.sin(s * Math.PI)) * (0.85 + 0.3 * hash3(i, 3, 7)) * mk * SH.S,
      side = probe(0.4 * sd, c[1] - Math.min(L, 0.3) * 0.85, c[2] + 0.03, -sd, 0, 0);
    const d = new V3(
        side[0] + 0.012 * sd - c[0],
        Math.min(side[1] - c[1], -0.05) - (L > 0.3 ? L - 0.3 : 0),
        side[2] - c[2],
      ),
      len = d.length() + 0.03;
    d.normalize();
    const tz = new V3(0, 0.6, 0.8).normalize(),
      wa = tz.clone().addScaledVector(d, -tz.dot(d)).normalize(),
      dn = d.clone().negate(),
      na = new V3().crossVectors(wa, dn).normalize();
    if (na.x * sd < 0) {
      na.negate();
      wa.negate();
    }
    MANE.push({
      tip: [c[0] + d.x * len, c[1] + 0.012 + d.y * len, c[2] + d.z * len],
      p: [c[0] + 0.004 * sd, c[1] + 0.012, c[2]],
      len,
      q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(wa, dn, na)),
      w: 0.8 + 0.4 * hash3(i, 4, 4),
      head: bz > KA.mane[4],
    });
  }
  EYES = [1, -1].map(s => {
    const e = W_([s * KA.eyeP[0], KA.eyeP[1], KA.eyeP[2]], 'h'),
      p = probe(e[0], e[1], e[2], -s, 0, 0);
    return [p[0] - s * 0.006, p[1], p[2]];
  });
  FORELOCK = W_(KA.fore, 'h');
  TAILROOT = W_(KA.tailR, 'b');
  MANEB = MANE.map(m => {
    const iv = q => (SCULPT ? WinvS(q) : Winv(q, 'n')),
      a = iv(m.p),
      b = iv(m.tip);
    return [a, b];
  });
}
let MANEB = [];
let HGEO;
function shapeHorse() {
  const t0 = performance.now();
  defineAnatomy(breed());
  if (HGEO) HGEO.dispose();
  HGEO = buildHorseGeo();
  placeHair(breed());
  console.log(
    'horse mesh',
    cfg.breed,
    HGEO.attributes.position.count,
    'verts',
    Math.round(performance.now() - t0),
    'ms',
  );
}
shapeHorse();
const strandGeo = new THREE.ConeGeometry(0.04, 1, 6).rotateX(Math.PI).translate(0, -0.5, 0),
  hairGeo = new THREE.CylinderGeometry(0.03, 0.012, 1, 6, 1).translate(0, -0.5, 0);
// wavy hair (the Friesian's): the same lock or strand, crimped — a ripple out of the lock's plane and a little side to
// side, small at the root and growing to the tip, so its light breaks into the bands real wavy hair shows
const waveBladeGeo = (() => {
  const R = 40,
    P = [],
    I = [],
    UV = [];
  for (let r = 0; r <= R; r++) {
    const t = r / R,
      w = 0.5 * Math.pow(1 - t, 0.65) + 0.04,
      a = 0.003 + 0.01 * Math.min(1, t * 2),
      ph = t * 4.5 * Math.PI * 2,
      z = 0.018 + 0.05 * Math.sin(t * 2.6) + a * Math.sin(ph),
      dx = 0.16 * Math.min(1, t * 3) * Math.cos(ph);
    P.push(-w + dx, -t, z, w + dx, -t, z);
    UV.push(0, 1 - t * 0.98, 1, 1 - t * 0.98);
  }
  for (let r = 0; r < R; r++) {
    const a = r * 2;
    I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
})();
const waveHairGeo = (() => {
  const g = new THREE.CylinderGeometry(0.03, 0.012, 1, 6, 14).translate(0, -0.5, 0),
    P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const t = -P.getY(i),
      ph = t * 1.7 * Math.PI * 2;
    P.setX(i, P.getX(i) + 0.032 * Math.sin(ph));
    P.setZ(i, P.getZ(i) + 0.016 * Math.cos(ph));
  }
  g.computeVertexNormals();
  return g;
})();
const bladeGeo = (() => {
  const R = 8,
    P = [],
    I = [];
  for (let r = 0; r <= R; r++) {
    const t = r / R,
      w = 0.5 * Math.pow(1 - t, 0.65) + 0.04;
    const z = 0.018 + 0.05 * Math.sin(t * 2.6);
    P.push(-w, -t, z, w, -t, z);
  }
  for (let r = 0; r < R; r++) {
    const a = r * 2;
    I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  const UV = [];
  for (let r = 0; r <= R; r++) UV.push(0, 1 - (r / R) * 0.98, 1, 1 - (r / R) * 0.98);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
})();
