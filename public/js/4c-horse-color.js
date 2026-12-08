// Ridgeline Cross-Country — Horse colouring: coats, patterns, face and leg markings, mane and tail colour, painted
// onto the mesh.
// Scripts load in order (1-…8) and share one scope; see README.
// face markings live on the skull axis (base coordinates)
const FP = new V3(...KA.FP),
  FM = new V3(...KA.FM),
  FA = new V3().subVectors(FM, FP),
  FL = FA.length();
FA.normalize();
const FF = new V3(0, -FA.z, FA.y);
if (FF.y < 0) FF.multiplyScalar(-1);
// how far in front of the skull axis the face itself is, down its length: measured on each horse's own head
// (paintHorse), since breeds differ — an Arabian's dished face dips back mid-nose, and a fixed depth cut the blaze in
// two there. A marking is on the face when it's near the front of it, not behind (under the jaw, on the cheeks).
let FACE_FRONT = null;
function faceProfile(U) {
  const N = 15,
    f = new Array(N).fill(-1),
    v = new V3(),
    p = new V3();
  for (let i = 0; i < U.parts.length; i++) {
    if (U.parts[i] !== 'head' && U.parts[i] !== 'muzzle') continue;
    p.fromArray(U.base, i * 3);
    if (Math.abs(p.x) > 0.015) continue;
    v.subVectors(p, FP);
    const k = Math.round((v.dot(FA) / FL) * 10);
    if (k >= 0 && k < N) f[k] = Math.max(f[k], v.dot(FF));
  }
  // (a gap in the samples takes its neighbour's value)
  for (let k = 1; k < N; k++) if (f[k] < -0.5) f[k] = f[k - 1];
  return f;
}
const faceFrontAt = t => {
  const f = FACE_FRONT,
    k = clamp(t * 10, 0, f.length - 1),
    i = Math.min(f.length - 2, Math.floor(k));
  return lerp(f[i], f[i + 1], k - i);
};
function faceWhite(p, face, s) {
  if (face === 'none') return false;
  const v = new V3().subVectors(p, FP),
    t = v.dot(FA) / FL,
    front = v.dot(FF),
    x = Math.abs(p.x) + (noise3(p.x * 30 + s, p.y * 30, p.z * 30) - 0.5) * 0.02;
  if (FACE_FRONT) {
    if (!(front > faceFrontAt(t) - (t > 0.95 ? 0.12 : 0.045))) return false;
  } else if (!(front > (t > 0.95 ? -0.07 : 0.03))) return false;
  if (face === 'star') return (t - 0.19) ** 2 * FL * FL + x * x < 0.055 ** 2;
  if (face === 'snip') return t > 0.98 && t < 1.25 && x < 0.034;
  if (face === 'stripe') return t > 0.26 && t < 0.92 && x < 0.02;
  if (face === 'blaze') return t > 0.1 && t < 1.35 && x < 0.04 + 0.015 * t;
  if (face === 'bald') return t > -0.02 && t < 1.4 && x < 0.1;
  return false;
}
const _c = new THREE.Color(),
  _p = new V3(),
  NOSC = new THREE.Color('#2a1d17'),
  PINK = new THREE.Color('#d9b8aa');
