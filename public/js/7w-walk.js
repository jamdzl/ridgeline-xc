// Walking the course: before a ride, as real riders do, go round it fence by fence. The camera travels the track
// and stops a few strides in front of each fence (a combination is one stop), and a card says what it is and how to
// ride it: its height and spread, the strides between the parts of a combination, the pace it wants, where to take
// off at that pace with the horse you've chosen, the line for a corner or a skinny, the hill, the water, and the
// long route where there is one. ← → (or the buttons) to go between fences; Ride starts from the start.
const WALK = { stops: [], i: 0, from: null, to: null, t: 1, dur: 1, cam: new V3(), look: new V3() };

const walkGroup = l => (/^(\d+)/.exec(l) || [])[1] || l;
// where the camera stands for a stop: on the approach line, some way before it, at eye height (a little higher
// where there are two routes, to see both); and the nearest point of the track, to travel along between stops
function walkPose(s) {
  const pos = s.start ? curve.getPointAt(0.0001).clone() : s.at.clone().addScaledVector(s.dir, -s.back);
  pos.y = H(pos.x, pos.z) + s.eye;
  let u = 0,
    bd = 1e18;
  for (let k = 0; k < 800; k++) {
    const p = curve.getPointAt(k / 800),
      d = (p.x - pos.x) ** 2 + (p.z - pos.z) ** 2;
    if (d < bd) {
      bd = d;
      u = k / 800;
    }
  }
  return { u, eye: s.eye, pos, look: s.look.clone() };
}
function walkStops() {
  const stops = [];
  // the start: looking up the first stretch
  {
    const a = curve.getPointAt(frac(fenceU[0] - 6 / LEN));
    stops.push({
      title: COURSE.name.replace(/ · .*/, '') + ' — the walk',
      lines: [
        NF +
          ' fences over ' +
          (LEN / 1000).toFixed(1) +
          ' km · ' +
          condText() +
          (EV() ? ' · optimum time ' + fmtS(OT()) + ' (home inside it, but not more than 15 s inside)' : ''),
        'Walk it fence by fence: what each one asks, the pace it wants and where ' +
          (cfg.name || 'your horse') +
          ' can take off. Next and Back move between fences (← → on a keyboard).',
      ],
      eye: 2.2,
      look: new V3(a.x, H(a.x, a.z) + 0.8, a.z),
      start: true,
    });
  }
  let i = 0;
  while (i < NF) {
    const g = walkGroup(FENCES[i].label),
      idx = [];
    while (i < NF && walkGroup(FENCES[i].label) === g) idx.push(i++);
    const mid = new V3();
    idx.forEach(j => mid.add(FENCES[j].c));
    mid.multiplyScalar(1 / idx.length);
    mid.y += 0.6;
    const alt = FENCES[idx[0]].opts.length > 1,
      span = idx.length > 1 ? FENCES[idx[0]].c.distanceTo(FENCES[idx[idx.length - 1]].c) : 0;
    stops.push({
      idx,
      title:
        (idx.length > 1
          ? 'Fences ' + FENCES[idx[0]].label + '–' + FENCES[idx[idx.length - 1]].label
          : 'Fence ' + FENCES[idx[0]].label) +
        ' · ' +
        (FENCES[idx[0]].coffin ? 'coffin' : idx.length > 1 ? 'combination' : fenceName(FENCES[idx[0]])),
      lines: walkLines(idx),
      at: FENCES[idx[0]].c.clone(),
      dir: FENCES[idx[0]].t.clone(),
      back: 17 + Math.min(8, span * 0.3),
      eye: alt ? 4.2 : 2.3,
      look: mid,
    });
  }
  return stops;
}
const kmh = v => Math.round(v * 3.6) + ' km/h';
const fmtM = v => (Math.round(v * 20) / 20).toFixed(2) + ' m';
// what to say about a fence (or the parts of a combination)
function walkLines(idx) {
  const L = [];
  idx.forEach((j, k) => {
    const F = FENCES[j],
      o = F.opts[0],
      nm = fenceName(F),
      sp = o.depth || 0,
      what =
        (idx.length > 1 ? F.label + ': ' : '') +
        nm.charAt(0).toUpperCase() +
        nm.slice(1) +
        (o.need > 0.05 && !/^(step|drop)$/.test(o.type) ? ' — ' + fmtM(o.h || F.h) + ' high' : '') +
        (sp > 0.55 && !/ditch/.test(o.type) ? ', ' + fmtM(sp) + ' spread' : '') +
        (o.narrow && !o.corner ? ', only ' + fmtM(o.W) + ' wide' : '');
    L.push(what);
    // to the next part of a combination: the distance, and the strides it rides in
    if (k < idx.length - 1) {
      const N = FENCES[idx[k + 1]],
        gap = F.c.distanceTo(N.c),
        n = Math.max(0, Math.round((gap - halfArc(F.h) - halfArc(N.h) - 0.6) / STRIDE));
      L.push(
        '→ ' +
          N.label +
          ': ' +
          gap.toFixed(1) +
          ' m — ' +
          (n === 0 ? 'a bounce (no stride: land and take straight off)' : n + ' stride' + (n > 1 ? 's' : '')),
      );
    }
  });
  const F0 = FENCES[idx[0]],
    o = F0.opts[0],
    types = idx.map(j => FENCES[j].opts[0].type).join(' ');
  // the question it asks
  if (o.corner)
    L.push(
      'A corner: ride a line at right angles to the middle of its V, close to the flag where it’s narrowest — further across, it gets wider; past the flag is a run-out.',
    );
  else if (o.narrow)
    L.push('A skinny: the line is everything. Set it up dead straight five or six strides out, and steady.');
  if (F0.coffin)
    L.push(
      'A coffin: rails, down to a ditch, up to rails. Come in steady and balanced — the ditch backs a horse off if it’s rushed.',
    );
  else if (/ditch|trak|dbrush/.test(types))
    L.push('A ditch in front or underneath: horses look at it. Keep the pace up and ride straight at it.');
  if (/step|wlog|wout/.test(types))
    L.push(
      'Water slows the horse right down. Drop in steady; out of the water, take off close — inside about 3 m — or it lands short of the step.',
    );
  if (/bank/.test(types)) L.push('Up onto the bank, then let it step down off it.');
  // pace
  const pm = Math.min(...idx.map(j => paceMax(FENCES[j].opts[0])));
  L.push(
    pm < gearV(4) - 0.5
      ? 'Pace: steady for it (↓ once at the gallop) — about ' + kmh(pm - 0.3) + '; faster, it jumps flat.'
      : 'Pace: it can be jumped out of a gallop.',
  );
  // where to take off at that pace, with this horse
  if (!F0.noRefuse && o.need > 0.3 && !/^(step|drop|wout|bank)$/.test(o.type)) {
    const v = Math.min(gearV(4), pm - 0.3),
      keep = { x: st.x, z: st.z, px: st.px, pz: st.pz, speed: st.speed, next: st.next, inWater: st.inWater };
    Object.assign(st, {
      x: o.c.x - o.t.x * 14,
      z: o.c.z - o.t.z * 14,
      speed: v,
      next: idx[0],
      inWater: false,
    });
    const W = jumpWindow(o, v);
    Object.assign(st, keep);
    L.push(
      W
        ? 'Take off ' + W[0].toFixed(1) + '–' + W[1].toFixed(1) + ' m out at ' + kmh(v) + ' (' + breed().n + ').'
        : 'Big for ' + (cfg.name || 'this horse') + ' at that pace: no comfortable take-off — expect to knock it.',
    );
  }
  // the ground
  const rise = groundAt(o.c.x, o.c.z) - groundAt(o.c.x - o.t.x * 12, o.c.z - o.t.z * 12);
  if (rise > 0.45) L.push('Uphill to it (' + rise.toFixed(1) + ' m in the last 12 m): it costs pace — steady earlier.');
  else if (rise < -0.45) L.push('Downhill to it: balance the horse before it, or it runs on and jumps flat.');
  // the long route
  if (F0.opts.length > 1) {
    const a = F0.opts.find(x => x.alt),
      side = (a.c.x - o.c.x) * o.n.x + (a.c.z - o.c.z) * o.n.z > 0 ? 'left' : 'right';
    L.push(
      'Long route: the ' +
        fenceName(a) +
        ' to the ' +
        side +
        ' (' +
        fmtM(a.h) +
        ') — an easier question, but it takes longer.',
    );
  }
  return L;
}

