// Smoke test: the game loads, an autopilot rides a full lap, courses generate, every breed builds,
// and the results store accepts real riders and refuses impostors. Run against tools/dev-server.mjs:
//   node tools/dev-server.mjs &  then  node tests/smoke.mjs
import { chromium } from 'playwright';
const URL = process.env.XC_URL || 'http://localhost:8788/';
const KEY = process.env.CREW_KEY || 'dev-crew-key';
let failed = 0;
// poll with evaluate: waitForFunction's polling is blocked by the site's CSP (no eval)
const waitMode = async (m, ms = 20000) => {
  for (let t = 0; t < ms; t += 250) {
    if ((await page.evaluate(() => window.__game && __game.mode).catch(() => null)) === m) return true;
    await page.waitForTimeout(250);
  }
  return false;
};
const ok = (cond, msg) => {
  console.log((cond ? 'PASS ' : 'FAIL ') + msg);
  if (!cond) failed++;
};

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => {
  if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text());
});
await page.goto(URL);
await page.waitForFunction(() => window.__game && __game.mode === 'menu', null, { timeout: 60000 });
// a course change builds on a timer: wait for it to finish (the Ride button comes back) and two frames to draw,
// rather than a fixed pause
const courseReady = async () => {
  await page.waitForTimeout(50);
  for (let i = 0; i < 200 && (await page.evaluate(() => document.querySelector('#bRide').disabled)); i++)
    await page.waitForTimeout(50);
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
};
ok(errors.length === 0, 'page loads without errors ' + (errors[0] || ''));
// keep the test fast on software rendering
const lowGfx = async () => page.evaluate(() => document.querySelector('#cQual [data-q="0"]').click());
await lowGfx();

// autopilot: lines up straight on each fence from well back (as a rider would), jumps at the ideal take-off point,
// then heads for the finish
const AUTOPILOT = `(()=>{const g=__game,st=g.st;g.startRide();for(let i=0;i<16000;i++){const f=g.FENCES[st.next];let tx,tz;
  if(f){const s=(st.x-f.c.x)*f.t.x+(st.z-f.c.z)*f.t.z,lead=st.rearm?-16:s<-12?s*.5:6;tx=f.c.x+f.t.x*lead;tz=f.c.z+f.t.z*lead;if(st.gear<3&&g.mode==='run')g.gearUp();
    const hm=g.jumpPlan(st.speed,f.opts[0].need),v0=Math.sqrt(40*hm),ds=st.speed*v0/20;if(!st.air&&s>-ds-.25&&s<-ds+.25)g.jump()}
  else{let bi=0,bd=1e9;g.SAMP.forEach((p,j)=>{const d=(p[0]-st.x)**2+(p[1]-st.z)**2;if(d<bd){bd=d;bi=j}});const q=g.SAMP[(bi+8)%g.SAMP.length];tx=q[0];tz=q[1]}
  let a=Math.atan2(tx-st.x,tz-st.z)-st.yaw;while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;
  g.ride(.02,Math.max(-1,Math.min(1,a*3)));if(st.finished)break}
  return{finished:st.finished,time:st.time,pen:st.pen,next:st.next,nf:g.NF}})()`;
const lap = await page.evaluate(AUTOPILOT);
ok(
  lap.finished && lap.next === lap.nf,
  `autopilot finishes the Classic course (${lap.time.toFixed(1)} s, ${lap.pen} s penalties)`,
);
ok(lap.time > 60 && lap.time < 400, 'lap time is plausible');

