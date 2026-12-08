// Horse health: checks the horse's body and movement stay physically sensible, so a change to the rig or gaits
// can't quietly bring back floating hooves, skating, jitter, broken poses or a lopsided mesh.
// Every check steps the animation directly with fixed time steps (no frame-rate dependence) on flat ground.
// Run against tools/dev-server.mjs:   node tools/dev-server.mjs &  then  node tests/horse.mjs
import { chromium } from 'playwright';

const URL = process.env.XC_URL || 'http://localhost:8788/';
let failed = 0;
const ok = (cond, msg) => {
  console.log((cond ? 'PASS ' : 'FAIL ') + msg);
  if (!cond) failed++;
};

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
await page.goto(URL);
for (let t = 0; t < 60000; t += 250) {
  if (await page.evaluate(() => window.__game && __game.mode === 'menu').catch(() => false)) break;
  await page.waitForTimeout(250);
}

// helpers that run in the page: build a breed, hold the game still, and step the horse along flat ground
await page.evaluate(() => {
  window.__h = {
    breed(b) {
      const c = __game.cfg();
      c.breed = b;
      const t = performance.now();
      __game.rebuildHorse();
      return performance.now() - t;
    },
    // step the horse forward at a speed, calling look(h, k) after each step past the warm-up
    ride(speed, steps, look, opt = {}) {
      const h = __game.horseRig,
        yaw = h.root.rotation.y;
      // turning: the body yaws and leans into the turn as it does in the game
      const om = opt.omega || 0,
        roll = leanFor(speed, om);
      h.root.rotation.set(0, yaw, roll, 'YXZ');
      for (let k = 0; k < steps; k++) {
        const y = h.root.rotation.y;
        // turning about the hindquarters, as the game does: the middle swings to the inside of the turn
        const sw = om * 0.6 * (h.S || 1);
        h.root.position.x += (Math.sin(y) * speed + Math.cos(y) * sw) * 0.016;
        h.root.position.z += (Math.cos(y) * speed - Math.sin(y) * sw) * 0.016;
        h.root.rotation.y += om * 0.016;
        h.root.updateMatrixWorld(true);
        animHorse(h, 0.016, {
          speed,
          air: false,
          vy: 0,
          v0: 0,
          time: k * 0.016,
          rear: 0,
          stumble: 0,
          steer: 0,
          omega: om,
          pivot: 0.6 * (h.S || 1),
          roll,
          idle: speed < 0.3,
          gnd: () => 0,
          ...(opt.s ? opt.s(k) : {}),
        });
        if (k >= (opt.warm ?? 120)) look(h, k);
      }
    },
    finite(h) {
      const v = [h.body.position.y, h.body.rotation.x, h.loin.rotation.x, ...h.necks.map(n => n.rotation.x)];
      h.legs.forEach(L =>
        v.push(L.hip.rotation.x, L.ab.rotation.z, L.knee.rotation.x, L.fet.rotation.x, (L.scap || L.stifle).rotation.x),
      );
      h.tail.forEach(t => v.push(t.quaternion.x, t.quaternion.w));
      return v.every(Number.isFinite);
    },
  };
  __game.startRide();
  __game.st.count = 0.01;
});
await page.waitForTimeout(500);
await page.evaluate(() => __game.setMode('pause'));

const BREEDS = (process.env.BREEDS || 'thoroughbred,quarter,mustang,arabian,friesian,icelandic').split(',');

