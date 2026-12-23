import * as T from './engine.js';
import { material, surface, canvasMap } from './parts.js';

// Radius and offset from the centre plane, in mm. The main rain channels
// are recessed in the section, so they also catch light at grazing angles.
const half = [
  [172,66], [177,74], [181,77], [190,79], [211,83], [234,84.5],
  [252,84], [267,82], [280,79], [288,73], [292,67], [294,58],
  [294.6,46], [293,44], [288.5,43], [288.5,39], [294.8,37],
  [295,4], [289,2.5], [289,0],
];
const profile = half.concat(half.slice(0,-1).reverse().map(([r,z]) => [r,-z]));

// Along the rounded shoulder use arc length for UVs. Continue the tread
// pitch onto the shoulder, with finer raised mould lines on the sidewalls.
const arc = [0];
for (let i = 1; i < profile.length; i++) {
  const [r,z] = profile[i], [pr,pz] = profile[i-1];
  arc.push(arc[i-1] + Math.hypot(r-pr,z-pz));
}

function rubber() {
  const w = 384, h = 768;
  const height = new Float32Array(w*h);
  const map = canvasMap(w,h,ctx => {
    const img = ctx.createImageData(w,h);
    const line = (d,width) => Math.max(0,Math.min(1,width+.5-Math.abs(d)));
    const pitch = u => Math.abs(u - Math.round(u)) * 28;
    let seed = 1992;
    for (let j=0; j<h; j++) {
      const v = 1-(j+.5)/h;
      const d = Math.min(v,1-v) * arc.at(-1);
      const shoulder = d - arc[9], outer = d < arc[13];
      const groove = Math.max(line(d-(arc[14]+arc[15])/2, 5.2),
        line(d-arc[19], 6.3));
      for (let i=0; i<w; i++) {
        const k = j*w+i;
        seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
        const noise = seed / 4294967296 - .5;
        let shade = 39, relief = 0;
        if (shoulder > -8) {
          const phase = 6*i/w + (v < .5 ? .35 : 0) + (outer ? 0 : .32)
            + .012*shoulder + .065*Math.sin(.32*shoulder);
          const cut = line(pitch(phase),outer ? 1.65 : 1.1);
          const sipe = line(pitch(phase+.5),.39);
          const fade = Math.min(1,(shoulder+8)/9);
          shade += fade * (7 - 23*cut - 10*sipe - 24*groove);
          relief = -fade * (1.25*cut + .42*sipe);
        } else {
          const rings = line(d-17,1) + line(d-22,.55) + line(d-79,.75) + line(d-84,1);
          const rib = d > 87 && d < 108 ? line(pitch(78*i/w+.08*d),3) : 0;
          shade += 4*rings + 2* rib - 10*Math.max(0,1-d/18);
          relief = .29*rings + .13*rib;
        }
        height[k] = relief + noise*.07;
        const value = Math.max(14,shade + 4*noise);
        img.data[4*k] = value;
        img.data[4*k+1] = value;
        img.data[4*k+2] = value+1;
        img.data[4*k+3] = 255;
      }
    }
    ctx.putImageData(img,0,0);
  });
  const normalMap = canvasMap(w,h,ctx => {
    const img = ctx.createImageData(w,h);
    for (let j=0; j<h; j++) for (let i=0; i<w; i++) {
      const k = j*w+i;
      const x = height[j*w+(i+w-1)%w] - height[j*w+(i+1)%w];
      const y = height[Math.min(k+w,height.length-1)] - height[Math.max(k-w,0)];
      const scale = 127 / Math.hypot(x,y,1);
      img.data[4*k] = 128+x*scale;
      img.data[4*k+1] = 128+y*scale;
      img.data[4*k+2] = 128+scale;
      img.data[4*k+3] = 255;
    }
    ctx.putImageData(img,0,0);
  },false);
  for (const tex of [map,normalMap]) {
    tex.wrapS = T.RepeatWrapping;
    tex.repeat.x = 11;
  }
  return material(0xffffff,.79,0,{map,normalMap});
}

export function tyre(wheel) {
  const n = 128;
  const tyre = surface(wheel,n,profile.length-1,(u,v) => {
    const [r,z] = profile[Math.round(v*(profile.length-1))];
    const a = -2*Math.PI*u;
    const y = r*Math.sin(a);
    // Blend into the 277 mm loaded radius with a continuous slope.
    const crown = Math.abs(z) <= 44 ? Math.max(0,294.7-r) : 0;
    const lift = Math.max(0,-y-crown*Math.sin(a)-269);
    const loaded = lift >= 16 ? -277-crown*Math.sin(a) : y + lift*lift/32;
    const flex = T.MathUtils.smoothstep(-Math.sin(a),.86,1)
      * Math.exp(-(((r-241)/31)**2));
    return [r*Math.cos(a)/1000, loaded/1000, z*(1+.054*flex)/1000];
  },rubber());
  tyre.name = 'opona';
  const {normal,uv} = tyre.geometry.attributes;
  const seam = new T.Vector3(), next = new T.Vector3();
  for (let j=0; j<profile.length; j++) {
    const start = j*(n+1);
    for (let i=0; i<=n; i++) uv.setY(start+i,arc[j]/arc.at(-1));
    seam.fromBufferAttribute(normal,start).add(next.fromBufferAttribute(normal,start+n)).normalize();
    for (const i of [start,start+n]) normal.setXYZ(i,seam.x,seam.y,seam.z);
  }
  return tyre;
}
