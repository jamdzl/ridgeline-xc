// Ridgeline Cross-Country — Riding skill: the horse's confidence, the approach to each fence (line, pace, balance)
// and how each fence was jumped. Everything here is deterministic — the same riding always gives the same result —
// so leaderboards stay fair and a refusal always has a reason the rider can see and fix.

// The pace each kind of fence wants, as the fastest sensible approach in m/s. Big solid "galloping" fences can be
// met at a gallop; technical ones (uprights, skinnies, drops, water) need the horse back in a canter and balanced.
const PACE_MAX = {
  table: 99,
  brush: 99,
  hedge: 99,
  coop: 99,
  log: 99,
  ditch: 99,
  bank: 10.5,
  rails: 11,
  wall: 11.5,
  barrels: 12,
  triple: 12.5,
  arrow: 10.5,
  drop: 9.5,
  step: 9.5,
  corner: 10.5,
  skinny: 10.5,
  tbrush: 10.5,
  trak: 11.5,
  bullfinch: 12,
  dbrush: 12,
  wout: 9,
  wlog: 7.5,
};
// banks: jumped up onto (from dry land or out of the water), judged by getting up, not by height to spare
const isBank = o => o.type === 'bank' || o.type === 'wout';
// what a narrow fence is called when a horse runs out at it
const NARROW_NAME = { arrow: 'the arrowhead', skinny: 'the skinny', tbrush: 'the triple brush', corner: 'the corner' };
const paceMax = o => (o.coffin ? 9.5 : PACE_MAX[o.type] || 99);

// how much extra lift over what the fence needs a horse puts in: a bold, confident horse jumps with room to spare
// (a wide take-off zone); a worried one barely makes the height (a narrow one)
const jumpMargin = () => 0.08 + (0.2 * clamp(st.conf == null ? 70 : st.conf, 0, 100)) / 100;

// the angle between the horse's line and straight over the fence, in degrees
function approachAngle(o) {
  return (Math.acos(Math.min(1, Math.abs(Math.sin(st.yaw) * o.t.x + Math.cos(st.yaw) * o.t.z))) * 180) / Math.PI;
}

// everything about this approach that could put the horse off, as "doubt"; it stops when doubt outweighs its
// confidence. Each part has a reason the rider is told.
function approachDoubt(o) {
  const a = approachAngle(o),
    parts = [
      [Math.max(0, (a - 18) / 30) * (o.narrow ? 1.7 : 1), o.narrow ? 'not straight at the skinny' : 'not straight'],
      [Math.max(0, ((st.ub || 0) - 2.5) / 3), 'pulled up too late'],
      [st.stam < 20 ? (20 - st.stam) / 40 : 0, 'too tired'],
      [Math.max(0, o.need - 0.95) * 0.8, 'big fence'],
      // a ditch under or in front of a fence, or tall brush: a horse short of confidence looks at it
      [
        (o.scare || 0) * (1.6 - st.conf / 100),
        /trak|ditch|dbrush/.test(o.type) ? 'looked at the ditch' : 'backed off it',
      ],
    ];
  const d = parts.reduce((s, p) => s + p[0], 0),
    why = parts.reduce((b, p) => (p[0] > b[0] ? p : b), [0, ''])[1];
  return { d, why, a, tol: 0.25 + st.conf / 100 };
}

function addConf(n) {
  st.conf = clamp(st.conf + n, 15, 100);
}

// per-frame: balance (speed shed in the last second or so) and the horse settling between fences
function approachTick(dt, dv) {
  st.ub = (st.ub || 0) * Math.exp(-dt / 1.6) + Math.max(0, -dv);
  if (st.conf < 60 && st.speed > 4 && st.rear <= 0 && !st.air) addConf(0.6 * dt);
  // riding into water too fast: the horse pecks and loses its nerve a little
  const wet = st.inWater;
  if (wet && !st.wasWet && !st.air && st.speed > 9.5) hardLanding('Too fast into the water');
  st.wasWet = wet;
}

// called at take-off: decide whether the horse goes, and note how good the take-off was
function takeoff(o) {
  const q = approachDoubt(o);
  if (q.d > q.tol) return q;
  const v = st.speed,
    hm = jumpPlan(v, o.need, o),
    v0 = Math.sqrt(2 * G * hm),
    ideal = (v * v0) / G, // take-off distance that puts the top of the arc over the fence
    dist = -((st.x - o.c.x) * o.t.x + (st.z - o.c.z) * o.t.z),
    fast = Math.max(0, v - paceMax(o));
  st.tk = {
    o,
    a: q.a,
    spot: dist / Math.max(0.5, ideal) - 1,
    fast,
    ub: st.ub || 0,
    v,
    // on an angle the horse has further to travel over the fence; too fast at a technical fence it jumps flat
    extra: Math.max(0, q.a - 20) * 0.004 + fast * 0.05,
  };
  return null;
}

