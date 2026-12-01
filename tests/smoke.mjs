// Smoke test: the game loads, an autopilot rides a full lap, courses generate, every breed builds,
// and the results store accepts real riders and refuses impostors. Run against tools/dev-server.mjs:
//   node tools/dev-server.mjs &  then  node tests/smoke.mjs
import { chromium } from 'playwright';
const URL = process.env.XC_URL || 'http://localhost:8788/';
const KEY = process.env.CREW_KEY || 'dev-crew-key';
let failed = 0;
const ok = (cond, msg) => { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) failed++; };

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
await page.goto(URL);
await page.waitForFunction(() => window.__game && __game.mode === 'menu', null, { timeout: 60000 });
ok(errors.length === 0, 'page loads without errors ' + (errors[0] || ''));
// keep the test fast on software rendering
const lowGfx = async () => page.evaluate(() => document.querySelector('#cQual [data-q="0"]').click());
await lowGfx();

// autopilot: aims through each fence, jumps at the ideal take-off point, then heads for the finish
const AUTOPILOT = `(()=>{const g=__game,st=g.st;g.startRide();for(let i=0;i<16000;i++){const f=g.FENCES[st.next];let tx,tz;
  if(f){const s=(st.x-f.c.x)*f.t.x+(st.z-f.c.z)*f.t.z,lead=s<-8?-6:6;tx=f.c.x+f.t.x*lead;tz=f.c.z+f.t.z*lead;if(st.gear<3&&g.mode==='run')g.gearUp();
    const hm=g.jumpH(st.speed),v0=Math.sqrt(40*hm),ds=st.speed*v0/20;if(!st.air&&s>-ds-.25&&s<-ds+.25)g.jump()}
  else{tx=g.START.c.x+g.START.t.x*20;tz=g.START.c.z+g.START.t.z*20}
  let a=Math.atan2(tx-st.x,tz-st.z)-st.yaw;while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;
  g.ride(.02,Math.max(-1,Math.min(1,a*3)));if(st.finished)break}
  return{finished:st.finished,time:st.time,pen:st.pen,next:st.next,nf:g.NF}})()`;
const lap = await page.evaluate(AUTOPILOT);
ok(lap.finished && lap.next === lap.nf, `autopilot finishes the Classic course (${lap.time.toFixed(1)} s, ${lap.pen} s penalties)`);
ok(lap.time > 60 && lap.time < 400, 'lap time is plausible');

const gen = await page.evaluate(() => { let fails = 0; for (const d of ['easy', 'normal', 'hard']) for (let s = 2000; s < 2040; s++) if (__game.genCourse(s, d).key === 'classic') fails++; return fails; });
ok(gen === 0, 'random courses generate for every difficulty (' + gen + ' fallbacks)');

for (const b of ['quarter', 'mustang', 'arabian', 'friesian', 'thoroughbred']) {
  const n = await page.evaluate(br => { __game.setCfg({ breed: br }); __game.rebuildHorse(); return __game.HGEO_count(); }, b);
  ok(n > 10000, `${b} builds (${n} vertices)`);
}
ok(errors.length === 0, 'no errors after rebuilding breeds ' + (errors[0] || ''));

// results store
const api = async (q, post) => page.evaluate(async ([q, post]) => {
  const r = post ? await fetch('/api', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify(q) }) : await fetch('/api?' + new URLSearchParams(q));
  return { status: r.status, body: await r.json() };
}, [q, post]);
ok((await api({ a: 'ping', crew: 'wrong-key' })).status === 403, 'wrong crew key is refused');
ok((await api({ a: 'ping', crew: KEY })).status === 200, 'right crew key is accepted');
const run = { a: 'submit', crew: KEY, course: 'smoke-test', id: 'smoke1', token: 'a'.repeat(32), name: 'Smoke', horse: 'Test', time: 100, total: 100, pen: 0, g: 'AAAA' };
ok((await api(run, true)).body.ok === true, 'a rider can post a time');
ok((await api({ ...run, token: 'b'.repeat(32), time: 90, total: 90 }, true)).status === 403, "another device can't overwrite that rider");
const board = await api({ a: 'board', crew: KEY, course: 'smoke-test' });
ok(board.body.rows && board.body.rows.length === 1 && board.body.rows[0].total === 100, 'board shows the posted time');

// a real lap posts through the crew backend and its ghost passes the course check
await page.evaluate(([k]) => { localStorage.setItem('xc-crew', JSON.stringify({ url: location.origin + '/api', key: k, name: 'Smoke' })); localStorage.setItem('xc-horse-cfg', JSON.stringify({ coat: 'bay', rider: 'Autopilot' })); }, [KEY]);
await page.reload();
await page.waitForFunction(() => window.__game && __game.mode === 'menu', null, { timeout: 60000 });
await lowGfx();
await page.evaluate(AUTOPILOT);
for (let i = 0; i < 60 && !/Posted|faster|Couldn/.test(await page.textContent('#netMsg')); i++) await page.waitForTimeout(1000);
const posted = await page.textContent('#netMsg');
ok(/Posted/.test(posted), 'a finished lap posts to the crew leaderboard (' + posted + ')');
const ghost = await page.evaluate(async () => { const id = JSON.parse(localStorage.getItem('xc-player')).id; try { return !!(await __game.NET.ghost(id, 'classic')); } catch (e) { return false; } });
ok(ghost, "the posted ghost passes the course check");
ok(errors.length === 0, 'no errors during the run ' + (errors[0] || ''));

await browser.close();
console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
