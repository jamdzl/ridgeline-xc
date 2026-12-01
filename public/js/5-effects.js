// Ridgeline Cross-Country — Particles, hoofprints, road apples, audio.
// Scripts load in order (1-…8) and share one scope; see README.
/* ---------- particles ---------- */
const PN=400,pgeo=new THREE.BufferGeometry(),ppos=new Float32Array(PN*3),pcol=new Float32Array(PN*3),pv=[];
pgeo.setAttribute('position',new THREE.BufferAttribute(ppos,3));pgeo.setAttribute('color',new THREE.BufferAttribute(pcol,3));
for(let i=0;i<PN;i++){pv.push({life:0,x:0,y:-999,z:0,vx:0,vy:0,vz:0});ppos[i*3+1]=-999}
const pts=new THREE.Points(pgeo,new THREE.PointsMaterial({size:.22,vertexColors:true,transparent:true,opacity:.8,depthWrite:false}));pts.frustumCulled=false;scene.add(pts);
let pi=0;function emit(x,y,z,n,col,spd,up){const c=new THREE.Color(col);for(let k=0;k<n;k++){const p=pv[pi];pi=(pi+1)%PN;
  Object.assign(p,{life:.6+Math.random()*.6,x,y,z,vx:(Math.random()-.5)*spd,vy:up*(.5+Math.random()),vz:(Math.random()-.5)*spd});pcol.set([c.r,c.g,c.b],((pi+PN-1)%PN)*3)}}
function stepParticles(dt){for(let i=0;i<PN;i++){const p=pv[i];if(p.life<=0){ppos[i*3+1]=-999;continue}
  p.life-=dt;p.vy-=9*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;ppos.set([p.x,p.y,p.z],i*3)}
  pgeo.attributes.position.needsUpdate=true;pgeo.attributes.color.needsUpdate=true}

/* ---------- hoofprints ---------- */
const UP=new V3(0,1,0),_hv=new V3(),_hn=new V3(),_hq=new THREE.Quaternion();const PRINTS=[];let printI=0;
{const cv=document.createElement('canvas');cv.width=cv.height=64;const g=cv.getContext('2d');g.fillStyle='#000';g.beginPath();g.ellipse(32,34,22,26,0,0,TAU);g.fill();
 g.globalCompositeOperation='destination-out';g.beginPath();g.ellipse(32,40,11,16,0,0,TAU);g.fill();g.fillRect(26,44,12,20);
 const tex=new THREE.CanvasTexture(cv),geo=new THREE.PlaneGeometry(.17,.19).rotateX(-Math.PI/2);
 for(let i=0;i<260;i++){const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({map:tex,color:'#2b2016',transparent:true,opacity:0,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));m.visible=false;m.renderOrder=1;scene.add(m);PRINTS.push(m)}}
function hoofPrint(x,z,yaw,op){const m=PRINTS[printI];printI=(printI+1)%PRINTS.length;const y=groundAt(x,z);
  const e=.4;m.position.set(x,y+.012,z);_hn.set(H(x-e,z)-H(x+e,z),2*e,H(x,z-e)-H(x,z+e)).normalize();m.quaternion.setFromUnitVectors(UP,_hn).multiply(_hq.setFromAxisAngle(UP,yaw+Math.PI));
  m.material.opacity=op;m.visible=true}
/* ---------- road apples ---------- */
const APPLES=[],_ap=new V3();let appleI=0;
{const geo=new THREE.DodecahedronGeometry(.05,1),mat=new THREE.MeshStandardMaterial({color:'#5e4b2b',roughness:.8});
 for(let i=0;i<64;i++){const m=new THREE.Mesh(geo,mat);m.visible=false;m.castShadow=true;scene.add(m);APPLES.push({m,v:new V3(),live:false})}}
function dropApple(p,vx,vz){const a=APPLES[appleI];appleI=(appleI+1)%APPLES.length;a.m.position.copy(p);a.v.set(vx+(Math.random()-.5)*.4,-.4,vz+(Math.random()-.5)*.4);
  a.live=true;a.m.visible=true;a.m.scale.setScalar(.85+Math.random()*.35);a.m.rotation.set(Math.random()*3,Math.random()*3,0)}
