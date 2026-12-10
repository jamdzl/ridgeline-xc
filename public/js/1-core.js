// Ridgeline Cross-Country — Helpers, noise, renderer, scene, lights.
// Scripts load in order (1-…8) and share one scope; see README.
const $ = s => document.querySelector(s);

// Riders: one device can keep several riders, each with their own horses, name, bests, medals and leaderboard place.
// The first rider keeps the plain storage keys, so nothing moves for anyone who rode before riders existed; every
// other rider's keys carry a prefix of their own (a random key, so riders made on two devices never collide).
const RIDER_KEYS = /^xc-(horse-cfg|stable|player|medals|course|horse-best|best-)/;
let RIDERS = null;
try {
  RIDERS = JSON.parse(localStorage.getItem('xc-riders'));
} catch (e) {}
if (!RIDERS || !Array.isArray(RIDERS.list) || !RIDERS.list.length) {
  let n = '';
  try {
    n = (JSON.parse(localStorage.getItem('xc-horse-cfg')) || {}).rider || '';
  } catch (e) {}
  RIDERS = { list: [{ k: '', name: n }], cur: '' };
}
const RIDER = RIDERS.list.find(r => r.k === RIDERS.cur) || RIDERS.list[0];
const RK = k => (RIDER.k && RIDER_KEYS.test(k) ? 'xc-r' + RIDER.k + '.' + k : k);
function ridersSave() {
  try {
    localStorage.setItem('xc-riders', JSON.stringify(RIDERS));
  } catch (e) {}
}
const TAU = Math.PI * 2,
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const frac = x => x - Math.floor(x);
const V3 = THREE.Vector3;
function mulberry(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- noise ---------- */
function hash3(x, y, z) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function noise3(x, y, z) {
  const xi = Math.floor(x),
    yi = Math.floor(y),
    zi = Math.floor(z),
    xf = x - xi,
    yf = y - yi,
    zf = z - zi;
  const u = xf * xf * (3 - 2 * xf),
    v = yf * yf * (3 - 2 * yf),
    w = zf * zf * (3 - 2 * zf),
    c = (a, b, d) => hash3(xi + a, yi + b, zi + d);
  return lerp(
    lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v),
    lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v),
    w,
  );
}
function fbm(x, y, z) {
  return (
    noise3(x, y, z) * 0.55 + noise3(x * 2.1 + 5, y * 2.1, z * 2.1) * 0.3 + noise3(x * 4.3, y * 4.3 + 9, z * 4.3) * 0.15
  );
}
function worley(x, y, z) {
  const xi = Math.floor(x),
    yi = Math.floor(y),
    zi = Math.floor(z);
  let m = 9;
  for (let a = -1; a < 2; a++)
    for (let b = -1; b < 2; b++)
      for (let c = -1; c < 2; c++) {
        const X = xi + a,
          Y = yi + b,
          Z = zi + c;
        const dx = X + hash3(X, Y, Z) - x,
          dy = Y + hash3(Y + 11, Z, X) - y,
          dz = Z + hash3(Z, X + 23, Y) - z,
          d = dx * dx + dy * dy + dz * dz;
        if (d < m) m = d;
      }
  return Math.sqrt(m);
}

/* ---------- renderer / scene ---------- */
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
const HAZE = new THREE.Color('#b9d3e2');
{
  const cv = document.createElement('canvas');
  cv.width = 2;
  cv.height = 256;
  const g = cv.getContext('2d'),
    gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#4f8fc4');
  gr.addColorStop(0.55, '#9cc3dc');
  gr.addColorStop(1, '#d6e5ea');
  g.fillStyle = gr;
  g.fillRect(0, 0, 2, 256);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  scene.background = t;
}
scene.fog = new THREE.Fog(HAZE, 120, 620);
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 3000);
scene.add(new THREE.HemisphereLight('#cfe6ff', '#5a6b3a', 1.1));
const sun = new THREE.DirectionalLight('#fff2d6', 2.4);
const SUN_DIR = new V3(-0.45, 0.8, 0.35).normalize();
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 220 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);

/* ---------- snow cover: whitens upward-facing surfaces when SNOWU.value > 0 ---------- */
const SNOWU = { value: 0 };
function snowify(mat, amt = 1, extra = '1.') {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(mat, sh, r);
    sh.uniforms.uSnow = SNOWU;
    sh.vertexShader =
      'varying vec3 vSWN;\n' +
      sh.vertexShader.replace(
        '#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\n{vec3 wn=objectNormal;\n#ifdef USE_INSTANCING\nwn=mat3(instanceMatrix)*wn;\n#endif\nvSWN=normalize(mat3(modelMatrix)*wn);}',
      );
    sh.fragmentShader =
      'uniform float uSnow;varying vec3 vSWN;\n' +
      sh.fragmentShader.replace(
        '#include <alphamap_fragment>',
        '{float sk=clamp(uSnow*' +
          amt.toFixed(2) +
          '*smoothstep(.2,.7,vSWN.y)*(' +
          extra +
          '),0.,1.);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.9,.93,.97),sk);}\n#include <alphamap_fragment>',
      );
  };
  const key = (mat.customProgramCacheKey && mat.customProgramCacheKey()) || '';
  mat.customProgramCacheKey = () => key + '|snow' + amt + extra;
  return mat;
}
