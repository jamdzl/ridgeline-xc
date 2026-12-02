// Ridgeline Cross-Country — Horse: breeds, sculpted body, rig, colouring, gaits.
// Scripts load in order (1-…8) and share one scope; see README.
/* ---------- horse ---------- */
const COATS = {
  bay: { n: 'Bay', body: '#74401f', muzzle: '#3a2618', points: '#1c1512', hair: '#141110' },
  chestnut: { n: 'Chestnut', body: '#9a4f24', muzzle: '#5a3220', hair: '#8a4220' },
  sorrel: { n: 'Flaxen sorrel', body: '#b0602e', muzzle: '#6a3a22', hair: '#e9d6a0' },
  liver: { n: 'Liver chestnut', body: '#4b2716', muzzle: '#2e180e', hair: '#3a1d10' },
  black: { n: 'Black', body: '#1f1b18', muzzle: '#141210', hair: '#121010' },
  grey: { n: 'Grey', body: '#a9a9a3', muzzle: '#3d3b39', points: '#6e6e6a', hair: '#dcdcd6' },
  palomino: { n: 'Palomino', body: '#d9a84e', muzzle: '#7a5a3a', hair: '#f3e8cc' },
  buckskin: { n: 'Buckskin', body: '#c99a5b', muzzle: '#3a2a1c', points: '#1c1512', hair: '#141110' },
  cremello: { n: 'Cremello', body: '#efe3c9', muzzle: '#c9a99a', hair: '#f6efe0' },
};
for (const k in COATS) {
  const C = COATS[k];
  C.sw = C.body;
  C.body = new THREE.Color(C.body);
  C.muzzle = new THREE.Color(C.muzzle);
  if (C.points) C.points = new THREE.Color(C.points);
}
const PATTERNS = {
  solid: 'Solid',
  pinto: 'Pinto',
  appaloosa: 'Appaloosa blanket',
  leopard: 'Leopard spots',
  dapple: 'Dapples',
  roan: 'Roan',
};
const FACES = { none: 'None', star: 'Star', snip: 'Snip', stripe: 'Stripe', blaze: 'Blaze', bald: 'Bald face' };
const HAIRS = {
  auto: ['Match coat', null],
  black: ['Black', '#141110'],
  flaxen: ['Flaxen', '#e9d6a0'],
  silver: ['Silver', '#dcdcd6'],
  red: ['Red', '#8a4220'],
  white: ['White', '#f4f1ea'],
};
const LEGLV = ['Plain', 'Coronet', 'Sock', 'Stocking'],
  LEGN = ['Left fore', 'Right fore', 'Left hind', 'Right hind'];
const WHITE = new THREE.Color('#f3f0e8'),
  HOOF_D = new THREE.Color('#3b342d'),
  HOOF_L = new THREE.Color('#cdb68f');
const DEF = {
  breed: 'thoroughbred',
  name: 'Comet',
  coat: 'bay',
  pattern: 'solid',
  face: 'blaze',
  legs: [2, 0, 2, 1],
  hair: 'auto',
  seed: 3,
};

/* ---------- horse: sculpted as a smooth distance field, meshed once (surface nets), skinned to a bone rig ---------- */
const GRP = [],
  PR = [];
function grp(k) {
  const g = { k, P: [], bb: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9] };
  GRP.push(g);
  return g;
}
function addP(g, p) {
  g.P.push(p);
  PR.push(p);
  for (let i = 0; i < 3; i++) {
    g.bb[i] = Math.min(g.bb[i], p.lo[i]);
    g.bb[i + 3] = Math.max(g.bb[i + 3], p.hi[i]);
  }
}
function pd(p, x, y, z) {
  if (p.t === 0) {
    const r = p.r,
      px = (x - p.c[0]) / r[0],
      py = (y - p.c[1]) / r[1],
      pz = (z - p.c[2]) / r[2],
      k0 = Math.sqrt(px * px + py * py + pz * pz),
      k1 = Math.sqrt((px / r[0]) ** 2 + (py / r[1]) ** 2 + (pz / r[2]) ** 2);
    return k1 < 1e-9 ? -Math.min(r[0], r[1], r[2]) : (k0 * (k0 - 1)) / k1;
  }
  const a = p.a,
    ba = p.ba,
    qx0 = x - a[0],
    qy0 = y - a[1],
    qz0 = z - a[2],
    t = clamp((qx0 * ba[0] + qy0 * ba[1] + qz0 * ba[2]) / p.bb2, 0, 1);
  const qx = (qx0 - ba[0] * t) / p.sx,
    qy = qy0 - ba[1] * t,
    qz = qz0 - ba[2] * t;
  return (Math.sqrt(qx * qx + qy * qy + qz * qz) - lerp(p.r1, p.r2, t)) * p.sx;
}
const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
function gd(g, x, y, z) {
  const b = g.bb,
    dx = Math.max(b[0] - x, 0, x - b[3]),
    dy = Math.max(b[1] - y, 0, y - b[4]),
    dz = Math.max(b[2] - z, 0, z - b[5]),
    o = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (o > 0.16) return o;
  let d = 1e9;
  for (const p of g.P) d = smin(d, pd(p, x, y, z), g.k);
  return d;
}
const tg = (part, leg = -1) => ({ part, leg });