function stepApples(dt){for(const a of APPLES){if(!a.live)continue;a.v.y-=12*dt;a.m.position.addScaledVector(a.v,dt);const g=groundAt(a.m.position.x,a.m.position.z)+.04*a.m.scale.x;
  if(a.m.position.y<=g){a.m.position.y=g;if(a.v.y<-1.5)snd('plop',Math.min(1,-a.v.y/5));a.v.set(a.v.x*.25,-a.v.y*.15,a.v.z*.25);if(Math.abs(a.v.y)<.35){a.live=false;a.m.scale.y*=.8}}}}
/* ---------- audio: layered, surface-aware hoofbeats + breath, wind and birds ---------- */
let AC=null,muted=false,noiseBuf=null,MASTER=null,VERB=null,windG=null,windF=null,nextBird=0,nextSnort=0;
function audio(){if(AC)return;try{AC=new(window.AudioContext||window.webkitAudioContext)();
  const L=AC.sampleRate*2;noiseBuf=AC.createBuffer(1,L,AC.sampleRate);const d=noiseBuf.getChannelData(0);for(let i=0;i<L;i++)d[i]=Math.random()*2-1;
  const comp=AC.createDynamicsCompressor();comp.threshold.value=-14;comp.ratio.value=3;comp.connect(AC.destination);
  MASTER=AC.createGain();MASTER.gain.value=muted?0:.9;MASTER.connect(comp);
  // short outdoor reflection tail
  const ir=AC.createBuffer(2,AC.sampleRate*.7|0,AC.sampleRate);for(let c=0;c<2;c++){const b=ir.getChannelData(c);for(let i=0;i<b.length;i++)b[i]=(Math.random()*2-1)*Math.pow(1-i/b.length,3.2)*.6}
  VERB=AC.createConvolver();VERB.buffer=ir;const vg=AC.createGain();vg.gain.value=.16;VERB.connect(vg);vg.connect(MASTER);
  // wind bed, rises with speed
  const ws=AC.createBufferSource();ws.buffer=noiseBuf;ws.loop=true;windF=AC.createBiquadFilter();windF.type='lowpass';windF.frequency.value=300;windF.Q.value=.4;
  windG=AC.createGain();windG.gain.value=.015;ws.connect(windF);windF.connect(windG);windG.connect(MASTER);ws.start()}catch(e){AC=null}}
function out(node,wet=.5,pan=0){let n=node;if(AC.createStereoPanner&&pan){const p=AC.createStereoPanner();p.pan.value=clamp(pan,-1,1);n.connect(p);n=p}n.connect(MASTER);if(wet&&VERB){const w=AC.createGain();w.gain.value=wet;n.connect(w);w.connect(VERB)}}
function env(g,t,a,peak,dec){g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(.0002,peak),t+a);g.gain.exponentialRampToValueAtTime(.0001,t+a+dec)}
function noiseHit(t,type,f,q,peak,dec,pan=0,wet=.4,a=.003){const s=AC.createBufferSource();s.buffer=noiseBuf;const fl=AC.createBiquadFilter();fl.type=type;fl.frequency.value=f;fl.Q.value=q;const g=AC.createGain();
  s.connect(fl);fl.connect(g);out(g,wet,pan);env(g,t,a,peak,dec);s.start(t,Math.random()*1.5);s.stop(t+a+dec+.05);return fl}
function tone(t,type,f0,f1,peak,dec,pan=0,wet=.3,a=.004){const o=AC.createOscillator();o.type=type;o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+a+dec);
  const g=AC.createGain();o.connect(g);out(g,wet,pan);env(g,t,a,peak,dec);o.start(t);o.stop(t+a+dec+.05)}
