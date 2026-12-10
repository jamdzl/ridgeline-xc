// Ridgeline Cross-Country — Terrain, trees, grass, flowers, fences, course loading.
// Scripts load in order (1-…8) and share one scope; see README.
/* ---------- terrain ---------- */
const U_TIME = { value: 0 };
// tiling detail textures, drawn once on canvases; they carry luminance detail, vertex colours carry the hue
function detailTex(draw) {
  const S = 512,
    cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  draw(g, S);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
const rndT = mulberry(42);
const wrapDraw = (g, S, x, y, f) => {
  for (const dx of [-S, 0, S])
    for (const dy of [-S, 0, S])
      if (x + dx > -40 && x + dx < S + 40 && y + dy > -40 && y + dy < S + 40) f(x + dx, y + dy);
};
const TEX_GRASS = detailTex((g, S) => {
  g.fillStyle = 'rgb(122,128,112)';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 260; i++) {
    const x = rndT() * S,
      y = rndT() * S,
      r = 20 + rndT() * 60,
      v = 100 + rndT() * 50;
    wrapDraw(g, S, x, y, (X, Y) => {
      const gr = g.createRadialGradient(X, Y, 0, X, Y, r);
      gr.addColorStop(0, `rgba(${v},${v + 8},${v - 12},.35)`);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(X - r, Y - r, r * 2, r * 2);
    });
  }
  g.lineCap = 'round';
  for (let i = 0; i < 16000; i++) {
    const x = rndT() * S,
      y = rndT() * S,
      l = 4 + rndT() * 11,
      a = -Math.PI / 2 + (rndT() - 0.5) * 1.3,
      v = rndT(),
      L = (60 + v * 150) | 0;
    g.strokeStyle = `rgb(${(L - 8 + rndT() * 24) | 0},${L + 6},${L - 24})`;
    g.lineWidth = 0.8 + rndT() * 1.4;
    wrapDraw(g, S, x, y, (X, Y) => {
      g.beginPath();
      g.moveTo(X, Y);
      g.lineTo(X + Math.cos(a) * l, Y + Math.sin(a) * l);
      g.stroke();
    });
  }
});
const TEX_DIRT = detailTex((g, S) => {
  g.fillStyle = 'rgb(128,124,118)';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 500; i++) {
    const x = rndT() * S,
      y = rndT() * S,
      r = 10 + rndT() * 45,
      v = 90 + rndT() * 80;
    wrapDraw(g, S, x, y, (X, Y) => {
      const gr = g.createRadialGradient(X, Y, 0, X, Y, r);
      gr.addColorStop(0, `rgba(${v},${v - 4},${v - 10},.4)`);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(X - r, Y - r, r * 2, r * 2);
    });
  }
  // churned hoof scuffs
  for (let i = 0; i < 420; i++) {
    const x = rndT() * S,
      y = rndT() * S,
      a = rndT() * TAU,
      r = 6 + rndT() * 7;
    wrapDraw(g, S, x, y, (X, Y) => {
      g.save();
      g.translate(X, Y);
      g.rotate(a);
      g.strokeStyle = 'rgba(55,48,40,.55)';
      g.lineWidth = 2.2;
      g.beginPath();
      g.arc(0, 0, r, 0.4, Math.PI * 2 - 0.4);
      g.stroke();
      g.strokeStyle = 'rgba(200,190,175,.35)';
      g.lineWidth = 1.2;
      g.beginPath();
      g.arc(0, -1.5, r, 0.6, Math.PI * 2 - 0.6);
      g.stroke();
      g.restore();
    });
  }
  // grit and pebbles
  for (let i = 0; i < 9000; i++) {
    const x = rndT() * S,
      y = rndT() * S,
      r = 0.5 + rndT() * 1.6,
      v = (50 + rndT() * 190) | 0;
    g.fillStyle = `rgb(${v},${v - 6},${v - 14})`;
    g.fillRect(x, y, r, r);
  }
  for (let i = 0; i < 260; i++) {
    const x = rndT() * S,
      y = rndT() * S,
      r = 1.5 + rndT() * 3.5,
      v = (120 + rndT() * 110) | 0;
    wrapDraw(g, S, x, y, (X, Y) => {
      g.fillStyle = 'rgba(30,25,20,.45)';
      g.beginPath();
      g.ellipse(X + 1, Y + 1.2, r, r * 0.75, 0, 0, TAU);
      g.fill();
      g.fillStyle = `rgb(${v},${v - 5},${v - 12})`;
      g.beginPath();
      g.ellipse(X, Y, r, r * 0.75, 0, 0, TAU);
      g.fill();
    });
  }
});
// the track drawn into a texture over the terrain (about 0.4 m a pixel): red, how much of the dirt (full to 2.6 m from
// the line, gone by 4.6 m); green, the mown verge (to 10 m). Built up as round-capped strokes from widest to
// narrowest, each pixel keeping its highest value, then filtered smoothly by the GPU.
function trackTex(S) {
  const N = 2048,
    cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const x = cv.getContext('2d'),
    k = N / S,
    path = () => {
      x.beginPath();
      SAMP.forEach(([px, pz], i) => (i ? x.lineTo : x.moveTo).call(x, (px + S / 2) * k, (pz + S / 2) * k));
      x.closePath();
    };
  x.fillStyle = '#000';
  x.fillRect(0, 0, N, N);
  x.globalCompositeOperation = 'lighten';
  x.lineCap = x.lineJoin = 'round';
  for (const [a, b, ch] of [
    [5, 10, 'g'],
    [2.6, 4.6, 'r'],
  ])
    for (let j = 16; j >= 0; j--) {
      const d = a + ((b - a) * j) / 16,
        v = Math.round(255 * (1 - sstep(a, b, d)));
      x.strokeStyle = ch === 'r' ? `rgb(${v},0,0)` : `rgb(0,${v},0)`;
      x.lineWidth = 2 * d * k;
      path();
      x.stroke();
    }
  const t = new THREE.CanvasTexture(cv);
  t.flipY = false;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  return t;
}
function buildTerrain() {
  {
    const S = 820,
      N = 260,
      g = new THREE.PlaneGeometry(S, S, N, N);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position,
      col = new Float32Array(pos.count * 3),
      dirt = new Float32Array(pos.count),
      c = new THREE.Color();
    const G1 = new THREE.Color('#6f9a45'),
      G2 = new THREE.Color('#a3a955'),
      G3 = new THREE.Color('#4c7a35'),
      DIRT = new THREE.Color('#8c6a45'),
      DIRT2 = new THREE.Color('#6f5236'),
      MOW = new THREE.Color('#82ad52'),
      ROCK = new THREE.Color('#7f8279'),
      MUD = new THREE.Color('#5a4630');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        z = pos.getZ(i),
        h = H(x, z);
      pos.setY(i, h);
      const n = fbm(x * 0.018, 0, z * 0.018),
        n2 = noise3(x * 0.15, 1, z * 0.15);
      c.copy(G3)
        .lerp(G1, sstep(0.3, 0.55, n))
        .lerp(G2, sstep(0.55, 0.8, n) * 0.8);
      c.multiplyScalar(0.9 + 0.18 * n2);
      // (the track itself, mown verge and dirt, is painted per pixel from TRACK_TEX in the shader: painted per vertex,
      // 3 m apart, its edges came out in steps)
      let dk = 0;
      const pd = Math.hypot(x - pondC.x, z - pondC.z);
      if (pd < POND_R * 1.5) {
        const k = 1 - sstep(POND_R * 0.9, POND_R * 1.5, pd);
        c.lerp(MUD, k);
        dk = Math.max(dk, k);
      }
      if (h > 16) {
        const k = sstep(16, 40, h) * 0.7 * (n + 0.3);
        c.lerp(ROCK, k);
        dk = Math.max(dk, Math.min(1, k * 1.4));
      }
      col.set([c.r, c.g, c.b], i * 3);
      dirt[i] = dk;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aDirt', new THREE.BufferAttribute(dirt, 1));
    g.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
    mat.name = 'terrain';
    const TT = trackTex(S);
    mat.onBeforeCompile = sh => {
      sh.uniforms.tG = { value: TEX_GRASS };
      sh.uniforms.tD = { value: TEX_DIRT };
      sh.uniforms.tTr = { value: TT };
      sh.uniforms.cMow = { value: MOW };
      sh.uniforms.cD1 = { value: DIRT };
      sh.uniforms.cD2 = { value: DIRT2 };
      sh.vertexShader =
        'attribute float aDirt;varying float vDirt;varying vec2 vWXZ;\n' +
        sh.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvDirt=aDirt;vWXZ=(modelMatrix*vec4(position,1.)).xz;',
        );
      sh.fragmentShader =
        'uniform sampler2D tG,tD,tTr;uniform vec3 cMow,cD1,cD2;varying float vDirt;varying vec2 vWXZ;float tDk;\n' +
        sh.fragmentShader
          .replace(
            '#include <map_fragment>',
            `vec3 g1=texture2D(tG,vWXZ*.42).rgb,g2=texture2D(tG,vWXZ*.067+.31).rgb,d1=texture2D(tD,vWXZ*.55).rgb,d2=texture2D(tD,vWXZ*.11+.17).rgb;
     vec4 tr=texture2D(tTr,vWXZ/${S.toFixed(1)}+.5);float tn=dot(d2,vec3(.33))*2.-.6;
     tDk=clamp(tr.r+(tn-.2)*.35*tr.r*(1.-tr.r)*4.,0.,1.);float dkk=max(vDirt,tDk);
     vec3 gd=mix(g1,g2,.45)*2.05,dd=mix(d1,d2,.35)*2.0;diffuseColor.rgb*=mix(gd,dd,smoothstep(.15,.75,dkk));`,
          )
          .replace(
            '#include <color_fragment>',
            `{vec3 vc=vColor;vc=mix(vc,cMow,tr.g*.55);vc=mix(vc,mix(cD2,cD1,smoothstep(.35,.65,tn)),tDk*.92);diffuseColor.rgb*=vc;}`,
          );
    };
    snowify(mat, 1, '(1.-.55*smoothstep(.2,.8,max(vDirt,tDk)))');
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    m.renderOrder = -3; // (first: ditches open holes in it, see ditchPit)
    world.add(m);
  }
  // water: deeper and darker towards the middle, clear and shallow at the edges where the bed shows through, a line
  // of foam where it meets the bank; its surface moves in small wind ripples (more in rain, with drops ringing it) and
  // reflects the sky at a low angle; frozen over in snow
  {
    const R = POND_R * 1.25,
      g = new THREE.RingGeometry(0.01, R, 96, 28).rotateX(-Math.PI / 2),
      P = g.attributes.position,
      dep = new Float32Array(P.count);
    for (let i = 0; i < P.count; i++) dep[i] = WATER_Y - H(pondC.x + P.getX(i), pondC.z + P.getZ(i));
    g.setAttribute('aDepth', new THREE.BufferAttribute(dep, 1));
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.08, metalness: 0, transparent: true });
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, WATER_U, { uT: U_TIME });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aDepth;varying float vDep;varying vec2 vW;')
        .replace(
          '#include <worldpos_vertex>',
          '#include <worldpos_vertex>\nvDep=aDepth;vW=(modelMatrix*vec4(transformed,1.)).xz;',
        );
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform float uT,uRain,uIce;uniform vec3 uSky;varying float vDep;varying vec2 vW;
float wh(vec2 p,float t){return sin(p.x*1.7+t*1.3)*.5+sin(p.y*2.3-t*1.1+p.x*.6)*.35+sin((p.x+p.y)*4.1+t*2.7)*.18+sin((p.x-p.y)*7.3-t*3.4)*.09;}
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
// raindrops: in each small cell a ring spreading out and fading, at its own moment
vec2 drops(vec2 p,float t){vec2 c=floor(p*1.6),f=fract(p*1.6)-.5;float h=hash(c);vec2 o=vec2(hash(c+3.1),hash(c+7.7))-.5;
  float a=fract(t*.9+h),r=length(f-o*.6),ring=sin(clamp((r-a*.55)*40.,-3.14,3.14))*(1.-a)*step(r,a*.55+.08);
  return normalize(f-o*.6+1e-4)*ring;}`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
{float d=max(vDep,0.);vec3 shallow=vec3(.26,.44,.4),deep=vec3(.06,.2,.26);
 diffuseColor.rgb=mix(shallow,deep,smoothstep(.02,.5,d));
 diffuseColor.a=mix(.4,.93,smoothstep(.0,.3,d));
 float br=smoothstep(.35,.8,hash(floor(vW*2.3))*.6+.4*sin(vW.x*1.3-vW.y*1.7+uT*.8));
 float foam=(1.-smoothstep(.0,.05,d))*br*(.6+.4*sin(vW.x*5.+vW.y*3.+uT*1.7));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.9,.88),foam*.45);diffuseColor.a=max(diffuseColor.a,foam*.5);
 if(uIce>.5){diffuseColor.rgb=mix(vec3(.78,.86,.9),vec3(.62,.74,.8),smoothstep(.1,.9,d));diffuseColor.a=.95;}
 if(vDep<-.02)discard;}`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