/* ---------- breeds: a shape profile (morphs the base horse) + riding stats ---------- */
const BREEDS = {
  thoroughbred: {
    n: 'Thoroughbred',
    blurb: 'Tall, leggy racehorse: the fastest flat-out and the best jumper, with a long, ground-eating stride.',
    sh: { S: 1.036, leg: 1.09, len: 1.03, wid: 0.9, bulk: 0.93, legT: 0.9, hq: 0.96, neckL: 1.025, headL: 1.03 },
    st: {
      speed: 15.8,
      accel: 1,
      jump: 1.12,
      turn: 1,
      drain: 0.95,
      regen: 1,
      power: 0.3,
      stride: 0.88,
      bob: 1,
      knee: 1,
    },
  },
  quarter: {
    n: 'Quarter Horse',
    blurb:
      'Compact sprinter with powerful hindquarters: explosive acceleration and the sharpest turns, but tires sooner at a gallop.',
    sh: { S: 1.022, leg: 0.95, len: 0.95, wid: 1.06, bulk: 1.06, legT: 1.05, hq: 1.22, neckL: 0.9, headL: 0.96 },
    st: {
      speed: 15.2,
      accel: 1.4,
      jump: 0.97,
      turn: 1.3,
      drain: 1.15,
      regen: 1.05,
      power: 0.55,
      stride: 1.05,
      bob: 1,
      knee: 1,
    },
  },
  mustang: {
    n: 'Mustang',
    blurb: 'Small, tough and sure-footed: great stamina and quick to recover, nimble on turns.',
    sh: { S: 0.962, leg: 0.97, len: 0.94, wid: 1, bulk: 1.02, legT: 1.04, hq: 1.06, neckL: 0.96, headL: 0.99 },
    maneK: 1.3,
    tailK: 1.1,
    st: {
      speed: 14.8,
      accel: 1.15,
      jump: 1,
      turn: 1.15,
      drain: 0.72,
      regen: 1.3,
      power: 0.5,
      stride: 1.06,
      bob: 1.05,
      knee: 1.05,
    },
  },
  arabian: {
    n: 'Arabian',
    blurb:
      'Fine-boned desert horse with a dished face and high tail: the most stamina of all, and a springy, bouncy way of going.',
    sh: {
      S: 0.982,
      leg: 1.02,
      len: 0.96,
      wid: 0.88,
      bulk: 0.9,
      legT: 0.88,
      hq: 0.95,
      neckL: 0.995,
      headL: 0.945,
      dish: 1,
    },
    tailHigh: 0.3,
    st: {
      speed: 15,
      accel: 1.05,
      jump: 1.02,
      turn: 1.12,
      drain: 0.6,
      regen: 1.35,
      power: 0.35,
      stride: 1,
      bob: 1.7,
      knee: 1.15,
    },
  },
  icelandic: {
    n: 'Icelandic',
    blurb:
      'Small, sturdy and shaggy, with a thick double mane. Has two extra gaits: the tölt, a smooth four-beat run with no bounce at all, and the flying pace, a lateral sprint.',
    sh: {
      S: 0.926,
      leg: 0.9,
      len: 0.93,
      wid: 1.06,
      bulk: 1.1,
      legT: 1.1,
      hq: 1.05,
      neckL: 0.9,
      headL: 0.98,
      crest: 1.15,
    },
    maneK: 2.1,
    tailK: 1.25,
    tailBush: 1.45,
    gears: ['Halt', 'Walk', 'Tölt', 'Canter', 'Flying pace'],
    gt: 'iceland',
    st: {
      speed: 14.6,
      accel: 1.1,
      jump: 0.9,
      turn: 1.2,
      drain: 0.8,
      regen: 1.35,
      power: 0.6,
      stride: 1.12,
      bob: 1,
      knee: 1.3,
      tolt: 5.2,
    },
  },
  friesian: {
    n: 'Friesian',
    blurb:
      'Big, powerful and dramatic: feathered hooves, a long flowing mane and high knee action. Keeps its speed uphill, through water and after a bump.',
    sh: {
      S: 1.053,
      leg: 0.98,
      len: 1.02,
      wid: 1.14,
      bulk: 1.14,
      legT: 1.2,
      hq: 1.1,
      neckL: 1.04,
      headL: 1.03,
      crest: 1.35,
    },
    maneK: 1.9,
    tailK: 1.18,
    feather: 1,
    st: {
      speed: 14.2,
      accel: 0.95,
      jump: 0.92,
      turn: 0.9,
      drain: 1,
      regen: 0.95,
      power: 0.9,
      stride: 0.95,
      bob: 1.1,
      knee: 1.5,
    },
  },
};
let cfg = Object.assign({}, DEF);
try {
  const s = JSON.parse(localStorage.getItem('xc-horse-cfg'));
  if (s && COATS[s.coat]) cfg = Object.assign({}, DEF, s);
} catch (e) {}
if (!BREEDS[cfg.breed]) cfg.breed = 'thoroughbred';
const breed = () => BREEDS[cfg.breed] || BREEDS.thoroughbred;
let SWEAT = 0;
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
        tail: [0, 1.55, -0.85],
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
    head: W_(BW0.head, 'h'),
    ear0: W_(BW0.ear0, 'h'),
    ear1: W_(BW0.ear1, 'h'),
    tail: W_(BW0.tail, 'b'),
    loin: W_([0, 1.42, -0.36], 'b'),
  };
  LEGJ = LEGJ0.map(J => J.map(p => Wp(p, 'b')));
}
const LEGJ0 = [0, 1, 2, 3].map(i => {
  const s = i % 2 ? -1 : 1;
  if (SCULPT)
    return i < 2
      ? [
          [s * 0.165, 1.12, 0.4],
          [s * 0.165, 0.5, 0.464],
          [s * 0.165, 0.165, 0.455],
        ]
      : [
          [s * 0.17, 1.33, -0.6],
          [s * 0.18, 0.575, -0.72],
          [s * 0.18, 0.165, -0.71],
        ];
  return i < 2
    ? [
        [s * 0.17, 1.12, 0.52],
        [s * 0.17, 0.53, 0.55],
        [s * 0.17, 0.165, 0.535],
      ]
    : [
        [s * 0.18, 1.22, -0.56],
        [s * 0.18, 0.57, -0.708],
        [s * 0.18, 0.165, -0.7],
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
  const off =
    (SH.legT - 1) * 0.035 * lw +
    ((SH.bulk - 1) * 0.15 * (1 - lw) * (1 - wn * 0.55) + (SH.hq - 1) * 0.07 * hq) * td +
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
      wH = sstep(0.82, 1.05, t) * 0.7;
    add(0, 1 - wN);
    add(1, wN * (1 - wH));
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
    let wb = sstep(J[0][1] - 0.32, J[0][1] - 0.05, y);
    // up where the leg joins the barrel, skin off the line of the leg (stifle fold, elbow, girth) stays with the body, so the belly never stretches
    {
      const t = clamp((y - J[1][1]) / (J[0][1] - J[1][1]), 0, 1),
        az = lerp(J[1][2], J[0][2], t);
      wb = Math.max(wb, sstep(0.09, 0.17, Math.abs(z - az)) * sstep(J[0][1] - 0.45, J[0][1] - 0.22, y));
    }
    wb *= wh;
    add(b + 2, wf);
    add(b + 1, wk);
    add(b, wh - wb);
    add(L >= 2 ? 18 : 0, wb);
  } else {
    let rest = 1;
    for (let i = 0; i < 4; i++) {
      const J = LEGJ0[i][0];
      if (Math.abs(x) > 0.02 && Math.sign(x) !== Math.sign(J[0])) continue;
      const w =
        i < 2
          ? (1 - sstep(0.08, 0.2, Math.abs(z - J[2]))) * sstep(1.06, 0.86, y) * 0.45 * sstep(0.1, 0.17, Math.abs(x))
          : (1 - sstep(0.12, 0.34, Math.abs(z - J[2]))) * sstep(1.42, 1.02, y) * 0.75 * sstep(0.08, 0.16, Math.abs(x));
      /* the thigh and quarter muscles swing with the hind leg */ if (w > 0) {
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

function makeBones() {
  const mk = (w, par) => {
    const b = new THREE.Bone();
    b.userData.w = w;
    const pw = par ? par.userData.w : [0, 0, 0];
    b.position.set(w[0] - pw[0], w[1] - pw[1], w[2] - pw[2]);
    if (par) par.add(b);
    return b;
  };
  // the loin: hindquarters, hind legs and tail hang from it, so the back can round and lengthen through the stride
  const body = mk(BW.body),
    loin = mk(BW.loin, body),
    neck = mk(BW.neck, body),
    head = mk(BW.head, neck),
    e0 = mk(BW.ear0, head),
    e1 = mk(BW.ear1, head),
    tail = mk(BW.tail, loin);
  const bones = [body, neck, head, e0, e1, tail],
    legs = LEGJ.map((J, i) => {
      const hip = mk(J[0], i < 2 ? body : loin),
        knee = mk(J[1], hip),
        fet = mk(J[2], knee);
      bones.push(hip, knee, fet);
      // rest geometry for the leg solver, in the (y,z) plane: ang(v) is the rotation.x that turns 'straight down' into v
      const ang = (y, z) => Math.atan2(-z, -y),
        hz = Wp([0, 0.02, i < 2 ? KA.hoofZ[0] : KA.hoofZ[1]], 'b')[2],
        d3y = -J[2][1],
        d3z = hz - J[2][2];
      return {
        hip,
        knee,
        fet,
        front: i < 2,
        lastP: 0,
        J,
        hz,
        l1: Math.hypot(knee.position.y, knee.position.z),
        l2: Math.hypot(fet.position.y, fet.position.z),
        l3: Math.hypot(d3y, d3z),
        p1: ang(knee.position.y, knee.position.z),
        p2: ang(fet.position.y, fet.position.z),
        p3: ang(d3y, d3z),
      };
    });
  bones.push(loin); // bone 18
  return { body, loin, neck, head, ears: [e0, e1], tail, bones, legs };
}
// coat detail, in the horse's own (base) coordinates so it moves with the skin: fine hair laid along the coat's
// natural flow, a soft bump from it, lighter belly/darker topline, mottled skin on the muzzle, growth rings on hooves
const COAT_GLSL = `varying float vKind;varying vec3 vBase;
float hh3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(hh3(i),hh3(i+vec3(1,0,0)),f.x),mix(hh3(i+vec3(0,1,0)),hh3(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh3(i+vec3(0,0,1)),hh3(i+vec3(1,0,1)),f.x),mix(hh3(i+vec3(0,1,1)),hh3(i+vec3(1,1,1)),f.x),f.y),f.z);}
struct Coat{vec3 tint;float rough;float h;float bump;};
Coat coat(vec3 p,float kind,float dist){Coat c;float near=1.-smoothstep(2.5,10.,dist);
  if(kind>2.5){float r=sin(p.y*700.+vn3(p*40.)*4.)*.5+.5,st=vn3(vec3(atan(p.x,p.z-sign(p.z)*.6)*30.,p.y*4.,0.));c.tint=vec3(.9+.12*r)*(.92+.16*st);c.rough=.32;c.h=r*.5;c.bump=.3*near;return c;}
  vec3 f=p.y<.95?vec3(0.,-1.,-.12):p.z>.95?normalize(vec3(0.,-.75,.65)):(p.z>.5&&p.y>1.28)?normalize(vec3(0.,-.9,.25)):normalize(vec3(sign(p.x)*.12,-.38,-1.));
  vec3 q=(p-f*dot(p,f)*.96)*260.;float n=vn3(q)*.7+vn3(q*2.1+7.)*.3;
  float shade=mix(1.05,.95,smoothstep(1.0,1.52,p.y))*(1.+.04*(vn3(p*9.)-.5));
  c.tint=vec3(shade*(1.+(n-.5)*.06*(.4+.6*near)));c.rough=.48+(n-.5)*.08;c.h=n;c.bump=.12*near;
  // muzzle: hairless, mottled skin, blended in softly
  float sk=smoothstep(.3,.9,kind)*(1.-step(1.5,kind));if(sk>0.){float m=vn3(p*90.)*.6+vn3(p*230.)*.4;c.tint=mix(c.tint,vec3(.88+.2*m),sk);c.rough=mix(c.rough,.34,sk);c.bump*=1.-.5*sk;}
  return c;}
vec3 coatBump(vec3 N,vec3 pos,float h,float s){vec3 dx=dFdx(pos),dy=dFdy(pos);float hx=dFdx(h),hy=dFdy(h);
  vec3 r1=cross(dy,N),r2=cross(N,dx);float det=dot(dx,r1);if(abs(det)<1e-10)return N;vec3 g=sign(det)*(hx*r1+hy*r2);return normalize(abs(det)*N-g*s*.004/max(abs(det),1e-6)*abs(det));}
`;
// hair strands: light and dark fibres running the length, frayed tips with alpha
const HAIRTEX = (() => {
  const cv = document.createElement('canvas');
  cv.width = 64;
  cv.height = 256;
  const g = cv.getContext('2d'),
    im = g.createImageData(64, 256);
  const col = [...Array(64)].map(() => 0.72 + Math.random() * 0.5),
    tip = [...Array(64)].map(() => 0.7 + Math.random() * 0.3);
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 64; x++) {
      const v = y / 255,
        o = (y * 64 + x) * 4,
        b = col[x] * (0.92 + 0.08 * Math.sin(y * 0.21 + x * 1.7));
      im.data[o] = im.data[o + 1] = im.data[o + 2] = Math.min(255, b * 200);
      im.data[o + 3] = v < tip[x] ? 255 : 0;
    }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
})();
function buildHorse(ghost) {
  const B = breed(),
    S = SH.S;
  const mat = ghost
    ? new THREE.MeshStandardMaterial({
        color: '#bfe6ff',
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
        roughness: 0.5,
        emissive: '#3b8fd1',
        emissiveIntensity: 0.25,
      })
    : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0 });
  // sweat: where the coat darkens and turns glossy as the horse tires (aSweat marks neck, chest, girth, between the hind legs)
  const sweatU = { value: 0 },
    breathU = { value: 0 };
  if (!ghost) {
    mat.onBeforeCompile = sh => {
      sh.uniforms.uSweat = sweatU;
      sh.uniforms.uBreath = breathU;
      sh.vertexShader =
        'attribute float aSweat;attribute float aFlank;attribute float aKind;attribute vec3 aBase;uniform float uBreath;varying float vSweat;varying float vKind;varying vec3 vBase;\n' +
        sh.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvSweat=aSweat;vKind=aKind;vBase=aBase;transformed+=objectNormal*aFlank*uBreath;',
        );
      sh.fragmentShader = COAT_GLSL + sh.fragmentShader;
      sh.fragmentShader =
        'uniform float uSweat;varying float vSweat;\n' +
        sh.fragmentShader
          .replace(
            '#include <color_fragment>',
            '#include <color_fragment>\nfloat wet=smoothstep(.2,.7,vSweat*uSweat*1.2);diffuseColor.rgb*=1.-.3*wet;\nCoat cz=coat(vBase,vKind,vViewPosition.z);diffuseColor.rgb*=cz.tint;',
          )
          .replace(
            '#include <roughnessmap_fragment>',
            '#include <roughnessmap_fragment>\nroughnessFactor=mix(cz.rough,.3,wet*.85);   // damp coat: a satin sheen, not wet glass',
          )
          .replace(
            '#include <normal_fragment_maps>',
            '#include <normal_fragment_maps>\nnormal=coatBump(normal,-vViewPosition,cz.h,cz.bump*(1.-wet*.7));',
          );
    };
    mat.customProgramCacheKey = () => 'horse-sweat';
  }
  const hairM = ghost
    ? mat
    : new THREE.MeshStandardMaterial({
        color: '#141110',
        roughness: 0.86,
        side: THREE.DoubleSide,
        map: HAIRTEX,
        alphaTest: 0.5,
      }); // hair: a soft sheen, not gloss
  const dark = ghost ? mat : new THREE.MeshStandardMaterial({ color: '#0a0807', roughness: 0.12, metalness: 0.1 });
  const R = makeBones(),
    mesh = new THREE.SkinnedMesh(HGEO, mat);
  mesh.add(R.body);
  mesh.castShadow = !ghost;
  mesh.receiveShadow = !ghost;
  mesh.frustumCulled = false;
  const at = (bone, obj, w) => {
    const b = bone.userData.w;
    obj.position.set(w[0] - b[0], w[1] - b[1], w[2] - b[2]);
    obj.castShadow = !ghost;
    bone.add(obj);
    return obj;
  };
  const eyes = [];
  for (const e of EYES) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.026 * SH.headL * S * (SH.dish ? 1.15 : 1), 16, 12), dark);
    m.scale.set(0.75, 1, 1.1);
    at(R.head, m, e);
    m.userData.sy = m.scale.y;
    eyes.push(m);
  }
  const maneS = [];
  MANE.forEach((m, i) => {
    const s = new THREE.Mesh(bladeGeo, hairM);
    s.scale.set(m.w * 0.075 * S, m.len, 1);
    s.quaternion.copy(m.q);
    s.rotateX((hash3((m.p[2] * 999) | 0, 1, 1) - 0.5) * 0.12);
    at(m.head ? R.head : R.neck, s, m.p);
    if (!ghost) {
      s.userData.q0 = s.quaternion.clone();
      s.userData.wf = Math.sign(new V3(1, 0, 0).applyQuaternion(s.quaternion).z) || 1;
      s.userData.c = Math.min(MANE_CL - 1, Math.floor((i / MANE.length) * MANE_CL));
      s.userData.r = hash3(i, 8, 8);
      maneS.push(s);
    }
  });
  // the forelock: a fringe of fine locks lying down the forehead between the eyes
  {
    const fx = new V3(1, 0, 0),
      fy = new V3(0, 0.89, -0.46),
      fz = new V3().crossVectors(fx, fy),
      fq = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fx, fy, fz)),
      NF = 16;
    for (let i = 0; i < NF; i++) {
      const u = i / (NF - 1) - 0.5,
        s = new THREE.Mesh(bladeGeo, hairM),
        len = (0.13 + 0.07 * hash3(i, 4, 9) - 0.04 * Math.abs(u)) * S * (B.maneK > 1.5 ? 1.5 : 1);
      s.scale.set(0.032 * S, len, 1);
      s.quaternion.copy(fq);
      s.rotateZ(u * 0.5 + (hash3(i, 2, 5) - 0.5) * 0.12);
      s.rotateX(-0.12 - 0.1 * hash3(i, 7, 3));
      at(R.head, s, [FORELOCK[0] + u * 0.07 * S, FORELOCK[1] + 0.005, FORELOCK[2] + 0.012 * S]);
    }
  }
  // tail: chain of groups hanging from the dock, each carrying a fan of strands
  const tail = [R.tail];
  let par = new THREE.Group();
  at(R.tail, par, TAILROOT);
  tail.push(par);
  const TR0 = [0.034, 0.039, 0.047, 0.062, 0.078, 0.086, 0.082, 0.068, 0.045],
    TR = [...Array(NTS + 1)].map((_, k) => {
      const t = (k / NTS) * 8,
        a = Math.min(7, Math.floor(t));
      return lerp(TR0[a], TR0[a + 1], t - a) * S * (B.feather ? 1.15 : 1) * (B.tailBush || 1);
    }),
    seg = ((0.12 * 8) / NTS) * S * (B.tailK || 1);
  for (let k = 0; k < NTS; k++) {
    if (k) {
      const g = new THREE.Group();
      g.position.y = -seg;
      par.add(g);
      par = g;
      tail.push(g);
    }
    const cg = new THREE.CylinderGeometry(TR[k], TR[k + 1], seg + 0.005, 14, 1, true).translate(0, -seg / 2, 0),
      uv = cg.attributes.uv;
    for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * 2, 0.75 + 0.2 * uv.getY(j));
    const sl = new THREE.Mesh(cg, hairM);
    sl.scale.z = 0.65;
    sl.userData.cyl = 1;
    sl.castShadow = !ghost;
    par.add(sl);
    const NSt = Math.round(7 * (B.tailBush || 1) ** 2);
    if (k >= DOCK - 1)
      for (let j = 0; j < (k < DOCK ? Math.ceil(NSt / 2) : NSt); j++) {
        const a = (j / NSt) * TAU + k * 1.3,
          rr = TR[k] * (0.55 + 0.4 * hash3(j, k, 3)),
          s = new THREE.Mesh(hairGeo, hairM);
        s.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr * 0.65);
        s.scale.set(
          0.45,
          (k === NTS - 1 ? 0.2 + 0.1 * hash3(j, k, 1) : 0.24 + 0.04 * hash3(j, k, 2)) * S * (B.tailK || 1),
          0.45,
        );
        s.rotation.set(Math.sin(a) * 0.05, 0, Math.cos(a) * 0.06);
        s.userData.bx = s.position.x;
        s.userData.bz = s.rotation.z;
        s.castShadow = false;
        par.add(s);
      }
  }
  // Friesian feathering: long hair falling over the hooves
  const featherM = [];
  if (B.feather)
    R.legs.forEach((L, li) => {
      const fm = ghost ? mat : hairM.clone();
      featherM.push(fm);
      for (let j = 0; j < 22; j++) {
        const a = (j / 22) * TAU,
          s = new THREE.Mesh(bladeGeo, fm),
          r = 0.05 * S * SH.legT;
        s.position.set(Math.sin(a) * r, 0.05 * S, Math.cos(a) * r + (li < 2 ? 0.005 : 0));
        s.rotation.set(Math.cos(a) * 0.14, a, -Math.sin(a) * 0.14, 'YXZ');
        s.scale.set(0.07 * S, (0.12 + 0.035 * hash3(j, li, 7)) * S, 0.6);
        s.castShadow = !ghost;
        L.fet.add(s);
      }
    });
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(R.bones));
  const root = new THREE.Group();
  root.add(mesh);
  return {
    root,
    mesh,
    body: R.body,
    loin: R.loin,
    by: R.body.position.y,
    neck: R.neck,
    head: R.head,
    ears: R.ears,
    legs: R.legs,
    tail,
    hairM,
    featherM,
    maneS,
    phase: 0,
    ghost,
    B,
    S,
    sweatU,
    breathU,
    eyes,
  };
}

