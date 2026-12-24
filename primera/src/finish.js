import * as T from './engine.js';
import { group, mesh, material, box, surface, canvasMap, tube, removeNamed } from './parts.js';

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
  const decal = { map,transparent:true,depthWrite:false };
  const mat = facing>0 ? material(0xffffff,.27,.37,decal) : new T.MeshBasicMaterial(decal);
  const obj = surface(parent, 16, 1, (u,v) => {
    const dz = (.5-u)*width*facing;
    return [x+angle*dz-.1*dz*dz, y+(v-.5)*height, z+dz];
  },mat);
  obj.name = label;
}

// Original outlines in millimetres. The small badge uses the same squared
// bowls and wide strokes as the model script, not a system font.
function badge(parent, label, centre, chrome, backing) {
  const bowl = [[0,0],[0,23],[26,23],[30,23,30,19],[30,12],[30,8,26,8]];
  const letters = {
    P: [[...bowl,[5,8],[5,0]], [[5,12],[23,12],[25,12,25,14],[25,17],[25,19,23,19],[5,19]]],
    R: [[...bowl,[23,8],[31,0],[24,0],[16,8],[5,8],[5,0]]],
    I: [[[0,0],[0,23],[5,23],[5,0]]],
    M: [[[0,0],[0,23],[8,23],[18,6],[28,23],[36,23],[36,0],[31,0],
      [31,18],[20,0],[16,0],[5,18],[5,0]]],
    E: [[[0,0],[0,23],[27,23],[27,19],[5,19],[5,14],[26,14],[26,10],[5,10],[5,4],[27,4],[27,0]]],
    A: [[[0,0],[14,23],[21,23],[35,0],[29,0],[26,5],[9,5],[6,0]],[[11.5,9],[23.5,9],[17.5,19]]],
    2: [[[0,0],[0,8],[0,14,6,14],[20,14],[22,14,22,16],[22,17],[22,19,20,19],
      [7,19],[5,19,5,17],[5,16.5],[0,16.5],[0,18],[0,23,5,23],[22,23],[27,23,27,18],
      [27,15],[27,10,22,10],[8,10],[5,10,5,7],[5,4],[27,4],[27,0]]],
    '.': [[[0,0],[0,5],[5,5],[5,0]]],
    0: [[[0,6],[0,0,6,0],[21,0],[27,0,27,6],[27,17],[27,23,21,23],[6,23],[0,23,0,17]],
      [[5,7],[5,16],[5,19,8,19],[19,19],[22,19,22,16],[22,7],[22,4,19,4],[8,4],[5,4,5,7]]],
    D: [[[0,0],[0,23],[22,23],[30,23,30,15],[30,8],[30,0,22,0]],
      [[5,4],[21,4],[25,4,25,8],[25,15],[25,19,21,19],[5,19]]],
  };
  letters.R.push(letters.P[1]);
  let cursor = 0;
  function draw(path,points) {
    path.moveTo(cursor+points[0][0],points[0][1]);
    for (const [x,y,x2,y2] of points.slice(1)) {
      if (x2===undefined) path.lineTo(cursor+x,y);
      else path.quadraticCurveTo(cursor+x,y,cursor+x2,y2);
    }
    path.closePath();
    return path;
  }
  const shapes=[];
  for (const ch of label) {
    if(ch===' ') { cursor+=5; continue; }
    const [outer,hole]=letters[ch];
    const shape=draw(new T.Shape(),outer);
    if(hole) shape.holes.push(draw(new T.Path(),hole));
    shapes.push(shape);
    cursor+=Math.max(...outer.map(v=>v[0]))+3.4;
  }
  const g=group(parent,label);
  // Follow the shallow crown across the lid rather than using one
  // straight baseline that lifts the ends off the paint.
  for(const [mat,offset,depth,bevel] of [[backing,-2.6,3.4,1.05],[chrome,1.2,2.4,.42]]) {
    const geo=new T.ExtrudeGeometry(shapes,{depth,bevelSize:bevel,bevelThickness:.48,
      bevelSegments:2,curveSegments:4});
    const p=geo.attributes.position;
    for(let i=0;i<p.count;i++) {
      const z=centre+(cursor-3.4)/2-p.getX(i), y=851+p.getY(i);
      const x=2138.8-.061*(Math.abs(z)-380) + .025*(y-851);
      p.setXYZ(i,(x+offset+p.getZ(i))/1000,y/1000,z/1000);
    }
    geo.computeVertexNormals();
    mesh(g,geo,mat);
  }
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
  const face=material(0xf3f5f7,.26,.49);
  badge(g,'PRIMERA',462,face,black);
  badge(g,'2.0 D',-502,face,black);

  // The diesel's plain tailpipe turns down before the rolled end.
  const pipe=material(0x787471,.52,.56,{side:T.DoubleSide});
  const bore=material(0x101010,.93,0,{side:T.DoubleSide});
  const profile=[[2.01,.243,.023,0],[2.068,.236,.023,.19],[2.111,.224,.023,.32],
    [2.158,.206,.023,.375],[2.159,.206,.021,.375],[2.158,.206,.020,.375]];
  for (const [mat,rows] of [[pipe,profile],[bore,[profile.at(-1),[2.113,.224,.020,.32],[2.11,.224,0,.32]]]]) {
    surface(g,32,rows.length-1,(u,v)=>{
      const [x,y,r,bend]=rows[Math.round(v*(rows.length-1))];
      const a=2*Math.PI*u;
      return [x+r*Math.sin(bend)*Math.cos(a), y+r*Math.cos(bend)*Math.cos(a),-.30+r*Math.sin(a)];
    },mat);
  }
}
