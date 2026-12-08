// Ridgeline Cross-Country — Horse rig: skeleton, coat shader, hair texture and materials; builds a horse (body, mane,
// tail, eyes, hooves) ready to animate.
// Scripts load in order (1-…8) and share one scope; see README.
function makeBones() {
  const mk = (w, par) => {
    const b = new THREE.Bone();
    b.userData.w = w;
    const pw = par ? par.userData.w : [0, 0, 0];
    b.position.set(w[0] - pw[0], w[1] - pw[1], w[2] - pw[2]);
    if (par) par.add(b);
    return b;
  };
  // the loin: hindquarters, hind legs and tail hang from it, so the back can round and lengthen through the stride
  const body = mk(BW.body),
    loin = mk(BW.loin, body),
    // the neck: three bones (base, middle, upper) so it bends as an S, not a hinge
    neck = mk(BW.neck, body),
    neck1 = mk(BW.neck1, neck),
    neck2 = mk(BW.neck2, neck1),
    head = mk(BW.head, neck2),
    e0 = mk(BW.ear0, head),
    e1 = mk(BW.ear1, head),
    tail = mk(BW.tail, loin);
  const bones = [body, neck, head, e0, e1, tail],
    stifles = [],
    scaps = [],
    hums = [],
    legs = LEGJ.map((J, i) => {
      // hind legs have three bones above the fetlock: thigh (hip to stifle), gaskin (stifle to hock) and cannon.
      // Forelegs have four: the shoulder blade (which swings on the chest wall: a horse has no collarbone), the upper
      // arm (point of shoulder to elbow), the forearm (elbow to knee) and the cannon. For the forelegs 'hip' is the
      // forearm, so every leg's hip/knee/fet are the three bones above the hoof
      const front = i < 2,
        scap = front ? mk(J[5], body) : null,
        hum = front ? mk(J[4], scap) : null,
        hip = front ? mk(J[3], hum) : mk(J[0], loin),
        stifle = front ? null : mk(J[3], hip),
        knee = mk(J[1], stifle || hip),
        fet = mk(J[2], knee);
      bones.push(hip, knee, fet);
      if (stifle) stifles.push(stifle);
      if (front) scaps.push(scap), hums.push(hum);
      // the leg swings out sideways from the top of the limb (forelegs: the shoulder blade's pivot): bend it in its
      // own plane first, then swing that plane out (so the leg solver's sideways reach is exact)
      const ab = scap || hip;
      ab.rotation.order = 'ZXY';
      // rest geometry for the leg solver, in the (y,z) plane: ang(v) is the rotation.x that turns 'straight down' into v
      const ang = (y, z) => Math.atan2(-z, -y),
        hz = Wp([0, 0.02, i < 2 ? KA.hoofZ[0] : KA.hoofZ[1]], 'b')[2],
        d3y = -J[2][1],
        d3z = hz - J[2][2];
      const yz = p => [p[1], p[2]];
      return {
        hip,
        knee,
        fet,
        scap,
        hum,
        ab,
        // where the leg solver's pivot (J[0]) sits in its parent's frame (forelegs: the body; hind: the loin)
        o0: front ? [J[0][1] - BW.body[1], J[0][2] - BW.body[2]] : [hip.position.y, hip.position.z],
        abH: front ? J[5][1] - J[0][1] : 0, // how far above the solver's pivot the sideways swing pivots
        fa: front && { P: yz(J[5]), S: yz(J[4]), E: yz(J[3]), K: yz(J[1]), J0: yz(J[0]) },
        front,
        lastP: 0,
        J,
        hz,
        stifle,
        cpl: stifle && reciprocal(J),
        v1: [J[1][1] - J[0][1], J[1][2] - J[0][2]],
        v2: [fet.position.y, fet.position.z],
        l1: Math.hypot(J[1][1] - J[0][1], J[1][2] - J[0][2]),
        l2: Math.hypot(fet.position.y, fet.position.z),
        l3: Math.hypot(d3y, d3z),
        p1: ang(J[1][1] - J[0][1], J[1][2] - J[0][2]),
        p2: ang(fet.position.y, fet.position.z),
        p3: ang(d3y, d3z),
      };
    });
  bones.push(loin); // bone 18
  bones.push(...stifles); // bones 19, 20: the hind stifles
  bones.push(...scaps, ...hums); // bones 21, 22: shoulder blades; 23, 24: upper arms
  bones.push(neck1, neck2); // bones 25, 26: middle and upper neck
  return { body, loin, neck, necks: [neck, neck1, neck2], head, ears: [e0, e1], tail, bones, legs };
}
// The hind leg's reciprocal apparatus: tendons tie the stifle and hock together so they always flex as one (a horse
// can't bend one without the other), keeping the cannon parallel to the thigh bone. The stifle is the true knee: as it
// flexes the hock swings back and up, while the hock flexes the cannon forward by the same angle. So the leg has one
// flex, c. For a flex c the
// leg from hip to fetlock is a fixed shape; this tabulates its length and direction, so the leg solver can find the
// flex that reaches a target and then aim the whole leg at it from the hip.
// the neck bone a point (e.g. a lock of mane) rides on: the segment it lies beside, base to poll
function neckBoneAt(R, p) {
  const N = R.necks,
    pts = [...N, R.head].map(b => b.userData.w);
  let best = 0,
    bd = 1e9;
  for (let k = 0; k < 3; k++) {
    const a = pts[k],
      b = pts[k + 1],
      vy = b[1] - a[1],
      vz = b[2] - a[2],
      t = clamp(((p[1] - a[1]) * vy + (p[2] - a[2]) * vz) / (vy * vy + vz * vz), 0, 1),
      d = Math.hypot(p[1] - a[1] - vy * t, p[2] - a[2] - vz * t);
    if (d < bd) (bd = d), (best = k);
  }
  return N[best];
}
const RECIP = 1.0; // hock bend per unit of stifle bend
function reciprocal(J) {
  const rot = (y, z, a) => [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)],
    A = [J[3][1] - J[0][1], J[3][2] - J[0][2]],
    Bv = [J[1][1] - J[3][1], J[1][2] - J[3][2]],
    V = [J[2][1] - J[1][1], J[2][2] - J[1][2]],
    c = [],
    d = [],
    phi = [];
  for (let k = 0; k <= 120; k++) {
    const f = -0.3 + (2.3 * k) / 120,
      [cy, cz] = rot(V[0], V[1], -f * RECIP),
      [by, bz] = rot(Bv[0] + cy, Bv[1] + cz, f),
      ey = A[0] + by,
      ez = A[1] + bz,
      D = Math.hypot(ey, ez);
    c.push(f);
    d.push(D);
    phi.push(Math.atan2(ez, ey));
  }
  // keep only the part where more flex always means a shorter leg (from fully straight on), so each length has one flex
  let i0 = d.indexOf(Math.max(...d)),
    i1 = i0;
  while (i1 + 1 < d.length && d[i1 + 1] < d[i1]) i1++;
  c.splice(i1 + 1);
  d.splice(i1 + 1);
  phi.splice(i1 + 1);
  c.splice(0, i0);
  d.splice(0, i0);
  phi.splice(0, i0);
  return { c, d, phi };
}
// coat detail, in the horse's own (base) coordinates so it moves with the skin: fine hair laid along the coat's
// natural flow, a soft bump from it, lighter belly/darker topline, mottled skin on the muzzle, growth rings on hooves
const COAT_GLSL = `varying float vKind;varying vec3 vBase;
float hh3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(hh3(i),hh3(i+vec3(1,0,0)),f.x),mix(hh3(i+vec3(0,1,0)),hh3(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh3(i+vec3(0,0,1)),hh3(i+vec3(1,0,1)),f.x),mix(hh3(i+vec3(0,1,1)),hh3(i+vec3(1,1,1)),f.x),f.y),f.z);}
struct Coat{vec3 tint;float rough;float h;float bump;};
Coat coat(vec3 p,float kind,float dist){Coat c;float near=1.-smoothstep(2.5,10.,dist);
  if(kind>2.5){float r=sin(p.y*700.+vn3(p*40.)*4.)*.5+.5,st=vn3(vec3(atan(p.x,p.z-sign(p.z)*.6)*30.,p.y*4.,0.));c.tint=vec3(.9+.12*r)*(.92+.16*st);c.rough=.32;c.h=r*.5;c.bump=.3*near;return c;}
  vec3 f=p.y<.95?vec3(0.,-1.,-.12):p.z>.95?normalize(vec3(0.,-.75,.65)):(p.z>.5&&p.y>1.28)?normalize(vec3(0.,-.9,.25)):normalize(vec3(sign(p.x)*.12,-.38,-1.));
  vec3 q=(p-f*dot(p,f)*.96)*260.;float n=vn3(q)*.7+vn3(q*2.1+7.)*.3;
  float shade=mix(1.05,.95,smoothstep(1.0,1.52,p.y))*(1.+.04*(vn3(p*9.)-.5));
  c.tint=vec3(shade*(1.+(n-.5)*.06*(.4+.6*near)));c.rough=.48+(n-.5)*.08;c.h=n;c.bump=.12*near;
  // muzzle: hairless, mottled skin, blended in softly
  float sk=smoothstep(.3,.9,kind)*(1.-step(1.5,kind));if(sk>0.){float m=vn3(p*90.)*.6+vn3(p*230.)*.4;c.tint=mix(c.tint,vec3(.88+.2*m),sk);c.rough=mix(c.rough,.34,sk);c.bump*=1.-.5*sk;}
  return c;}
vec3 coatBump(vec3 N,vec3 pos,float h,float s){vec3 dx=dFdx(pos),dy=dFdy(pos);float hx=dFdx(h),hy=dFdy(h);
  vec3 r1=cross(dy,N),r2=cross(N,dx);float det=dot(dx,r1);if(abs(det)<1e-10)return N;vec3 g=sign(det)*(hx*r1+hy*r2);return normalize(abs(det)*N-g*s*.004/max(abs(det),1e-6)*abs(det));}
`;
// hair strands: light and dark fibres running the length, frayed tips with alpha
const HAIRTEX = (() => {
  const cv = document.createElement('canvas');
  cv.width = 64;
  cv.height = 256;
  const g = cv.getContext('2d'),
    im = g.createImageData(64, 256);
  const col = [...Array(64)].map(() => 0.72 + Math.random() * 0.5),
    tip = [...Array(64)].map(() => 0.7 + Math.random() * 0.3);
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 64; x++) {
      const v = y / 255,
        o = (y * 64 + x) * 4,
        b = col[x] * (0.92 + 0.08 * Math.sin(y * 0.21 + x * 1.7));
      im.data[o] = im.data[o + 1] = im.data[o + 2] = Math.min(255, b * 200);
      im.data[o + 3] = v < tip[x] ? 255 : 0;
    }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
})();
function buildHorse(ghost) {
  const B = breed(),
    S = SH.S;
  const mat = ghost
    ? new THREE.MeshStandardMaterial({
        color: '#bfe6ff',
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
        roughness: 0.5,
        emissive: '#3b8fd1',
        emissiveIntensity: 0.25,
      })
    : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0 });
  // sweat: where the coat darkens and turns glossy as the horse tires (aSweat marks neck, chest, girth, between the hind legs)
  const sweatU = { value: 0 },
    breathU = { value: 0 };
  if (!ghost) {
    mat.onBeforeCompile = sh => {
      sh.uniforms.uSweat = sweatU;
      sh.uniforms.uBreath = breathU;
      sh.vertexShader =
        'attribute float aSweat;attribute float aFlank;attribute float aKind;attribute vec3 aBase;uniform float uBreath;varying float vSweat;varying float vKind;varying vec3 vBase;\n' +
        sh.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvSweat=aSweat;vKind=aKind;vBase=aBase;transformed+=objectNormal*aFlank*uBreath;',
        );
      sh.fragmentShader = COAT_GLSL + sh.fragmentShader;
      sh.fragmentShader =
        'uniform float uSweat;varying float vSweat;\n' +
        sh.fragmentShader
          .replace(
            '#include <color_fragment>',
            '#include <color_fragment>\nfloat wet=smoothstep(.2,.7,vSweat*uSweat*1.2);diffuseColor.rgb*=1.-.3*wet;\nCoat cz=coat(vBase,vKind,vViewPosition.z);diffuseColor.rgb*=cz.tint;',
          )
          .replace(
            '#include <roughnessmap_fragment>',
            '#include <roughnessmap_fragment>\nroughnessFactor=mix(cz.rough,.3,wet*.85);   // damp coat: a satin sheen, not wet glass',
          )
          .replace(
            '#include <normal_fragment_maps>',
            '#include <normal_fragment_maps>\nnormal=coatBump(normal,-vViewPosition,cz.h,cz.bump*(1.-wet*.7));',
          );
    };
    mat.customProgramCacheKey = () => 'horse-sweat';
  }
  const hairM = ghost
    ? mat
    : new THREE.MeshStandardMaterial({
        color: '#141110',
        roughness: 0.86,
        side: THREE.DoubleSide,
        map: HAIRTEX,
        alphaTest: 0.5,
        // (the strands' cut-out edges anti-aliased: hard on/off at each pixel, moving hair shimmered)
        alphaToCoverage: true,
      }); // hair: a soft sheen, not gloss
  // the mane's locks bend rather than swing: rooted on the crest, each curves up more and more towards its tip (the
  // bend for each lock is set just before it's drawn, from maneLife)
  const maneM = ghost ? mat : hairM.clone();
  if (!ghost) {
    maneM.color = hairM.color; // (one colour, set with the rest of the hair)
    // (the locks lie almost on the skin: where two surfaces nearly touch, the depth test can't tell which is in front,
    // and looking along the neck at a low angle, as between the ears, the skin flickered through the hair; the hair
    // wins such near-ties)
    maneM.polygonOffset = true;
    maneM.polygonOffsetFactor = -2;
    maneM.polygonOffsetUnits = -4;
    // each lock has its own copy of this material (all sharing one compiled shader), its bend uniform bound straight to
    // the lock's own bend: with one shared material the renderer only sends a standard material's values when the
    // material changes between draws, so most locks were drawn with another lock's bend, and as the draw order shifted
    // frame to frame the mane flickered, worst up close between the ears
    maneM.userData.compile = bend => sh => {
      sh.uniforms.uBend = { value: bend };
      // (the lighting bends with the lock too: lit as if still straight, a lock curving up to the sky or back down to
      // the neck kept the wrong brightness, and as the mane moved, locks flashed light and dark)
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform vec2 uBend;')
        .replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>
          {
            float nw = pow(clamp(-position.y, 0.0, 1.0), 1.5);
            float na = uBend.x * nw, nf = uBend.y * nw;
            objectNormal.yz = vec2(objectNormal.y * cos(na) - objectNormal.z * sin(na), objectNormal.y * sin(na) + objectNormal.z * cos(na));
            objectNormal.xy = vec2(objectNormal.x * cos(nf) - objectNormal.y * sin(nf), objectNormal.x * sin(nf) + objectNormal.y * cos(nf));
          }`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float bw = pow(clamp(-position.y, 0.0, 1.0), 1.5);
          float ba = uBend.x * bw, fa = uBend.y * bw;
          transformed.yz = vec2(transformed.y * cos(ba) - transformed.z * sin(ba), transformed.y * sin(ba) + transformed.z * cos(ba));
          transformed.xy = vec2(transformed.x * cos(fa) - transformed.y * sin(fa), transformed.x * sin(fa) + transformed.y * cos(fa));`,
        );
    };
  }
  const dark = ghost ? mat : new THREE.MeshStandardMaterial({ color: '#0a0807', roughness: 0.12, metalness: 0.1 });
  const R = makeBones(),
    mesh = new THREE.SkinnedMesh(HGEO, mat);
  mesh.add(R.body);
  mesh.castShadow = !ghost;
  mesh.receiveShadow = !ghost;
  mesh.frustumCulled = false;
  const at = (bone, obj, w) => {
    const b = bone.userData.w;
    obj.position.set(w[0] - b[0], w[1] - b[1], w[2] - b[2]);
    obj.castShadow = !ghost;
    bone.add(obj);
    return obj;
  };
  const eyes = [];
  for (const e of EYES) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.026 * SH.headL * S * (SH.dish ? 1.15 : 1), 16, 12), dark);
    m.scale.set(0.75, 1, 1.1);
    at(R.head, m, e);
    m.userData.sy = m.scale.y;
    eyes.push(m);
  }
  const maneS = [];
  MANE.forEach((m, i) => {
    let lm = maneM;
    const bend = new THREE.Vector2();
    if (!ghost) {
      lm = maneM.clone();
      lm.color = hairM.color; // (still one colour with the rest of the hair)
      lm.onBeforeCompile = maneM.userData.compile(bend);
      lm.customProgramCacheKey = () => 'mane-bend';
    }
    const s = new THREE.Mesh(B.wavy ? waveBladeGeo : bladeGeo, lm);
    if (!ghost) s.userData.bend = bend;
    s.scale.set(m.w * 0.075 * S, m.len, 1);
    s.quaternion.copy(m.q);
    s.rotateX((hash3((m.p[2] * 999) | 0, 1, 1) - 0.5) * 0.12);
    at(m.head ? R.head : neckBoneAt(R, m.p), s, m.p);
    // (the locks bend in their shader, which the shadow pass doesn't see: shadows cast from the unbent locks fell
    // across the mane and neck as dark streaks, so the mane casts none)
    s.castShadow = false;
    if (!ghost) {
      s.userData.q0 = s.quaternion.clone();
      s.userData.wf = Math.sign(new V3(1, 0, 0).applyQuaternion(s.quaternion).z) || 1;
      // how well the lock's bend lines up with the crest: up by the poll, where the neck curves, a lock's sideways
      // bend points out across the neck instead of back along it, so those stream back less
      s.userData.al = Math.abs(new V3(1, 0, 0).applyQuaternion(s.quaternion).z);
      s.userData.c = Math.min(MANE_CL - 1, Math.floor((i / MANE.length) * MANE_CL));
      s.userData.r = hash3(i, 8, 8);
      maneS.push(s);
    }
  });
  // the forelock: a fringe of fine locks lying down the forehead between the eyes
  {
    const fx = new V3(1, 0, 0),
      fy = new V3(0, 0.86, -0.51), // lying along the forehead (which slopes ~31° from vertical)
      fz = new V3().crossVectors(fx, fy),
      fq = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fx, fy, fz)),
      NF = 16;
    for (let i = 0; i < NF; i++) {
      const u = i / (NF - 1) - 0.5,
        s = new THREE.Mesh(B.wavy ? waveBladeGeo : bladeGeo, hairM),
        len = (0.13 + 0.07 * hash3(i, 4, 9) - 0.04 * Math.abs(u)) * S * (B.maneK > 1.5 ? 1.5 : 1);
      s.scale.set(0.032 * S, len, 0.28); // a forelock lies flat on the face: little of the blade's bow
      s.quaternion.copy(fq);
      s.rotateZ(u * 0.5 + (hash3(i, 2, 5) - 0.5) * 0.12);
      s.rotateX(-0.12 - 0.1 * hash3(i, 7, 3));
      at(R.head, s, [FORELOCK[0] + u * 0.07 * S, FORELOCK[1] + 0.005, FORELOCK[2] + 0.008 * S]);
    }
  }
  // tail: chain of groups hanging from the dock, each carrying a fan of strands
  const tail = [R.tail];
  let par = new THREE.Group();
  at(R.tail, par, TAILROOT);
  tail.push(par);
  const TR0 = [0.034, 0.039, 0.047, 0.062, 0.078, 0.086, 0.082, 0.068, 0.045],
    TR = [...Array(NTS + 1)].map((_, k) => {
      const t = (k / NTS) * 8,
        a = Math.min(7, Math.floor(t));
      return lerp(TR0[a], TR0[a + 1], t - a) * S * (B.feather ? 1.15 : 1) * (B.tailBush || 1);
    }),
    seg = ((0.12 * 8) / NTS) * S * (B.tailK || 1);
  for (let k = 0; k < NTS; k++) {
    if (k) {
      const g = new THREE.Group();
      g.position.y = -seg;
      par.add(g);
      par = g;
      tail.push(g);
    }
    const cg = new THREE.CylinderGeometry(TR[k], TR[k + 1], seg + 0.005, 14, 1, true).translate(0, -seg / 2, 0),
      uv = cg.attributes.uv;
    for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * 2, 0.75 + 0.2 * uv.getY(j));
    const sl = new THREE.Mesh(cg, hairM);
    sl.scale.z = 0.65;
    sl.userData.cyl = 1;
    sl.castShadow = !ghost;
    par.add(sl);
    const NSt = Math.round(7 * (B.tailBush || 1) ** 2);
    if (k >= DOCK - 1)
      for (let j = 0; j < (k < DOCK ? Math.ceil(NSt / 2) : NSt); j++) {
        const a = (j / NSt) * TAU + k * 1.3,
          rr = TR[k] * (0.55 + 0.4 * hash3(j, k, 3)),
          s = new THREE.Mesh(B.wavy ? waveHairGeo : hairGeo, hairM);
        s.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr * 0.65);
        // (wavy strands: each starts at its own point in the wave, so the tail doesn't ripple in step)
        if (B.wavy) s.rotation.y = hash3(j, k, 9) * TAU;
        s.scale.set(
          0.45,
          (k === NTS - 1 ? 0.2 + 0.1 * hash3(j, k, 1) : 0.24 + 0.04 * hash3(j, k, 2)) * S * (B.tailK || 1),
          0.45,
        );
        s.rotation.set(Math.sin(a) * 0.05, 0, Math.cos(a) * 0.06);
        s.userData.bx = s.position.x;
        s.userData.bz = s.rotation.z;
        s.castShadow = false;
        par.add(s);
      }
  }
  // Friesian feathering: long hair falling over the hooves
  const featherM = [];
  if (B.feather)
    R.legs.forEach((L, li) => {
      const fm = ghost ? mat : hairM.clone();
      featherM.push(fm);
      for (let j = 0; j < 22; j++) {
        const a = (j / 22) * TAU,
          s = new THREE.Mesh(bladeGeo, fm),
          r = 0.05 * S * SH.legT;
        s.position.set(Math.sin(a) * r, 0.05 * S, Math.cos(a) * r + (li < 2 ? 0.005 : 0));
        s.rotation.set(Math.cos(a) * 0.14, a, -Math.sin(a) * 0.14, 'YXZ');
        s.scale.set(0.07 * S, (0.12 + 0.035 * hash3(j, li, 7)) * S, 0.6);
        s.castShadow = !ghost;
        L.fet.add(s);
      }
    });
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(R.bones));
  // each mane lock rides the skin it grows from: it takes the skin weights of the nearest point of the body (blended
  // across the neck's bones and the head, as the skin is), so as the neck bends and the head flexes the lock stays
  // rooted on it instead of standing off a patch of skin that has moved (see maneLife)
  if (!ghost && maneS.length) {
    const P = HGEO.attributes.position,
      SI = HGEO.attributes.skinIndex,
      SW = HGEO.attributes.skinWeight,
      n = P.count;
    maneS.forEach((s, k) => {
      const p = MANE[k].p;
      let bi = 0,
        bd = 1e9;
      for (let i = 0; i < n; i++) {
        const dx = P.getX(i) - p[0],
          dy = P.getY(i) - p[1],
          dz = P.getZ(i) - p[2],
          d = dx * dx + dy * dy + dz * dz;
        if (d < bd) (bd = d), (bi = i);
      }
      // (only the body, neck and head: skin at the withers also moves a little with the shoulder blades, and a lock
      // that followed them would swing with every stride)
      const sw = [];
      let tw = 0;
      for (let j = 0; j < 4; j++) {
        const w = SW.getComponent(bi, j),
          b = SI.getComponent(bi, j);
        if (w > 0.01 && [0, 1, 2, 25, 26].includes(b)) sw.push([b, w]), (tw += w);
      }
      sw.forEach(e => (e[1] /= tw || 1));
      s.userData.sw = sw.length ? sw : null;
      s.userData.pr = s.getWorldPosition(new V3()); // root, at rest, in the body's own space
    });
  }
  const root = new THREE.Group();
  root.add(mesh);
  return {
    root,
    mesh,
    body: R.body,
    loin: R.loin,
    by: R.body.position.y,
    neck: R.neck,
    necks: R.necks,
    head: R.head,
    ears: R.ears,
    legs: R.legs,
    tail,
    hairM,
    featherM,
    maneS,
    phase: 0,
    ghost,
    B,
    S,
    sweatU,
    breathU,
    eyes,
  };
}