// one hoof strike: deep body thump + surface layer (packed dirt crunch, soft turf, or water)
function hoof(surface,I,front){if(!AC||muted)return;const t=AC.currentTime+Math.random()*.012,r=1+(Math.random()-.5)*.16,v=I*(.85+Math.random()*.3),pan=(Math.random()-.5)*.2;
  if(surface==='water'){noiseHit(t,'lowpass',700*r,.7,.5*v,.28,pan,.5,.01);noiseHit(t+.03,'bandpass',2200*r,1,.12*v,.18,pan,.5);tone(t,'sine',90*r,45,.35*v,.12,pan);return}
  tone(t,'sine',(front?96:84)*r,(front?48:42),.95*v,.15,pan,.25);           // chest-deep thump
  tone(t,'triangle',190*r,110,.18*v,.06,pan,.2);
  if(surface==='dirt'){noiseHit(t,'bandpass',420*r,1.1,.55*v,.09,pan);noiseHit(t,'highpass',2600*r,.5,.1*v,.03,pan,.2)}   // packed track: knock + grit
  else{noiseHit(t,'bandpass',260*r,.9,.45*v,.11,pan);noiseHit(t+.008,'bandpass',1300*r,.6,.05*v,.07,pan,.2)}            // turf: soft thud + grass swish
}
// breathing locked to the stride at canter/gallop (horses exhale once per stride)
function breath(I,exhale){if(!AC||muted)return;const t=AC.currentTime;
  if(exhale){noiseHit(t,'bandpass',360,.8,.3*I,.22,0,.15,.025);noiseHit(t,'bandpass',950,1.4,.09*I,.15,0,.1,.02);
    if(I>.9){tone(t,'sine',96,58,.16*(I-.6),.1,0,.1,.01);noiseHit(t+.02,'bandpass',600,3,.05*I,.08,0,.05,.005)}}   // chest grunt + nostril flutter at full gallop
  else noiseHit(t,'bandpass',1150,1.2,.07*I,.12,0,.1,.04)}
function snort(){if(!AC||muted)return;const t=AC.currentTime;for(let i=0;i<6;i++)noiseHit(t+i*.035,'bandpass',520+Math.random()*200,1,.22*(1-i/7),.05,0,.3,.005);noiseHit(t+.2,'bandpass',300,.7,.15,.35,0,.3,.02)}
function bird(){if(!AC||muted)return;const t=AC.currentTime,pan=(Math.random()-.5)*1.6,b=2600+Math.random()*1600,n=2+Math.random()*4|0;
  for(let i=0;i<n;i++)tone(t+i*.11,'sine',b*(1+(i%2)*.18),b*(.85+Math.random()*.4),.025,.07,pan,.6,.01)}
function audioTick(dt,speed,idle,riding){if(!AC)return;MASTER.gain.value=muted?0:.9;const t=AC.currentTime;
  windG.gain.setTargetAtTime(.007+sstep(2,15,speed)*.06,t,.3);windF.frequency.setTargetAtTime(250+speed*55,t,.3);
  if(T>nextBird){nextBird=T+3+Math.random()*7;if(!riding||speed<9)bird()}
  if(idle&&T>nextSnort){if(nextSnort)snort();nextSnort=T+7+Math.random()*8}}
// UI / event sounds
function snd(type,vol=1){if(!AC||muted)return;const t=AC.currentTime;
  if(type==='takeoff'){tone(t,'sine',80,40,1.1*vol,.2);noiseHit(t,'bandpass',300,.8,.5*vol,.12)}
  else if(type==='thud'){tone(t,'sine',70,34,1.3*vol,.26);noiseHit(t,'lowpass',380,.7,.7*vol,.2);noiseHit(t,'bandpass',1200,.6,.12*vol,.06)}
  else if(type==='knock'){tone(t,'triangle',210,150,.5*vol,.12);noiseHit(t,'bandpass',900,2,.4*vol,.08);tone(t+.04,'sine',70,40,.8*vol,.2)}
  else if(type==='splash'){noiseHit(t,'lowpass',900,.6,.7*vol,.55,0,.6,.01);noiseHit(t+.05,'bandpass',2500,.8,.25*vol,.4,0,.6)}
  else if(type==='snort')snort();
  else if(type==='plop'){tone(t,'sine',150,70,.35*vol,.09,0,.2);noiseHit(t,'lowpass',500,.7,.18*vol,.08,0,.2)}
  else{const f=type==='go'?880:type==='win'?660:type==='bad'?180:440,L=type==='win'?.5:.18;tone(t,'triangle',f,f*(type==='bad'?.8:1),.22*vol,L,0,.2,.01);
    if(type==='win'){tone(t+.15,'triangle',880,880,.2,.3,0,.3);tone(t+.3,'triangle',1100,1100,.2,.45,0,.3)}}}