function walkStart() {
  if (mode !== 'menu' || building) return;
  menuPop(null);
  WALK.stops = walkStops();
  WALK.i = 0;
  const p = walkPose(WALK.stops[0]);
  WALK.cam.copy(p.pos);
  WALK.look.copy(p.look);
  WALK.from = WALK.to = p;
  WALK.t = 1;
  horse.root.visible = false;
  setMode('walk');
  walkCard();
}
function walkGo(d) {
  const n = clamp(WALK.i + d, 0, WALK.stops.length - 1);
  if (n === WALK.i) return;
  WALK.from = WALK.to;
  WALK.i = n;
  WALK.to = walkPose(WALK.stops[n]);
  // along the track, the way the course goes (or back), at a brisk walk-past
  let du = WALK.to.u - WALK.from.u;
  if (Math.abs(du) > 0.5) du -= Math.sign(du);
  WALK.du = du;
  WALK.dur = clamp((Math.abs(du) * LEN) / 70, 0.6, 2.4);
  WALK.t = 0;
  walkCard();
}
function walkEnd(ride) {
  horse.root.visible = true;
  setMode('menu');
  if (ride) startRide();
}
const ease = t => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
// each frame in walk mode: travel the track from one stop to the next (rising a little on the way, to see over
// what's coming), then hold
function walkCamera(dt) {
  const A = WALK.from,
    B = WALK.to;
  if (WALK.t < 1) {
    WALK.t = Math.min(1, WALK.t + dt / WALK.dur);
    const e = ease(WALK.t),
      p = curve.getPointAt(frac(A.u + WALK.du * e)),
      eye = lerp(A.eye, B.eye, e) + Math.sin(Math.PI * WALK.t) * 1.6;
    WALK.cam.set(p.x, H(p.x, p.z) + eye, p.z);
    // (off one stop's spot onto the track, and off the track onto the next stop's)
    const k0 = 1 - sstep(0, 0.35, WALK.t),
      k1 = sstep(0.65, 1, WALK.t);
    if (k0 > 0) WALK.cam.lerp(A.pos, k0);
    if (k1 > 0) WALK.cam.lerp(B.pos, k1);
    WALK.look.lerpVectors(A.look, B.look, e);
  } else {
    WALK.cam.copy(B.pos);
    WALK.look.copy(B.look);
  }
  camera.position.copy(WALK.cam);
  look.copy(WALK.look);
  camera.fov = 55;
  camera.updateProjectionMatrix();
}
function walkCard() {
  const s = WALK.stops[WALK.i];
  $('#walkTitle').textContent = s.title;
  $('#walkLines').innerHTML = s.lines.map(l => '<li>' + l.replace(/</g, '&lt;') + '</li>').join('');
  $('#walkPos').textContent = WALK.i === 0 ? 'Start' : WALK.i + ' / ' + (WALK.stops.length - 1);
  $('#walkPrev').disabled = WALK.i === 0;
  $('#walkNext').textContent = WALK.i === WALK.stops.length - 1 ? 'Done' : 'Next ▶';
}
$('#walkPrev').onclick = () => walkGo(-1);
$('#walkNext').onclick = () => (WALK.i === WALK.stops.length - 1 ? walkEnd(false) : walkGo(1));
$('#walkRide').onclick = () => walkEnd(true);
$('#walkX').onclick = () => walkEnd(false);
$('#bWalk').onclick = walkStart;
addEventListener('keydown', e => {
  if (mode !== 'walk') return;
  const k = e.key.toLowerCase();
  if (k === 'arrowright' || k === 'd' || k === ' ') walkGo(1);
  else if (k === 'arrowleft' || k === 'a') walkGo(-1);
  else if (k === 'enter') walkEnd(true);
  else if (k === 'escape') walkEnd(false);
});