// face markings live on the skull axis (base coordinates)
const FP = new V3(...KA.FP),
  FM = new V3(...KA.FM),
  FA = new V3().subVectors(FM, FP),
  FL = FA.length();
FA.normalize();
const FF = new V3(0, -FA.z, FA.y);
if (FF.y < 0) FF.multiplyScalar(-1);
function faceWhite(p, face, s) {
  if (face === 'none') return false;
  const v = new V3().subVectors(p, FP),
    t = v.dot(FA) / FL,
    front = v.dot(FF),
    x = Math.abs(p.x) + (noise3(p.x * 30 + s, p.y * 30, p.z * 30) - 0.5) * 0.02;
  if (!(front > (t > 0.95 ? -0.07 : 0.03))) return false;
  if (face === 'star') return (t - 0.19) ** 2 * FL * FL + x * x < 0.055 ** 2;
  if (face === 'snip') return t > 0.98 && t < 1.25 && x < 0.034;
  if (face === 'stripe') return t > 0.26 && t < 0.92 && x < 0.02;
  if (face === 'blaze') return t > 0.1 && t < 1.35 && x < 0.04 + 0.015 * t;
  if (face === 'bald') return t > -0.02 && t < 1.4 && x < 0.1;
  return false;
}
const _c = new THREE.Color(),
  _p = new V3(),
  NOSC = new THREE.Color('#2a1d17'),
  PINK = new THREE.Color('#d9b8aa');