// after a fence: the verdict on the jump, the horse's confidence, and a line for the fence report
function fenceVerdict(o, clean, label) {
  const tk = st.tk && st.tk.o === o ? st.tk : null;
  st.tk = null;
  if (!(o.need > 0) || isBank(o)) {
    if (clean) addConf(3);
    st.fx.push({
      label,
      res: 'clear',
      note: o.type === 'bank' ? 'up the bank' : o.type === 'wout' ? 'out of the water' : '',
    });
    return { perfect: false, note: '' };
  }
  const flaws = [];
  if (tk) {
    if (!clean && jumpH(tk.v) < o.need + tk.extra + 0.06) flaws.push(['not enough pace', 'slow']);
    if (tk.a > 20) flaws.push(['on an angle', 'angle']);
    if (tk.fast > 0.5) flaws.push(['too fast', 'fast']);
    if (tk.ub > 2.5) flaws.push(['rushed set-up', 'late']);
    if (tk.spot < -0.3) flaws.push(['took off deep', 'deep']);
    else if (tk.spot > 0.3) flaws.push(['took off long', 'long']);
  }
  const perfect = clean && tk && !flaws.length,
    note = flaws.length ? flaws[0][0] : '';
  addConf(clean ? (perfect ? 8 : 4) : -12);
  st.fx.push({ label, res: clean ? (perfect ? 'perfect' : 'clear') : 'knock', note, k: flaws.map(f => f[1]) });
  return { perfect, note };
}

// a refusal or run-out: logged with its reason, and the horse's confidence takes a knock
function refusalNoted(kind, label, why) {
  addConf(-18);
  st.tk = null;
  st.fx.push({ label, res: kind, note: why || '', k: why ? [why] : [] });
}

// landing off a drop or into water at a gallop jars the horse: it stumbles and its confidence drops
function hardLanding(msg) {
  if (st.time - (st.hardT || -9) < 1.5) return;
  st.hardT = st.time;
  st.speed *= 0.6;
  st.stumble = 0.8;
  addConf(-10);
  toast(msg + ' — steady!', '#ffcf3f');
  snd('thud', 1.1);
  const f = st.fx[st.fx.length - 1];
  if (f && f.res !== 'refusal' && f.res !== 'run-out') {
    f.note = f.note || 'landed too fast';
    (f.k = f.k || []).push('land');
  }
}
function landed(wet) {
  const lf = st.lastF;
  if (st.speed > 9.5 && (wet || (lf && st.time - lf.t < 2 && (lf.type === 'drop' || lf.type === 'step'))))
    hardLanding(wet ? 'Hit the water too fast' : 'Landed heavily off the drop');
}

// the advice shown on the jump bar while approaching, most important first
function approachHint(o) {
  if (!o) return '';
  const q = approachDoubt(o);
  if (q.a > 22) return 'Straighten up!';
  if (st.speed > paceMax(o) + 0.5)
    return st.gear === 4 && st.steady == null ? 'Too fast — steady (↓)!' : 'Too fast — steady!';
  if ((st.ub || 0) > 2.5) return 'Let him settle…';
  if (q.d > q.tol * 0.75) return 'He’s doubtful — ' + q.why;
  return '';
}

// after the ride: the fence-by-fence report and one coaching tip for the most common mistake
const TIPS = {
  angle: 'Line up straight a few strides out — angled jumps need more height, and skinnies punish them hardest.',
  slow: 'Bigger fences need more pace — come into them in a strong canter or a gallop, not a slow canter.',
  fast: 'Come back to a canter before uprights, skinnies, drops and water; save the gallop for the big solid fences.',
  late: 'Set the pace up earlier — pulling up in the last strides unbalances the horse and it may stop.',
  deep: 'You’re jumping a touch late — take off as the marker enters the zone, not at the end of it.',
  long: 'You’re jumping a touch early — wait for the middle of the jump zone.',
  land: 'Steady to a canter before drops and water; landing at a gallop jars the horse.',
  'not straight': 'Refusals came from crooked approaches — aim through the middle of the fence well before it.',
  'not straight at the skinny': 'Skinnies need a dead-straight line — set it up five or six strides out.',
  'pulled up too late': 'The horse stopped because the pace changed late — make your speed decision earlier.',
  'too tired': 'The horse was out of breath — ease off the gallop on long stretches so it has puff for the fences.',
  'big fence':
    'Big fences need a confident horse — build its confidence with clean jumps first, or take the long route.',
};
function fenceReport() {
  const box = $('#fxRep');
  if (!box) return;
  const F = st.fx || [];
  if (!F.length) {
    box.classList.add('hide');
    return;
  }
  box.classList.remove('hide');
  const icon = { perfect: '★', clear: '✓', knock: '✕', refusal: '✋', 'run-out': '↷' },
    name = { perfect: 'Perfect', clear: 'Clear', knock: 'Knocked', refusal: 'Refused', 'run-out': 'Run-out' };
  const cnt = {};
  F.forEach(f =>
    (f.k || []).forEach(
      k => (cnt[k] = (cnt[k] || 0) + (f.res === 'refusal' || f.res === 'run-out' ? 3 : f.res === 'knock' ? 2 : 1)),
    ),
  );
  const top = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0],
    perf = F.filter(f => f.res === 'perfect').length,
    jumps = F.filter(f => f.note !== 'up the bank' && f.res !== 'clear').length;
  $('#fxList').innerHTML = F.map(
    f =>
      '<li class="fx-' +
      f.res +
      '"><b>' +
      f.label +
      '</b><i>' +
      icon[f.res] +
      '</i>' +
      name[f.res] +
      (f.note ? '<small>' + f.note + '</small>' : '') +
      '</li>',
  ).join('');
  $('#fxTip').textContent = top
    ? 'Coach: ' + TIPS[top]
    : perf === jumps
      ? 'Coach: every fence ridden perfectly — straight, balanced and at the right pace.'
      : 'Coach: a tidy round. ' + perf + ' perfect jumps — keep the lines straight and the pace steady.';
  $('#fxConf').textContent = 'Confidence at the finish: ' + Math.round(st.conf) + '%';
}