if(uIce<.5){float e=.05,t=uT*(1.+uRain*.6),k=.028+uRain*.04;vec2 p=vW;
 vec2 g=vec2(wh(p+vec2(e,0.),t)-wh(p-vec2(e,0.),t),wh(p+vec2(0.,e),t)-wh(p-vec2(0.,e),t))/(2.*e)*k;
 if(uRain>0.)g+=drops(p,uT)*.35*uRain;
 normal=normalize(normal-(viewMatrix*vec4(g.x,0.,g.y,0.)).xyz);}`,
        )
        .replace(
          '#include <opaque_fragment>',
          `{float fr=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),5.);
 outgoingLight=mix(outgoingLight,uSky*.8,fr*(uIce>.5?.15:.38));}
#include <opaque_fragment>`,
        );
    };
    mat.customProgramCacheKey = () => 'water';
    const w = new THREE.Mesh(g, mat);
    w.position.set(pondC.x, WATER_Y, pondC.z);
    w.receiveShadow = true;
    w.renderOrder = 1;
    world.add(w);
  }
  /* ---------- trees, grass ---------- */
  {
    TREES.length = 0;
    tgrid.clear();
    const rnd = mulberry(7 + (COURSE.seed || 0));
    const pines = [],
      oaks = [];
    for (let i = 0; i < 2600 && pines.length + oaks.length < 900; i++) {
      const a = rnd() * TAU,
        r = Math.sqrt(rnd()) * 390,
        x = Math.cos(a) * r,
        z = Math.sin(a) * r;
      const d = trackDist(x, z);
      if (d < 11 || Math.hypot(x - pondC.x, z - pondC.z) < POND_R * 1.8) continue;
      if (r < 240 && d > 40 && rnd() < 0.55) continue;
      const s = 0.8 + rnd() * 0.7,
        t = { x, z, y: H(x, z), s, r: 0.55 * s, rot: rnd() * TAU };
      (rnd() < 0.62 ? pines : oaks).push(t);
      TREES.push(t);
    }
    // each tree's leaf tint (drawn from the course's random sequence exactly as before, so everything placed after the
    // trees, grass, flowers and rocks, lands where it always did)
    const tint = list =>
      list.map(() => new THREE.Color().setHSL(0.27 + rnd() * 0.06, 0.35 + rnd() * 0.15, 0.2 + rnd() * 0.08));
    tint(pines);
    const pineTint = tint(pines);
    tint(pines);
    tint(oaks);
    const oakTint = tint(oaks);
    const bark = new THREE.MeshStandardMaterial({ color: '#5b4331', roughness: 1, flatShading: true });
    // leaves sway a little in the breeze, more towards the top of the crown; and the near and far versions of a tree
    // dissolve into each other across a 25 m band, pixel by pixel in a fine pattern (each pixel drawn by exactly one
    // of them), so a tree never visibly swaps shape as you ride
    const sway = (mat, lod) => {
      mat.onBeforeCompile = sh => {
        sh.uniforms.uT = U_TIME;
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uT;varying float vLod;')
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
          {vec4 tw=instanceMatrix*vec4(0.,0.,0.,1.);float sw=max(0.,position.y-2.6);
          transformed.x+=sin(uT*.8+tw.x*.07+tw.z*.05)*sw*.02;transformed.z+=cos(uT*.65+tw.z*.06+tw.x*.03)*sw*.014;}`,
          )
          .replace(
            '#include <project_vertex>',
            `{vec4 t0=modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
          vLod=smoothstep(${(TREE_NEAR - 25).toFixed(1)},${TREE_NEAR.toFixed(1)},distance(cameraPosition.xz,t0.xz));}
          #include <project_vertex>`,
          );
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying float vLod;')
          .replace(
            '#include <clipping_planes_fragment>',
            `#include <clipping_planes_fragment>
          {float dn=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));if(${lod > 0 ? 'dn<vLod' : 'dn>=vLod'})discard;}`,
          );
      };
      mat.customProgramCacheKey = () => 'tree-sway' + lod;
      return mat;
    };
    const leafM = (lod, sn) =>
      snowify(
        sway(
          new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, flatShading: true, vertexColors: true }),
          lod,
        ),
        sn,
      );
    const pineM = leafM(1, 0.8),
      oakM = leafM(1, 0.7),
      pineFarM = leafM(-1, 0.8),
      oakFarM = leafM(-1, 0.7);
    // up close each tree is drawn in full: an oak's crown a cluster of rounded masses over a tapering trunk that forks
    // into it, a pine's in five tiers drooping to the ground; further off, the same crowns with fewer facets (an
    // oak's masses a fifth as many, a pine's tiers six-sided), so the outline never changes (see treeTick)
    const oakCrownG = det =>
        treeGeo(
          [
            [0, 4.7, 0, 2.0],
            [1.55, 4.25, 0.35, 1.45],
            [-1.3, 4.4, 0.9, 1.5],
            [-0.6, 4.3, -1.5, 1.4],
            [0.9, 4.6, -1.2, 1.35],
            [0.2, 5.95, 0.15, 1.5],
            [-1.0, 5.4, -0.2, 1.1],
          ].map(([x, y, z, r], i) => {
            const g = new THREE.IcosahedronGeometry(r, det);
            g.scale(1, 0.86, 1).translate(x, y, z);
            return [g, y2 => 0.66 + 0.4 * sstep(3, 6.8, y2) + (i % 3) * 0.03];
          }),
        ),
      oakWood = treeGeo([
        [new THREE.CylinderGeometry(0.2, 0.42, 3.6, 7).translate(0, 1.8, 0), null],
        ...[
          [0.9, 0.6],
          [2.9, 0.65],
          [4.9, 0.6],
        ].map(([a, tilt]) => [
          new THREE.CylinderGeometry(0.06, 0.13, 1.9, 5)
            .translate(0, 0.95, 0)
            .rotateZ(-tilt)
            .rotateY(a)
            .translate(0, 2.9, 0),
          null,
        ]),
      ]),
      pineCrownG = seg =>
        treeGeo(
          [
            [2.5, 2.6, 2.0],
            [2.1, 2.4, 3.4],
            [1.7, 2.2, 4.75],
            [1.25, 2.0, 6.05],
            [0.8, 1.9, 7.3],
          ].map(([r, h, y0]) => {
            const g = new THREE.ConeGeometry(r, h, seg, 1).translate(0, y0 + h / 2, 0);
            // (each tier darker underneath, where its own branches shade it)
            return [g, y2 => 0.62 + 0.42 * sstep(y0, y0 + h * 0.7, y2)];
          }),
        ),
      pineWood = new THREE.CylinderGeometry(0.14, 0.3, 3.2, 6).translate(0, 1.6, 0);
    const mats = (list, sc) =>
      list.map(t => {
        const o = new THREE.Object3D();
        o.position.set(t.x, t.y, t.z);
        sc(o, t);
        o.updateMatrix();
        return o.matrix.clone();
      });
    TREE_LOD.length = 0;
    DETAIL.length = 0;
    TREE_LOD.push(
      treeLod(
        mats(pines, (o, t) => (o.scale.setScalar(t.s), (o.rotation.y = t.rot))),
        pineTint,
        [pineCrownG(9), pineM, pineWood, bark],
        [pineCrownG(6), pineFarM],
      ),
      treeLod(
        mats(oaks, (o, t) => (o.scale.set(t.s * 1.2, t.s, t.s * 1.1), (o.rotation.y = t.rot))),
        oakTint,
        [oakCrownG(1), oakM, oakWood, bark],
        [oakCrownG(0), oakFarM],
      ),
    );
    TREE_LOD.forEach(l => l.meshes.forEach(m => world.add(m)));
    TREE_LOD.last = null;
    for (const t of TREES) {
      const k = Math.floor(t.x / TB) + ',' + Math.floor(t.z / TB);
      if (!tgrid.has(k)) tgrid.set(k, []);
      tgrid.get(k).push(t);
    }
    // grass clumps: crossed blades that sway in the wind, denser along the course where the camera looks
    {
      const B = 5,
        P = [],
        C = [],
        N = [];
      for (let b = 0; b < B; b++) {
        const a = (b / B) * Math.PI + (b % 2) * 0.3,
          h = 0.22 + (0.2 * ((b * 37) % 7)) / 7,
          lean = 0.06 + 0.05 * (b % 3),
          w = 0.022,
          ca = Math.cos(a),
          sa = Math.sin(a),
          ox = ((b % 3) - 1) * 0.03,
          oz = (((b * 5) % 3) - 1) * 0.03;
        const bl = [
          [-w, 0, 0],
          [w, 0, 0],
          [lean * 0.6, h * 0.55, 0],
          [lean, h, 0],
        ];
        const T = v => [ox + v[0] * ca, v[1], oz + v[0] * sa + v[2]];
        const q = bl.map(T);
        P.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]);
        for (const v of [q[0], q[1], q[2], q[0], q[2], q[3]]) {
          const t = v[1] / h;
          C.push(0.35 + 0.65 * t, 0.4 + 0.6 * t, 0.3 + 0.6 * t);
          N.push(0, 1, 0);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
      mat.onBeforeCompile = sh => {
        sh.uniforms.uT = U_TIME;
        sh.fragmentShader = sh.fragmentShader.replace(
          '#include <normal_fragment_begin>',
          THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'),
        );
        sh.vertexShader =
          'uniform float uT;\n' +
          sh.vertexShader
            .replace(
              '#include <begin_vertex>',
              `#include <begin_vertex>
     vec4 wp0=instanceMatrix*vec4(0.,0.,0.,1.);float hh=position.y;
     transformed.x+=sin(uT*1.6+wp0.x*.13+wp0.z*.09)*hh*.28+sin(uT*3.7+wp0.z*.7)*hh*.06;transformed.z+=cos(uT*1.2+wp0.z*.11)*hh*.18;
     // thinning with distance: each clump has its own rank (aR) and stays while the density here is above it,
     // shrinking smoothly away as it crosses, so the grass thins out with no popping
     float gd=distance(cameraPosition.xz,(modelMatrix*wp0).xz);
     float gf=gd<GR_NEAR?1.:gd<GR_MID?mix(1.,GR_MIDK,(gd-GR_NEAR)/(GR_MID-GR_NEAR)):mix(GR_MIDK,0.,clamp((gd-GR_MID)/(GR_FAR-GR_MID),0.,1.));
     transformed*=smoothstep(aR,aR+.08,gf*uQ);`,
            )
            .replace('#include <common>', '#include <common>\nattribute float aR;\nuniform float uQ;');
        for (const [k, v] of Object.entries(GR_D).sort((p, q) => q[0].length - p[0].length))
          sh.vertexShader = sh.vertexShader.split(k).join(v.toFixed(2));
        sh.uniforms.uQ = GR_Q;
      };
      // laid out in 40 m tiles, each its own batch: tiles out of view are skipped, and far ones drawn only as far as
      // their grass reaches (see grassTick)
      const n = matchMedia('(pointer:coarse)').matches ? 24000 : 52000,
        tiles = new Map(),
        o = new THREE.Object3D(),
        c = new THREE.Color();
      let k = 0;
      for (let i = 0; i < n * 4 && k < n; i++) {
        let x, z;
        if (rnd() < 0.7) {
          const s = SAMP[(rnd() * SAMP.length) | 0],
            a = rnd() * TAU,
            r = 3.8 + Math.pow(rnd(), 1.8) * 32;
          x = s[0] + Math.cos(a) * r;
          z = s[1] + Math.sin(a) * r;
        } else {
          x = (rnd() - 0.5) * 560;
          z = (rnd() - 0.5) * 560;
        }
        const d = trackDist(x, z);
        if (d < 3.6 + rnd() * 1.2 || Math.hypot(x - pondC.x, z - pondC.z) < POND_R * 1.05) continue;
        const tall = d < 6.5 ? 1.2 : 0.85;
        o.position.set(x, H(x, z) - 0.02, z);
        o.rotation.set(0, rnd() * TAU, 0);
        const s = (0.7 + rnd() * 0.8) * tall;
        o.scale.set(s, s * (0.8 + rnd() * 0.5), s);
        o.updateMatrix();
        const nn = fbm(x * 0.018, 0, z * 0.018);
        c.setHSL(0.21 + nn * 0.06 + rnd() * 0.03, 0.5 + rnd() * 0.12, 0.29 + nn * 0.1 + rnd() * 0.07);
        const tk = Math.floor(x / GR_TILE) + ',' + Math.floor(z / GR_TILE);
        if (!tiles.has(tk))
          tiles.set(tk, {
            m: [],
            c: [],
            x: (Math.floor(x / GR_TILE) + 0.5) * GR_TILE,
            z: (Math.floor(z / GR_TILE) + 0.5) * GR_TILE,
          });
        const T = tiles.get(tk);
        T.m.push(o.matrix.clone());
        T.c.push(c.clone());
        k++;
      }
      const all = [];
      for (const T of tiles.values()) {
        const nt = T.m.length,
          gm = new THREE.InstancedMesh(geo.clone(), mat, nt),
          rk = new Float32Array(nt);
        T.m.forEach((m, i) => {
          gm.setMatrixAt(i, m);
          gm.setColorAt(i, T.c[i]);
          rk[i] = (i + 0.5) / nt; // (placed in random order, so the first so-many are an even thinning)
        });
        gm.geometry.setAttribute('aR', new THREE.InstancedBufferAttribute(rk, 1));
        gm.computeBoundingSphere();
        gm.receiveShadow = true;
        gm.userData = { full: nt, x: T.x, z: T.z };
        world.add(gm);
        all.push(gm);
      }
      GRASS = { tiles: all, full: k, visible: true };
    }
    // wildflowers in drifts (California poppies, lupine, white yarrow, buttercups)
    {
      const FC = ['#f08a24', '#f5a623', '#8f7fd6', '#f4f1ea', '#f2d14b'],
        n = 4200,
        geo = new THREE.IcosahedronGeometry(0.035, 0).translate(0, 0.24, 0),
        stem = new THREE.CylinderGeometry(0.004, 0.005, 0.24, 3).translate(0, 0.12, 0),
        fMat = new THREE.MeshLambertMaterial({ color: '#fff' }),
        sMat = new THREE.MeshLambertMaterial({ color: '#4f7a35' }),
        items = [],
        o = new THREE.Object3D();
      let k = 0;
      for (let cl = 0; cl < 140 && k < n; cl++) {
        const s = SAMP[(rnd() * SAMP.length) | 0],
          a = rnd() * TAU,
          r = 7 + rnd() * 40,
          cx = s[0] + Math.cos(a) * r,
          cz = s[1] + Math.sin(a) * r,
          col = FC[(rnd() * FC.length) | 0];
        for (let j = 0; j < 30 && k < n; j++) {
          const x = cx + (rnd() - 0.5) * 8,
            z = cz + (rnd() - 0.5) * 8;
          if (trackDist(x, z) < 5) continue;
          o.position.set(x, H(x, z), z);
          o.rotation.set((rnd() - 0.5) * 0.3, rnd() * TAU, (rnd() - 0.5) * 0.3);
          const sc = 0.7 + rnd() * 0.7;
          o.scale.set(sc, sc * (0.8 + rnd() * 0.5), sc);
          o.updateMatrix();
          items.push({ m: o.matrix.clone(), c: new THREE.Color(col).offsetHSL(0, 0, (rnd() - 0.5) * 0.08) });
          k++;
        }
      }
      const fl = tiled(
        items,
        [
          [geo, fMat, true],
          [stem, sMat],
        ],
        85,
      );
      fl.userData.snowHide = 1;
      world.add(fl);
    }
    // pebbles and stones along the track edges
    {
      const n = 2600,
        geo = new THREE.DodecahedronGeometry(1, 0),
        mat = snowify(new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.9, flatShading: true }), 0.8),
        items = [],
        o = new THREE.Object3D(),
        c = new THREE.Color();
      let k = 0;
      for (let i = 0; i < n * 3 && k < n; i++) {
        const s = SAMP[(rnd() * SAMP.length) | 0],
          a = rnd() * TAU,
          r = rnd() < 0.7 ? 2.4 + rnd() * 3 : rnd() * 2.4,
          x = s[0] + Math.cos(a) * r,
          z = s[1] + Math.sin(a) * r;
        if (Math.hypot(x - pondC.x, z - pondC.z) < POND_R * 1.1) continue;
        const sz = r < 2.4 ? 0.02 + rnd() * 0.03 : 0.04 + Math.pow(rnd(), 3) * 0.22;
        o.position.set(x, H(x, z) - sz * 0.3, z);
        o.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
        o.scale.set(sz * (1 + rnd() * 0.6), sz * 0.55, sz * (1 + rnd() * 0.4));
        o.updateMatrix();
        c.setHSL(0.08 + rnd() * 0.05, 0.1 + rnd() * 0.08, 0.16 + rnd() * 0.14);
        items.push({ m: o.matrix.clone(), c: c.clone() });
        k++;
      }
      // (they receive shadows but don't cast them: 2,600 pebbles of a few centimetres were ~94k triangles in the
      // shadow pass for shadows hardly anyone could see)
      world.add(tiled(items, [[geo, mat, true]], 70, m => (m.receiveShadow = true)));
    }
    // reeds around the pond
    {
      const n = 420,
        m = new THREE.InstancedMesh(
          new THREE.CylinderGeometry(0.008, 0.014, 1, 4).translate(0, 0.5, 0),
          new THREE.MeshLambertMaterial({ color: '#6c7d3a' }),
          n,
        ),
        o = new THREE.Object3D();
      let k = 0;
      for (let i = 0; i < n * 3 && k < n; i++) {
        const a = rnd() * TAU,
          r = POND_R * (1.05 + rnd() * 0.35),
          x = pondC.x + Math.cos(a) * r,
          z = pondC.z + Math.sin(a) * r;
        if (trackDist(x, z) < 4.5) continue;
        o.position.set(x, H(x, z), z);
        o.rotation.set((rnd() - 0.5) * 0.25, 0, (rnd() - 0.5) * 0.25);
        o.scale.set(1, 0.6 + rnd() * 0.9, 1);
        o.updateMatrix();
        m.setMatrixAt(k++, o.matrix);
      }
      m.count = k;
      world.add(m);
    }
  }
}
// distant snow peak
{
  const g = new THREE.ConeGeometry(330, 420, 64, 12, true),
    p = g.attributes.position,
    col = new Float32Array(p.count * 3),
    c = new THREE.Color();
  const rock = new THREE.Color('#7d8ea0'),
    snow = new THREE.Color('#eef3f7');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      a = Math.atan2(z, x),
      k = 1 + 0.12 * Math.sin(a * 7) + 0.07 * Math.sin(a * 13 + y * 0.02);
    if (y < 200) {
      p.setX(i, x * k);
      p.setZ(i, z * k);
    }
    c.copy(rock).lerp(snow, sstep(20, 90, y + 40 * Math.sin(a * 9)));
    c.lerp(HAZE, 0.45);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, fog: false }));
  m.position.set(-420, 150, -1250);
  m.name = 'mtn';
  scene.add(m);
}

