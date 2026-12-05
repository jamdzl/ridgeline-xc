// Jump rules, ridden every way: each fence on a course at each level, at a trot, a canter and a gallop, taken off
// early, at the right spot, late or not at all, straight down the middle and out near the edge. Whatever happens, the
// rules must hold:
//   • an attempt is a refusal / run-out, or the horse goes over — never both
//   • the crowd applauds only a clean jump
//   • taking off inside the green jump zone clears the fence
//   • every attempt has an outcome (never stuck at the fence with nothing said)
//   • the horse is never standing inside a fence or over a ditch, and a refusing horse stops short of it
// Run against tools/dev-server.mjs:  node tools/dev-server.mjs &  then  node tests/jumps.mjs
import { chromium } from 'playwright';
const URL = process.env.XC_URL || 'http://localhost:8788/';
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
await page.goto(URL);
// (poll with evaluate: waitForFunction's polling is blocked by the site's CSP)
for (let t = 0; t < 60000; t += 250) {
  if ((await page.evaluate(() => window.__game && __game.mode).catch(() => null)) === 'menu') break;
  await page.waitForTimeout(250);
}
await page.evaluate(() => document.querySelector('#cQual [data-q="0"]').click());
// the rides are scripted step by step: the game's own frame loop (and its rendering) would only slow them down
await page.evaluate(() => __game.freeze(true));

// one attempt at fence i, option k: approach straight from 18 m at speed v (gear), lateral offset lat, take off at
// the ideal spot shifted by `spot` metres (+ = further back), or not at all (spot null)
const ATTEMPT = `([i,k,v,gear,spot,lat])=>{const g=__game,st=g.st,F=g.FENCES[i],o=F.opts[k],S=g.horseRig.S||1;
  g.startRide();st.count=0;g.setMode('run');st.next=i;st.conf=70;st.x=o.c.x-o.t.x*18+o.n.x*lat;st.z=o.c.z-o.t.z*18+o.n.z*lat;
  st.yaw=Math.atan2(o.t.x,o.t.z);st.speed=v;st.gear=gear;st.air=false;st.jy=0;st.vy=0;g.EVLOG.length=0;
  const sw=(o.sW||o.W)/2,dp=(o.depth||0)/2,DT=o.g&&o.g.userData.ditch,fr=Math.max(dp,DT?-DT.z0:0),bk=Math.max(dp,DT?DT.z1:0),bad=[];let jumped=false,fast=false,passT=null,stopT=null,rearSeen=false;
  for(let n=0;n<400;n++){const al=(st.x-o.c.x)*o.t.x+(st.z-o.c.z)*o.t.z,lt=(st.x-o.c.x)*o.n.x+(st.z-o.c.z)*o.n.z;
    const hm=g.jumpPlan(st.speed,o.need,o),ds=st.speed*Math.sqrt(40*hm)/20;
    if(typeof spot==='string'){const Wn=g.jumpWindow(o,st.speed);if(Wn&&!jumped&&!st.air&&st.next===i){const want=Wn[0]+(Wn[1]-Wn[0])*+spot.slice(1);if(Math.abs(-al-want)<.12){fast=st.speed>g.paceMax(o)+.05;g.jump();jumped=true}}}
    else if(spot!=null&&!jumped&&!st.air&&al>-ds-spot-.2&&al<-ds-spot+.2){g.jump();jumped=true}
    g.ride(.02,0);
    const a2=(st.x-o.c.x)*o.t.x+(st.z-o.c.z)*o.t.z,l2=Math.abs((st.x-o.c.x)*o.n.x+(st.z-o.c.z)*o.n.z);
    // standing (on the ground) inside a solid fence's footprint: its middle, or (stopped) its chest or quarters
    if((g.SOLID.test(o.type)||DT)&&!st.air&&l2<Math.min(sw,o.W/2+.3)){
      const pts=st.speed<.5?(g.SOLID.test(o.type)?[[1.0*S,dp],[0.7*S,fr],[0,fr],[-1.0*S,fr]]:[[0.7*S,fr],[0,fr],[-1.0*S,fr]]):[[0,fr]],fx=Math.sin(st.yaw),fz=Math.cos(st.yaw);
      for(const [d,f] of pts){const pa=a2+d*(fx*o.t.x+fz*o.t.z);if(pa>-f-.05&&pa<bk+.05&&st.jy<o.need-.25){bad.push('inside the fence (body '+d.toFixed(1)+', along '+pa.toFixed(2)+')');break}}}
    if(st.rear>0&&st.next===i){rearSeen=true;if(a2>0.05&&l2<o.W/2)bad.push('refusing horse went past the fence line ('+a2.toFixed(2)+')')}
    if(st.next!==i&&passT==null)passT=st.time;
    if(passT!=null&&!st.air&&st.time-passT>1)break;
    if(rearSeen&&st.rear<=0){if(stopT==null)stopT=st.time;if(st.time-stopT>.6)break}}
  const ev=g.EVLOG.filter(e=>e.label===F.label).map(e=>e.k);
  const no=ev.filter(k=>k==='refusal'||k==='run-out').length,go=ev.filter(k=>/clear|perfect|knock/.test(k)).length;
  if(no&&go)bad.push('refused and went over: '+ev.join(','));
  if(!no&&!go)bad.push('no outcome: stuck at the fence with no refusal');
  // the green zone's promise: taken off inside it, straight, at no more than the fence's pace, the horse clears it
  if(typeof spot==='string'&&jumped&&!fast&&!lat&&!ev.some(k=>k==='clear'||k==='perfect'))bad.push('took off in the green zone ('+spot+') and did not clear: '+ev.join(',')+' '+JSON.stringify(g.EVLOG.filter(e=>e.label===F.label&&e.k==='knock').map(e=>[e.over,e.req])));
  if(ev.includes('applause')&&!ev.some(k=>k==='clear'||k==='perfect'))bad.push('applause without a clean jump: '+ev.join(','));
  if(ev.includes('applause')&&ev.includes('knock'))bad.push('applause for a knock');
  return{ev:ev.join(','),bad:[...new Set(bad)],type:o.type,label:F.label}}`;

