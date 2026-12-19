// Offline, deterministic leather relief. Run with node scripts/bake-skate-grain.mjs.
// All lattice periods wrap so the texture can cross a hide's UV seam.
import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const out = fileURLToPath(new URL("../apps/public/src/landing/assets/leather/", import.meta.url));
await mkdir(out, { recursive: true });
const n = 2048;
const height = new Float32Array(n*n);
const color = Buffer.alloc(n*n);
const packed = Buffer.alloc(n*n*3);
const normal = Buffer.alloc(n*n*3);
const mix = (a,b,t) => a+(b-a)*t;
const ease = t => t*t*(3-2*t);
const byte = x => Math.min(255, Math.max(0, Math.round(x)));
function hash(i,j,k) {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + k;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0)/4294967296;
}
function noise(x,y,f) {
  x *= f; y *= f;
  const a = Math.floor(x), b = Math.floor(y);
  const s = ease(x-a), t = ease(y-b);
  const value = (i,j) => hash((i+f)%f, (j+f)%f, f);
  return mix(mix(value(a,b), value(a+1,b), s), mix(value(a,b+1), value(a+1,b+1), s), t);
}
function pebble(u,v,num) {
  const x = u*num, y = v*num;
  let d = 10, next = 10;
  for (let j = Math.floor(y)-1; j <= Math.floor(y)+1; j++) {
    for (let i = Math.floor(x)-1; i <= Math.floor(x)+1; i++) {
      const a = (i+num)%num, b = (j+num)%num;
      const dx = x-i-hash(a,b,398), dy = y-j-hash(a,b,785);
      const dist = Math.sqrt(dx*dx+dy*dy);
      if (dist < d) { next = d; d = dist; }
      else next = Math.min(next,dist);
    }
  }
  return 1-Math.exp(-5*(next-d));
}
for (let y=0; y<n; y++) for (let x=0; x<n; x++) {
  const u=x/n, v=y/n, i=y*n+x;
  const warp = (noise(u,v,12)-0.5)*0.029 + (noise(v,u,76)-0.5)*0.002;
  const ridge = pebble(u+warp,v+warp*0.7,66);
  const grain = pebble(u-warp*0.43,v+warp*0.55,148);
  const valley = Math.exp(-Math.pow((noise(u+warp,v,28)-0.49)*22,2));
  const pore = Math.pow(noise(u,v,600),11);
  const h = 0.24*ridge + 0.19*grain + 0.18*noise(u,v,254) + 0.12*noise(u,v,48)
    + 0.16*noise(u,v,9) + 0.065*hash(x,y,42) - 0.10*valley - 0.45*pore;
  height[i]=h;
  color[i]=byte(240 + h*23 + 4*noise(v,u,14));
  packed[i*3]=byte(214 + 68*h - 50*pore); // AO
  packed[i*3+1]=byte(251 - h*65 + 11*valley + 14*noise(u,v,17)); // roughness
  packed[i*3+2]=byte(255*h); // height
}
const at = (x,y) => height[(y & (n-1))*n+(x & (n-1))];
for (let y=0; y<n; y++) for (let x=0; x<n; x++) {
  const i=(y*n+x)*3;
  const dx=(at(x-1,y)-at(x+1,y))*1.85;
  const dy=(at(x,y+1)-at(x,y-1))*1.85;
  const scale = 127 / Math.hypot(dx,dy,1);
  normal[i]=byte(128+dx*scale);
  normal[i+1]=byte(128+dy*scale);
  normal[i+2]=byte(128+scale);
}
async function bake(data, channels, width, name, quality) {
  await sharp(data,{raw:{width:n,height:n,channels}}).resize(width)
    .webp({quality,effort:5,smartSubsample:true}).toFile(out+name+".webp");
}
await bake(color,1,1024,"albedo",90);
await bake(packed,3,1024,"ao-roughness-height",91);
await bake(normal,3,2048,"normal",88);
await bake(normal,3,1024,"normal-small",89);
