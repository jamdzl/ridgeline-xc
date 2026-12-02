// Ridgeline Cross-Country — crew results store, served at /api (see src/worker.js).
// Needs two things on the Cloudflare Worker (see README):
//   • a KV namespace binding named XC
//   • a secret named CREW_KEY (the crew's shared key; it travels inside invite links)
// Stores per course: each rider's best time and one compressed ghost. Nicknames only — no accounts, no emails.
// A rider id is locked to the device that first posted it (a hash of that device's secret token is kept).

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
  'access-control-allow-headers': 'content-type',
};
const J = (o, s = 200) =>
  new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', ...CORS } });
const okId = s => typeof s === 'string' && /^[A-Za-z0-9._:-]{1,64}$/.test(s);
const clean = s =>
  String(s || '')
    .replace(/[\u0000-\u001f<>]/g, '')
    .trim()
    .slice(0, 20);
const num = (v, lo, hi) => typeof v === 'number' && isFinite(v) && v >= lo && v <= hi;
async function sha(t) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}

async function handle(req, env) {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  const url = new URL(req.url);
  let q = Object.fromEntries(url.searchParams);
  if (req.method === 'POST') {
    const t = await req.text();
    if (t.length > 300000) return J({ error: 'too big' }, 413);
    try {
      q = JSON.parse(t);
    } catch {
      return J({ error: 'bad request' }, 400);
    }
  }
  if (!env.CREW_KEY || !String(env.CREW_KEY).trim()) return J({ error: 'no crew key set on the server' }, 503);
  if (!env.XC) return J({ error: 'leaderboard storage not connected' }, 503);
  if (String(q.crew || '').trim() !== String(env.CREW_KEY).trim()) return J({ error: 'wrong crew key' }, 403);
  if (q.a === 'ping') return J({ ok: true });
  if (!okId(q.course)) return J({ error: 'bad course' }, 400);

  if (q.a === 'board') {
    const b = (await env.XC.get('b:' + q.course, 'json')) || {};
    return J({ rows: Object.values(b) });
  }

  if (q.a === 'ghost') {
    if (!okId(q.id)) return J({ error: 'bad id' }, 400);
    const g = await env.XC.get('g:' + q.course + ':' + q.id, 'json');
    return g ? J(g) : J({ error: 'no ghost' }, 404);
  }

  if (q.a === 'submit') {
    if (!okId(q.id) || typeof q.token !== 'string' || q.token.length < 16 || q.token.length > 128)
      return J({ error: 'bad rider' }, 400);
    const ev = q.mode === 'ev';
    if (
      !num(q.time, 10, 3600) ||
      !(ev ? num(q.total, 0, 1000) : num(q.total, q.time, 4000)) ||
      !Number.isInteger(q.pen) ||
      q.pen < 0 ||
      q.pen > 999
    )
      return J({ error: 'bad time' }, 400);
    if (typeof q.g !== 'string' || q.g.length > 250000 || !/^[A-Za-z0-9+/=]+$/.test(q.g))
      return J({ error: 'bad ghost' }, 400);
    const h = await sha(q.token),
      pk = 'p:' + q.id,
      p = await env.XC.get(pk, 'json');
    if (p && p.h !== h) return J({ error: 'that rider belongs to another device' }, 403);
    if (!p) await env.XC.put(pk, JSON.stringify({ h }));
    const bk = 'b:' + q.course,
      b = (await env.XC.get(bk, 'json')) || {};
    const prev = b[q.id];
    if (prev && prev.total <= q.total) return J({ ok: true, slower: true });
    const r2 = v => Math.round(v * 100) / 100;
    b[q.id] = {
      id: q.id,
      name: clean(q.name) || 'Rider',
      horse: clean(q.horse),
      breed: clean(q.breed).slice(0, 14),
      total: r2(q.total),
      time: r2(q.time),
      pen: q.pen,
      at: new Date().toISOString().slice(0, 10),
    };
    const ids = Object.keys(b);
    if (ids.length > 200)
      ids
        .sort((x, y) => b[x].total - b[y].total)
        .slice(200)
        .forEach(k => delete b[k]);
    await env.XC.put(
      'g:' + q.course + ':' + q.id,
      JSON.stringify({ g: q.g, time: r2(q.time), total: r2(q.total), pen: q.pen, dt: 0.1 }),
    );
    await env.XC.put(bk, JSON.stringify(b));
    return J({ ok: true });
  }
  return J({ error: 'unknown action' }, 400);
}

export async function onRequest({ request, env }) {
  try {
    return await handle(request, env);
  } catch (e) {
    return J({ error: 'server error' }, 500);
  }
}