const COURSES = [
  [4821, 'novice'],
  [4821, 'intermediate'],
  [3955, 'advanced'],
];
const SPEEDS = [
  [4.5, 2],
  [8.5, 3],
  [12, 4],
];
// (take-off: not at all, early, on the ideal spot, late, and in the green zone at its near end, middle, far end)
const SPOTS = [null, 1.2, 0, -0.8, 'w0.1', 'w0.5', 'w0.9'];
let attempts = 0,
  violations = [];
const tally = {};
const t0 = Date.now();
for (const [seed, diff] of COURSES) {
  await page.evaluate(([s, d]) => __game.changeCourse({ mode: 'random', seed: s, diff: d }), [seed, diff]);
  await page.waitForTimeout(1500);
  const fences = await page.evaluate(() =>
    __game.FENCES.map((f, i) => f.opts.map((o, k) => [i, k, o.type, o.W, o.noRefuse, o.coffin])).flat(),
  );
  // the green zone is where the horse can take off, so it mustn't change with where it is watched from: from 15 m
  // out on an uphill approach it once measured the fence's height above the horse's spot back there, and stayed red
  const drift = await page.evaluate(() => {
    const g = __game,
      st = g.st,
      bad = [];
    g.startRide();
    st.count = 0;
    g.setMode('run');
    g.FENCES.forEach((F, i) => {
      st.next = i;
      for (const o of F.opts)
        for (const v of [8.5, 12]) {
          if (!(o.need > 0) || o.noRefuse) continue;
          const at = d => {
            st.x = o.c.x - o.t.x * d;
            st.z = o.c.z - o.t.z * d;
            st.speed = v;
            return g.jumpWindow(o, v);
          };
          const a = at(15),
            b = at(Math.max(4, ((a && a[1]) || 0) + 0.5));
          if (!a !== !b || (a && (Math.abs(a[0] - b[0]) > 0.15 || Math.abs(a[1] - b[1]) > 0.15)))
            bad.push(
              `${F.label} ${o.type} v=${v}: green zone from 15 m ${JSON.stringify(a)}, close up ${JSON.stringify(b)}`,
            );
        }
    });
    return bad;
  });
  for (const b of drift) violations.push(`${diff} ${b}`);
  // steadying: one press down at a gallop before a technical fence settles to its pace (not a canter), and the
  // gallop comes back once it's jumped
  const steady = await page.evaluate(() => {
    const g = __game,
      st = g.st,
      bad = [];
    g.FENCES.forEach((F, i) => {
      const o = F.opts[0];
      if (!(g.paceMax(o) < 13) || o.noRefuse) return;
      g.startRide();
      st.count = 0;
      g.setMode('run');
      st.next = i;
      st.x = o.c.x - o.t.x * 40;
      st.z = o.c.z - o.t.z * 40;
      st.yaw = Math.atan2(o.t.x, o.t.z);
      st.gear = 4;
      st.speed = 14;
      g.gearDn();
      for (let n = 0; n < 75; n++) g.ride(0.02, 0);
      if (st.gear !== 4 || st.steady !== i) bad.push(`${F.label} ${o.type}: one press down went to gear ${st.gear}`);
      else if (st.speed > g.paceMax(o) + 0.3 || st.speed < g.paceMax(o) - 2)
        bad.push(`${F.label} ${o.type}: steadied to ${st.speed.toFixed(1)} m/s for a pace limit of ${g.paceMax(o)}`);
      st.next = i + 1;
      g.ride(0.02, 0);
      if (st.steady != null) bad.push(`${F.label} ${o.type}: still steadied after the fence`);
    });
    return bad;
  });
  for (const b of steady) violations.push(`${diff} ${b}`);
  // re-presenting in a combination after a stop at B or C: straight back in, either jumping the earlier elements again
  // or riding through them (faded, no stop, no shove, its pace unchanged; neither is judged), and over the one that
  // stopped it
  const again = await page.evaluate(() => {
    const g = __game,
      st = g.st,
      bad = [];
    g.FENCES.forEach((F, i) => {
      if (!/^\d+[bc]$/.test(F.label)) return;
      const o = F.opts[0],
        P = g.FENCES[i - 1].opts[0];
      if (!(o.need > 0) || o.noRefuse) return;
      for (const jumpEarlier of [true, false]) {
        // (a bank is ground, not a fence: the way back over it is up onto it)
        if (!jumpEarlier && g.FENCES.some((E, j) => j < i && j >= i - 2 && /bank|wout/.test(E.opts[0].type))) continue;
        g.startRide();
        st.count = 0;
        g.setMode('run');
        st.next = i;
        st.conf = 70;
        st.rearm = o;
        st.refusedAt = i;
        const dx = o.c.x - P.c.x,
          dz = o.c.z - P.c.z,
          L = Math.hypot(dx, dz);
        st.x = P.c.x - (dx / L) * 22;
        st.z = P.c.z - (dz / L) * 22;
        st.yaw = Math.atan2(dx, dz);
        st.speed = 8;
        st.gear = 3;
        st.air = false;
        st.jy = 0;
        g.EVLOG.length = 0;
        const done = [];
        let still = 0,
          shove = 0;
        for (let n = 0; n < 700 && still < 30; n++) {
          const x0 = st.x,
            z0 = st.z,
            v0 = st.speed;
          if (!st.air) {
            const a = g.comboAhead(),
              t = a && jumpEarlier ? a : a ? null : o,
              W = t && g.jumpWindow(t, st.speed),
              d = t && -((st.x - t.c.x) * t.t.x + (st.z - t.c.z) * t.t.z);
            if (W && d <= (W[0] + W[1]) / 2 && d > W[0] - 0.5 && !done.includes(t)) {
              g.jump();
              done.push(t);
            }
          }
          g.ride(0.02, 0);
          if (!st.air && v0 > 1) shove = Math.max(shove, Math.hypot(st.x - x0, st.z - z0) / (v0 * 0.02));
          still = st.speed < 0.3 && !st.air ? still + 1 : 0;
          if (st.next !== i && !st.air) break;
        }
        const how = jumpEarlier ? 'jumping the earlier elements' : 'riding through the earlier elements',
          ev = g.EVLOG.map(e => e.k + ' ' + e.label);
        if (st.next === i) bad.push(`${F.label}: retaken ${how}, never got past it: ${ev.join(',')}`);
        if (g.EVLOG.some(e => e.label !== F.label))
          bad.push(`${F.label}: ${how}, one was judged again: ${ev.join(',')}`);
        if (shove > 1.5) bad.push(`${F.label}: ${how}, the horse was shoved ${shove.toFixed(1)}× its own pace`);
      }
    });
    return bad;
  });
  for (const b of again) violations.push(`${diff} ${b}`);
  // three stops at one fence: eliminated, waved on through it, the ride goes on, and nothing is kept as a result
  const elim = await page.evaluate(() => {
    const g = __game,
      st = g.st,
      bad = [],
      i = g.FENCES.findIndex(F => F.opts[0].need > 0.5 && /rails|wall|log|hedge|coop/.test(F.opts[0].type)),
      o = g.FENCES[i].opts[0];
    g.startRide();
    st.count = 0;
    g.setMode('run');
    st.next = i;
    for (let k = 0; k < 3; k++) {
      st.x = o.c.x - o.t.x * 12;
      st.z = o.c.z - o.t.z * 12;
      st.yaw = Math.atan2(o.t.x, o.t.z);
      st.speed = 6;
      st.gear = 2;
      st.air = false;
      st.rearm = null;
      st.rear = 0;
      // ridden at it and never asked
      for (let n = 0; n < 300 && st.next === i && (st.stops[i] || 0) === k; n++) g.ride(0.02, 0);
    }
    if (st.elim !== g.FENCES[i].label || st.next !== i + 1)
      return [`three stops at ${g.FENCES[i].label}: elim ${st.elim}, next fence ${st.next} (stops ${st.stops[i]})`];
    // and on through the fence it was waved past, without being stopped
    st.rear = 0;
    st.gear = 2;
    st.speed = 5;
    st.x = o.c.x - o.t.x * 4;
    st.z = o.c.z - o.t.z * 4;
    st.yaw = Math.atan2(o.t.x, o.t.z);
    for (let n = 0; n < 150; n++) g.ride(0.02, 0);
    if ((st.x - o.c.x) * o.t.x + (st.z - o.c.z) * o.t.z < 1)
      bad.push(`waved on at ${g.FENCES[i].label}, but still stopped by it`);
    const key = bestKey(),
      before = localStorage.getItem(key);
    st.next = g.FENCES.length;
    finish();
    if (localStorage.getItem(key) !== before) bad.push('an eliminated ride was saved as a best');
    return bad;
  });
  for (const b of elim) violations.push(`${diff} ${b}`);
  for (const [i, k, type, W, noRefuse, coffin] of fences) {
    if (noRefuse || type === 'drop') continue;
    for (const [v, gear] of SPEEDS)
      for (const spot of SPOTS)
        for (const lat of [0, W / 2 + 0.25]) {
          const r = await page.evaluate(`(${ATTEMPT})(${JSON.stringify([i, k, v, gear, spot, lat])})`);
          attempts++;
          const out = /refusal|run-out/.test(r.ev) ? 'stop' : /knock/.test(r.ev) ? 'knock' : r.ev ? 'clear' : 'none';
          tally[out] = (tally[out] || 0) + 1;
          for (const b of r.bad)
            violations.push(`${diff} ${r.label} ${r.type}: v=${v} spot=${spot} lat=${lat.toFixed(1)} — ${b}`);
        }
  }
}
console.log(`${attempts} attempts in ${((Date.now() - t0) / 1000).toFixed(0)} s:`, JSON.stringify(tally));
const uniq = [...new Set(violations)];
for (const v of uniq.slice(0, 40)) console.log('FAIL ' + v);
if (errors.length) console.log('FAIL page errors: ' + errors[0]);
await browser.close();
if (uniq.length || errors.length) {
  console.log(`\n${uniq.length} rule violation(s)`);
  process.exit(1);
}
console.log('All jump rules hold');
