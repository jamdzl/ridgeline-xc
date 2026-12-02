// Ridgeline Cross-Country — ride analysis on the results screen: speed and time gap against the ghost
// you raced (or your previous best), by distance along the course, with the biggest loss called out.
const ANA = { cmp: null, res: null };
const ANA_YOU = '#c8203a',
  ANA_CMP = '#2f6fb0';
function anaSnapshot() {
  ANA.cmp =
    ghostSrc && ghostSrc.rec && ghostSrc.rec.length > 70
      ? {
          rec: ghostSrc.rec,
          dt: ghostSrc.dt || 0.05,
          name: ghostSrc.own ? 'your previous best' : ghostSrc.name.replace(/'s ghost$/, ''),
        }
      : null;
}
// project a trace of [t,x,z,v] onto the course: distance from the start line, never going backwards
function anaProject(pts) {
  const n = SAMP.length,
    step = LEN / n,
    near = (x, z, lo, hi) => {
      let bi = lo,
        bd = 1e18;
      for (let k = lo; k <= hi; k++) {
        const s = SAMP[((k % n) + n) % n],
          d = (s[0] - x) ** 2 + (s[1] - z) ** 2;
        if (d < bd) {
          bd = d;
          bi = k;
        }
      }
      return bi;
    };
  let k = near(pts[0][1], pts[0][2], 0, n - 1);
  if (k > n / 2) k -= n;
  let dm = -1e9;
  return pts.map(p => {
    k = near(p[1], p[2], k - 3, k + 30);
    dm = Math.max(dm, k * step);
    return dm;
  });
}
// resample onto a 5 m grid: time first reaching each distance, and speed there
function anaGrid(pts) {
  const D = anaProject(pts),
    G = [],
    S = 5,
    N = Math.floor(LEN / S);
  let j = 0;
  for (let g = 0; g <= N; g++) {
    const d = g * S;
    while (j < D.length - 1 && D[j + 1] < d) j++;
    if (j >= D.length - 1 || D[j + 1] < d) {
      G.push(null);
      continue;
    }
    const k = D[j + 1] > D[j] ? clamp((d - D[j]) / (D[j + 1] - D[j]), 0, 1) : 0;
    G.push({ t: pts[j][0] + (pts[j + 1][0] - pts[j][0]) * k, v: pts[j][3] + (pts[j + 1][3] - pts[j][3]) * k });
  }
  return G;
}
function anaFenceD() {
  const n = SAMP.length,
    step = LEN / n;
  return FENCES.map(f => {
    const o = f.opts[0];
    let bi = 0,
      bd = 1e18;
    SAMP.forEach((s, k) => {
      const d = (s[0] - o.c.x) ** 2 + (s[1] - o.c.z) ** 2;
      if (d < bd) {
        bd = d;
        bi = k;
      }
    });
    return { d: bi * step, label: f.label };
  });
}
function anaRun() {
  const L = RP.last;
  if (!L) return null;
  const b = L.buf,
    you = [];
  for (let i = 0; i < b.length; i += RPF) {
    you.push([b[i + 1], b[i + 2], b[i + 3], b[i + 7]]);
  }
  const yg = anaGrid(you);
  let cg = null;
  if (ANA.cmp) {
    const R = ANA.cmp.rec,
      c = [];
    for (let i = 0; i < R.length; i += 7) c.push([(i / 7) * ANA.cmp.dt, R[i], R[i + 2], R[i + 4]]);
    cg = anaGrid(c);
  }
  const fd = anaFenceD(),
    marks = [{ d: 0, label: 'Start' }, ...fd, { d: LEN, label: 'Finish' }];
  let segs = [];
  if (cg) {
    const tA = (G, d) => {
      const g = G[Math.min(G.length - 1, Math.round(d / 5))];
      return g ? g.t : null;
    };
    for (let i = 1; i < marks.length; i++) {
      const a = marks[i - 1],
        z = marks[i],
        y0 = tA(yg, a.d),
        y1 = tA(yg, z.d),
        c0 = tA(cg, a.d),
        c1 = tA(cg, z.d);
      if ([y0, y1, c0, c1].some(v => v == null)) continue;
      segs.push({ a, z, delta: y1 - y0 - (c1 - c0), y0, y1 });
    }
  }
  return (ANA.res = { yg, cg, marks, segs, name: ANA.cmp && ANA.cmp.name, ev: L.ev || [] });
}
function anaWhy(s, R) {
  const ev = [];
  for (let e = 0; e < R.ev.length; e += 3) if (R.ev[e] >= s.y0 - 0.5 && R.ev[e] <= s.y1 + 0.5) ev.push(R.ev[e + 1]);
  const has = re => ev.some(t => re.test(t));
  if (has(/Refus/)) return 'a refusal there cost you about 5 seconds.';
  if (has(/Run-out/)) return 'a run-out there cost you about 5 seconds.';
  if (has(/Missed/)) return 'you missed a fence and had to circle back.';
  if (has(/long route/)) return 'you took the long route.';
  if (has(/Knock|Clipped/)) return 'you knocked a fence, and landing hard cost speed.';
  if (has(/puff/)) return 'your horse ran out of puff — ease off a gait earlier to save stamina.';
  const avg = (G, a, z) => {
      let s = 0,
        n = 0;
      for (let d = a; d <= z; d += 5) {
        const g = G[Math.round(d / 5)];
        if (g) {
          s += g.v;
          n++;
        }
      }
      return n ? (s / n) * 3.6 : 0;
    },
    mn = (G, a, z) => {
      let m = 1e9;
      for (let d = a + 5; d <= z - 5; d += 5) {
        const g = G[Math.round(d / 5)];
        if (g) m = Math.min(m, g.v);
      }
      return m * 3.6;
    };
  const ya = avg(R.yg, s.a.d, s.z.d),
    ca = avg(R.cg, s.a.d, s.z.d),
    ym = mn(R.yg, s.a.d, s.z.d),
    cm = mn(R.cg, s.a.d, s.z.d);
  if (ym < 1e8 && cm < 1e8 && cm - ym > 8)
    return 'you dropped to ' + Math.round(ym) + ' km/h there; ' + R.name + ' kept ' + Math.round(cm) + ' km/h.';
  return 'you averaged ' + Math.round(ya) + ' km/h there against ' + Math.round(ca) + ' km/h.';
}
const segName = s =>
  (s.a.label === 'Start' ? 'the start' : 'fence ' + s.a.label) +
  ' → ' +
  (s.z.label === 'Finish' ? 'the finish' : 'fence ' + s.z.label);

function anaRender() {
  const box = $('#ana');
  const R = anaRun();
  if (!R || !R.yg.length) {
    box.classList.add('hide');
    return;
  }
  box.classList.remove('hide');
  const W = 600,
    X0 = 44,
    X1 = W - 10,
    x = d => X0 + (d / LEN) * (X1 - X0),
    hasC = !!R.cg,
    S1 = [18, 138],
    S2 = [168, 248],
    Hh = hasC ? 268 : 156;
  const vmax = Math.max(
    30,
    ...R.yg.filter(Boolean).map(g => g.v * 3.6),
    ...(hasC ? R.cg.filter(Boolean).map(g => g.v * 3.6) : []),
  );
  const vtop = Math.ceil(vmax / 20) * 20,
    ys = v => S1[1] - (v / vtop) * (S1[1] - S1[0]);
  const path = (G, f) => {
    let s = '',
      pen = false;
    G.forEach((g, i) => {
      if (!g) {
        pen = false;
        return;
      }
      const v = f(g, i);
      if (v == null) {
        pen = false;
        return;
      }
      s += (pen ? 'L' : 'M') + x(i * 5).toFixed(1) + ' ' + v.toFixed(1);
      pen = true;
    });
    return s;
  };
  let svg =
    '<svg viewBox="0 0 ' +
    W +
    ' ' +
    Hh +
    '" role="img" aria-label="Speed along the course' +
    (hasC ? ' and time gap' : '') +
    '">';
  // the stretch where most time went, shaded across both panels
  const worst = R.segs.reduce((w, s) => (!w || s.delta > w.delta ? s : w), null),
    bestS = R.segs.reduce((w, s) => (!w || s.delta < w.delta ? s : w), null);
  if (worst && worst.delta > 0.3)
    svg +=
      '<rect x="' +
      x(worst.a.d).toFixed(1) +
      '" y="' +
      (S1[0] - 6) +
      '" width="' +
      (x(worst.z.d) - x(worst.a.d)).toFixed(1) +
      '" height="' +
      (Hh - S1[0] - 6) +
      '" fill="rgba(200,32,58,.07)"/>';
  for (let v = 0; v <= vtop; v += 20)
    svg +=
      '<line x1="' +
      X0 +
      '" x2="' +
      X1 +
      '" y1="' +
      ys(v) +
      '" y2="' +
      ys(v) +
      '" stroke="#e3e6e0"/><text x="' +
      (X0 - 6) +
      '" y="' +
      (ys(v) + 4) +
      '" class="ax" text-anchor="end">' +
      v +
      '</text>';
  svg += '<text x="' + X0 + '" y="10" class="ax">km/h</text>';
  let lx = -99;
  R.marks.slice(1, -1).forEach(m => {
    const lab = x(m.d) - lx > 16;
    if (lab) lx = x(m.d);
    svg +=
      '<line x1="' +
      x(m.d).toFixed(1) +
      '" x2="' +
      x(m.d).toFixed(1) +
      '" y1="' +
      S1[0] +
      '" y2="' +
      (hasC ? S2[1] : S1[1]) +
      '" stroke="#d6dad3" stroke-dasharray="2 3"/>' +
      (lab
        ? '<text x="' +
          x(m.d).toFixed(1) +
          '" y="' +
          (S1[0] - 5) +
          '" class="fx" text-anchor="middle">' +
          m.label +
          '</text>'
        : '');
  });
  if (hasC)
    svg +=
      '<path d="' +
      path(R.cg, g => ys(g.v * 3.6)) +
      '" fill="none" stroke="' +
      ANA_CMP +
      '" stroke-width="2" stroke-dasharray="6 4" stroke-linejoin="round"/>';
  svg +=
    '<path d="' +
    path(R.yg, g => ys(g.v * 3.6)) +
    '" fill="none" stroke="' +
    ANA_YOU +
    '" stroke-width="2" stroke-linejoin="round"/>';
  if (hasC) {
    const gap = R.yg.map((g, i) => (g && R.cg[i] ? g.t - R.cg[i].t : null)),
      gv = gap.filter(v => v != null),
      gm = Math.max(1, ...gv.map(Math.abs)),
      gt = Math.ceil(gm),
      mid = (S2[0] + S2[1]) / 2,
      gy = v => mid - ((v / gt) * (S2[1] - S2[0])) / 2;
    svg += '<line x1="' + X0 + '" x2="' + X1 + '" y1="' + mid + '" y2="' + mid + '" stroke="#9aa39a"/>';
    for (const v of [-gt, gt])
      svg +=
        '<line x1="' +
        X0 +
        '" x2="' +
        X1 +
        '" y1="' +
        gy(v) +
        '" y2="' +
        gy(v) +
        '" stroke="#e3e6e0"/><text x="' +
        (X0 - 6) +
        '" y="' +
        (gy(v) + 4) +
        '" class="ax" text-anchor="end">' +
        (v > 0 ? '+' : '−') +
        gt +
        's</text>';
    svg +=
      '<text x="' +
      X1 +
      '" y="' +
      (S2[0] - 4) +
      '" class="ax" text-anchor="end">↑ behind · ahead ↓</text><text x="' +
      X0 +
      '" y="' +
      (S2[0] - 4) +
      '" class="ax">Time gap</text>';
    svg +=
      '<path d="' +
      path(R.yg, (g, i) => (gap[i] == null ? null : gy(gap[i]))) +
      '" fill="none" stroke="' +
      ANA_YOU +
      '" stroke-width="2" stroke-linejoin="round"/>';
    ANA.gap = gap;
    ANA.gy = gy;
  }
  svg +=
    '<line id="anaX" x1="0" x2="0" y1="' +
    S1[0] +
    '" y2="' +
    (hasC ? S2[1] : S1[1]) +
    '" stroke="#1d2b22" stroke-width="1" visibility="hidden"/><circle id="anaDot" r="4" fill="' +
    ANA_YOU +
    '" stroke="#fbfaf5" stroke-width="2" visibility="hidden"/>';
  svg +=
    '<rect id="anaHit" x="' + X0 + '" y="0" width="' + (X1 - X0) + '" height="' + Hh + '" fill="transparent"/></svg>';
  $('#anaChart').innerHTML = svg;
  // legend + callouts (names come from other riders: textContent only)
  const lg = $('#anaLegend');
  lg.textContent = '';
  const item = (c, dash, t) => {
    const s = document.createElement('span');
    s.innerHTML =
      '<svg width="22" height="8"><line x1="1" x2="21" y1="4" y2="4" stroke="' +
      c +
      '" stroke-width="2"' +
      (dash ? ' stroke-dasharray="5 3"' : '') +
      '/></svg>';
    s.append(t);
    lg.append(s);
  };
  item(ANA_YOU, false, 'This ride');
  if (hasC) item(ANA_CMP, true, R.name[0].toUpperCase() + R.name.slice(1));
  const co = $('#anaCall');
  co.textContent = '';
  const line = (lab, txt) => {
    const p = document.createElement('p'),
      b = document.createElement('b');
    b.textContent = lab;
    p.append(b, ' ' + txt);
    co.append(p);
  };
  if (!hasC)
    line(
      'Ride again',
      "to compare. Next time this chart shows where you gained and lost time against your best or a friend's ghost.",
    );
  else {
    if (worst && worst.delta > 0.3)
      line(
        'Most time lost:',
        segName(worst) + ', +' + worst.delta.toFixed(1) + ' s against ' + R.name + ' — ' + anaWhy(worst, R),
      );
    if (bestS && bestS.delta < -0.3)
      line('Best stretch:', segName(bestS) + ', ' + bestS.delta.toFixed(1).replace('-', '−') + ' s.');
    if (!(worst && worst.delta > 0.3) && !(bestS && bestS.delta < -0.3))
      line('Neck and neck:', 'no stretch differed from ' + R.name + ' by more than 0.3 s.');
  }
  // hover: crosshair + readout
  const hit = $('#anaHit'),
    cx = $('#anaX'),
    dot = $('#anaDot'),
    tip = $('#anaTip'),
    svgEl = $('#anaChart svg');
  const move = e => {
    const r = svgEl.getBoundingClientRect(),
      px = ((e.clientX - r.left) / r.width) * W,
      d = clamp(((px - X0) / (X1 - X0)) * LEN, 0, LEN),
      i = Math.round(d / 5),
      g = R.yg[i];
    if (!g) return;
    cx.setAttribute('x1', x(i * 5));
    cx.setAttribute('x2', x(i * 5));
    cx.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', x(i * 5));
    dot.setAttribute('cy', ys(g.v * 3.6));
    dot.setAttribute('visibility', 'visible');
    const c = hasC && R.cg[i];
    let t = Math.round(i * 5) + ' m · ' + Math.round(g.v * 3.6) + ' km/h';
    if (c)
      t +=
        ' · ' +
        R.name +
        ' ' +
        Math.round(c.v * 3.6) +
        ' km/h · ' +
        (g.t - c.t >= 0 ? '+' : '−') +
        Math.abs(g.t - c.t).toFixed(1) +
        ' s';
    tip.textContent = t;
    tip.style.visibility = 'visible';
  };
  const out = () => {
    cx.setAttribute('visibility', 'hidden');
    dot.setAttribute('visibility', 'hidden');
    tip.style.visibility = 'hidden';
  };
  hit.addEventListener('pointermove', move);
  hit.addEventListener('pointerdown', move);
  hit.addEventListener('pointerleave', out);
}