// replay: the lap was recorded, plays back from the results screen, and photo mode takes a picture
await waitMode('done', 10000);
await page.click('#bReplay');
const rp0 = await page.evaluate(() => ({ mode: __game.mode, dur: __game.RP.dur, x: __game.st.x }));
await page.evaluate(() => __game.rpSeek(40));
await page.waitForTimeout(600);
const rp1 = await page.evaluate(() => ({ x: __game.st.x, z: __game.st.z, t: __game.st.time }));
ok(
  rp0.mode === 'replay' && Math.abs(rp0.dur - lap.time) < 5 && Math.hypot(rp1.x - rp0.x, rp1.z) > 1 && rp1.t > 39,
  `replay plays the lap back (${rp0.dur.toFixed(1)} s recorded)`,
);
await page.click('#rpPhoto');
const shot = await page.evaluate(() => __game.photoSnap());
ok(shot > 20000, `photo mode takes a picture (${Math.round(shot / 1024)} KB)`);
await page.click('#bShotClose');
await page.click('#phBack');
await page.click('#rpDone');
ok(
  await page.evaluate(() => __game.mode === 'done' && __game.st.finished),
  'leaving the replay returns to the results',
);
ok(
  await page.evaluate(
    () =>
      !document.querySelector('#ana').classList.contains('hide') &&
      document.querySelectorAll('#anaChart path').length >= 1,
  ),
  'ride analysis chart is drawn on the results',
);

// generated courses at each level, with that level's questions (banks, coffins, corners, narrows, trakehners, the
// water complex, long routes): the autopilot gets round
for (const [seed, diff, need] of [
  [4821, 'novice', /bank.*|corner|ditch|\+alt/],
  [4821, 'intermediate', /bank|corner|trak|step|wout|\+alt/],
  [3955, 'advanced', /bank|corner|trak|step|wlog|wout|\+alt/],
]) {
  await page.evaluate(([s, d]) => __game.changeCourse({ mode: 'random', seed: s, diff: d }), [seed, diff]);
  await courseReady();
  const types = await page.evaluate(() => __game.FENCES.map(f => f.type + (f.opts.length > 1 ? '+alt' : '')).join(','));
  const r = await page.evaluate(AUTOPILOT);
  const missing = need.source.split('|').filter(t => !new RegExp(t).test(types));
  ok(
    r.finished && !missing.length,
    `random ${diff} course ${seed} with its questions finishes (${r.time.toFixed(1)} s, ${r.pen} s penalties` +
      (missing.length ? ', missing ' + missing : '') +
      (r.finished ? '' : ', stuck at ' + r.next + ' of ' + r.nf) +
      ')',
  );
}
// the rules: long route counts, arrowhead run-out, refusing a bank you don't jump, jumping up onto it
const SC = `([type,k,back,lat,v,jump])=>{const g=__game,st=g.st;g.startRide();st.count=0;g.setMode('run');
  const i=g.FENCES.findIndex(f=>type==='alt'?f.opts.length>1:f.type===type),o=g.FENCES[i].opts[k];st.next=i;st.x=o.c.x-o.t.x*back+o.n.x*lat;st.z=o.c.z-o.t.z*back+o.n.z*lat;st.yaw=Math.atan2(o.t.x,o.t.z);st.speed=v;st.gear=v>11?4:v>6?3:2;st.air=false;st.jy=0;
  let jumped=false;for(let n=0;n<400;n++){const s=(st.x-o.c.x)*o.t.x+(st.z-o.c.z)*o.t.z,v0=Math.sqrt(40*g.jumpH(st.speed)),ds=st.speed*v0/20;
    if(jump&&!jumped&&!st.air&&s>-ds-.25&&s<-ds+.25){g.jump();jumped=true}g.ride(.02,0);if(st.next!==i||st.rear>0)break}
  return{passed:st.next>i,refused:st.rear>0,toast:document.querySelector('#toast').textContent}}`;
