// sample the game's horse SDF (current breed = thoroughbred) on a fine grid, narrow-band, and save it
import { chromium } from '/home/claude/ridgeline-xc/node_modules/playwright/index.mjs';import fs from 'fs';
const H=+process.argv[2]||.008;
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome'});const p=await b.newPage();
await p.goto('http://localhost:8788/');for(let i=0;i<200;i++){if(await p.evaluate(()=>window.__game&&__game.mode).catch(()=>0)==='menu')break;await p.waitForTimeout(300)}
const meta=await p.evaluate(()=>{let bb=[1e9,1e9,1e9,-1e9,-1e9,-1e9];for(const g of GRP)for(let i=0;i<3;i++){bb[i]=Math.min(bb[i],g.bb[i]);bb[i+3]=Math.max(bb[i+3],g.bb[i+3])}return bb});
const x0=meta[0]-.04,y0=-.02,z0=meta[2]-.04,nx=Math.ceil((meta[3]+.04-x0)/H)+1,ny=Math.ceil((meta[4]+.04-y0)/H)+1,nz=Math.ceil((meta[5]+.04-z0)/H)+1;
console.log('grid',nx,ny,nz,nx*ny*nz);const out=Buffer.alloc(nx*ny*nz*4);const t0=Date.now();
for(let k=0;k<nz;k+=8){const b64=await p.evaluate(([x0,y0,z0,nx,ny,nz,H,k0])=>{const k1=Math.min(nz,k0+8),F=new Float32Array(nx*ny*(k1-k0));let i=0;
   // narrow band: coarse test every 3 cells, fine only near the surface
   for(let k=k0;k<k1;k++)for(let j=0;j<ny;j++){let a=0;while(a<nx){const d=SDF(x0+a*H,y0+j*H,z0+k*H);if(d>3.5*H){const s=Math.max(1,Math.floor(d/H)-2);for(let q=0;q<s&&a<nx;q++,a++)F[i++]=d-q*H;continue}F[i++]=d;a++}}
   const u=new Uint8Array(F.buffer);let s='';for(let q=0;q<u.length;q+=8192)s+=String.fromCharCode.apply(null,u.subarray(q,q+8192));return btoa(s)},[x0,y0,z0,nx,ny,nz,H,k]);
  Buffer.from(b64,'base64').copy(out,k*nx*ny*4)}
console.log('sampled in',(Date.now()-t0)/1000,'s');
fs.writeFileSync('field.bin',out);fs.writeFileSync('field.json',JSON.stringify({x0,y0,z0,nx,ny,nz,H}));await b.close();