/* ---------- fences ---------- */
const FENCES = [],
  SOLIDS = [];
const bankTopM = (() => {
  const t = TEX_GRASS.clone();
  t.repeat.set(3, 3);
  t.needsUpdate = true;
  return snowify(new THREE.MeshStandardMaterial({ color: '#b9e07a', map: t, roughness: 1 }));
})();
// a bank's face, as course builders make them: a revetment of heavy horizontal sleepers, weathered grey-brown, held by
// upright posts bolted through. One tile is 2.4 m across (posts at each end and the middle) and four sleepers high.
const TEX_REVET = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d'),
    rnd = (
      a => () =>
        (a = (a * 16807) % 2147483647) / 2147483647
    )(11);
  x.fillStyle = '#2a2018';
  x.fillRect(0, 0, 512, 512);
  for (let r = 0; r < 4; r++) {
    const y0 = r * 128 + 3,
      hh = 122,
      jt = 60 + rnd() * 380; // sleepers butt end to end at a joint somewhere along each row
    for (const [a, b] of [
      [0, jt],
      [jt + 3, 512],
    ]) {
      const l = 88 + rnd() * 26,
        g = 70 + rnd() * 16;
      x.fillStyle = `rgb(${l | 0},${g | 0},${(g * 0.78) | 0})`;
      x.fillRect(a, y0, b - a, hh);
      // grain: long thin streaks, a few checks (splits) and a darker weathered lower edge
      for (let k = 0; k < 26; k++) {
        const yy = y0 + rnd() * hh;
        x.strokeStyle = `rgba(30,22,15,${0.08 + rnd() * 0.14})`;
        x.lineWidth = 1 + rnd() * 2;
        x.beginPath();
        x.moveTo(a, yy);
        x.bezierCurveTo(
          a + (b - a) * 0.3,
          yy + rnd() * 4 - 2,
          a + (b - a) * 0.7,
          yy + rnd() * 4 - 2,
          b,
          yy + rnd() * 3 - 1.5,
        );
        x.stroke();
      }
      for (let k = 0; k < 3; k++) {
        const cx0 = a + rnd() * (b - a),
          cy0 = y0 + 20 + rnd() * (hh - 40);
        x.strokeStyle = 'rgba(20,14,9,0.55)';
        x.lineWidth = 1.5;
        x.beginPath();
        x.moveTo(cx0, cy0);
        x.lineTo(cx0 + 20 + rnd() * 40, cy0 + rnd() * 3 - 1.5);
        x.stroke();
      }
      const gr = x.createLinearGradient(0, y0, 0, y0 + hh);
      gr.addColorStop(0, 'rgba(255,240,220,0.07)');
      gr.addColorStop(0.75, 'rgba(0,0,0,0)');
      gr.addColorStop(1, 'rgba(0,0,0,0.25)');
      x.fillStyle = gr;
      x.fillRect(a, y0, b - a, hh);
    }
  }
  // upright posts, bolted through each sleeper
  for (const px of [0, 256, 512]) {
    x.fillStyle = '#5e4a36';
    x.fillRect(px - 22, 0, 44, 512);
    x.fillStyle = 'rgba(0,0,0,0.25)';
    x.fillRect(px + 16, 0, 6, 512);
    x.fillStyle = 'rgba(255,240,220,0.08)';
    x.fillRect(px - 22, 0, 6, 512);
    for (let r = 0; r < 4; r++) {
      x.fillStyle = '#2b2b2b';
      x.beginPath();
      x.arc(px, r * 128 + 64, 6, 0, 7);
      x.fill();
      x.fillStyle = 'rgba(160,110,60,0.5)'; // a rust streak below each bolt
      x.fillRect(px - 1.5, r * 128 + 70, 3, 26);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
})();
function revetM(across, high) {
  const t = TEX_REVET.clone();
  t.repeat.set(Math.max(1, Math.round(across / 2.4)), high / 0.88);
  t.needsUpdate = true;
  return snowify(new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }), 0.6);
}
function groundAt(x, z) {
  let g = H(x, z);
  for (const s of SOLIDS) {
    const dx = x - s.c.x,
      dz = z - s.c.z,
      lt = dx * s.t.x + dz * s.t.z,
      ln = dx * s.n.x + dz * s.n.z;
    if (Math.abs(lt) <= s.hl && Math.abs(ln) <= s.hw) g = Math.max(g, s.topAt ? s.topAt(x, z, lt) : s.top);
  }
  return g;
}
const wood = snowify(new THREE.MeshStandardMaterial({ color: '#8a6440', roughness: 0.9 }), 0.9),
  wood2 = snowify(new THREE.MeshStandardMaterial({ color: '#b08a5c', roughness: 0.85 }), 0.9);