await page.evaluate(() => __game.changeCourse({ mode: 'random', seed: 4821, diff: 'intermediate' }));
await courseReady();
const sc = async (...a) => page.evaluate(`(${SC})(${JSON.stringify(a)})`);
ok((await sc('alt', 1, 25, 0, 12, true)).passed, 'jumping the long-route option counts');
ok(/Run-out/.test((await sc('alt', 0, 25, 2.4, 12, true)).toast), 'missing the narrow arrowhead is a run-out');
// a corner: jumped on its stretch it's clear; wide of it, on the open side, the spread is too big; past the flag, a
// run-out
const [cside, cdc] = await page.evaluate(() => {
  const K = __game.FENCES.find(f => f.type === 'corner').opts[0].corner;
  return [K.side, K.dc];
});
ok((await sc('corner', 0, 25, 0, 9.5, true)).passed, 'jumping a corner on its line clears it');
ok(
  /too wide on the corner/.test((await sc('corner', 0, 25, -cside * 1.6, 9.5, true)).toast),
  'jumping a corner wide of its line is too wide',
);
ok(
  /past the flag/.test((await sc('corner', 0, 25, cside * (cdc + 0.9), 9.5, true)).toast),
  'jumping a corner past its flag is a run-out',
);
ok((await sc('bank', 0, 20, 0, 8, false)).refused, 'riding at a bank without jumping is a refusal');
ok((await sc('bank', 0, 20, 0, 9, true)).passed, 'jumping up onto a bank clears it');
ok((await sc('ditch', 0, 20, 0, 10, true)).passed, 'jumping a ditch clears it');
// riding skill: line, pace, balance and confidence decide how the horse jumps (deterministic, with a stated reason)
// (on a Novice course: its rails are low enough to jump perfectly from a working canter)
await page.evaluate(() => __game.changeCourse({ mode: 'random', seed: 4821, diff: 'novice' }));
await courseReady();
const SK = `([type,ang,back,v,gear,conf,jump])=>{const g=__game,st=g.st;g.startRide();st.count=0;g.setMode('run');
  const i=g.FENCES.findIndex(f=>type==='alt'?f.opts.length>1:f.type===type),o=g.FENCES[i].opts[0];st.next=i;const a=ang*Math.PI/180,
    dx=o.t.x*Math.cos(a)+o.n.x*Math.sin(a),dz=o.t.z*Math.cos(a)+o.n.z*Math.sin(a);
  st.x=o.c.x-dx*back;st.z=o.c.z-dz*back;st.yaw=Math.atan2(dx,dz);st.speed=v;st.gear=gear;st.conf=conf;st.air=false;st.jy=0;st.fx=[];
  let jumped=false,hint='',c0=st.conf,c1=null;for(let n=0;n<600;n++){if(st.next!==i&&c1==null)c1=st.conf;const s=-((st.x-o.c.x)*dx+(st.z-o.c.z)*dz),hm=g.jumpPlan(st.speed,o.need),ds=st.speed*Math.sqrt(40*hm)/20;
    if(s<8&&s>5)hint=document.querySelector('#jbar span').textContent;
    if(jump&&!jumped&&!st.air&&s<ds+.2&&s>ds-.2){g.jump();jumped=true}g.ride(.02,0);if(st.next!==i&&!st.air&&st.time-(st.lastF?st.lastF.t:0)>1.5||st.rear>0)break}
  const f=st.fx.filter(x=>x.label===g.FENCES[i].label).pop()||{};return{res:f.res,note:f.note,dConf:(c1==null?st.conf:c1)-c0,dEnd:st.conf-c0,toast:document.querySelector('#toast').textContent,hint}}`;