function hairColor(cfg) {
  const hc = HAIRS[cfg.hair] && HAIRS[cfg.hair][1];
  return new THREE.Color(hc || (COATS[cfg.coat] || COATS.bay).hair);
}
// the finished coat, then the hair: a thin band of mane colour along the roots, the skin under the locks shaded a
// little darker (the shadow real hair casts), and tail colour on the dock only, not the buttocks around it
function horseColor(p, part, leg, cfg, out, hair) {
  if (part === 'tail') {
    const w = sstep(-0.925, -0.955, p.z) * sstep(0.068, 0.045, Math.hypot(p.x, p.y - 1.44));
    if (w > 0.99) return out.copy(hair);
    horseColor0(p, 'body', leg, cfg, out, hair);
    return out.lerp(hair, w);
  }
  horseColor0(p, part, leg, cfg, out, hair);
  if ((part === 'neck' || part === 'head' || part === 'body') && p.y > 1.2 && MANEB.length) {
    let d = 1,
      dr = 1;
    for (const [a, b] of MANEB) {
      const ux = b[0] - a[0],
        uy = b[1] - a[1],
        uz = b[2] - a[2],
        L2 = ux * ux + uy * uy + uz * uz || 1,
        t = clamp(((p.x - a[0]) * ux + (p.y - a[1]) * uy + (p.z - a[2]) * uz) / L2, 0, 1);
      const e = Math.hypot(p.x - a[0] - ux * t, p.y - a[1] - uy * t, p.z - a[2] - uz * t);
      if (e < d) d = e;
      const r = Math.hypot(p.x - a[0], p.y - a[1], p.z - a[2]);
      if (r < dr) dr = r;
    }
    if (d < 0.08) out.multiplyScalar(1 - 0.3 * sstep(0.08, 0.03, d));
    if (dr < 0.05) out.lerp(hair, sstep(0.05, 0.028, dr));
  }
  return out;
}
function horseColor0(p, part, leg, cfg, out, hair) {
  const C = COATS[cfg.coat] || COATS.bay,
    s = cfg.seed * 7.13;
  if (part === 'nostril') {
    out.copy(NOSC);
    return out;
  }
  if (part === 'hoof') {
    out.copy(cfg.legs[leg] > 0 || cfg.pattern === 'leopard' ? HOOF_L : HOOF_D);
    out.multiplyScalar(0.9 + 0.2 * noise3(p.x * 40, p.y * 90, p.z * 40));
    return out;
  }
  out.copy(C.body).multiplyScalar(0.9 + 0.2 * fbm(p.x * 3 + s, p.y * 3, p.z * 3));
  if (part === 'head' || part === 'muzzle') {
    const t = _p.subVectors(p, FP).dot(FA) / FL;
    out.lerp(C.muzzle, sstep(0.85, 1.1, t) * 0.55 + sstep(1.05, 1.3, t) * 0.25);
    const ex = Math.abs(p.x) - KA.eye[0],
      ey = p.y - KA.eye[1],
      ez = p.z - KA.eye[2];
    if (ex * ex + ey * ey + ez * ez < 0.0016) out.lerp(C.muzzle, 0.35);
  }
  if (C.points && leg >= 0) out.lerp(C.points, sstep(0.78, 0.48, p.y));
  if (C.points && part === 'ear') out.lerp(C.points, sstep(KA.earTip[0], KA.earTip[1], p.y));
  const head = part === 'head' || part === 'muzzle' || part === 'ear',
    lower = leg >= 0 && p.y < 0.62,
    pt = cfg.pattern;
  if (pt === 'pinto' && !head) {
    const n = fbm(p.x * 1.1 + s, p.y * 1.5 + s * 0.3, p.z * 1.9) + (p.y < 0.75 ? 0.22 : 0),
      w = sstep(0.545, 0.575, n);
    if (w > 0) out.lerp(WHITE, w);
  } else if (pt === 'appaloosa' && !head && !lower) {
    const m =
      sstep(-0.05, -0.45, p.z + (noise3(p.x * 4 + s, p.y * 4, p.z * 4) - 0.5) * 0.35) *
      sstep(1.0, 1.3, p.y + 0.2 * (noise3(p.z * 3, s, p.x * 3) - 0.5));
    if (m > 0.5) {
      const w = worley(p.x * 8 + s, p.y * 8, p.z * 8);
      if (w > 0.24) out.copy(WHITE);
      else out.multiplyScalar(0.85);
    }
  } else if (pt === 'leopard') {
    const w = worley(p.x * (head ? 10 : 6) + s, p.y * (head ? 10 : 6), p.z * (head ? 10 : 6));
    if (w > 0.32) out.copy(WHITE).multiplyScalar(0.97);
    else out.multiplyScalar(0.8);
  } else if (pt === 'dapple' && !lower && part !== 'muzzle') {
    const w = worley(p.x * 6 + s, p.y * 6, p.z * 6);
    _c.copy(out).lerp(WHITE, 0.45);
    out.lerp(_c, sstep(0.42, 0.15, w));
  } else if (pt === 'roan') {
    const r = hash3(Math.floor(p.x * 900), Math.floor(p.y * 900), Math.floor(p.z * 900));
    out.lerp(WHITE, (0.3 + 0.38 * r) * (head || lower ? 0.75 : 1));
  }
  if (leg >= 0) {
    const lv = cfg.legs[leg],
      lim = [0, 0.12, 0.32, leg < 2 ? 0.6 : 0.66][lv] + (noise3(p.x * 25 + s, p.y * 6, p.z * 25) - 0.5) * 0.07;
    if (lv && p.y < lim) out.copy(WHITE);
  }
  if ((part === 'head' || part === 'muzzle') && faceWhite(p, cfg.face, s)) {
    out.copy(WHITE);
    if (part === 'muzzle') out.lerp(PINK, 0.35);
  }
  return out;
}
function paintHorse(rig, cfg) {
  if (rig.ghost) return;
  const col = HGEO.attributes.color,
    U = HGEO.userData,
    c = new THREE.Color(),
    p = new V3(),
    hair = hairColor(cfg);
  for (let i = 0; i < col.count; i++) {
    p.fromArray(U.base, i * 3);
    horseColor(p, U.parts[i], U.legs[i], cfg, c, hair);
    const o = U.ao ? 0.5 + 0.5 * Math.pow(U.ao[i], 1.3) : 1;
    col.setXYZ(i, c.r * o, c.g * o, c.b * o);
  }
  col.needsUpdate = true;
  rig.hairM.color.copy(hair);
  // feathering takes the colour of the leg it grows from (white over a sock)
  (rig.featherM || []).forEach((m, li) => {
    const J = LEGJ0[li][2];
    p.set(J[0], 0.13, J[2]);
    horseColor(p, 'leg', li, cfg, c, hair);
    m.color.copy(c);
  });
}

