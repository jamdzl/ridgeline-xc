// Ridgeline Cross-Country — Course layouts: Classic, seeded generator, terrain height.
// Scripts load in order (1-…8) and share one scope; see README.
/* ---------- course: classic layout + seeded generator ---------- */
const CLASSIC = {
  key: 'classic',
  name: 'Classic course',
  diff: 'intermediate',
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
// Levels, built to the USEA cross-country course design guidelines for Novice, Intermediate and Advanced: the height of
// the fences, which questions appear, the angle of the corners, the width of the narrows, the coffin and ditch sizes,
// and the true distances in combinations (in strides, sized to the game horse's jump: see trueGap)
const LEVELS = {
  novice: {
    label: 'Novice',
    n: 10,
    R: 140,
    h: [0.7, 0.9],
    minR: 24,
    combos: 1,
    cs: 2, // strides in a combination
    alts: 1,
    bank: 0.65,
    corner: 22, // degrees between the two arms
    cSpread: [0.9, 1.8], // spread at the flag, and the widest a horse is asked to stand off and jump
    narrow: 3.05, // 10'
    ditch: 0.76, // open ditch, 2'6"
    coffin: { half: true, s: [2], dw: 0.76, dip: 0.3 }, // a half coffin: rails, a few strides, a ditch
    trak: { dw: 0.7, dd: 0.3 }, // a shallow scoop under the log
    tbrush: [1.8, 3.05], // triple brush front and back width (two brushes at this level)
    bull: false,
    water: 'log',
    picks: ['corner', 'narrow', 'coffin'],
  },
  intermediate: {
    label: 'Intermediate',
    n: 13,
    R: 175,
    h: [0.95, 1.15],
    minR: 19,
    combos: 1,
    cs: 1,
    alts: 2,
    bank: 0.85,
    corner: 60,
    cSpread: [0.85, 1.9],
    narrow: 1.6,
    ditch: 1.83,
    coffin: { s: [1, 1], dw: 1.37, dip: 0.5 },
    trak: { dw: 1.3, dd: 0.6 },
    tbrush: [0.6, 1.68],
    bull: true,
    water: 'out',
    wout: 0.6,
    picks: ['corner', 'narrow', 'coffin', 'trak', 'ditch'],
  },
  advanced: {
    label: 'Advanced',
    n: 15,
    R: 198,
    h: [1.05, 1.2],
    minR: 15,
    combos: 2,
    cs: 1,
    alts: 2,
    bank: 0.95,
    corner: 75,
    cSpread: [0.85, 1.9],
    narrow: 1.45,
    ditch: 2.44,
    coffin: { s: [1, 1], dw: 1.52, dip: 0.55 },
    trak: { dw: 1.5, dd: 0.6 },
    tbrush: [0.5, 1.37],
    bull: true,
    water: 'full',
    wout: 0.75,
    picks: ['corner', 'narrow', 'narrow', 'coffin', 'trak'],
  },
};
// (courses saved before the levels were renamed)
const LEVEL_OF = { easy: 'novice', normal: 'intermediate', hard: 'advanced' };
const lvKey = k => (LEVELS[k] ? k : LEVEL_OF[k] || 'intermediate'),
  lvOf = k => LEVELS[lvKey(k)];
const DIFF = LEVELS;
// a true distance between two elements, at the game horse's scale: the landing over the first, so many canter strides,
// and the take-off for the next (each about half the jump's length at a working canter of 8.5 m/s)
const TRUE_V = 8.5,
  STRIDE = 3.8;
const halfArc = h => TRUE_V * Math.sqrt((2 * (Math.max(0.3, h) + 0.15)) / 20);
const trueGap = (h1, h2, strides) => halfArc(h1) + halfArc(h2) + strides * STRIDE + 0.6;
function genCourse(seed, dk) {
  dk = lvKey(dk);
  const D = LEVELS[dk];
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
    // how far the track turns over the last len metres before u (degrees): every fence gets a straight run-in, about
    // six strides, so it can be met straight at a gallop (fences just round a bend caused most of the "not straight"
    // stops)
    const hd = u => {
        const i = Math.floor(frac(u) * M) % M,
          a = P[i],
          b = P[(i + 1) % M];
        return Math.atan2(b.x - a.x, b.z - a.z);
      },
      turnIn = (u, len) => {
        const d = hd(u) - hd(u - len / L);
        return (Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 180) / Math.PI;
      };
    // jump "units": a single fence, an a/b combination, a bank (up + drop), an open ditch, a fence with a long-route
    // option, and the technical questions of the level: a corner, a narrow, a coffin, a trakehner
    const units = D.n,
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
    for (const p of D.picks) {
      const k = free();
      if (k != null) kind[k] = p;
    }
    for (let c = 0; c < D.alts; c++) {
      const k = free();
      if (k != null) kind[k] = 'alt';
    }
    // the singles a level draws from: brush fences of every kind, bullfinches from Intermediate up
    const POOL = FTYPES.concat(['brush', 'tbrush', 'dbrush'], D.bull ? ['bullfinch', 'bullfinch'] : []);
    let ok = true,
      num = 0;
    // fences keep their distance: each at least 32 m on round the track from the one before, and 26 m from every
    // other fence as the crow flies (a twisty course doubles back on itself)
    const ptAt = u => P[Math.floor(frac(u) * M) % M],
      placed = [];
    let lastU = -1,
      pn = 0;
    const crowded = uu => {
      if (lastU >= 0 && (uu - lastU) * L < 32) return true;
      const q = ptAt(uu);
      return placed.some(p => Math.hypot(p.x - q.x, p.z - q.z) < 26);
    };
    for (let k = 0; k < units; k++) {
      let u = u0 + ((k + 0.5) / units) * (u1 - u0),
        bestU = u,
        bestS = -1;
      const K = kind[k],
        hmx = D.h[1],
        coffinLen = K === 'coffin' ? D.coffin.s.reduce((a, s) => a + trueGap(hmx, 0.3, s), 0) : 0,
        need =
          K === 'combo'
            ? trueGap(hmx, hmx, D.cs) + 4
            : K === 'bank'
              ? 26
              : K === 'alt'
                ? 30
                : K === 'coffin'
                  ? coffinLen + 6
                  : K === 'corner' || K === 'narrow'
                    ? 10
                    : 4;
      const span = SHAPE === 'figure-8' || SHAPE === 'meandering' ? 40 : SHAPE === 'twisty' ? 30 : 14;
      // technical questions want a straight run in as well as through (they're jumped dead straight)
      const pre = K === 'corner' || K === 'narrow' || K === 'alt' ? 24 : K === 'coffin' ? 16 : 0;
      // (a technical question looks further along for a straight spot before giving up and becoming a plain fence)
      const tech = pre >= 16,
        sp = tech ? Math.max(span, 34) : span;
      for (let d = -sp; d <= sp; d += 2) {
        if (crowded(u + d / L)) continue;
        if (turnIn(u + d / L, 25) > 15) continue;
        const uu = u + d / L,
          sc = Math.min(straight(uu, need), pre ? straight(uu - pre / L, pre) : 1e9);
        if (sc > bestS) {
          bestS = sc;
          bestU = uu;
        }
      }
      if (bestS < (K === 'single' || K === 'ditch' || K === 'combo' || K === 'trak' ? 30 : 45)) {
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
        do t = POOL[(rnd() * POOL.length) | 0];
        while (t === prevT || (wide && (t === 'barrels' || t === 'tbrush')));
        prevT = t;
        return t === 'rails' && mulberry(seed * 53 + k * 7 + FD.length)() < 0.75 ? 'triple' : t;
      };
      const hh = () => Math.round(lerp(D.h[0], D.h[1], Math.min(1, (k / units) * 0.6 + rnd() * 0.45)) * 20) / 20;
      if (K === 'combo') {
        const t = rnd() < 0.5 ? 'rails' : pick(true),
          h = hh(),
          t2 = rnd() < 0.5 ? t : 'log';
        FD.push([t, h], [t2, h]);
        FU.push(bestU, bestU + trueGap(h, h, D.cs) / L);
        LB.push(num + 'a', num + 'b');
      } else if (K === 'bank') {
        const h = D.bank;
        FD.push(['bank', h], ['drop', h]);
        FU.push(bestU, bestU + 9 / L);
        LB.push(num + 'a', num + 'b');
      } else if (K === 'ditch') {
        FD.push(['ditch', 0.32, { dw: D.ditch, ground: 1 }]);
        FU.push(bestU);
        LB.push('' + num);
      } else if (K === 'coffin') {
        // rails at the top of a slope, down to a ditch in the dip, up and out over rails (Novice: the first half only).
        // The ditch rail is 5 cm under the level's height, the out the full height (as the guidelines set it)
        const C = D.coffin,
          g1 = trueGap(hmx - 0.05, 0.3, C.s[0]);
        FD.push(
          ['rails', hmx - 0.05, { coffin: 1 }],
          ['ditch', 0.32, { dw: C.dw, coffin: 1, dip: C.dip, r: g1 + 1.5 }],
        );
        FU.push(bestU, bestU + g1 / L);
        LB.push(num + 'a', num + 'b');
        if (!C.half) {
          FD.push(['rails', hmx, { coffin: 1 }]);
          FU.push(bestU + (g1 + trueGap(0.3, hmx, C.s[1])) / L);
          LB.push(num + 'c');
        }
      } else if (K === 'corner') {
        FD.push(['corner', Math.min(hmx, hh()), { deg: D.corner, side: rnd() < 0.5 ? -1 : 1 }]);
        FU.push(bestU);
        LB.push('' + num);
      } else if (K === 'narrow') {
        FD.push([rnd() < 0.5 ? 'arrow' : 'skinny', hh(), { nw: D.narrow }]);
        FU.push(bestU);
        LB.push('' + num);
      } else if (K === 'trak') {
        FD.push(['trak', hh(), { dw: D.trak.dw, dd: D.trak.dd }]);
        FU.push(bestU);
        LB.push('' + num);
      } else if (K === 'alt') {
        const h = hh();
        FD.push([
          'arrow',
          h,
          {
            nw: D.narrow,
            alt: { type: pick(true), h: Math.max(D.h[0] - 0.05, h - 0.15), side: rnd() < 0.5 ? -1 : 1 },
          },
        ]);
        FU.push(bestU);
        LB.push('' + num);
      } else {
        FD.push([pick(), hh()]);
        FU.push(bestU);
        LB.push('' + num);
      }
      lastU = FU[FU.length - 1];
      while (pn < FU.length) placed.push(ptAt(FU[pn++]));
      // (a long-route fence stands 14 m off to one side: keep others clear of it too)
      const ex = FD[FD.length - 1][2];
      if (ex && ex.alt) {
        const q = ptAt(bestU),
          q2 = ptAt(bestU + 1 / L),
          tx = q2.x - q.x,
          tz = q2.z - q.z,
          tl = Math.hypot(tx, tz) || 1;
        placed.push({ x: q.x + (tz / tl) * ex.alt.side * 14, z: q.z - (tx / tl) * ex.alt.side * 14, alt: 1 });
      }
    }
    if (!ok) continue;
    // water: the single fence with the straightest run after it, in the middle part of the course
    let w = -1,
      ws = 0;
    const room = D.water === 'log' ? 42 : 52;
    FU.forEach((u, i) => {
      if (/[abc]/.test(LB[i]) || FD[i][2] || FD[i][0] === 'ditch' || FD[i][0] === 'tbrush' || u < 0.3 || u > 0.8)
        return;
      const nx = FU[i + 1] ?? 1;
      if ((nx - u) * L < room) return;
      const sc = straight(u, 30);
      if (sc > ws) {
        ws = sc;
        w = i;
      }
    });
    if (w < 0) continue;
    // Novice: a log at the water's edge, then through the water. Intermediate: a drop in, a step up out. Advanced: a
    // drop in, a log in the water (with 6 m of water before it), a step out. (The pond is set 13 m past the way in.)
    const wn = LB[w];
    if (D.water === 'log') FD[w] = ['log', Math.min(FD[w][1], 0.8)];
    else {
      const add =
          D.water === 'full'
            ? [
                ['wlog', 0.9],
                ['wout', D.wout],
              ]
            : [['wout', D.wout]],
        at = D.water === 'full' ? [12, 22] : [22];
      FD[w] = ['step', 0];
      LB[w] = wn + 'a';
      FD.splice(w + 1, 0, ...add);
      FU.splice(w + 1, 0, ...at.map(d => FU[w] + d / L));
      LB.splice(w + 1, 0, ...add.map((_, j) => wn + 'bc'[j]));
    }
    // the pond and the coffin dips reshape the ground round them: no other fence in their way
    {
      const num = l => l.replace(/[abc]$/, ''),
        pc = ptAt(FU[w] + 13 / L),
        clash = FU.some((u, i) => {
          const q = ptAt(u);
          if (num(LB[i]) !== num(wn) && Math.hypot(q.x - pc.x, q.z - pc.z) < 34) return true;
          return FD.some(
            (F, j) =>
              F[2] &&
              F[2].dip &&
              num(LB[j]) !== num(LB[i]) &&
              Math.hypot(q.x - ptAt(FU[j]).x, q.z - ptAt(FU[j]).z) < F[2].r + 6,
          );
        });
      if (clash) continue;
    }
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
// a coffin sits in a dip dug for it: down from the first rails to the ditch at the bottom, and up again to the out
const DIPS = [],
  PADS = [];
function H(x, z) {
  let h = H0(x, z);
  // every fence stands on ground the builders have levelled: within a few metres its slope is taken down to a third,
  // blending back into the land by 7 m (a fence can't be jumped off a 20° bank, and isn't built on one). A coffin's
  // whole run, rails to rails, is levelled almost flat before its dip is dug
  for (const P of PADS) {
    const e = (x - P.x) ** 2 + (z - P.z) ** 2;
    if (e < P.r1 * P.r1) h = lerp(h, P.h + (h - P.h) * P.k, 1 - sstep(P.r0 * P.r0, P.r1 * P.r1, e));
  }
  // the dip: the slope down and up again lies between the rails (they stand on the flat at its rim, as a real
  // coffin's do), the ditch on a flat bottom
  for (const D of DIPS) {
    const e = Math.hypot(x - D.x, z - D.z);
    if (e < D.r) h -= D.d * (1 - sstep(1.2, D.r - 3.5, e));
  }
  const d = Math.hypot(x - pondC.x, z - pondC.z),
    RE = POND_R * 1.2;
  if (d >= RE + 25) return h;
  const shore = WATER_Y + 0.15;
  if (d < RE) return shore - 0.7 * (1 - sstep(POND_R * 0.5, RE, d));
  // (the bank cut or built up to the shore is ramped over a length to suit its height: never steeper than about 1 in 7,
  // so a fence at the water's edge isn't on a slope)
  const B = clamp(Math.abs(shore - h) / 0.1, 7, 25);
  return lerp(shore, h, sstep(RE, RE + B, d));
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
  DIPS.length = 0;
  PADS.length = 0;
  FDEF.forEach((F, i) => {
    if (/^(step|wout|wlog|drop)$/.test(F[0]) || (F[2] && F[2].coffin)) return;
    const p = curve.getPointAt(frac(fenceU[i]));
    PADS.push({ x: p.x, z: p.z, h: H0(p.x, p.z), r0: 3, r1: 7, k: 0.3 });
  });
  FDEF.forEach((F, i) => {
    if (!(F[2] && F[2].dip)) return;
    const p = curve.getPointAt(frac(fenceU[i]));
    DIPS.push({ x: p.x, z: p.z, r: F[2].r, d: F[2].dip });
    PADS.push({ x: p.x, z: p.z, h: H0(p.x, p.z), r0: F[2].r + 0.5, r1: F[2].r + 6, k: 0.12 });
  });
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