const sk = async (...a) => page.evaluate(`(${SK})(${JSON.stringify(a)})`);
let r = await sk('rails', 0, 40, 8.5, 3, 70, true);
ok(
  r.res === 'perfect' && r.dConf > 0,
  `a straight, balanced canter jump is perfect and builds confidence (${r.res}, ${r.dConf.toFixed(0)})`,
);
r = await sk('arrow', 40, 30, 8.5, 3, 40, true);
ok(
  /run-out/.test(r.res) && /straight/.test(r.toast),
  `a crooked line at a skinny on a nervous horse is a run-out (${r.toast})`,
);
r = await sk('rails', 40, 30, 8.5, 3, 95, true);
ok(
  r.res && r.res !== 'refusal' && /angle/.test(r.note),
  `a confident horse jumps an angled line, but it's noted (${r.res}: ${r.note})`,
);
r = await sk('rails', 0, 40, 14.5, 4, 70, true);
ok(/fast/.test(r.note) && r.res !== 'perfect', `galloping at an upright jumps flat (${r.res}: ${r.note})`);
r = await sk('rails', 0, 18, 15, 3, 20, true);
ok(
  r.res === 'refusal' && /late/.test(r.toast),
  `pulling up in the last strides makes a nervous horse stop (${r.toast})`,
);
// refusing: the horse decides a few strides out, stops short of the fence and stays there (no reset); it can't be
// pushed through, isn't penalised again until it's been taken away, and jumps when re-presented properly
{
  const rf = await page.evaluate(() => {
    const g = __game,
      st = g.st;
    g.startRide();
    st.count = 0;
    g.setMode('run');
    const i = g.FENCES.findIndex(f => f.type === 'rails'),
      o = g.FENCES[i].opts[0],
      ahead = () => -((st.x - o.c.x) * o.t.x + (st.z - o.c.z) * o.t.z);
    st.next = i;
    const put = (back, v, gear) => {
      st.x = o.c.x - o.t.x * back;
      st.z = o.c.z - o.t.z * back;
      st.yaw = Math.atan2(o.t.x, o.t.z);
      st.speed = v;
      st.gear = gear;
      st.air = false;
      st.jy = 0;
    };
    // 1. walking at it: refuses for want of pace, stops short, smoothly
    put(12, 1.8, 1);
    let jump = 0,
      px = st.x,
      pz = st.z;
    for (let n = 0; n < 400; n++) {
      g.ride(0.02, 0);
      jump = Math.max(jump, Math.hypot(st.x - px, st.z - pz));
      px = st.x;
      pz = st.z;
    }
    const a = {
      pen: st.pen,
      toast: document.querySelector('#toast').textContent,
      ahead: ahead(),
      speed: st.speed,
      jump,
    };
    // 2. kicked on straight at it from where it stopped: no new penalty, can't get through
    st.gear = 3;
    for (let n = 0; n < 300; n++) g.ride(0.02, 0);
    const b = { pen: st.pen, ahead: ahead(), next: st.next };
    // 3. taken away and re-presented straight at a canter: jumps it
    put(40, 8.5, 3);
    st.conf = 80;
    for (let n = 0; n < 600 && st.next === i; n++) {
      const s2 = -ahead(),
        ds = (st.speed * Math.sqrt(40 * g.jumpPlan(st.speed, o.need))) / 20;
      if (!st.air && s2 > -ds - 0.25 && s2 < -ds + 0.25) g.jump();
      g.ride(0.02, 0);
    }
    return { a, b, jumped: st.next !== i, pen: st.pen };
  });
  ok(
    /Refusal/.test(rf.a.toast) && /pace/.test(rf.a.toast) && rf.a.ahead > 0.6 && rf.a.speed < 0.1 && rf.a.jump < 0.2,
    `walking at a fence: refused (${rf.a.toast}), stopped ${rf.a.ahead.toFixed(1)} m short, no jump cut (${rf.a.jump.toFixed(2)} m/step)`,
  );
  ok(
    rf.b.pen === rf.a.pen && rf.b.ahead > 0,
    `pushed straight at it again: no new penalty, can't go through (${rf.b.ahead.toFixed(1)} m short)`,
  );
  ok(rf.jumped && rf.pen === rf.a.pen, 'taken away and re-presented at a canter: jumps it, no further penalty');
}
// recorded sounds: every take decodes, and the sounds that use them play recordings (not the synthesised fallback)
{
  const au = await page.evaluate(async () => {
    audio();
    for (let i = 0; i < 40 && Object.keys(SAMPLES).some(k => (SBUF[k] || []).length < SAMPLES[k].length); i++)
      await new Promise(r => setTimeout(r, 100));
    const n = {};
    for (const k of Object.keys(SAMPLES)) n[k] = [(SBUF[k] || []).length, SAMPLES[k].length];
    return { n, played: ['snort', 'neigh', 'applause', 'splash', 'hawk'].every(k => playSample(k, { gain: 0 })) };
  });
  ok(
    Object.values(au.n).every(([a, b]) => a === b) && au.played,
    'recorded sounds decode and play (' +
      Object.entries(au.n)
        .map(([k, [a, b]]) => k + ' ' + a + '/' + b)
        .join(', ') +
      ')',
  );
}
// deer: galloped at, each herd bolts together, steering round trees (never inside one, never stuck)
{
  const dr = await page.evaluate(() => {
    const g = __game,
      st = g.st;
    g.startRide();
    st.count = 0;
    g.setMode('run');
    return herds.map(h => {
      const d0 = h.deer[0],
        sx = d0.x + 80,
        sz = d0.z;
      Object.assign(st, { x: sx, z: sz, yaw: Math.atan2(d0.x - sx, d0.z - sz), speed: 13 });
      let inTree = 0,
        stuck = 0,
        spread = 0,
        close = 9;
      for (let k = 0; k < 1000; k++) {
        st.x += Math.sin(st.yaw) * st.speed * 0.016;
        st.z += Math.cos(st.yaw) * st.speed * 0.016;
        horse.root.position.set(st.x, 0, st.z);
        lifeTick(0.016, true);
        const cx = h.deer.reduce((s, d) => s + d.x, 0) / h.deer.length,
          cz = h.deer.reduce((s, d) => s + d.z, 0) / h.deer.length;
        for (const d of h.deer) {
          for (const t of tgrid.get(Math.floor(d.x / TB) + ',' + Math.floor(d.z / TB)) || [])
            if (Math.hypot(d.x - t.x, d.z - t.z) < (t.r || 1) + 0.3) inTree++;
          if (d.state === 'flee' && d.run > 1 && d.sp < 1) stuck++;
          spread = Math.max(spread, Math.hypot(d.x - cx, d.z - cz));
          for (const o of h.deer) if (o !== d && k > 200) close = Math.min(close, Math.hypot(d.x - o.x, d.z - o.z));
        }
      }
      return { fled: h.deer.every(d => d.run > 0), inTree, stuck, spread, close };
    });
  });
  ok(
    dr.length && dr.every(h => h.fled && !h.inTree && !h.stuck && h.spread < 20 && h.close > 0.8),
    'deer bolt as a herd, round trees, never stuck (' +
      dr.map(h => `spread ${h.spread.toFixed(1)} m, closest pair ${h.close.toFixed(1)} m`).join(', ') +
      ')',
  );
}
// spectator ropes: ridden straight at, the horse is held back from the rope; fences sit on the ground across their width
{
  const rp = await page.evaluate(() => {
    const st = __game.st,
      r = ROPES[Math.min(2, ROPES.length - 1)];
    if (!r) return null;
    const s0 = { x: st.x, z: st.z, yaw: st.yaw, speed: st.speed, air: st.air },
      mx = (r.ax + r.bx) / 2,
      mz = (r.az + r.bz) / 2,
      l = Math.hypot(r.bx - r.ax, r.bz - r.az),
      nx = -(r.bz - r.az) / l,
      nz = (r.bx - r.ax) / l;
    st.x = mx + nx * 4;
    st.z = mz + nz * 4;
    st.air = false;
    let close = 9;
    for (let k = 0; k < 120; k++) {
      st.yaw = Math.atan2(-nx, -nz);
      st.speed = Math.max(st.speed, 6);
      ride(1 / 60, 0);
      close = Math.min(close, (st.x - mx) * nx + (st.z - mz) * nz);
    }
    Object.assign(st, s0);
    // every fence part keeps its height above the ground beneath it: the lowest point of each fence is on the ground
    let gap = 0;
    const v = new THREE.Vector3();
    for (const f of FENCES) {
      if (f.type === 'bank' || f.type === 'step' || f.type === 'drop') continue;
      f.g.updateMatrixWorld(true);
      let lo = 9;
      f.g.traverse(o => {
        if (!o.isMesh || o.userData.rail) return;
        const P = o.geometry.attributes.position;
        for (let i = 0; i < P.count; i++) {
          v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld);
          if (Math.abs(v.x - f.c.x) + Math.abs(v.z - f.c.z) < 3) lo = Math.min(lo, v.y - H(v.x, v.z));
        }
      });
      gap = Math.max(gap, lo);
    }
    return { close, gap };
  });
  ok(
    rp && rp.close > 0.7 && rp.gap < 0.05,
    `the horse can't go through a spectator rope (closest ${rp && rp.close.toFixed(2)} m); fences sit on the ground (largest gap ${rp && (rp.gap * 100).toFixed(1)} cm)`,
  );
}
// offline play: every script the page loads is in the service worker's offline list
{
  const fs = await import('node:fs'),
    html = fs.readFileSync(new globalThis.URL('../public/index.html', import.meta.url), 'utf8'),
    sw = fs.readFileSync(new globalThis.URL('../public/sw.js', import.meta.url), 'utf8'),
    miss = [...html.matchAll(/<script src="(js\/[^"]+)"/g)].map(m => m[1]).filter(j => !sw.includes("'" + j + "'"));
  ok(
    !miss.length,
    'every script is cached for offline play' + (miss.length ? ' (missing: ' + miss.join(', ') + ')' : ''),
  );
}
await page.evaluate(() => __game.changeCourse({ mode: 'random', seed: 4821, diff: 'intermediate' }));
await courseReady();
r = await sk('step', 0, 30, 14.5, 4, 70, false);
ok(/too fast|heavily/i.test(r.toast) && r.dEnd < 0, `galloping off the water step jars the horse (${r.toast})`);