const barkM = new THREE.MeshStandardMaterial({ color: '#6a4b30', roughness: 1 }),
  hedgeM = snowify(new THREE.MeshStandardMaterial({ color: '#2f5a2a', roughness: 1, flatShading: true }), 0.8);
const stoneM = new THREE.MeshStandardMaterial({ color: '#8d8a82', roughness: 1, flatShading: true }),
  capM = new THREE.MeshStandardMaterial({ color: '#6d6a64', roughness: 1 });
// Fence flags flap in the wind: a wave travels from the pole to the free end, growing as it goes, with a flick at
// the tip and a little droop when the wind drops. Each flag starts at its own point in the wave (from where it
// stands), and the wind is stronger in rain than on a still day (FLAG_WIND, set with the weather). The flag is bent
// in its shader, normals too, so the folds catch the light.
const FLAG_WIND = { value: 0.5 };
// the start banner: held at both posts, so instead of flapping it bellies out between them (more in a gust) with
// ripples running along it; read from behind the words aren't mirrored
function bannerWave(m) {
  m.onBeforeCompile = sh => {
    sh.uniforms.uT = U_TIME;
    sh.uniforms.uWind = FLAG_WIND;
    const wave = `
      float bs = clamp(position.x / 15.4 + 0.5, 0.0, 1.0), bv = clamp(position.y / 1.4 + 0.5, 0.0, 1.0);
      float be = sin(3.14159 * bs), bev = 0.8 + 0.2 * sin(3.14159 * bv);
      float bw = uWind * (0.6 + 0.4 * sin(uT * 0.45) * sin(uT * 0.31 + 1.7));
      float bB = 0.3 + 0.5 * bw, bA = 0.05 + 0.07 * bw, bk = 9.4;
      float barg = bs * bk - uT * (2.6 + 2.5 * uWind) + position.y * 1.8;
      float bz = be * bev * (bB + bA * sin(barg));
      float bdzx = (3.14159 * cos(3.14159 * bs) * bev * (bB + bA * sin(barg)) + be * bev * bA * bk * cos(barg)) / 15.4;
      float bdzy = be * bev * bA * 1.8 * cos(barg);`;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uT, uWind;varying float vFold;')
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        {${wave}
          objectNormal = normalize(vec3(-bdzx, -bdzy, 1.0));}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {${wave}
          transformed.z += bz;
          // (the cloth taken up by the belly draws the middle in a touch, so it isn't stretched)
          transformed.y *= 1.0 - 0.04 * be * bw;
          vFold = cos(barg) * be;}`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFold;')
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          diffuseColor *= texture2D(map, gl_FrontFacing ? vMapUv : vec2(1.0 - vMapUv.x, vMapUv.y));
        #endif
        diffuseColor.rgb *= 1.0 + 0.1 * vFold;`,
      );
  };
  m.customProgramCacheKey = () => 'banner-wave';
  return m;
}
function flagWave(m) {
  m.onBeforeCompile = sh => {
    sh.uniforms.uT = U_TIME;
    sh.uniforms.uWind = FLAG_WIND;
    const wave = `
      float fs = clamp(position.x / 0.55 + 0.5, 0.0, 1.0);
      vec3 fo = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      float fph = fo.x * 0.37 + fo.z * 0.23;
      float fw = uWind * (0.55 + 0.45 * sin(uT * 0.7 + fph));
      float fk = 9.0, fspd = 5.5 + 4.0 * uWind;
      float farg = fs * fk - uT * fspd + fph;
      float famp = fs * (0.045 + 0.075 * fw) + fs * fs * 0.03 * fw * sin(uT * 13.0 + fph);
      float fdz = famp * sin(farg);
      float fdzx = ((0.045 + 0.075 * fw) * sin(farg) + famp * fk * cos(farg)) / 0.55;`;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uT, uWind;varying float vFold;')
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        {${wave}
          objectNormal = normalize(vec3(-fdzx, 0.0, 1.0));}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {${wave}
          transformed.z += fdz;
          vFold = cos(farg) * min(1.0, fs * 3.0);
          transformed.y -= fs * fs * 0.05 * (1.0 - fw);
          transformed.x -= fs * 0.03 * abs(sin(farg)) * fw;}`,
      );
  };
  // (and the folds shaded a little, light on one side of each, shadowed on the other, whatever the sun is doing)
  const fsh = m.onBeforeCompile;
  m.onBeforeCompile = sh => {
    fsh(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFold;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 1.0 + 0.16 * vFold;');
  };
  m.customProgramCacheKey = () => 'flag-wave';
  return m;
}
const redF = flagWave(new THREE.MeshStandardMaterial({ color: '#d7263d', side: THREE.DoubleSide, roughness: 0.7 })),
  whiteF = flagWave(new THREE.MeshStandardMaterial({ color: '#f5f5f0', side: THREE.DoubleSide, roughness: 0.7 })),
  poleM = new THREE.MeshStandardMaterial({ color: '#eeeeea' });
const barrelM = [
  new THREE.MeshStandardMaterial({ color: '#2f5fa8', roughness: 0.6 }),
  new THREE.MeshStandardMaterial({ color: '#d7263d', roughness: 0.6 }),
];
function box(w, h, d, m, x, y, z) {
  // (long pieces get segments along their length, so they can follow the ground: see fitGround)
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d, w > 2 ? 12 : 1, 1, d > 2 ? 6 : 1), m);
  b.position.set(x, y, z);
  b.castShadow = b.receiveShadow = true;
  return b;
}
function cyl(r1, r2, l, m, seg = 12) {
  const c = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, l, seg, l > 2 ? 12 : 1), m);
  c.castShadow = c.receiveShadow = true;
  return c;
}
function numTex(n, bg, fg) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = bg;
  g.beginPath();
  g.arc(64, 64, 60, 0, TAU);
  g.fill();
  g.fillStyle = fg;
  g.font = 'bold ' + (String(n).length > 2 ? 50 : String(n).length > 1 ? 62 : 74) + 'px Barlow, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(n, 64, 68);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function flagPole(grp, x, red) {
  const p = cyl(0.04, 0.05, 2.6, poleM, 6);
  p.position.set(x, 1.3 - 0.3, 0);
  grp.add(p);
  // (in strips, so it can bend; its edge at -x is on the pole)
  const f = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.38, 12, 3), red ? redF : whiteF);
  f.position.set(x + (x > 0 ? -0.3 : 0.3) * 0, 2.05, -0.28);
  f.rotation.y = Math.PI / 2;
  grp.add(f);
  return p;
}
function buildFence(type, h, W, lv = lvOf(COURSE.diff), rnd = mulberry(h * 1000 + W * 77)) {
  const g = new THREE.Group(),
    hw = W / 2;
  const post = (x, ph) => {
    const p = box(0.2, ph + 1, 0.2, wood, x, (ph - 1) / 2, 0);
    g.add(p);
  };
  if (type === 'log') {
    const l = cyl(h / 2, (h / 2) * 0.92, W, barkM, 14);
    l.rotation.z = Math.PI / 2;
    l.position.y = h / 2;
    g.add(l);
    logEnds(g, W, h / 2, (h / 2) * 0.92, h / 2, 14);
  }
  // triple bar: three rails stepping up from front to back over a spread, like a staircase the horse jumps in one go
  else if (type === 'triple') {
    const D = [-0.75, 0, 0.75],
      Hs = [h * 0.45, h * 0.72, h];
    D.forEach((z, k) => {
      for (const x of [-hw, hw]) {
        const p = cyl(0.07, 0.08, Hs[k] + 0.12, wood, 8);
        p.position.set(x, (Hs[k] + 0.12) / 2, z);
        g.add(p);
      }
      const r = cyl(0.085, 0.085, W + 0.3, wood2, 8);
      r.rotation.z = Math.PI / 2;
      r.position.set(0, Hs[k], z);
      r.userData.rail = Hs[k] + k * 0.001;
      g.add(r);
    });
    pins(g, hw + 0.15, h, 0.75);
    groundLine(g, W, -1.05);
  } else if (type === 'rails') {
    for (const x of [-hw, -hw / 3, hw / 3, hw]) post(x, h + 0.1);
    for (const y of [h, h * 0.55]) {
      const r = cyl(0.09, 0.09, W + 0.3, wood2, 8);
      r.rotation.z = Math.PI / 2;
      r.position.y = y;
      r.userData.rail = y;
      g.add(r);
    }
    pins(g, hw + 0.15, h, 0);
    // a ground line (an upright with none is only for Advanced, and then rarely)
    groundLine(g, W, -0.4);
  } else if (type === 'hedge') {
    buildHedge(g, W, h, rnd);
  } else if (type === 'wall') {
    g.add(boards(W, h + 0.4, 0.75, 0, (h - 0.4) / 2, 0, wallM));
    g.add(box(W + 0.1, 0.14, 0.85, capM, 0, h - 0.02, 0));
  } else if (type === 'table') {
    // a boarded table, its leading edge sloped and rounded off as the guidelines ask (it's what a horse that gets in
    // close meets first)
    g.add(
      profile(
        [
          [1.05, -0.3],
          [0.98, h - 0.3],
          [0.9, h - 0.08],
          [0.78, h],
          [-0.8, h],
          [-0.8, -0.3],
        ],
        W,
      ),
    );
    g.add(boards(W + 0.16, 0.06, 1.66, 0, h + 0.01, -0.02, boardDkM));
  } else if (type === 'brush') brushBox(g, W, h, -0.5, 0.5, rnd);
  else if (type === 'bullfinch') brushBox(g, W, h, -0.5, 0.5, rnd, { bull: 0.8 });
  else if (type === 'tbrush') return buildTBrush(h, lv, rnd);
  else if (type === 'dbrush') return buildDBrush(h, W, lv, rnd);
  else if (type === 'wlog') return buildWLog(h, W);
  else if (type === 'coop') {
    g.add(
      profile(
        [
          [0.9, -0.3],
          [0.05, h],
          [-0.05, h],
          [-0.9, -0.3],
        ],
        W,
      ),
    );
    const ridge = cyl(0.07, 0.07, W + 0.1, wood2, 8);
    ridge.rotation.z = Math.PI / 2;
    ridge.position.y = h - 0.02;
    g.add(ridge);
  } else if (type === 'barrels') {
    const n = Math.round(W / 1.15);
    for (let i = 0; i < n; i++) {
      const b = cyl(h / 2, h / 2, 1.05, barrelM[i % 2], 14);
      b.rotation.z = Math.PI / 2;
      b.position.set(-hw + 0.6 + (i * (W - 1.2)) / (n - 1), h / 2, 0);
      b.scale.set(1, 0.95, 1);
      b.rotation.set(0, 0, Math.PI / 2);
      g.add(b);
    }
  }
  return g;
}
// Set a built fence onto the ground as a course builder does: every part keeps its height above the ground right
// beneath it, so on a slope the posts stand plumb at their own ground level, the rails and logs run along the lie of
// the land at the same height all the way across, and nothing is left with a gap under it (a log is bedded in, a wall
// or hedge is footed into the slope). The jump is judged by the height above the ground, so it's the same fence
// wherever along it the horse takes it.
const _fv = new V3();
function fitGround(g, cy) {
  g.updateMatrixWorld(true);
  g.traverse(o => {
    if (o.isSprite) {
      o.getWorldPosition(_fv);
      o.position.y += H(_fv.x, _fv.z) - cy;
      return;
    }
    if (!o.isMesh || !o.geometry) return;
    const P = o.geometry.attributes.position;
    for (let i = 0; i < P.count; i++) {
      _fv.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld);
      _fv.y += H(_fv.x, _fv.z) - cy;
      o.worldToLocal(_fv);
      P.setXYZ(i, _fv.x, _fv.y, _fv.z);
    }
    P.needsUpdate = true;
    o.geometry.computeVertexNormals();
    o.geometry.computeBoundingSphere();
  });
}
// a bank or step: its top surface onto its own contour (topAt), its sides footed into the ground beneath them; the
// flags beside it stand on their own patch of ground
function fitBank(g, c, t) {
  g.updateMatrixWorld(true);
  g.traverse(o => {
    if (o.isSprite) {
      o.getWorldPosition(_fv);
      o.position.y += H(_fv.x, _fv.z) - c.y;
      return;
    }
    if (!o.isMesh || !o.geometry) return;
    const P = o.geometry.attributes.position,
      tf = o.userData.topAt,
      rd = o.userData.ride,
      off = o.userData.ltOff != null ? o.userData.ltOff : o.position.z,
      cw = o.getWorldPosition(new V3());
    for (let i = 0; i < P.count; i++) {
      const top = P.getY(i) > 0;
      _fv.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld);
      if (rd) {
        // (rides on the top: keeps its shape, sitting a little sunk into the turf wherever the top runs)
        const lt = (_fv.x - c.x) * t.x + (_fv.z - c.z) * t.z;
        _fv.y = rd(_fv.x, _fv.z, lt - off) + (_fv.y - cw.y) - 0.07;
      } else if (!tf) _fv.y += H(_fv.x, _fv.z) - c.y;
      else {
        const lt = (_fv.x - c.x) * t.x + (_fv.z - c.z) * t.z;
        _fv.y = top ? tf(_fv.x, _fv.z, lt - off) : Math.min(H(_fv.x, _fv.z), tf(_fv.x, _fv.z, lt - off)) - 0.4;
      }
      o.worldToLocal(_fv);
      P.setXYZ(i, _fv.x, _fv.y, _fv.z);
    }
    P.needsUpdate = true;
    o.geometry.computeVertexNormals();
    o.geometry.computeBoundingSphere();
  });
}
// grass density by distance from the camera: full to GR_NEAR, thinning to GR_MIDK by GR_MID, gone by GR_FAR (a 30 cm
// blade is a pixel or two out there, and the ground's own texture carries the grass)
const GR_TILE = 40,
  GR_D = { GR_NEAR: 45, GR_MID: 110, GR_MIDK: 0.35, GR_FAR: 160 },
  GR_Q = { value: 1 };
function grDens(d) {
  const { GR_NEAR: a, GR_MID: b, GR_MIDK: k, GR_FAR: f } = GR_D;
  return d < a ? 1 : d < b ? lerp(1, k, (d - a) / (b - a)) : lerp(k, 0, Math.min(1, (d - b) / (f - b)));
}
// each frame: draw each tile only as far through its clumps as the densest point of it needs
function grassTick(cam) {
  if (!GRASS) return;
  const R = GR_TILE * 0.71;
  for (const t of GRASS.tiles) {
    const u = t.userData,
      d = Math.max(0, Math.hypot(u.x - cam.position.x, u.z - cam.position.z) - R),
      f = grDens(d) * GR_Q.value,
      n = Math.min(u.full, Math.ceil(u.full * Math.min(1, f + 0.08)));
    t.count = n;
    t.visible = GRASS.visible && f > 0;
  }
}
// trees: one flat-shaded geometry from several parts, with a light-to-shade colour per part by height (vertex colours,
// multiplied by each tree's own leaf tint)
function treeGeo(parts) {
  const P = [],
    N = [],
    C = [];
  for (const [g0, shade] of parts) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    g.computeVertexNormals();
    const p = g.attributes.position,
      n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      P.push(p.getX(i), p.getY(i), p.getZ(i));
      N.push(n.getX(i), n.getY(i), n.getZ(i));
      const k = shade ? shade(p.getY(i)) : 1;
      C.push(k, k, k);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  return g;
}
// one kind of tree drawn two ways: in full near the camera, simply further off. Each holds every tree's placement and
// tint; treeTick sorts them between the two each time the camera has moved a few metres.
const TREE_LOD = [];
const WATER_U = { uRain: { value: 0 }, uIce: { value: 0 }, uSky: { value: new THREE.Color('#b9cfdc') } };
// Trees are drawn from three sets, refilled as the camera moves or turns (treeTick): the near set in full detail and
// the far set with fewer facets — each only the trees in front of the camera (the whole forest round the course was
// being drawn, half of it behind) — and, for shadows, the trees within the sun's reach, in the cheap far shape with
// their trunks, in a set that casts shadows but draws nothing itself (all 900 trees were going into the shadow map,
// which only covers 80 m round the horse).
const SHADOW_M = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
function treeLod(M, tints, near, far) {
  const n = M.length,
    mk = (geo, mat, tinted) => {
      const m = new THREE.InstancedMesh(geo, mat, n);
      m.castShadow = false;
      m.receiveShadow = true;
      m.count = 0;
      if (tinted) m.setColorAt(0, new THREE.Color());
      return m;
    },
    nc = mk(near[0], near[1], true),
    fc = mk(far[0], far[1], true),
    w = mk(near[2], near[3]),
    sc = mk(far[0], SHADOW_M),
    sw = mk(near[2], SHADOW_M);
  for (const m of [sc, sw]) {
    m.castShadow = true;
    m.receiveShadow = false;
  }
  return { M, tints, nc, fc, w, sc, sw, meshes: [nc, fc, w, sc, sw] };
}
// Small things scattered along the whole course (wildflowers, pebbles) were each one instanced mesh, so every one of
// them was drawn every frame, from the far side of the course too. Now they're in 60 m tiles: a tile out of view is
// skipped by the renderer, and one further off than they can be made out is hidden (detailTick).
const DETAIL = [];
function tiled(items, kinds, far, each) {
  const S = 60,
    cells = new Map(),
    grp = new THREE.Group();
  for (const it of items) {
    const k = Math.floor(it.m.elements[12] / S) + ',' + Math.floor(it.m.elements[14] / S);
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(it);
  }
  const tiles = [];
  for (const [k, list] of cells) {
    const [i, j] = k.split(',').map(Number),
      ms = kinds.map(([geo, mat, tinted]) => {
        const m = new THREE.InstancedMesh(geo, mat, list.length);
        list.forEach((it, q) => {
          m.setMatrixAt(q, it.m);
          if (tinted) m.setColorAt(q, it.c);
        });
        m.computeBoundingSphere();
        if (each) each(m);
        grp.add(m);
        return m;
      });
    tiles.push({ ms, x: (i + 0.5) * S, z: (j + 0.5) * S });
  }
  DETAIL.push({ grp, tiles, far: far + S * 0.71 });
  return grp;
}
function detailTick(p) {
  for (const d of DETAIL) {
    if (!d.grp.parent) continue;
    for (const t of d.tiles) {
      const v = Math.hypot(t.x - p.x, t.z - p.z) < d.far;
      for (const m of t.ms) m.visible = v;
    }
  }
}
const TREE_NEAR = 120,
  TREE_SHADOW = 70;
const _tf = new V3();
function treeTick(cam) {
  const p = cam.position,
    L = TREE_LOD;
  if (!L.length) return;
  cam.getWorldDirection(_tf);
  const yaw = Math.atan2(_tf.x, _tf.z);
  if (L.last) {
    const dy = Math.abs(Math.atan2(Math.sin(yaw - L.last.yaw), Math.cos(yaw - L.last.yaw)));
    if (Math.hypot(L.last.x - p.x, L.last.z - p.z) < 4 && dy < 0.12 && cam.fov === L.last.fov) return;
  }
  L.last = { x: p.x, z: p.z, yaw, fov: cam.fov };
  detailTick(p);
  // in front: within the view's half-width across, with a margin for turning before the next refill
  const fx = Math.sin(yaw),
    fz = Math.cos(yaw),
    half = Math.atan(Math.tan(((cam.fov * Math.PI) / 180) * 0.5) * Math.max(1, cam.aspect)) + 0.4,
    cosH = Math.cos(Math.min(Math.PI, half));
  for (const l of L) {
    let a = 0,
      b = 0,
      c = 0,
      k = 0;
    for (let i = 0; i < l.M.length; i++) {
      const e = l.M[i].elements,
        dx = e[12] - p.x,
        dz = e[14] - p.z,
        d = Math.hypot(dx, dz),
        seen = d < 14 || (dx * fx + dz * fz) / d > cosH;
      if (seen) {
        // (a tree in the dissolve band between near and far, with a margin for the camera moving, goes in both)
        if (d < TREE_NEAR + 6) {
          l.nc.setMatrixAt(a, l.M[i]);
          l.nc.setColorAt(a, l.tints[i]);
          a++;
        }
        if (d > TREE_NEAR - 31) {
          l.fc.setMatrixAt(b, l.M[i]);
          l.fc.setColorAt(b, l.tints[i]);
          b++;
        }
        l.w.setMatrixAt(k++, l.M[i]);
      }
      if (d < TREE_SHADOW) {
        l.sc.setMatrixAt(c, l.M[i]);
        l.sw.setMatrixAt(c, l.M[i]);
        c++;
      }
    }
    l.nc.count = a;
    l.fc.count = b;
    l.w.count = k;
    l.sc.count = l.sw.count = c;
    for (const m of l.meshes) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }
}
let START;
function buildFences() {
  FENCES.length = 0;
  SOLIDS.length = 0;
  const flags = (g, W, label) => {
    flagPole(g, -W / 2 - 0.5, true);
    flagPole(g, W / 2 + 0.5, false);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: numTex(label, '#fbfaf5', '#123a2a') }));
    sp.scale.set(0.9, 0.9, 1);
    sp.position.set(-W / 2 - 0.5, 2.9, 0);
    g.add(sp);
  };
  const place = (g, c, t) => {
    g.position.copy(c);
    g.rotation.y = Math.atan2(t.x, t.z);
    world.add(g);
    return g;
  };
  FDEF.forEach(([type, h, extra], i) => {
    const u = frac(fenceU[i]),
      c = curve.getPointAt(u),
      t = curve.getTangentAt(u);
    t.y = 0;
    t.normalize();
    const n = new V3(t.z, 0, -t.x),
      label = COURSE.labels[i];
    if (type === 'step') {
      for (let d = 0; d < 20; d += 0.5) {
        const q = curve.getPointAt(frac(u + d / LEN));
        if (H(q.x, q.z) < WATER_Y + 0.15) {
          c.copy(curve.getPointAt(frac(u + (d - 1) / LEN)));
          break;
        }
      }
    }
    if (type === 'wout') {
      // the step up out of the water: its face where the water shallows on the far side of the pond
      const up = frac(fenceU[COURSE.water] + 13 / LEN);
      for (let d = 0; d < 24; d += 0.25) {
        const q = curve.getPointAt(frac(up + d / LEN));
        if (H(q.x, q.z) > WATER_Y - 0.12) {
          c.copy(curve.getPointAt(frac(up + (d - 0.4) / LEN)));
          break;
        }
      }
    }
    c.y = H(c.x, c.z);
    const lv = lvOf(COURSE.diff),
      frnd = mulberry((COURSE.seed || 7) * 131 + i * 17 + 5);
    let W = type === 'barrels' ? 4.6 : 4.8,
      g = new THREE.Group(),
      need = h - 0.12,
      noRefuse = false,
      narrow = false,
      scare = 0,
      front = -0.6,
      corner = null;
    if (type === 'arrow') {
      W = extra && extra.nw ? Math.max(1.4, extra.nw) : 2.4;
      narrow = true;
      front = -1.5;
      g = buildArrow(h, W, frnd);
    } else if (type === 'skinny') {
      W = extra.nw;
      narrow = true;
      front = -0.85;
      g = buildSkinny(h, W, frnd);
    } else if (type === 'corner') {
      W = cornerDims(extra.deg, lv).W;
      narrow = true;
      g = buildCorner(h, extra, lv, frnd);
      corner = g.userData.corner;
    } else if (type === 'tbrush') {
      W = lv.tbrush[1];
      narrow = true;
      g = buildFence(type, h, W, lv, frnd);
    } else if (type === 'trak') {
      scare = extra.dd > 0.4 ? 0.16 : 0.08;
      front = -extra.dw / 2 - 0.3;
      g = buildTrak(h, W, extra);
    } else if (type === 'ditch') {
      // an open ditch: dug and revetted (a shallow scoop at Novice), a log along each lip, the front one its ground line
      W = 5;
      need = 0.32;
      const dw = (extra && extra.dw) || 1.4,
        dd = dw < 1 ? 0.35 : 0.6;
      scare = dw < 1 ? 0.06 : 0.12;
      ditchPit(g, W, -dw / 2, dw / 2, dd, dw >= 1);
      for (const z of [-dw / 2 - 0.13, dw / 2 + 0.13]) {
        const l = cyl(0.13, 0.13, W, barkM, 10);
        l.rotation.z = Math.PI / 2;
        l.position.set(0, 0.08, z);
        g.add(l);
      }
    } else if (type === 'bank' || type === 'step' || type === 'wout') {
      // a raised earth bank with a timber face: jump up onto it (bank, or out of the water) or ride off its end into the
      // water (step)
      const len = type === 'bank' ? 9 : type === 'wout' ? 6 : 8,
        top =
          type === 'bank'
            ? c.y + h
            : type === 'wout'
              ? Math.max(WATER_Y + 0.2, H(c.x - t.x * 1.2, c.z - t.z * 1.2) + h) // (its height from the pond floor it's jumped from)
              : H(c.x - t.x * len, c.z - t.z * len) + 0.05, // (level with the ground where it's ridden onto)
        z0 = type === 'step' ? -len : 0,
        cx = c.clone().addScaledVector(t, z0 + len / 2);
      let lo = top;
      for (let k = 0; k <= 8; k++)
        for (const s2 of [-1, 1]) {
          const q = cx
            .clone()
            .addScaledVector(t, (k / 8 - 0.5) * len)
            .addScaledVector(n, s2 * (W / 2 + 0.5));
          lo = Math.min(lo, H(q.x, q.z));
        }
      // built into the hillside as a real one is: its top follows the lie of the land, so the timber face is the same
      // height all the way across (a bank: its height above the ground everywhere on it; a water step: level along its
      // length, to the edge it drops off, but following the slope across it; out of the water: level, at the step's
      // height above the water, until the land rises to meet it)
      const topAt =
          type === 'bank'
            ? (x, z) => H(x, z) + h
            : type === 'wout'
              ? (x, z) => Math.max(top, H(x, z) + 0.15)
              : (x, z, lt) => top + H(x, z) - H(cx.x + t.x * lt, cx.z + t.z * lt),
        ht = top - lo + 0.4,
        faceM = revetM(W + 1, ht),
        sideM = revetM(len, ht),
        bx = new THREE.Mesh(new THREE.BoxGeometry(W + 1, ht, len, 12, 1, 18), [
          sideM,
          sideM,
          bankTopM,
          stoneM,
          faceM,
          faceM,
        ]);
      bx.position.set(0, top - c.y - ht / 2, z0 + len / 2);
      bx.castShadow = bx.receiveShadow = true;
      bx.userData.topAt = topAt;
      g.add(bx);
      // a big capping log along each lip, half bedded into the top
      for (const ez of [z0, z0 + len]) {
        const lg = cyl(0.17, 0.17, W + 1.1, barkM, 10);
        lg.rotation.z = Math.PI / 2;
        lg.position.set(0, top - c.y, ez);
        lg.userData.ride = topAt;
        lg.userData.ltOff = z0 + len / 2;
        g.add(lg);
      }
      SOLIDS.push({ c: new V3(cx.x, 0, cx.z), t: t.clone(), n: n.clone(), hl: len / 2, hw: (W + 1) / 2, top, topAt });
      if (type === 'bank') need = h - 0.05;
      else if (type === 'wout') need = top - H(c.x - t.x * 1.2, c.z - t.z * 1.2) - 0.05;
      else {
        noRefuse = true;
        need = 0;
        scare = 0.08; // (a horse backs off a drop into water)
      }
    } else if (type === 'drop') {
      noRefuse = true;
      need = 0;
    } else {
      g = buildFence(type, h, W, lv, frnd);
      if (type === 'dbrush') scare = lv === LEVELS.novice ? 0.05 : 0.1;
      if (type === 'bullfinch') scare = 0.08;
      front =
        { table: -1.05, wall: -0.42, coop: -0.9, log: -h / 2, barrels: -h / 2, hedge: -0.66, triple: -1.1 }[type] ??
        front;
    }
    if (type !== 'drop') flags(g, W, label);
    if (!/^(drop|step|wout|bank|wlog|corner|ditch)$/.test(type)) dress(g, type, W, front, frnd);
    place(g, c, t);
    if (type !== 'bank' && type !== 'step' && type !== 'wout') fitGround(g, c.y);
    else fitBank(g, c, t);
    const sW = corner ? 2 * Math.max(corner.dc, corner.dEnd - corner.dc) : W;
    const opts = [
      {
        depth: type === 'ditch' ? ((extra && extra.dw) || 1.4) + 0.3 : fenceDepth(type, h, lv),
        c: c.clone(),
        t,
        n,
        W,
        sW,
        h,
        need,
        type,
        narrow,
        noRefuse,
        g,
        scare,
        corner,
        coffin: !!(extra && extra.coffin),
      },
    ];
    const alt = ALTS.find(a => a.i === i);
    if (alt) {
      const ac = alt.c.clone();
      ac.y = H(ac.x, ac.z);
      const aW = 4.6,
        ag = buildFence(extra.alt.type, extra.alt.h, aW, lv, frnd);
      flags(ag, aW, label);
      dress(ag, extra.alt.type, aW, -0.6, frnd);
      place(ag, ac, t);
      fitGround(ag, ac.y);
      opts.push({
        c: ac,
        t,
        n,
        W: aW,
        sW: aW,
        h: extra.alt.h,
        need: extra.alt.h - 0.12,
        type: extra.alt.type,
        depth: fenceDepth(extra.alt.type, extra.alt.h, lv),
        alt: true,
        g: ag,
        scare: extra.alt.type === 'dbrush' ? 0.1 : extra.alt.type === 'bullfinch' ? 0.08 : 0,
      });
    }
    FENCES.push({ i, label, type, h, W, c: c.clone(), t, n, g, opts, need, noRefuse, coffin: opts[0].coffin });
  });
  // start / finish
  START = { c: curve.getPointAt(0), t: curve.getTangentAt(0).setY(0).normalize(), W: 16 };
  START.c.y = H(START.c.x, START.c.z);
  START.n = new V3(START.t.z, 0, -START.t.x);
  {
    const g = new THREE.Group();
    g.position.copy(START.c);
    g.rotation.y = Math.atan2(START.t.x, START.t.z);
    // each post stands on its own patch of ground
    for (const s of [-1, 1]) {
      const p = cyl(0.15, 0.18, 6, poleM, 8),
        ry = g.rotation.y,
        gx = START.c.x + s * 7.5 * Math.cos(ry),
        gz = START.c.z - s * 7.5 * Math.sin(ry),
        bot = H(gx, gz) - START.c.y - 0.5;
      p.scale.y = (5.5 - bot) / 6;
      p.position.set(s * 7.5, (5.5 + bot) / 2, 0);
      g.add(p);
    }
    const cv = document.createElement('canvas');
    cv.width = 1024;
    cv.height = 128;
    const x = cv.getContext('2d');
    x.fillStyle = '#123a2a';
    x.fillRect(0, 0, 1024, 128);
    x.fillStyle = '#fbfaf5';
    x.font = 'bold 76px Barlow, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText('START  ·  FINISH', 512, 68);
    const tx = new THREE.CanvasTexture(cv);
    tx.colorSpace = THREE.SRGBColorSpace;
    // cloth, tied to the posts at both ends: it bellies out in the wind and ripples run along it
    const bn = new THREE.Mesh(
      new THREE.PlaneGeometry(15.4, 1.4, 48, 4),
      bannerWave(new THREE.MeshStandardMaterial({ map: tx, side: THREE.DoubleSide, roughness: 0.75 })),
    );
    bn.position.y = 4.7;
    g.add(bn);
    world.add(g);
    // the painted line follows the ground across the track instead of cutting through rises
    {
      const lg = new THREE.PlaneGeometry(15, 0.35, 60, 1);
      lg.rotateX(-Math.PI / 2);
      const P = lg.attributes.position,
        c = Math.cos(g.rotation.y),
        sn = Math.sin(g.rotation.y);
      for (let i = 0; i < P.count; i++) {
        const lx = P.getX(i),
          lz = P.getZ(i),
          wx = START.c.x + lx * c + lz * sn,
          wz = START.c.z - lx * sn + lz * c;
        P.setXYZ(i, wx, H(wx, wz) + 0.05, wz);
      }
      lg.computeVertexNormals();
      const ln = new THREE.Mesh(
        lg,
        new THREE.MeshBasicMaterial({ color: '#ffffff', polygonOffset: true, polygonOffsetFactor: -2 }),
      );
      world.add(ln);
    }
  }
}

/* ---------- course loading ---------- */
// scoring: Speed (fastest total wins) or Eventing (fewest penalty points; ride to the optimum time)
const EV = () => courseSel.scoring === 'eventing',
  OT = () => Math.round(LEN / 9),
  boardKey = () => COURSE.key + (EV() ? ':ev2' : ''); // (ev2: since knocks stopped counting and pins cost 11)
const fmtS = t => Math.floor(t / 60) + ':' + String(Math.round(t % 60)).padStart(2, '0');
const fmtTotal = v => (EV() ? (+v).toFixed(1) + ' pts' : fmt(v));
// ghost codec: 10 Hz, 6 fields, zigzag-varint deltas, base64  (~10 KB for a 2-minute run)
function encGhost(rec, srcDt) {
  const step = Math.max(1, Math.round(0.1 / srcDt)),
    B = [],
    prev = [0, 0, 0, 0, 0, 0];
  let yawU = 0,
    lastYaw = null;
  const put = v => {
    v = v < 0 ? (-v << 1) - 1 : v << 1;
    while (v > 127) {
      B.push((v & 127) | 128);
      v >>>= 7;
    }
    B.push(v);
  };
  const N = rec.length / 7,
    idx = [];
  for (let i = 0; i < N; i += step) idx.push(i);
  if (idx[idx.length - 1] !== N - 1) idx.push(N - 1);
  for (const i of idx) {
    const a = i * 7;
    let yw = rec[a + 3];
    if (lastYaw !== null) {
      let d = yw - lastYaw;
      d -= Math.round(d / TAU) * TAU;
      yawU += d;
    } else yawU = yw;
    lastYaw = yw;
    const q = [
      Math.round(rec[a] * 10),
      Math.round(rec[a + 2] * 10),
      Math.round(yawU * 1000),
      Math.round(rec[a + 4] * 10),
      Math.round(rec[a + 5] * 100),
      Math.round(rec[a + 6] * 10),
    ];
    for (let k = 0; k < 6; k++) {
      put(q[k] - prev[k]);
      prev[k] = q[k];
    }
  }
  let s = '';
  for (let i = 0; i < B.length; i += 8192) s += String.fromCharCode.apply(null, B.slice(i, i + 8192));
  return btoa(s);
}
function decGhost(str) {
  const bin = atob(str),
    out = [],
    prev = [0, 0, 0, 0, 0, 0];
  let i = 0;
  const get = () => {
    let v = 0,
      sh = 0,
      b;
    do {
      if (i >= bin.length) throw 0;
      b = bin.charCodeAt(i++);
      v |= (b & 127) << sh;
      sh += 7;
    } while (b & 128 && sh < 35);
    return v & 1 ? -((v + 1) >>> 1) : v >>> 1;
  };
  while (i < bin.length) {
    for (let k = 0; k < 6; k++) prev[k] += get();
    const x = prev[0] / 10,
      z = prev[1] / 10,
      jy = prev[4] / 100;
    out.push(x, groundAt(x, z) + jy, z, prev[2] / 1000, prev[3] / 10, jy, prev[5] / 10);
  }
  return out;
}

// Personal bests, one per course (and scoring), each with its ghost. The ghost is kept in the compact form the crew
// boards use (10 Hz, packed: ~10 KB for a two-minute ride, not ~90 KB of raw numbers), and bests on Today's courses
// older than a week are cleared out: they'd otherwise fill the browser's storage within weeks of daily rides, after
// which nothing — bests, the stable, the horse — could be saved.
const DAILY_KEEP = 7;
function pruneBests(all) {
  const d = new Date(),
    keep = new Set();
  for (let k = 0; k < (all ? 1 : DAILY_KEEP); k++) {
    const e = new Date(d.getFullYear(), d.getMonth(), d.getDate() - k);
    keep.add(String(e.getFullYear() * 10000 + (e.getMonth() + 1) * 100 + e.getDate()));
  }
  const gone = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i),
        m = /^(?:xc-r\w+\.)?xc-best-daily-(\d{8})/.exec(k);
      if (m && !keep.has(m[1])) gone.push(k);
    }
    gone.forEach(k => localStorage.removeItem(k));
  } catch (e) {}
  return gone.length;
}
function loadBest() {
  try {
    const b = JSON.parse(localStorage.getItem(RK(bestKey())));
    if (!b) return null;
    if (b.g) {
      b.rec = decGhost(b.g);
      b.dt = 0.1;
    } else if (b.rec && b.rec.length) saveBest(b); // (an old, raw best: repacked)
    return b;
  } catch (e) {
    return null;
  }
}
function saveBest(b) {
  const o = Object.assign({}, b, { g: encGhost(b.rec, b.dt || 0.05), dt: 0.1 });
  delete o.rec;
  const s = JSON.stringify(o);
  try {
    localStorage.setItem(RK(bestKey()), s);
  } catch (e) {
    // (full: clear every daily best but today's and try once more)
    pruneBests(true);
    try {
      localStorage.setItem(RK(bestKey()), s);
    } catch (e2) {}
  }
}
pruneBests();
const bestKey = () => (COURSE.key === 'classic' ? 'xc-horse-best' : 'xc-best-' + COURSE.key) + (EV() ? ':ev2' : '');
function courseFor(sel) {
  if (sel.mode === 'daily') {
    const d = new Date(),
      k = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(),
      dk = lvKey(sel.diff),
      C = genCourse(k, dk);
    // (Intermediate keeps the original daily key; the other levels have their own boards)
    C.key = 'daily-' + k + (dk === 'intermediate' ? '' : '-' + dk[0].toUpperCase());
    C.seed = k;
    C.name =
      "Today's course · " +
      LEVELS[dk].label +
      ' · ' +
      d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) +
      ' · ' +
      C.terrain +
      (C.shape && C.shape !== 'loop' ? ' · ' + C.shape : '');
    return C;
  }
  if (sel.mode === 'random') {
    const C = genCourse(sel.seed, sel.diff);
    C.key =
      'r' +
      sel.seed +
      lvKey(sel.diff)[0].toUpperCase() + // (upper case since the levels were renamed: new courses, new leaderboards)
      (C.hill !== 1 ? 't' + C.terrain[0] : '') +
      (C.shape && C.shape !== 'loop' ? 's' + C.shape[0] : '');
    C.seed = sel.seed;
    C.name =
      'Course ' +
      sel.seed +
      ' · ' +
      lvOf(sel.diff).label +
      ' · ' +
      C.terrain +
      (C.shape && C.shape !== 'loop' ? ' · ' + C.shape : '');
    C.code = sel.seed;
    return C;
  }
  // Classic at a level: the same layout, its fences scaled to the level's heights (Intermediate is the original)
  const dk = lvKey(sel.diff);
  if (dk === 'intermediate') return CLASSIC;
  const L = LEVELS[dk].h,
    C = Object.assign({}, CLASSIC, {
      key: 'classic-' + dk[0].toUpperCase(),
      diff: dk,
      name: 'Classic course · ' + LEVELS[dk].label,
      FDEF: CLASSIC.FDEF.map(([t, h]) => [t, Math.round(lerp(L[0], L[1], (h - 0.8) / 0.35) * 20) / 20]),
    });
  return C;
}
function disposeWorld() {
  world.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material && o.material.userData && o.material.userData.own) o.material.dispose();
  });
  world.clear();
}
// the materials and textures a course's world uses (number boards, the banner, per-course fence materials…)
function worldStuff() {
  const M = new Set(),
    T = new Set();
  world.traverse(o => {
    if (!o.material) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      M.add(m);
      for (const k in m) if (m[k] && m[k].isTexture) T.add(m[k]);
    }
  });
  return { M, T };
}
function loadCourse(sel) {
  const t0 = performance.now(),
    old = worldStuff();
  disposeWorld();
  setCourse(courseFor(sel));
  buildTerrain();
  buildFences();
  if (window.__qready) applyQuality();
  if (typeof applyAtmos === 'function') applyAtmos();
  best = loadBest();
  // free what the old course used and this one doesn't (each course made its own number boards, banner and
  // materials, and they piled up on the graphics card; anything shared that's freed here is simply sent again if a
  // later course uses it)
  {
    const now = worldStuff();
    old.M.forEach(m => now.M.has(m) || m.dispose());
    old.T.forEach(t => now.T.has(t) || t.dispose());
  }
  window.__mapDirty = true;
  console.log('course', COURSE.key, NF, 'fences', Math.round(LEN), 'm', Math.round(performance.now() - t0), 'ms');
}
let courseSel = { mode: 'classic', seed: 1000 + ((Math.random() * 9000) | 0), diff: 'intermediate' };
try {
  const s = JSON.parse(localStorage.getItem(RK('xc-course')));
  if (s && s.mode) courseSel = Object.assign(courseSel, s);
} catch (e) {}
courseSel.diff = lvKey(courseSel.diff);
loadCourse(courseSel);