function hairColor(cfg) {
  const hc = HAIRS[cfg.hair] && HAIRS[cfg.hair][1],
    C = COATS[cfg.coat] || COATS.bay;
  // same as coat: the body colour, a shade darker (hair has more depth than a short coat)
  if (cfg.hair === 'coat') return new THREE.Color(C.body).multiplyScalar(0.82);
  return new THREE.Color(hc || C.hair);
}
// the finished coat, then the hair: a thin band of mane colour along the roots, the skin under the locks shaded a
// little darker (the shadow real hair casts), and tail colour on the dock only, not the buttocks around it
function horseColor(p, part, leg, cfg, out, hair) {
  if (part === 'tail') {
    const w = sstep(-0.925, -0.955, p.z) * sstep(0.068, 0.045, Math.hypot(p.x, p.y - 1.44));
    if (w > 0.99) return out.copy(hair);
    horseColor0(p, 'body', leg, cfg, out, hair);
    return out.lerp(hair, w);
  }
  horseColor0(p, part, leg, cfg, out, hair);
  if ((part === 'neck' || part === 'head' || part === 'body') && p.y > 1.2 && MANEB.length) {
    let d = 1,
      dr = 1;
    for (const [a, b] of MANEB) {
      const ux = b[0] - a[0],
        uy = b[1] - a[1],
        uz = b[2] - a[2],
        L2 = ux * ux + uy * uy + uz * uz || 1,
        t = clamp(((p.x - a[0]) * ux + (p.y - a[1]) * uy + (p.z - a[2]) * uz) / L2, 0, 1);
      const e = Math.hypot(p.x - a[0] - ux * t, p.y - a[1] - uy * t, p.z - a[2] - uz * t);
      if (e < d) d = e;
      const r = Math.hypot(p.x - a[0], p.y - a[1], p.z - a[2]);
      if (r < dr) dr = r;
    }
    if (d < 0.08) out.multiplyScalar(1 - 0.3 * sstep(0.08, 0.03, d));
    if (dr < 0.05) out.lerp(hair, sstep(0.05, 0.028, dr));
  }
  return out;
}
function horseColor0(p, part, leg, cfg, out, hair) {
  const C = COATS[cfg.coat] || COATS.bay,
    s = cfg.seed * 7.13;
  if (part === 'nostril') {
    out.copy(NOSC);
    return out;
  }
  if (part === 'hoof') {
    out.copy(cfg.legs[leg] > 0 || cfg.pattern === 'leopard' ? HOOF_L : HOOF_D);
    out.multiplyScalar(0.9 + 0.2 * noise3(p.x * 40, p.y * 90, p.z * 40));
    return out;
  }
  out.copy(C.body).multiplyScalar(0.9 + 0.2 * fbm(p.x * 3 + s, p.y * 3, p.z * 3));
  if (part === 'head' || part === 'muzzle') {
    const t = _p.subVectors(p, FP).dot(FA) / FL;
    out.lerp(C.muzzle, sstep(0.85, 1.1, t) * 0.55 + sstep(1.05, 1.3, t) * 0.25);
    const ex = Math.abs(p.x) - KA.eye[0],
      ey = p.y - KA.eye[1],
      ez = p.z - KA.eye[2];
    if (ex * ex + ey * ey + ez * ez < 0.0016) out.lerp(C.muzzle, 0.35);
  }
  if (C.points && leg >= 0) out.lerp(C.points, sstep(0.78, 0.48, p.y));
  if (C.points && part === 'ear') out.lerp(C.points, sstep(KA.earTip[0], KA.earTip[1], p.y));
  const head = part === 'head' || part === 'muzzle' || part === 'ear',
    lower = leg >= 0 && p.y < 0.62,
    pt = cfg.pattern;
  if (pt === 'pinto' && !head) {
    const n = fbm(p.x * 1.1 + s, p.y * 1.5 + s * 0.3, p.z * 1.9) + (p.y < 0.75 ? 0.22 : 0),
      w = sstep(0.545, 0.575, n);
    if (w > 0) out.lerp(WHITE, w);
  } else if (pt === 'appaloosa' && !head && !lower) {
    const m =
      sstep(-0.05, -0.45, p.z + (noise3(p.x * 4 + s, p.y * 4, p.z * 4) - 0.5) * 0.35) *
      sstep(1.0, 1.3, p.y + 0.2 * (noise3(p.z * 3, s, p.x * 3) - 0.5));
    if (m > 0.5) {
      const w = worley(p.x * 8 + s, p.y * 8, p.z * 8);
      if (w > 0.24) out.copy(WHITE);
      else out.multiplyScalar(0.85);
    }
  } else if (pt === 'leopard') {
    const w = worley(p.x * (head ? 10 : 6) + s, p.y * (head ? 10 : 6), p.z * (head ? 10 : 6));
    if (w > 0.32) out.copy(WHITE).multiplyScalar(0.97);
    else out.multiplyScalar(0.8);
  } else if (pt === 'dapple' && !lower && part !== 'muzzle') {
    const w = worley(p.x * 6 + s, p.y * 6, p.z * 6);
    _c.copy(out).lerp(WHITE, 0.45);
    out.lerp(_c, sstep(0.42, 0.15, w));
  } else if (pt === 'roan') {
    const r = hash3(Math.floor(p.x * 900), Math.floor(p.y * 900), Math.floor(p.z * 900));
    out.lerp(WHITE, (0.3 + 0.38 * r) * (head || lower ? 0.75 : 1));
  }
  if (leg >= 0) {
    const lv = cfg.legs[leg],
      lim = [0, 0.12, 0.32, leg < 2 ? 0.6 : 0.66][lv] + (noise3(p.x * 25 + s, p.y * 6, p.z * 25) - 0.5) * 0.07;
    if (lv && p.y < lim) out.copy(WHITE);
  }
  if ((part === 'head' || part === 'muzzle') && faceWhite(p, cfg.face, s)) {
    out.copy(WHITE);
    if (part === 'muzzle') out.lerp(PINK, 0.35);
  }
  return out;
}
function paintHorse(rig, cfg) {
  if (rig.ghost) return;
  const col = HGEO.attributes.color,
    U = HGEO.userData,
    c = new THREE.Color(),
    p = new V3(),
    hair = hairColor(cfg);
  FACE_FRONT = faceProfile(U);
  for (let i = 0; i < col.count; i++) {
    p.fromArray(U.base, i * 3);
    horseColor(p, U.parts[i], U.legs[i], cfg, c, hair);
    const o = U.ao ? 0.5 + 0.5 * Math.pow(U.ao[i], 1.3) : 1;
    col.setXYZ(i, c.r * o, c.g * o, c.b * o);
  }
  col.needsUpdate = true;
  rig.hairM.color.copy(hair);
  // feathering takes the colour of the leg it grows from (white over a sock)
  (rig.featherM || []).forEach((m, li) => {
    const J = LEGJ0[li][2];
    p.set(J[0], 0.13, J[2]);
    horseColor(p, 'leg', li, cfg, c, hair);
    m.color.copy(c);
  });
}