await page.evaluate(() => __game.changeCourse({ mode: 'classic' }));
await courseReady();

const gen = await page.evaluate(() => {
  let fails = 0;
  for (const d of ['novice', 'intermediate', 'advanced', 'normal'])
    for (let s = 2000; s < 2040; s++) if (__game.genCourse(s, d).key === 'classic') fails++;
  return fails;
});
ok(gen === 0, 'random courses generate for every difficulty (' + gen + ' fallbacks)');

for (const b of ['quarter', 'mustang', 'arabian', 'friesian', 'icelandic', 'thoroughbred']) {
  const n = await page.evaluate(br => {
    __game.setCfg({ breed: br });
    __game.rebuildHorse();
    return __game.HGEO_count();
  }, b);
  ok(n > 10000, `${b} builds (${n} vertices)`);
}
ok(errors.length === 0, 'no errors after rebuilding breeds ' + (errors[0] || ''));

// results store
const api = async (q, post) =>
  page.evaluate(
    async ([q, post]) => {
      const r = post
        ? await fetch('/api', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify(q) })
        : await fetch('/api?' + new URLSearchParams(q));
      return { status: r.status, body: await r.json() };
    },
    [q, post],
  );
ok((await api({ a: 'ping', crew: 'wrong-key' })).status === 403, 'wrong crew key is refused');
ok((await api({ a: 'ping', crew: KEY })).status === 200, 'right crew key is accepted');
const run = {
  a: 'submit',
  crew: KEY,
  course: 'smoke-test',
  id: 'smoke1',
  token: 'a'.repeat(32),
  name: 'Smoke',
  horse: 'Test',
  time: 100,
  total: 100,
  pen: 0,
  g: 'AAAA',
};
ok((await api(run, true)).body.ok === true, 'a rider can post a time');
ok(
  (await api({ ...run, token: 'b'.repeat(32), time: 90, total: 90 }, true)).status === 403,
  "another device can't overwrite that rider",
);
const board = await api({ a: 'board', crew: KEY, course: 'smoke-test' });
ok(board.body.rows && board.body.rows.length === 1 && board.body.rows[0].total === 100, 'board shows the posted time');

