# Ridgeline Cross-Country

A 3D cross-country horse riding game that runs in the browser. Customize your horse, ride the Classic course,
today's course, or a random one by code, and race your friends' ghosts on a shared crew leaderboard.

## How it's put together

```
public/              the website (what players load)
  index.html         the page (menus, HUD markup)
  css/game.css       styles
  js/1-core.js …     the game, in eight scripts that load in order and share one scope:
    1-core           helpers, noise, renderer, scene
    2-course         Classic layout + seeded course generator, terrain height
    2f-fences        Cross-country fence builders: corners, narrows, trakehners, brush, dug ditches, dressing
    3-world          terrain, trees, grass, flowers, fences, course loading
    4-horse          breeds, coats, markings (horse data)
    4a-horse-shape   sculpted field, breed reshaping, mesh, hair placement
    4b-horse-rig     skeleton, materials, coat shader, building a horse
    4c-horse-color   coat colours, patterns, markings
    4d-horse-motion  gaits, legs, jumps, tail and mane physics
    4e-horse-init    the player and ghost horses
    5-effects        particles, hoofprints, road apples, audio
    6-game           game state, controls, menus, minimap, riding physics
    5s-samples       recorded sounds (built from tools/sounds; base64 MP3s)
    6b-approach      riding skill: horse confidence, approach line / pace / balance, fence-by-fence report
    7-online         leaderboards, ghosts, crews
    5a-atmos         time of day, weather, deer, hawk, start box, spectators
    7a-analysis      ride analysis chart on the results screen
    7r-replay        replay (TV cameras, slow motion) and photo mode
    7s-stable        the stable: several horses, each with its own record
    7m-medals        medals for every ride, and the daily streak on Today's course
    7w-walk          walking the course: fence by fence, what each asks and how to ride it
    7p-riders        who's riding: several riders on one device, each with their own horses, bests and medals
    8-main           graphics quality, main loop, start-up
  three.min.js       three.js r158 (MIT), the 3D engine
  fonts/             Alfa Slab One, Barlow, Barlow Condensed (SIL OFL) — served locally, no Google calls
  sw.js, manifest    lets the game install like an app and run offline
  _headers           security headers (the page may only talk to this site)
src/worker.js        routes /api to the results store, everything else to public/
src/api.js           the crew results store
wrangler.jsonc       Cloudflare Workers configuration
tools/               a local test server and a script that builds the single-file copy
```

Every change pushed to `main` redeploys the site automatically, so everyone always has the latest version.

## Course levels

Random courses come at three levels, built to the USEA cross-country course design guidelines for Novice,
Intermediate and Advanced (`LEVELS` in `2-course.js`):

| | Novice | Intermediate | Advanced |
|---|---|---|---|
| Fences | 10, up to 0.90 m | 13, up to 1.15 m | 15, up to 1.20 m |
| Corner | 22°, boarded | 60°, open timber | 75°, open timber |
| Narrows | 3.05 m | 1.60 m | 1.45 m |
| Coffin | half: rails, two strides, a scoop | rails, a stride, ditch, a stride, rails | the same, bigger ditch |
| Trakehner, bullfinch | – | yes | yes |
| Water | a log in, ride through | drop in, step out | drop in, log in the water, step out |

Combinations are on true distances, counted in strides at the game horse's size. Courses saved under the old
Easy / Normal / Hard levels open at Novice / Intermediate / Advanced, as new courses with their own leaderboards.

## One-time setup on Cloudflare (Workers)

The repository deploys as a Cloudflare **Worker with static assets**: `wrangler.jsonc` tells Cloudflare to serve
`public/` as the website and run `src/worker.js` for `/api`. Every push to `main` builds and deploys automatically.

1. **Connect the repo** (done): Workers & Pages → Create → Import a repository → `ridgeline-xc`.
2. **Turn on the public address**: the Worker → Settings → Domains & Routes → `workers.dev` → Enable.
   The game is then at `https://ridgeline-xc.<your-subdomain>.workers.dev`.
