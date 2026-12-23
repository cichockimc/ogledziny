import * as T from './engine.js';
import { group, material, box, surface, canvasMap, tube, removeNamed } from './parts.js';

function lettering(parent, label, width, height, x, y, z, facing, angle = 0) {
  const map = canvasMap(1024, 192, (ctx, w, h) => {
    ctx.font = 'bold 164px Arial, sans-serif';
    ctx.textBaseline = 'middle';
    const letters = Array.from(label);
    const advance = letters.reduce((sum,l)=>sum+ctx.measureText(l).width,0);
    const spacing = advance * .035;
    ctx.scale((w-24) / (advance+spacing*(letters.length-1)),1);
    let left = 12;
    const gradient = ctx.createLinearGradient(0, 26, 0, h - 30);
    ['#ffffff','#bfc4cc','#ffffff','#9699a0'].forEach((v,i)=>gradient.addColorStop(i/3,v));
    for (const letter of letters) {
      ctx.lineWidth = 12;
      ctx.strokeStyle = '#19171b';
      ctx.strokeText(letter,left,102);
      ctx.fillStyle = gradient;
      ctx.fillText(letter,left,98);
      left += ctx.measureText(letter).width + spacing;
    }
  });
  const mat = new T.MeshBasicMaterial({map,transparent:true,depthWrite:false});
  const obj = surface(parent, 16, 1, (u,v) => {
    const dz = (.5-u)*width*facing;
    return [x+angle*dz-.1*dz*dz, y+(v-.5)*height, z+dz];
  },mat);
  obj.name = label;
}

export function finish(car) {
  const g = group(car,'oznaczenia');
  const chrome = material(0xddddde,.21,.73);
  const black = material(0x15151b,.43);
  removeNamed(car,'znaczek_przod','znaczek_tyl','wydech');
  for (const [side,x,y,r] of [[-1,-2.148,.591,.035],[1,2.15,.862,.028]]) {
    const ring = Array.from({length:49}, (_,i) => {
      const a = i*Math.PI/24;
      return [x,y+r*Math.cos(a),r*Math.sin(a)];
    });
    tube(g, ring,.0045,chrome,10);
    box(g,[x+.004*side,y,0],[.009,r*.78,r*2.68],chrome,.003);
    box(g,[x+.009*side,y,0],[.003,r*.64,r*2.56],black,.001);
    lettering(g,'NISSAN',r*2.44,r*.55,x+.012*side,y,0,side);
  }
  lettering(g,'PRIMERA',.209,.034,2.137,.861,.459,1,-.075);
  lettering(g,'2.0 D',.099,.034,2.133,.861,-.501,1,.085);
  const pipe = material(0x898582,.46,.64,{side:T.DoubleSide});
  const bore = material(0x151414,.93,0,{side:T.DoubleSide});
  for (const [r0,r1,x0,x1,mat] of [[.023,.023,2.02,2.176,pipe],[.023,.02,2.176,2.176,pipe],[.02,.02,2.176,2.10,bore],[.02,0,2.10,2.10,bore]]) {
    surface(g,32,1,(u,v)=>{
      const a = 2*Math.PI*u, r = r0+(r1-r0)*v;
      return [x0+v*(x1-x0),.266+r*Math.cos(a),-.30+r*Math.sin(a)];
    },mat);
  }
}

