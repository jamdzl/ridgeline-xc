// Ridgeline Cross-Country — Horse data: breeds, coats, patterns and markings, and the current horse settings.
// The horse continues in 4a (shape), 4b (rig), 4c (colour), 4d (motion) and 4e (setup).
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
  auto: ['Natural', null], // (the coat's own: a bay's black, a palomino's cream)
  coat: ['Same as coat', null],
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
    wavy: 1, // long crimped mane and tail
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
  const s = JSON.parse(localStorage.getItem(RK('xc-horse-cfg')));
  if (s && COATS[s.coat]) cfg = Object.assign({}, DEF, s);
} catch (e) {}
if (!BREEDS[cfg.breed]) cfg.breed = 'thoroughbred';
// (the rider list holds each rider's name; a newly added rider starts here with a fresh horse and that name)
if (RIDER.name) cfg.rider = RIDER.name;
const breed = () => BREEDS[cfg.breed] || BREEDS.thoroughbred;
let SWEAT = 0;