3. **Create the leaderboard storage**: Storage & Databases → KV → Create namespace → name it `ridgeline-xc`.
   Copy its **ID** and add it to `wrangler.jsonc` (the commented `kv_namespaces` line), binding name `XC`.
   Bindings live in this file rather than the dashboard, because each deploy applies the file.
4. **Set the crew key**: the Worker → Settings → Variables and Secrets → Add → type **Secret**, name **`CREW_KEY`**,
   value: a long random phrase. Secrets are kept across deploys.
   Use the top-level **Variables and Secrets** section, not the one under *Build* (build variables never reach the
   running site), and choose **Deploy** rather than only saving a version. If the game says
   "no CREW_KEY secret is set", one of those two is the cause.
5. **Make your crew**: open the site → Leaderboard → *Join or set up a crew* → *Set up a new crew*.
   The server address is filled in; enter the same crew key and a crew name, then *Check and save*.
   Copy the **invite link** and send it to family and friends — opening it joins them.

## Testing and going live

Three checks run on every push to `main`, and only a build that passes all three goes live:

- **Formatting** (`npm run format:check`): the code is kept in Prettier's standard style; run `npm run format` to fix.
- **Smoke test** (`tests/smoke.mjs`): the game loads, an autopilot rides full laps on fixed and generated courses, and
  the results store accepts real riders and refuses impostors.
- **Horse health** (`tests/horse.mjs`): for every breed, the mesh is left/right symmetric, the horse stands still
  without jitter, hooves stay planted for a realistic share of each stride without skating at walk, trot and canter,
  the pose stays valid through a jump, a turn and a refusal, and the tail stays attached at every speed.


Every push to `main` runs `tests/smoke.mjs` on GitHub (the game loads, an autopilot rides a full lap,
random courses generate, all five breeds build, the results store accepts riders and refuses impostors).
Only if it passes does the workflow move the `live` branch forward — and `live` is what Cloudflare serves
to players. `main` itself is built as a **preview**, so changes can be tried before they go live.

One-time Cloudflare setting: the Worker → Settings → Build → Branch control → Production branch **`live`**,
and turn on builds for non-production branches. (Previews share the real leaderboard.)

Run the test yourself: `npm install`, `node tools/dev-server.mjs &`, then `npm test`.

## Privacy and safety

- Players pick a nickname; nothing else about them is stored. No accounts, emails or passwords.
- The crew key (inside the invite link, after the `#`, which browsers never send to servers) gates reading and posting.
  If a link gets passed around, change `CREW_KEY` in Cloudflare and send a new link.
- Each device makes its own secret the first time it posts; the server only lets that device update that rider's times.
- Every ghost is checked against the course (fences in order, speed, timing) before anyone races it.

## Free-tier limits

The Workers and KV free tiers easily cover a family crew: Workers allows 100,000 requests a day (static files are free),
KV ~1,000 writes a day (each posted best time uses 3). New times can take up to a minute to appear for players far away.

## Working on it locally

```
node tools/dev-server.mjs          # quick local test server: http://localhost:8788, crew key "dev-crew-key"
python3 tools/variants.py single   # dist/ridgeline-xc.html — the whole game in one file, runs from disk
```

## Credits

Recorded sounds come from freesound.org. Each one is listed with its source and the parts used in
`tools/sounds/sources.json`, and built into the game by `tools/sounds/build.py`. The game's menu credits them too.

- Snort: "Horse(snort)_3.wav" by o_ciz, https://freesound.org/s/475483/ (CC0 1.0)
- Whinnies: "horse.mp3" by 3bagbrew, https://freesound.org/s/59569/ (CC0 1.0)
- Crowd: "applause cheer medium crowd ext close outdoor festival performance.flac" by kyles,
  https://freesound.org/s/629852/ (CC0 1.0)
- Hawk: "210227 Red Tailed Hawk, eq isolated calls, roof 77mel 10am.wav" by TRP, https://freesound.org/s/616926/
  (CC0 1.0)
- Nicker: "ponies.wav.wav" by gipsi, https://freesound.org/s/398091/ (CC0 1.0)
- Splashes: "splashing footsteps.mp3" by soundmary, https://freesound.org/s/194993/, licensed
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Cut into single splashes and pitched down.
