// Ridgeline Cross-Country — Course layouts: Classic, seeded generator, terrain height.
// Scripts load in order (1-…8) and share one scope; see README.
/* ---------- course: classic layout + seeded generator ---------- */
const CLASSIC={key:'classic',name:'Classic course',diff:'normal',HO:[0,0,0,0],water:6,
  CP:[[0,-150],[90,-168],[168,-118],[198,-30],[160,48],[188,128],[118,188],[28,150],[-42,188],[-130,168],[-188,92],[-150,12],[-190,-70],[-122,-140],[-60,-112]],
  FDEF:[['log',.8],['rails',.9],['coop',.9],['hedge',1],['barrels',.9],['table',1],['log',.8],['wall',1.05],['brush',1.1],['rails',1.05],['coop',1.05],['hedge',1.15]]};
CLASSIC.fenceU=CLASSIC.FDEF.map((_,i)=>(i+1)/13+.012);CLASSIC.labels=CLASSIC.FDEF.map((_,i)=>''+(i+1));
const FTYPES=['log','rails','coop','hedge','barrels','table','wall','brush'];
const DIFF={easy:{n:8,R:125,h:[.6,.85],minR:26,combos:0,label:'Easy'},normal:{n:12,R:165,h:[.8,1.1],minR:20,combos:1,label:'Normal'},hard:{n:15,R:192,h:[.95,1.25],minR:15,combos:2,label:'Hard'}};
function genCourse(seed,dk){const D=DIFF[dk]||DIFF.normal;
  for(let at=0;at<60;at++){const rnd=mulberry(seed*7919+at*1013+dk.length*31);
    const N=10+(rnd()*6|0),rot=rnd()*TAU;let rad=[];for(let i=0;i<N;i++)rad.push(D.R*(.68+.64*rnd()));
    rad=rad.map((r,i)=>(r*2+rad[(i+1)%N]+rad[(i+N-1)%N])/4);
    const CP=rad.map((r,i)=>{const a=rot+i/N*TAU+(rnd()-.5)*.3;return[Math.cos(a)*r,Math.sin(a)*r]});
    if(Math.max(...CP.map(p=>Math.hypot(p[0],p[1])))>232)continue;
    const cv=new THREE.CatmullRomCurve3(CP.map(p=>new V3(p[0],0,p[1])),true,'centripetal'),L=cv.getLength(),M=Math.ceil(L/4),P=[];
    for(let i=0;i<M;i++)P.push(cv.getPointAt(i/M));
    const RC=P.map((b,i)=>{const a=P[(i+M-2)%M],c=P[(i+2)%M],ab=a.distanceTo(b),bc=b.distanceTo(c),ca=c.distanceTo(a),q=(ab+bc+ca)/2;return ab*bc*ca/(4*Math.sqrt(Math.max(1e-9,q*(q-ab)*(q-bc)*(q-ca))))});
    if(Math.min(...RC)<D.minR)continue;
    const rcAt=u=>RC[Math.floor(frac(u)*M)%M],straight=(u,len)=>{let m=1e9;for(let d=-8;d<=len;d+=4)m=Math.min(m,rcAt(u+d/L));return m};
    // jump "units": a single fence or an a/b combination one long stride apart
    const units=D.n-D.combos,u0=75/L,u1=1-60/L,FD=[],FU=[],LB=[];let prevT='';const comboAt=new Set();
    while(comboAt.size<D.combos)comboAt.add(1+(rnd()*(units-2)|0));
    let ok=true,num=0;
    for(let k=0;k<units;k++){let u=u0+(k+.5)/units*(u1-u0),bestU=u,bestS=-1;
      for(let d=-14;d<=14;d+=2){const uu=u+d/L,sc=straight(uu,comboAt.has(k)?20:4);if(sc>bestS){bestS=sc;bestU=uu}}
      if(bestS<30){ok=false;break}num++;
      const pick=()=>{let t;do t=FTYPES[rnd()*FTYPES.length|0];while(t===prevT);prevT=t;return t};
      const hh=()=>Math.round(lerp(D.h[0],D.h[1],Math.min(1,k/units*.6+rnd()*.45))*20)/20;
      if(comboAt.has(k)){const t=rnd()<.5?'rails':pick(),h=hh();FD.push([t,h],[rnd()<.5?t:'log',h]);FU.push(bestU,bestU+16/L);LB.push(num+'a',num+'b')}
      else{FD.push([pick(),hh()]);FU.push(bestU);LB.push(''+num)}}
    if(!ok)continue;
    // water: the single fence with the straightest run after it, in the middle part of the course
    let w=-1,ws=0;FU.forEach((u,i)=>{if(LB[i].length>2||/[ab]/.test(LB[i])||u<.3||u>.8)return;const nx=FU[i+1]??1;if((nx-u)*L<42)return;const sc=straight(u,28);if(sc>ws){ws=sc;w=i}});
    if(w<0)continue;FD[w]=['log',Math.min(FD[w][1],.85)];
    return{key:'',diff:dk,CP,FDEF:FD,fenceU:FU,labels:LB,water:w,HO:[rnd()*6,rnd()*6,rnd()*6,rnd()*6]}}
  return Object.assign({},CLASSIC)}
