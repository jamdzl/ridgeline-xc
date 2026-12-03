// Ridgeline Cross-Country — Course layouts: Classic, seeded generator, terrain height.
// Scripts load in order (1-…8) and share one scope; see README.
/* ---------- course: classic layout + seeded generator ---------- */
const CLASSIC = {
  key: 'classic',
  name: 'Classic course',
  diff: 'normal',
  HO: [0, 0, 0, 0],
  water: 6,
  CP: [
    [0, -150],
    [90, -168],
    [168, -118],
    [198, -30],
    [160, 48],
    [188, 128],
    [118, 188],
    [28, 150],
    [-42, 188],
    [-130, 168],
    [-188, 92],
    [-150, 12],
    [-190, -70],
    [-122, -140],
    [-60, -112],
  ],
  FDEF: [
    ['log', 0.8],
    ['rails', 0.9],
    ['coop', 0.9],
    ['hedge', 1],
    ['barrels', 0.9],
    ['table', 1],
    ['log', 0.8],
    ['wall', 1.05],
    ['brush', 1.1],
    ['rails', 1.05],
    ['coop', 1.05],
    ['hedge', 1.15],
  ],
};
CLASSIC.fenceU = CLASSIC.FDEF.map((_, i) => (i + 1) / 13 + 0.012);
CLASSIC.labels = CLASSIC.FDEF.map((_, i) => '' + (i + 1));
const FTYPES = ['log', 'rails', 'coop', 'hedge', 'barrels', 'table', 'wall', 'brush'];
const DIFF = {
  easy: { n: 8, R: 125, h: [0.6, 0.85], minR: 26, combos: 0, alts: 1, bank: 0.55, label: 'Easy' },
  normal: { n: 12, R: 165, h: [0.8, 1.1], minR: 20, combos: 1, alts: 2, bank: 0.75, label: 'Normal' },
  hard: { n: 15, R: 192, h: [0.95, 1.25], minR: 15, combos: 2, alts: 3, bank: 0.95, label: 'Hard' },
};
function genCourse(seed, dk) {
  const D = DIFF[dk] || DIFF.normal;
  for (let at = 0; at < 60; at++) {
    const rnd = mulberry(seed * 7919 + at * 1013 + dk.length * 31);
    // course shape, from its own draw: a flowing loop, a twisty loop with more bends, or a figure-8 that crosses itself
    const sv = mulberry(seed * 97 + 3)(),
      SHAPE = at >= 30 ? 'loop' : sv < 0.34 ? 'loop' : sv < 0.52 ? 'twisty' : sv < 0.7 ? 'figure-8' : 'meandering'; // a shape that won't fit falls back to a loop
    const N = SHAPE === 'twisty' ? (rnd() < 0.6 ? 8 : 10) : SHAPE === 'figure-8' ? 18 : 10 + ((rnd() * 6) | 0),
      rot = rnd() * TAU;
    let CP;
    if (SHAPE === 'meandering') {
      // layered waves round a loop: hairpins, inner loops, S-bends, the track crossing itself
      const K = [
          [1, 0.85],
          [2, 0.22 + 0.22 * rnd()],
          [3, 0.1 + 0.14 * rnd()],
          [4, 0.03 + 0.06 * rnd()],
          [5, 0.01 + 0.03 * rnd()],
        ],
        ph = K.map(() => [rnd() * TAU, rnd() * TAU]);
      CP = [];
      const NN = 26;
      for (let i = 0; i < NN; i++) {
        const t = (i / NN) * TAU;
        let x = 0,
          z = 0;
        K.forEach(([k, a], j) => {
          x += a * Math.cos(k * t + ph[j][0]);
          z += a * Math.sin(k * t + ph[j][1]);
        });
        CP.push([x, z]);
      }
      const mx = Math.max(...CP.map(p => Math.hypot(p[0], p[1]))),
        sc = Math.min(D.R * 1.3, 226) / mx;
      CP = CP.map(p => [
        p[0] * sc * Math.cos(rot) - p[1] * sc * Math.sin(rot),
        p[0] * sc * Math.sin(rot) + p[1] * sc * Math.cos(rot),
      ]);
    } else if (SHAPE === 'figure-8') {
      const A = D.R * (0.92 + 0.12 * rnd()),
        B = D.R * (1.0 + 0.15 * rnd());
      CP = [];
      for (let i = 0; i < N; i++) {
        const t = (i / N) * TAU,
          j = 1 + (rnd() - 0.5) * 0.1,
          x = A * Math.sin(t) * j,
          z = B * Math.sin(t) * Math.cos(t) * j * 1.5;
        CP.push([x * Math.cos(rot) - z * Math.sin(rot), x * Math.sin(rot) + z * Math.cos(rot)]);
      }
    } else {
      const tw = SHAPE === 'twisty';
      let rad = [];
      for (let i = 0; i < N; i++)
        rad.push(D.R * (tw ? (i % 2 ? (N > 8 ? 0.8 : 0.74) : 1.12) + (rnd() - 0.5) * 0.1 : 0.68 + 0.64 * rnd())); // twisty: in and out around the course, a clover of S-bends
      if (!tw) rad = rad.map((r, i) => (r * 2 + rad[(i + 1) % N] + rad[(i + N - 1) % N]) / 4);
      CP = rad.map((r, i) => {
        const a = rot + (i / N) * TAU + (rnd() - 0.5) * (tw ? 0.2 : 0.3);
        return [Math.cos(a) * r, Math.sin(a) * r];
      });
    }
    if (Math.max(...CP.map(p => Math.hypot(p[0], p[1]))) > 232) continue;
    const cv = new THREE.CatmullRomCurve3(
        CP.map(p => new V3(p[0], 0, p[1])),
        true,
        'centripetal',
      ),
      L = cv.getLength(),
      M = Math.ceil(L / 4),
      P = [];
    for (let i = 0; i < M; i++) P.push(cv.getPointAt(i / M));
    const RC = P.map((b, i) => {
      const a = P[(i + M - 2) % M],
        c = P[(i + 2) % M],
        ab = a.distanceTo(b),
        bc = b.distanceTo(c),
        ca = c.distanceTo(a),
        q = (ab + bc + ca) / 2;
      return (ab * bc * ca) / (4 * Math.sqrt(Math.max(1e-9, q * (q - ab) * (q - bc) * (q - ca))));
    });
    if (Math.min(...RC) < D.minR * (SHAPE === 'meandering' ? 0.7 : 1)) continue; // meandering courses may have real hairpins
    const CX = P.map((p, i) => {
      let m = 1e9;
      for (let j = 0; j < M; j++) {
        const d = Math.min(Math.abs(i - j), M - Math.abs(i - j));
        if (d * 4 < 60) continue;
        m = Math.min(m, Math.hypot(p.x - P[j].x, p.z - P[j].z));
      }
      return m;
    });
    if (SHAPE === 'loop' && Math.min(...CX) < 26) continue;
    const nearX = u => CX[Math.floor(frac(u) * M) % M] < 30;
    const rcAt = u => RC[Math.floor(frac(u) * M) % M],
      straight = (u, len) => {
        let m = 1e9;
        for (let d = -8; d <= len; d += 4) {
          if (nearX(u + d / L)) return 0;
          m = Math.min(m, rcAt(u + d / L));
        }
        return m;
      };
    // jump "units": a single fence, an a/b combination, a bank (up + drop), a ditch, or a fence with a long-route option
    const units = D.n - D.combos,
      u0 = 75 / L,
      u1 = 1 - 60 / L,
      FD = [],
      FU = [],
      LB = [];
    let prevT = '';
    const kind = new Array(units).fill('single');
    const free = () => {
      const c = [];
      for (let k = 1; k < units - 1; k++) if (kind[k] === 'single') c.push(k);
      return c[(rnd() * c.length) | 0];
    };
    for (let c = 0; c < D.combos; c++) kind[free()] = 'combo';
    kind[free()] = 'bank';
    if (dk !== 'easy') kind[free()] = 'ditch';
    for (let c = 0; c < D.alts; c++) {
      const k = free();
      if (k != null) kind[k] = 'alt';
    }
    let ok = true,
      num = 0;
    for (let k = 0; k < units; k++) {
      let u = u0 + ((k + 0.5) / units) * (u1 - u0),
        bestU = u,
        bestS = -1;
      const K = kind[k],
        need = K === 'combo' ? 20 : K === 'bank' ? 26 : K === 'alt' ? 30 : 4;
      const span = SHAPE === 'figure-8' || SHAPE === 'meandering' ? 40 : 14;
      for (let d = -span; d <= span; d += 2) {
        const uu = u + d / L,
          sc = straight(uu, need);
        if (sc > bestS) {
          bestS = sc;
          bestU = uu;
        }
      }
      if (bestS < (K === 'bank' || K === 'alt' ? 45 : 30)) {
        if (K === 'single' || K === 'ditch') {
          ok = false;
          break;
        }
        kind[k] = 'single';
        k--;
        continue;
      }
      num++;
      // about three quarters of the rail fences become triple bars (its own draw, so the rest of the course is unchanged)
      const pick = wide => {
        let t;
        do t = FTYPES[(rnd() * FTYPES.length) | 0];
        while (t === prevT || (wide && t === 'barrels'));
        prevT = t;
        return t === 'rails' && mulberry(seed * 53 + k * 7 + FD.length)() < 0.75 ? 'triple' : t;
      };
      const hh = () => Math.round(lerp(D.h[0], D.h[1], Math.min(1, (k / units) * 0.6 + rnd() * 0.45)) * 20) / 20;
      if (K === 'combo') {
        const t = rnd() < 0.5 ? 'rails' : pick(),
          h = hh();
        FD.push([t, h], [rnd() < 0.5 ? t : 'log', h]);
        FU.push(bestU, bestU + 16 / L);
        LB.push(num + 'a', num + 'b');
      } else if (K === 'bank') {
        const h = D.bank;
        FD.push(['bank', h], ['drop', h]);
        FU.push(bestU, bestU + 9 / L);
        LB.push(num + 'a', num + 'b');
      } else if (K === 'ditch') {
        FD.push(['ditch', 0.5]);
        FU.push(bestU);
        LB.push('' + num);
      } else if (K === 'alt') {
        const h = hh();
        FD.push([
          'arrow',
          h,
          { alt: { type: pick(true), h: Math.max(D.h[0] - 0.05, h - 0.15), side: rnd() < 0.5 ? -1 : 1 } },
        ]);
        FU.push(bestU);
        LB.push('' + num);
      } else {
        FD.push([pick(), hh()]);
        FU.push(bestU);
        LB.push('' + num);
      }
    }
    if (!ok) continue;
    // water: the single fence with the straightest run after it, in the middle part of the course
    let w = -1,
      ws = 0;
    FU.forEach((u, i) => {
      if (/[ab]/.test(LB[i]) || FD[i][2] || FD[i][0] === 'ditch' || u < 0.3 || u > 0.8) return;
      const nx = FU[i + 1] ?? 1;
      if ((nx - u) * L < 42) return;
      const sc = straight(u, 28);
      if (sc > ws) {
        ws = sc;
        w = i;
      }
    });
    if (w < 0) continue;
    FD[w] = dk === 'easy' ? ['log', Math.min(FD[w][1], 0.8)] : ['step', 0];
    // terrain character from its own draw (so a course's layout is unchanged): flat, rolling, hilly or steep
    const tr = mulberry(seed * 31 + 7)(),
      TER = tr < 0.25 ? ['flat', 0.55] : tr < 0.6 ? ['rolling', 1] : tr < 0.86 ? ['hilly', 1.75] : ['steep', 2.4];
    return {
      key: '',
      diff: dk,
      CP,
      FDEF: FD,
      fenceU: FU,
      labels: LB,
      water: w,
      HO: [rnd() * 6, rnd() * 6, rnd() * 6, rnd() * 6],
      terrain: TER[0],
      hill: TER[1],
      shape: SHAPE,
    };
  }
  return Object.assign({}, CLASSIC);
}
const ALTS = [];
let COURSE = CLASSIC,
  curve,
  LEN,
  FDEF,
  NF,
  fenceU,
  pondC,
  PY,
  WATER_Y,
  HO = [0, 0, 0, 0],
  best = null;
