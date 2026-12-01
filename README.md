# Ridgeline Cross-Country

A 3D cross-country horse riding game that runs in the browser. Customize your horse, ride the Classic course,
today's course, or a random one by code, and race your friends' ghosts on a shared crew leaderboard.

## How it's put together

```
public/              the website (what players load)
  index.html         the whole game
  three.min.js       three.js r158 (MIT), the 3D engine
  fonts/             Alfa Slab One, Barlow, Barlow Condensed (SIL OFL) — served locally, no Google calls
  sw.js, manifest    lets the game install like an app and run offline
  _headers           security headers (the page may only talk to this site)
functions/api.js     the crew results store, served at /api
tools/               a local test server and a script that builds the single-file copy
```

Every change pushed to `main` redeploys the site automatically, so everyone always has the latest version.

## One-time setup on Cloudflare (about 10 minutes)

1. **Create the site.** Cloudflare dashboard → Workers & Pages → Create → **Pages** tab → *Connect to Git*.
   Authorize GitHub for this repository only, pick `ridgeline-xc`, then set:
   - Framework preset: **None**
   - Build command: *(leave empty)*
   - Build output directory: **public**

   Save and Deploy. You'll get an address like `https://ridgeline-xc.pages.dev`.
2. **Create storage.** Storage & Databases → KV → *Create a namespace*, name it `ridgeline-xc`.
3. **Connect storage.** Your Pages project → Settings → Bindings → Add → *KV namespace*.
   Variable name **`XC`**, namespace `ridgeline-xc`.
4. **Set the crew key.** Settings → Variables and Secrets → Add → type **Secret**, name **`CREW_KEY`**,
   value: a long random phrase (e.g. four random words and a number).
5. **Redeploy** so the settings take effect: Deployments → latest → ⋯ → *Retry deployment*.
6. **Make your crew.** Open the site → Leaderboard → *Join or set up a crew* → *Set up a new crew*.
   The server address is filled in; enter the same crew key and a crew name, then *Check and save*.
   Copy the **invite link** and send it to family and friends — opening it joins them.

## Privacy and safety

- Players pick a nickname; nothing else about them is stored. No accounts, emails or passwords.
- The crew key (inside the invite link, after the `#`, which browsers never send to servers) gates reading and posting.
  If a link gets passed around, change `CREW_KEY` in Cloudflare and send a new link.
- Each device makes its own secret the first time it posts; the server only lets that device update that rider's times.
- Every ghost is checked against the course (fences in order, speed, timing) before anyone races it.

## Free-tier limits

Cloudflare Pages and KV free tiers easily cover a family crew: KV allows ~1,000 writes a day (each posted best time uses 3),
and pages are served free. New times can take up to a minute to appear for players far away.

## Working on it locally

```
node tools/dev-server.mjs          # http://localhost:8788, crew key "dev-crew-key"
python3 tools/variants.py single   # dist/ridgeline-xc.html — the whole game in one file, runs from disk
```

## Credits

three.js © three.js authors (MIT). Fonts: Alfa Slab One (JM Solé), Barlow & Barlow Condensed (Jeremy Tribby), SIL Open Font License 1.1.