let COURSE=CLASSIC,curve,LEN,FDEF,NF,fenceU,pondC,PY,WATER_Y,HO=[0,0,0,0],best=null;const POND_R=10,SAMP=[],BIN=16,bins=new Map(),bk=(x,z)=>Math.floor(x/BIN)+','+Math.floor(z/BIN);
function H0(x,z){let h=4.5*Math.sin(x*.011+.4+HO[0])*Math.cos(z*.009+HO[1])+2*Math.sin(x*.029+1.3+HO[2])*Math.sin(z*.025+.7+HO[3])+.7*Math.sin(x*.07+z*.05+HO[1])+.25*Math.sin(x*.19-z*.17);
  const r=Math.hypot(x,z);h+=sstep(250,430,r)*55*(.6+.4*Math.sin(Math.atan2(z,x)*5+1));return h}
const inPond=(x,z)=>Math.hypot(x-pondC.x,z-pondC.z)<POND_R*1.25&&H(x,z)<WATER_Y-.05;
function H(x,z){let h=H0(x,z);const d=Math.hypot(x-pondC.x,z-pondC.z);if(d<POND_R*1.6)h=lerp(h,PY-.9,1-sstep(POND_R*.55,POND_R*1.5,d));return h}
function setCourse(C){COURSE=C;HO=C.HO;curve=new THREE.CatmullRomCurve3(C.CP.map(p=>new V3(p[0],0,p[1])),true,'centripetal');LEN=curve.getLength();
  FDEF=C.FDEF;NF=FDEF.length;fenceU=C.fenceU;pondC=curve.getPointAt(frac(fenceU[C.water]+13/LEN));PY=H0(pondC.x,pondC.z);WATER_Y=PY-.35;
  SAMP.length=0;bins.clear();const n=Math.ceil(LEN/2);for(let i=0;i<n;i++){const p=curve.getPointAt(i/n);SAMP.push([p.x,p.z])}
  for(const s of SAMP){const k=bk(s[0],s[1]);if(!bins.has(k))bins.set(k,[]);bins.get(k).push(s)}}
function trackDist(x,z){let m=1e9;const bx=Math.floor(x/BIN),bz=Math.floor(z/BIN);
  for(let a=-1;a<2;a++)for(let b=-1;b<2;b++){const L=bins.get((bx+a)+','+(bz+b));if(L)for(const s of L){const d=(s[0]-x)**2+(s[1]-z)**2;if(d<m)m=d}}
  return Math.sqrt(m)}
const world=new THREE.Group();scene.add(world);
let GRASS=null;
const TREES=[],TB=10,tgrid=new Map();