const POND_R = 10,
  SAMP = [],
  BIN = 16,
  bins = new Map(),
  bk = (x, z) => Math.floor(x / BIN) + ',' + Math.floor(z / BIN);
let HILL = 1;
function H0(x, z) {
  let h =
    HILL *
      (4.5 * Math.sin(x * 0.011 + 0.4 + HO[0]) * Math.cos(z * 0.009 + HO[1]) +
        2 * Math.sin(x * 0.029 + 1.3 + HO[2]) * Math.sin(z * 0.025 + 0.7 + HO[3])) +
    0.7 * Math.sin(x * 0.07 + z * 0.05 + HO[1]) +
    0.25 * Math.sin(x * 0.19 - z * 0.17);
  if (HILL > 1) h += (HILL - 1) * 6 * Math.sin(x * 0.0055 + HO[2]) * Math.sin(z * 0.0062 + 1.1 + HO[0]); // hilly courses: big ridges and valleys too
  const r = Math.hypot(x, z);
  h += sstep(250, 430, r) * 55 * (0.6 + 0.4 * Math.sin(Math.atan2(z, x) * 5 + 1));
  return h;
}
const inPond = (x, z) => Math.hypot(x - pondC.x, z - pondC.z) < POND_R * 1.25 && H(x, z) < WATER_Y - 0.05;
// the water complex is dug into the land as a real one is: on a slope, cut into the uphill side and built up on the
// downhill side to a level shoreline just above the water all round, the basin inside (~0.55 m deep at the middle),
// and the ground blending back to the natural lie of the land over the next ~7 m. (Dug relative to the middle alone,
// on a hillside the downhill shore fell away below the water, which hung in the air there.)
function H(x, z) {
  const h = H0(x, z),
    d = Math.hypot(x - pondC.x, z - pondC.z),
    RE = POND_R * 1.2;
  if (d >= RE + 7) return h;
  const shore = WATER_Y + 0.15;
  if (d < RE) return shore - 0.7 * (1 - sstep(POND_R * 0.5, RE, d));
  return lerp(shore, h, sstep(RE, RE + 7, d));
}
function setCourse(C) {
  COURSE = C;
  HO = C.HO;
  HILL = C.hill || 1;
  curve = new THREE.CatmullRomCurve3(
    C.CP.map(p => new V3(p[0], 0, p[1])),
    true,
    'centripetal',
  );
  LEN = curve.getLength();
  FDEF = C.FDEF;
  NF = FDEF.length;
  fenceU = C.fenceU;
  pondC = curve.getPointAt(frac(fenceU[C.water] + 13 / LEN));
  PY = H0(pondC.x, pondC.z);
  WATER_Y = PY - 0.35;
  SAMP.length = 0;
  bins.clear();
  const n = Math.ceil(LEN / 2);
  for (let i = 0; i < n; i++) {
    const p = curve.getPointAt(i / n);
    SAMP.push([p.x, p.z]);
  }
  ALTS.length = 0;
  FDEF.forEach((F, i) => {
    const o = F[2] && F[2].alt;
    if (!o) return;
    const u = frac(fenceU[i]),
      c = curve.getPointAt(u),
      t = curve.getTangentAt(u).setY(0).normalize(),
      n = new V3(t.z, 0, -t.x);
    const ac = c.clone().addScaledVector(n, o.side * 14),
      p0 = curve.getPointAt(frac(u - 28 / LEN)),
      p2 = curve.getPointAt(frac(u + 28 / LEN)),
      ctl = ac.clone().multiplyScalar(2).sub(p0.clone().add(p2).multiplyScalar(0.5)),
      pts = [];
    for (let j = 0; j <= 40; j++) {
      const q = j / 40,
        a = (1 - q) * (1 - q),
        b = 2 * (1 - q) * q,
        cc = q * q;
      pts.push([p0.x * a + ctl.x * b + p2.x * cc, p0.z * a + ctl.z * b + p2.z * cc]);
    }
    ALTS.push({ i, c: ac, t, n, pts });
  });
  for (const s of SAMP.concat(...ALTS.map(a => a.pts))) {
    const k = bk(s[0], s[1]);
    if (!bins.has(k)) bins.set(k, []);
    bins.get(k).push(s);
  }
}
function trackDist(x, z) {
  let m = 1e9;
  const bx = Math.floor(x / BIN),
    bz = Math.floor(z / BIN);
  for (let a = -1; a < 2; a++)
    for (let b = -1; b < 2; b++) {
      const L = bins.get(bx + a + ',' + (bz + b));
      if (L)
        for (const s of L) {
          const d = (s[0] - x) ** 2 + (s[1] - z) ** 2;
          if (d < m) m = d;
        }
    }
  return Math.sqrt(m);
}
const world = new THREE.Group();
scene.add(world);
let GRASS = null;
const TREES = [],
  TB = 10,
  tgrid = new Map();