// a real lap posts through the crew backend and its ghost passes the course check
await page.evaluate(
  ([k]) => {
    localStorage.setItem('xc-crew', JSON.stringify({ url: location.origin + '/api', key: k, name: 'Smoke' }));
    localStorage.setItem('xc-horse-cfg', JSON.stringify({ coat: 'bay', rider: 'Autopilot' }));
  },
  [KEY],
);
await page.reload();
await page.waitForFunction(() => window.__game && __game.mode === 'menu', null, { timeout: 60000 });
await lowGfx();
await page.evaluate(AUTOPILOT);
for (let i = 0; i < 60 && !/Posted|faster|Couldn/.test(await page.textContent('#netMsg')); i++)
  await page.waitForTimeout(1000);
const posted = await page.textContent('#netMsg');
ok(/Posted/.test(posted), 'a finished lap posts to the crew leaderboard (' + posted + ')');
const ghost = await page.evaluate(async () => {
  const id = JSON.parse(localStorage.getItem('xc-player')).id;
  try {
    return !!(await __game.NET.ghost(id, 'classic'));
  } catch (e) {
    return false;
  }
});
ok(ghost, 'the posted ghost passes the course check');
// stable: add a horse, switch back, and the first horse comes back as it was
await page.evaluate(() => __game.setMode('menu'));
const first = await page.evaluate(() => __game.cfg().name);
// (the stable is in the dock's horse pop-up)
await page.click('#menu .pick[data-p="horse"]');
await page.click('#bNewHorse');
await waitMode('custom');
await page.fill('#name', 'Test Pony');
await page.click('#bCustBack');
await page.waitForTimeout(300);
// the dock shows the new horse's name; its pop-up switches back
ok((await page.textContent('#pkHorse')) === 'Test Pony', 'the menu dock shows the horse being ridden');
await page.click('#menu .pick[data-p="horse"]');
await page.click('#stable [data-i="0"]');
for (let i = 0; i < 60 && (await page.evaluate(() => __game.cfg().name)) !== first; i++) await page.waitForTimeout(100);
await page.waitForTimeout(300);
const back = await page.evaluate(() => [
  __game.cfg().name,
  document.querySelectorAll('#stable .chip:not(.add)').length,
  document.querySelector('#stable [data-i="1"]').textContent,
]);
ok(
  back[0] === first && back[1] === 2 && back[2] === 'Test Pony',
  `stable keeps two horses and switches between them (${back.join(', ')})`,
);
// conditions are seeded by course, so every rider on a course gets the same weather; Classic stays clear
const conds = await page.evaluate(() =>
  [condFor({ key: 'classic' }), condFor({ key: 'r1006n' }), condFor({ key: 'r1006n' })].map(c => c.tod + '-' + c.wx),
);
ok(conds[0] === 'midday-clear' && conds[1] === conds[2], `conditions are fixed per course (${conds.join(', ')})`);
// walking the course: from the course pop-up, a stop per fence (a combination is one), every card says something,
// and Ride from the walk starts a ride
await page.evaluate(() => __game.setMode('menu'));
await page.waitForTimeout(300);
await page.click('#menu .pick[data-p="course"]');
await page.click('#bWalk');
await page.waitForTimeout(300);
const walk = await page.evaluate(() => {
  const groups = new Set(__game.FENCES.map(F => (/^(\d+)/.exec(F.label) || [])[1]));
  const r = { mode: __game.mode, stops: WALK.stops.length, groups: groups.size, empty: 0 };
  for (let k = 0; k < WALK.stops.length + 2; k++) {
    if (!$('#walkLines').textContent.trim()) r.empty++;
    walkGo(1);
    WALK.t = 1;
  }
  r.last = $('#walkNext').textContent;
  return r;
});
ok(
  walk.mode === 'walk' && walk.stops === walk.groups + 1 && !walk.empty && walk.last === 'Done',
  `walk the course: a stop for the start and each fence (${JSON.stringify(walk)})`,
);
await page.click('#walkRide');
await page.waitForTimeout(300);
ok(
  await page.evaluate(() => (__game.mode === 'count' || __game.mode === 'run') && __game.horse.root.visible),
  'Ride from the walk starts a ride, horse back in view',
);
// medals: eventing — gold clear inside the time, silver clear, bronze home with faults, none eliminated
const medals = await page.evaluate(() => {
  const st = __game.st,
    keep = { jf: st.jf, elim: st.elim };
  courseSel.scoring = 'eventing';
  const r = [];
  for (const [jf, tf, sf, elim] of [
    [0, 0, 0, null],
    [0, 2, 0, null],
    [20, 0, 0, null],
    [20, 0, 0, '3'],
  ]) {
    st.jf = jf;
    st.elim = elim;
    r.push(medalFor({ tf, sf, total: 0 }));
  }
  Object.assign(st, keep);
  return r.join('');
});
ok(medals === '3210', `medals for a ride: gold, silver, bronze, none when eliminated (${medals})`);
// the shadow pass stays light: only what's near the horse casts shadows (all 900 trees and 2,600 pebbles once did)
const shadowTris = await page.evaluate(() => {
  let n = 0;
  scene.traverse(o => {
    if (!o.isMesh || !o.castShadow || !o.visible) return;
    const g = o.geometry;
    n += ((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1);
  });
  return Math.round(n);
});
ok(shadowTris < 150000, `the shadow pass stays light (${shadowTris} triangles cast shadows)`);
// riders: adding one starts them fresh (own stable, own leaderboard id) under prefixed keys, and the first rider's
// things stay exactly where they were; switching back brings them back
const menuUp = async () => {
  for (let t = 0; t < 60000; t += 250) {
    if (await page.evaluate(() => window.__game && __game.mode === 'menu').catch(() => false)) return;
    await page.waitForTimeout(250);
  }
};
await page.evaluate(() => {
  __game.setMode('menu');
  cfg.rider = 'First';
  cfg.name = 'FirstHorse';
  save();
});
const before = await page.evaluate(() => ({ pid: player().id, cfg: localStorage.getItem('xc-horse-cfg') }));
await page.click('.mib.rid');
await page.fill('#newRider', 'Second');
await Promise.all([page.waitForEvent('load'), page.click('#bAddRider')]);
await menuUp();
const second = await page.evaluate(() => ({
  name: cfg.rider,
  pid: player().id,
  horses: STABLE.horses.map(h => h.name),
  plain: localStorage.getItem('xc-horse-cfg'),
  pre: Object.keys(localStorage).filter(k => k.startsWith('xc-r' + RIDER.k + '.')).length,
}));
ok(
  second.name === 'Second' &&
    second.pid !== before.pid &&
    !second.horses.includes('FirstHorse') &&
    second.plain === before.cfg &&
    second.pre >= 1,
  `a new rider starts fresh under their own keys (${JSON.stringify(second)})`,
);
await page.click('.mib.rid');
await Promise.all([page.waitForEvent('load'), page.click('.rrow[data-i="0"]')]);
await menuUp();
const backR = await page.evaluate(() => ({ name: cfg.rider, pid: player().id, horse: cfg.name }));
ok(
  backR.name === 'First' && backR.pid === before.pid && backR.horse === 'FirstHorse',
  `switching back brings the first rider's name, horses and id (${JSON.stringify(backR)})`,
);
ok(errors.length === 0, 'no errors during the run ' + (errors[0] || ''));

await browser.close();
console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