for (const breed of BREEDS) {
  const r = await page.evaluate(b => {
    const H = __h,
      ms = H.breed(b),
      out = { ms };
    // the mesh is mirror-symmetric: matching left/right hoof soles and a centred body
    const P = HGEO.attributes.position;
    let sx = 0,
      lo = [9, 9, 9, 9];
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i),
        y = P.getY(i),
        z = P.getZ(i);
      sx += x;
      if (y < 0.15) {
        const L = (x < 0 ? 1 : 0) + (z < 0 ? 2 : 0);
        lo[L] = Math.min(lo[L], y);
      }
    }
    out.centre = Math.abs(sx / P.count);
    out.soleDiff = Math.max(Math.abs(lo[0] - lo[1]), Math.abs(lo[2] - lo[3]));
    // skin weights change gradually across the surface: neighbouring vertices carried by entirely different bones
    // tear the skin open as the joint moves (the thigh and flank split along the old label staircase when turning)
    {
      const G = __game.horseRig.mesh.geometry,
        SI = G.attributes.skinIndex,
        SW = G.attributes.skinWeight,
        I = G.index,
        wv = i => {
          const m = {};
          for (let k = 0; k < 4; k++)
            m[SI.getComponent(i, k)] = (m[SI.getComponent(i, k)] || 0) + SW.getComponent(i, k);
          return m;
        };
      let n = 0;
      for (let t = 0; t < I.count; t += 3)
        for (let e = 0; e < 3; e++) {
          const A = wv(I.getX(t + e)),
            C = wv(I.getX(t + ((e + 1) % 3)));
          let d = 0;
          for (const k of new Set([...Object.keys(A), ...Object.keys(C)])) d += Math.abs((A[k] || 0) - (C[k] || 0));
          if (d / 2 > 0.5) n++;
        }
      out.seams = n;
    }

    const h = __game.horseRig,
      c = new THREE.Vector3();
    // standing: no frame-to-frame jitter in the knees or body
    let pk = null,
      pb = null,
      jk = 0,
      jb = 0;
    H.ride(0, 160, h2 => {
      const k = h2.legs[0].knee.rotation.x,
        y = h2.body.position.y;
      if (pk != null) {
        jk = Math.max(jk, Math.abs(k - pk));
        jb = Math.max(jb, Math.abs(y - pb));
      }
      pk = k;
      pb = y;
    });
    out.standKneeJump = jk * 57.3;
    out.standBodyJump = jb * 1000;

    // walking, trotting, cantering: how much of the stride each hoof is planted, and how far planted hooves slide
    out.gaits = {};
    for (const [name, v] of [
      ['walk', 1.8],
      ['trot', 4.5],
      ['canter', 8.5],
    ]) {
      // each hoof's contact with the ground is a run of low frames; slide is measured inside each run, leaving out
      // the frames as it lands and lifts (where the fetlock rolls over a hoof that is still planted)
      const planted = [0, 0, 0, 0],
        runs = [[], [], [], []],
        cur = [null, null, null, null];
      let n = 0,
        finite = true;
      H.ride(v, 420, h2 => {
        n++;
        if (!H.finite(h2)) finite = false;
        h2.legs.forEach((L, i) => {
          L.fet.getWorldPosition(c);
          const y = c.y - h2.root.position.y - L.J[2][1];
          if (y < 0.01) {
            planted[i]++;
            (cur[i] = cur[i] || []).push(c.clone());
          } else if (cur[i]) {
            runs[i].push(cur[i]);
            cur[i] = null;
          }
        });
      });
      const sp = [];
      runs.flat().forEach(r => {
        for (let j = 3; j < r.length - 3; j++) sp.push(Math.hypot(r[j].x - r[j - 1].x, r[j].z - r[j - 1].z) / 0.016);
      });
      sp.sort((a, b) => a - b);
      out.gaits[name] = {
        planted: Math.min(...planted) / n,
        slide: sp.length ? sp[Math.floor(sp.length / 2)] : 0,
        finite,
      };
    }

    // the shoulder blade swings within a real horse's range at every pace and over a fence (X-ray video of a pony:
    // 27.6° at the walk, 23.3° at the trot; more at a gallop and over fences), and the
    // hind stifle straightens when standing
    {
      let lo = 9,
        hi = -9;
      for (const v of [1.8, 4.5, 8.5, 15])
        H.ride(v, 300, h2 =>
          h2.legs
            .slice(0, 2)
            .forEach(L => ((lo = Math.min(lo, L.scap.rotation.x)), (hi = Math.max(hi, L.scap.rotation.x)))),
        );
      H.ride(
        8.5,
        60,
        h2 =>
          h2.legs
            .slice(0, 2)
            .forEach(L => ((lo = Math.min(lo, L.scap.rotation.x)), (hi = Math.max(hi, L.scap.rotation.x)))),
        {
          warm: 0,
          s: k => ({ air: true, vy: 5 - k * 0.17, v0: 5 }),
        },
      );
      let st = 0;
      H.ride(
        0,
        160,
        h2 => (st = Math.max(st, Math.abs(h2.legs[2].stifle.rotation.x), Math.abs(h2.legs[3].stifle.rotation.x))),
      );
      out.joints = { scap: ((hi - lo) * 180) / Math.PI, stand: (st * 180) / Math.PI };
    }

    // turning at walk and canter: every hoof still meets the ground (none sink in, none hover), the outside legs take
    // longer strides than the inside ones, and the inside hind leans less than the body (tucked in under it)
    out.turns = {};
    for (const [name, v, om] of [
      ['walk', 1.8, 1.0],
      ['canter', 8.5, 0.8],
    ]) {
      const sole = L => L.fet.localToWorld(new THREE.Vector3(0, 0.005 - L.J[2][1], L.hz - L.J[2][2])),
        hip = new THREE.Vector3(),
        lo = [9, 9, 9, 9],
        planted = [0, 0, 0, 0],
        land = [[], [], [], []],
        on = [false, false, false, false];
      let n = 0,
        tilt = 0,
        tn = 0;
      H.ride(
        v,
        600,
        h2 => {
          n++;
          h2.legs.forEach((L, i) => {
            const p = sole(L),
              y = p.y - h2.root.position.y;
            lo[i] = Math.min(lo[i], y);
            if (y < 0.012) {
              planted[i]++;
              if (!on[i]) land[i].push(p);
              on[i] = true;
              if (i === 2) {
                L.hip.getWorldPosition(hip);
                const ry = h2.root.rotation.y;
                tilt += Math.abs(
                  Math.asin(((p.x - hip.x) * Math.cos(ry) - (p.z - hip.z) * Math.sin(ry)) / hip.distanceTo(p)),
                );
                tn++;
              }
            } else on[i] = false;
          });
        },
        { omega: om },
      );
      const stride = a => {
        const d = [];
        for (let k = 1; k < a.length; k++) d.push(a[k].distanceTo(a[k - 1]));
        d.sort((x, y) => x - y);
        return d.length ? d[d.length >> 1] : 0;
      };
      out.turns[name] = {
        lowest: Math.min(...lo),
        highest: Math.max(...lo),
        planted: Math.min(...planted) / n,
        inStride: (stride(land[0]) + stride(land[2])) / 2,
        outStride: (stride(land[1]) + stride(land[3])) / 2,
        tilt: ((tilt / Math.max(1, tn)) * 180) / Math.PI,
        lean: (Math.abs(leanFor(v, om)) * 180) / Math.PI,
      };
    }

    // tail: stays attached and sane at every speed (tip within reach of the dock)
    let tailOk = true;
    for (const v of [0, 1.8, 8.5, 15])
      H.ride(v, 260, h2 => {
        const t = h2.tail,
          a = new THREE.Vector3(),
          b2 = new THREE.Vector3();
        t[1].getWorldPosition(a);
        t[t.length - 1].getWorldPosition(b2);
        if (!(a.distanceTo(b2) < 1.3 * (h2.S || 1)) || !H.finite(h2)) tailOk = false;
      });
    out.tailOk = tailOk;

    // a jump arc, a turn and a refusal: the pose stays finite throughout
    let poseOk = true;
    H.ride(
      8.5,
      200,
      h2 => {
        if (!H.finite(h2)) poseOk = false;
      },
      {
        warm: 0,
        s: k => (k > 60 && k < 100 ? { air: true, vy: 5 - (k - 60) * 0.25, v0: 5 } : {}),
      },
    );
    H.ride(
      4.5,
      120,
      h2 => {
        if (!H.finite(h2)) poseOk = false;
      },
      { warm: 0, omega: 0.9 },
    );
    H.ride(
      6,
      160,
      h2 => {
        if (!H.finite(h2)) poseOk = false;
      },
      { warm: 0, s: k => ({ rear: Math.max(0, 1.6 - k * 0.016) }) },
    );
    out.poseOk = poseOk;
    return out;
  }, breed);

  ok(r.ms < 6000, `${breed}: builds in ${Math.round(r.ms)} ms`);
  ok(r.centre < 0.002 && r.soleDiff < 0.002, `${breed}: mesh is left/right symmetric`);
  ok(r.seams < 60, `${breed}: no skin seams where body parts meet (${r.seams} sharp edges)`);
  ok(
    r.standKneeJump < 0.5 && r.standBodyJump < 1,
    `${breed}: stands still (knee ${r.standKneeJump.toFixed(2)}°, body ${r.standBodyJump.toFixed(1)} mm per frame)`,
  );
  const G = r.gaits;
  ok(
    G.walk.planted > 0.3 && G.trot.planted > 0.15 && G.canter.planted > 0.08,
    `${breed}: hooves stay on the ground (planted: walk ${(G.walk.planted * 100) | 0}%, trot ${(G.trot.planted * 100) | 0}%, canter ${(G.canter.planted * 100) | 0}%)`,
  );
  ok(
    G.walk.slide < 0.2 && G.trot.slide < 0.5 && G.canter.slide < 1.2,
    `${breed}: planted hooves don't skate (median: walk ${G.walk.slide.toFixed(2)}, trot ${G.trot.slide.toFixed(2)}, canter ${G.canter.slide.toFixed(2)} m/s)`,
  );
  ok(
    G.walk.finite && G.trot.finite && G.canter.finite && r.poseOk,
    `${breed}: pose stays finite through gaits, a jump, a turn and a refusal`,
  );
  ok(
    r.joints.scap > 10 && r.joints.scap < 40 && r.joints.stand < 3,
    `${breed}: shoulder blade swings ${r.joints.scap.toFixed(0)}° across all paces and a jump (measured: ~28° walk, ~23° trot, more at speed); stifle straight standing (${r.joints.stand.toFixed(1)}°)`,
  );
  for (const [name, t] of Object.entries(r.turns))
    ok(
      t.lowest > -0.015 &&
        t.highest < 0.012 &&
        t.planted > 0.05 &&
        t.outStride > t.inStride * 1.02 &&
        t.tilt < t.lean * 0.9,
      `${breed}: ${name} turn — hooves meet the ground (${(t.lowest * 100).toFixed(1)} to ${(t.highest * 100).toFixed(1)} cm), outside strides longer (${t.outStride.toFixed(2)} vs ${t.inStride.toFixed(2)} m), inside hind tucked under (${t.tilt.toFixed(0)}° from vertical, body leans ${t.lean.toFixed(0)}°)`,
    );
  ok(r.tailOk, `${breed}: tail stays attached and in reach at every speed`);
}
// long frames: a slow device (or one slow frame) gives the animation big time steps; every spring must stay stable,
// or the horse flies apart (the head went to ~10^21 m at 50 ms frames once)
{
  const r = await page.evaluate(() => {
    const h = horse,
      a = new THREE.Vector3(),
      res = {};
    for (const dt of [0.016, 0.05, 0.1]) {
      let T = 40,
        lo = 1e9,
        hi = -1e9;
      h.root.position.set(0, 0, 0);
      for (let k = 0; k < Math.round(6 / dt); k++) {
        T += dt;
        const v = Math.min(14, k * dt * 2.5);
        h.root.position.z += v * dt;
        h.root.updateMatrixWorld(true);
        animHorse(h, dt, {
          speed: v,
          air: false,
          vy: 0,
          v0: 0,
          time: T,
          rear: 0,
          stumble: 0,
          steer: 0,
          omega: 0,
          idle: false,
          gnd: () => 0,
        });
        h.root.updateMatrixWorld(true);
        h.ears[0].getWorldPosition(a);
        lo = Math.min(lo, a.y);
        hi = Math.max(hi, a.y);
      }
      res[dt] = [lo, hi];
    }
    return res;
  });
  for (const [dt, [lo, hi]] of Object.entries(r))
    ok(
      Number.isFinite(lo) && lo > 0.3 && hi < 2.6,
      `stable at ${Math.round(dt * 1000)} ms frames: the head stays between ${lo.toFixed(2)} and ${hi.toFixed(2)} m from standstill to a gallop`,
    );
}
ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));

await browser.close();
console.log(failed ? `\n${failed} check(s) failed` : '\nAll horse checks passed');
process.exit(failed ? 1 : 0);