// gait table
const GT = [
  { v: 0, f: 0, duty: 0.62, A: 0, K: 0, off: [0.25, 0.75, 0, 0.5], bob: 0 },
  { v: 1.8, f: 0.95, duty: 0.62, A: 0.3, K: 0.7, off: [0.25, 0.75, 0, 0.5], bob: 0.012 },
  { v: 4.5, f: 1.45, duty: 0.5, A: 0.42, K: 1, off: [0, 0.5, 0.5, 0], bob: 0.045 },
  { v: 8.5, f: 1.75, duty: 0.45, A: 0.58, K: 1.2, off: [0.66, 0.33, 0, 0.33], bob: 0.05 },
  { v: 15, f: 2.15, duty: 0.4, A: 0.74, K: 1.35, off: [0.6, 0.5, 0, 0.1], bob: 0.045 },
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
// the mane: each stretch of it is a little spring that lifts and flows back in the moving air, bounces with each stride and flutters in the wind
function maneLife(rig, dt, s, T) {
  const M = rig.maneS;
  if (!M || !M.length) return;
  rig.neck.getWorldPosition(_mp);
  const y = _mp.y,
    v = rig.mny != null ? (y - rig.mny) / Math.max(dt, 1e-3) : 0,
    a = rig.mnv != null ? clamp((v - rig.mnv) / Math.max(dt, 1e-3), -40, 40) : 0;
  rig.mny = y;
  rig.mnv = v;
  const C = rig.mc || (rig.mc = [...Array(MANE_CL)].map(() => ({ l: 0, vl: 0, b: 0, vb: 0 }))),
    air = sstep(1, 10, s.speed),
    W = windAt(T),
    wg = Math.hypot(W[0], W[2]);
  const steps = Math.max(1, Math.ceil(dt / 0.01)),
    h = Math.min(dt, 0.05) / steps;
  for (let k = 0; k < MANE_CL; k++) {
    const c = C[k],
      f = k / (MANE_CL - 1);
    const tl = air * 0.36 + wg * 0.035 + (0.1 * air + 0.025 * wg) * Math.sin(T * (5 + 5 * air) - k * 0.8),
      tb = air * 0.32 + 0.05 * air * Math.sin(T * 4 - k * 0.6);
    // a softer spring, kicked hard by each stride's up-and-down: the mane flops and settles with every beat
    for (let i = 0; i < steps; i++) {
      c.vl += (26 * (tl - c.l) - 2 * Math.sqrt(26) * 0.16 * c.vl - a * 0.22 * (0.5 + 0.5 * f)) * h;
      c.l += c.vl * h;
      c.vb += (22 * (tb - c.b) - 2 * Math.sqrt(22) * 0.22 * c.vb + a * 0.06) * h;
      c.b += c.vb * h;
    }
  }
  const fl = 0.03 + 0.08 * air + 0.03 * wg; // each lock also flutters on its own
  for (const m of M) {
    const c = C[m.userData.c],
      r = m.userData.r,
      j = 0.75 + 0.5 * r,
      e = fl * Math.sin(T * (9 + 5 * r) + r * 40);
    m.quaternion
      .copy(m.userData.q0)
      .multiply(_mq.setFromAxisAngle(_mx, -(c.l * j + e)))
      .multiply(_mq.setFromAxisAngle(_mz, -(c.b * j + e * 0.5) * m.userData.wf));
  }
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
  // the hair's natural shape: carrying on from the dock, curving to hang straight down. Each point is drawn toward
  // that shape (a fixed target, so the spring can't pump energy in), stiffest near the dock.
  const R = C.r || (C.r = new Float32Array(3 * (m + 1)));
  R[0] = pin.x;
  R[1] = pin.y;
  R[2] = pin.z;
  for (let j = 1; j <= m; j++) {
    const w = sstep(0, 1, j / m) * 0.85 + 0.1;
    let ux = dd.x * (1 - w),
      uy = dd.y * (1 - w) - w,
      uz = dd.z * (1 - w);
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
        ks = lerp(2.5, 170, Math.pow(1 - f, 3)),
        pa = i - 3;
      const tx = W[0] + Math.sin(T * 6.3 + j * 1.7) * 0.7 * fl,
        ty = Math.sin(T * 4.7 + j * 2.3) * 0.4 * fl,
        tz = W[2] + Math.sin(T * 5.6 + j * 1.1) * 0.7 * fl;
      V[i] += (kd * (tx - V[i]) + ks * (R[i] - P[i]) - 9 * (V[i] - V[pa])) * h;
      V[i + 1] +=
        (-9.8 +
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
function animHorse(rig, dt, s, onStep) {
  // s:{speed,air,vy,v0,time,rear,stumble,idle,steer}
  const g = gp(s.speed, rig.B && rig.B.gt === 'iceland' ? GT_ICE : GT),
    Bs = (rig.B && rig.B.st) || {},
    KN = Bs.knee || 1;
  rig.phase += g.f * (Bs.stride || 1) * dt;
  const T = s.time;
  const air = (rig.airB = lerp(rig.airB || 0, s.air ? 1 : 0, 1 - Math.exp(-dt * 14))),
    k = clamp(s.vy / (s.v0 || 7), -1, 1),
    kk = (k + 1) / 2;
  if (s.rear > 0 && !(rig.prear > 0)) rig.rk = s.speed > 6.5 ? 'stop' : 'rear';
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
  }
  rig.wasAir = !!s.air;
  rig.landT = rig.landT == null ? 9 : rig.landT + dt;
  const lp = clamp(rig.landT / (LANDT * (rig.landK || 1)), 0, 1);
  const cg = sstep(5, 11, s.speed) * (rig.B && rig.B.gt === 'iceland' && s.speed < 8 ? 0.25 : 1);
  rig.cg = cg; // canter and gallop: the rocking gaits (the tölt stays level)
  let pitch =
      Math.sin(ph) * 0.06 * cg - air * k * 0.28 + (s.slope || 0) + 0.12 * (1 - sstep(0.2, 1, lp)) * (lp < 1 ? 1 : 0),
    bob = Math.abs(Math.sin(ph * (g.gal > 0.5 ? 1 : 2))) * g.bob * (Bs.bob || 1);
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
    const nd = s.air ? 0 : Math.min(0.09 * (rig.S || 1), rig.need || 0);
    rig.drop = Math.max(nd, (rig.drop || 0) * Math.exp(-dt * 5));
  }
  rig.need = 0;
  rig.body.rotation.x = pitch;
  rig.body.position.y = rig.by + bob - (s.speed > 0 ? 0.02 : 0) - rig.drop;
  rig.camBob = s.air ? 0 : bob;
  rig.camPitch = s.air ? 0 : Math.sin(ph) * 0.045 * g.gal;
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
    const p2 = frac(rig.phase + g.off[2]),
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
  }
  const flex = rig.flex,
    cl = Math.cos(flex),
    sl = Math.sin(flex);
  // a planted hoof must stay put: the ground it covers in stance (speed x stance time) can't exceed what the leg
  // can reach, so as speed rises each hoof spends a smaller part of the stride on the ground (more time in the air)
  const fs = g.f * (Bs.stride || 1),
    SS = rig.S || 1,
    du = fs > 0 && s.speed > 0 ? Math.min(g.duty, (0.78 * SS * fs) / s.speed) : g.duty,
    Ls = fs > 0 ? (s.speed * du) / fs : 0,
    cp = Math.cos(pitch),
    sp = Math.sin(pitch),
    byy = rig.body.position.y,
    bzz = rig.body.position.z,
    lf = sstep(0.3, 4, s.speed);
  rig.legs.forEach((L, i) => {
    const p = frac(rig.phase + g.off[i]),
      st = p < du,
      q = st ? p / du : (p - du) / (1 - du);
    const strike = L.lastP > p;
    if (onStep && s.speed > 0.3 && !s.air && strike) onStep(i, g);
    L.lastP = p;
    if (strike && L.front && s.speed > 3 && !s.air) rig.nv = (rig.nv || 0) + 0.4 + 0.6 * cg + 0.2 * g.gal;
    if (strike && !L.front && s.speed > 6 && !s.air) rig.tkick = (rig.tkick || 0) + 0.15 + 0.25 * g.gal; // front hooves landing nod the head
    let fz,
      lift = 0,
      a3;
    if (st) {
      fz = L.hz + Ls * (0.5 - q);
      const load = Math.sin(Math.PI * q);
      a3 = L.p3 - load * 0.38 * sstep(3, 15, s.speed);
    } // fetlock sinks under load
    else {
      const e = q * q * (3 - 2 * q),
        reach = Math.sin(Math.PI * q) ** 2 * (L.front ? 0.12 : 0.08) * Ls;
      fz = L.hz + Ls * (e - 0.5) + reach;
      lift =
        Math.sin(Math.PI * Math.min(1, q * 1.12)) ** 1.3 * (L.front ? 0.17 * KN : 0.14) * SS * lf * (1 + 0.5 * g.gal);
      a3 = L.p3 + Math.sin(Math.PI * Math.min(1, q * 1.15)) * (L.front ? 1.35 : 1.05) * lf;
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
    const fy = (s.gnd ? s.gnd(L.J[0][0], fz) : 0) + lift;
    // fetlock target in the root frame, then into the hip's frame (through the body's bob and pitch)
    const Ty = fy + L.l3 * Math.cos(a3),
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
    }
    ly -= L.hip.position.y;
    lz -= L.hip.position.z;
    // a standing horse locks its forelegs: small shortfalls are taken up by the hoof settling, not by bending the knee
    if (L.front && s.speed < 0.5 && !s.air) {
      const D0 = Math.hypot(ly, lz),
        df = (L.l1 + L.l2) * 0.998 - D0;
      if (df > 0 && df < 0.015) {
        ly *= (D0 + df) / D0;
        lz *= (D0 + df) / D0;
      }
    }
    if (st && !s.air) {
      const sh = Math.hypot(ly, lz) - (L.l1 + L.l2) * 0.995;
      if (sh > 0) rig.need = Math.max(rig.need || 0, (rig.drop || 0) + sh * 1.05);
    }
    const sg = L.front ? 1 : -1,
      l1 = L.l1,
      l2 = L.l2,
      D = clamp(Math.hypot(ly, lz), Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.999),
      tau = Math.atan2(-lz, -ly);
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
    L.fet.rotation.x = lerp(fe, jfe, bl);
    // turning: a planted hoof stays put on the ground while the body swings round above it, so in the body's frame it
    // drifts sideways through the stance (front and hind legs opposite ways), then the swing steps it back under
    {
      const om = s.omega || 0,
        Tst = fs > 0 ? du / fs : 0.5,
        zr = L.hz - -0.1 * SS,
        half = -zr * om * Tst * 0.5,
        lim = 0.16 * SS;
      const tl =
        clamp(st ? half * (2 * q - 1) : lerp(half, -half, q * q * (3 - 2 * q)), -lim, lim) *
        (1 - bl) *
        sstep(0.05, 0.3, Math.abs(om) + s.speed * 0.1);
      rig.lat = rig.lat || [0, 0, 0, 0];
      rig.lat[i] = lerp(rig.lat[i], tl, 1 - Math.exp(-dt * 25));
      L.hip.rotation.z = (i >= 2 ? -rig.loin.rotation.z : 0) + Math.atan2(rig.lat[i], 1.05 * SS);
    }
  });
  // head and neck as a damped pendulum, kicked by the front hooves; stretched forward over a fence
  rig.na = rig.na || 0;
  rig.nv = rig.nv || 0;
  {
    const h = Math.min(dt, 0.05);
    rig.nv += (-70 * rig.na - 8 * rig.nv) * h;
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
  rig.neck.rotation.x = nk;
  rig.head.rotation.x = -nk * 0.45 + (s.idle ? Math.sin(T * 0.9 + 1) * 0.05 : 0) + 0.05 * g.gal;
  rig.neck.rotation.y = lerp(
    rig.neck.rotation.y,
    s.idle ? Math.sin(T * 0.23) * 0.12 : (s.steer || 0) * 0.16 * (0.4 + 0.6 * Math.min(1, s.speed / 8)),
    1 - Math.exp(-dt * 6),
  );
  // tail: a chain of damped springs. Each segment chases its resting carriage (higher with speed, lifted for
  // droppings, swishing at a halt) while turns fling it outward, take-off whips it down then up, and every
  // hind-hoof strike at the canter/gallop bounces it.
  rig.tail[0].rotation.x = sstep(0, 13, s.speed) * 0.75 + air * 0.25 + (s.lift || 0) * 0.9;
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
              ? 0.42 + ((rig.B && rig.B.tailHigh) || 0) + (s.lift || 0) * 0.5
              : (0.025 - (s.lift || 0) * 0.06) * dk) +
            sstep(2, 14, s.speed) * (i === 1 ? 0.4 : 0.11 * dk) +
            air * 0.06 * (i === 1 ? 1 : dk);
        const tz =
          Math.sin(T * (s.idle ? 2 : 3.4) - i * 0.45) *
            (s.idle ? 0.035 + 0.06 * Math.max(0, Math.sin(T * 0.4)) : 0.012) +
          sw * Math.sin(TAU * frac(rig.phase + g.off[2]) - i * 0.35);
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

let horse = buildHorse(false);
paintHorse(horse, cfg);
scene.add(horse.root);
let ghost = buildHorse(true);
ghost.root.visible = false;
scene.add(ghost.root);
function disposeRig(r) {
  r.root.traverse(o => {
    if (
      o.geometry &&
      o.geometry !== HGEO &&
      o.geometry !== bladeGeo &&
      o.geometry !== hairGeo &&
      o.geometry !== strandGeo
    )
      o.geometry.dispose();
    if (o.material && o.material.dispose) o.material.dispose();
  });
  scene.remove(r.root);
}
// rebuild both rigs in a new breed's shape (about a second); keep pose/position
function rebuildHorse() {
  const p = horse.root.position.clone(),
    r = horse.root.rotation.y,
    gv = ghost.root.visible,
    tag = ghostTag;
  disposeRig(horse);
  ghost.root.remove(tag);
  disposeRig(ghost);
  shapeHorse();
  horse = buildHorse(false);
  paintHorse(horse, cfg);
  horse.root.position.copy(p);
  horse.root.rotation.y = r;
  scene.add(horse.root);
  ghost = buildHorse(true);
  ghost.root.visible = gv;
  ghost.root.add(tag);
  scene.add(ghost.root);
}
