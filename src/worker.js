// Entry point on Cloudflare Workers: /api goes to the crew results store, everything else is the game (static files in public/).
import { onRequest } from './api.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api') return onRequest({ request, env });
    return env.ASSETS.fetch(request);
  },
};
