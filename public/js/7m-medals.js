// Medals and the daily streak.
// Every finished ride earns a medal for how it went:
//   eventing: gold — clear and inside the optimum time (no time faults, not too fast); silver — clear;
//             bronze — home, not eliminated.
//   speed:    gold — the course at an average of 11.5 m/s or better, penalties counted; silver — 10 m/s;
//             bronze — home, not eliminated.
// Each course keeps its best medal. On Today's course a medal also keeps the daily streak going: the number of days
// in a row with a medal on any level of that day's course. Kept on this device, a couple of months of days.
const MEDAL = [null, { n: 'Bronze', c: '#b0703a' }, { n: 'Silver', c: '#9aa4ad' }, { n: 'Gold', c: '#d4a72c' }];
let MEDALS = { days: {}, best: {} };
try {
  MEDALS = Object.assign(MEDALS, JSON.parse(localStorage.getItem(RK('xc-medals'))) || {});
} catch (e) {}
function medalsSave() {
  try {
    localStorage.setItem(RK('xc-medals'), JSON.stringify(MEDALS));
  } catch (e) {}
}
const dayKey = (d = new Date()) => String(d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate());
const isDaily = () => /^daily-/.test(COURSE.key);
// what speed mode asks for: the course length over an average speed
const speedPar = v => LEN / v;
function medalFor(sc) {
  if (st.elim) return 0;
  if (EV()) return st.jf > 0 ? 1 : sc.tf > 0 || sc.sf > 0 ? 2 : 3;
  return sc.total <= speedPar(11.5) ? 3 : sc.total <= speedPar(10) ? 2 : 1;
}
// what the next medal up would have taken, said plainly
function medalNext(m) {
  if (m >= 3) return '';
  if (EV())
    return m === 2
      ? 'Gold: the same clear round, home between ' + fmtS(OT() - 15) + ' and ' + fmtS(OT()) + '.'
      : m === 1
        ? 'Silver: a clear round — no refusals, run-outs or broken pins.'
        : 'Bronze: get home without three stops at one fence.';
  return m === 2
    ? 'Gold: ' + fmt(speedPar(11.5)) + ' or faster, penalties included.'
    : m === 1
      ? 'Silver: ' + fmt(speedPar(10)) + ' or faster, penalties included.'
      : 'Bronze: get home without three stops at one fence.';
}
function streak() {
  let n = 0;
  const d = new Date();
  // (today not ridden yet doesn't break it: it counts back from yesterday)
  if (!MEDALS.days[dayKey(d)]) d.setDate(d.getDate() - 1);
  while (MEDALS.days[dayKey(d)]) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}
// a ride home: record its medal; returns what to show
function medalRide(sc) {
  const m = medalFor(sc),
    k = boardKey(),
    prev = MEDALS.best[k] || 0;
  if (m > prev) MEDALS.best[k] = m;
  let daily = null;
  if (isDaily() && m) {
    const dk = dayKey(),
      lv = COURSE.diff[0].toUpperCase(),
      day = MEDALS.days[dk] || (MEDALS.days[dk] = {});
    day[lv] = Math.max(day[lv] || 0, m);
    // (a couple of months is plenty for a streak)
    const ks = Object.keys(MEDALS.days).sort();
    while (ks.length > 70) delete MEDALS.days[ks.shift()];
    daily = streak();
  }
  medalsSave();
  return { m, better: m > prev, daily };
}
const medalDot = m =>
  m ? '<i class="mdot" style="background:' + MEDAL[m].c + '" title="' + MEDAL[m].n + '"></i>' : '';
// the finish screen: rosette in the medal's colours, and a line on what it was and what the next one takes
function medalShow(r) {
  const ros = $('#done .rosette');
  if (ros) {
    const c = r.m ? MEDAL[r.m].c : '#8b948c';
    ros.querySelectorAll('g, circle:first-of-type').forEach(e => e.setAttribute('fill', c));
  }
  const el = $('#doneMedal');
  if (!el) return;
  el.innerHTML =
    (r.m
      ? '<b style="color:' + MEDAL[r.m].c + '">' + MEDAL[r.m].n + '</b>' + (r.better ? ' — your best medal here' : '')
      : '<b>No medal</b>') +
    (r.daily ? ' · ' + r.daily + '-day streak on Today’s course' : '') +
    (r.m < 3 ? '<br><small>' + medalNext(r.m) + '</small>' : '');
}
// the menu's line under the dock: this course's best medal, and the streak on Today's course
function medalMenu() {
  const m = MEDALS.best[boardKey()] || 0,
    s = streak();
  return (m ? ' · ' + MEDAL[m].n + ' ' + medalDot(m) : '') + (isDaily() && s ? ' · ' + s + '-day streak' : '');
}
