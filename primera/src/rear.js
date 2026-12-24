import * as T from './engine.js';
import { group, material, box, surface, canvasMap, tube, removeNamed } from './parts.js';

// One optical pattern in millimetres for the two mirror-image lamps.
// The horizontal flutes continue across the reversing light on the lid.
function optics() {
  const map = canvasMap(1152, 388, (c, w, h) => {
    c.scale(2, 2);
    c.translate(-300, 0);
    function band(top, bottom, colours) {
      const g = c.createLinearGradient(0, top, 0, bottom);
      colours.forEach((col, i) => g.addColorStop(i / (colours.length - 1), col));
      c.fillStyle = g;
      c.fillRect(300, top, w / 2, bottom - top);
    }
    band(0, 93, ['#502310', '#ec7016', '#ff9b24', '#ce5809', '#64240b']);
    band(93, 194, ['#680709', '#cc1017', '#e21621', '#bd0713', '#500306']);
    // Individual reflector chambers and the prismatic return strip.
    for (const [x, y, width, height] of [[695, 47, 86, 44],
      [427, 141, 74, 47], [514, 136, 44, 42], [693, 140, 100, 46]]) {
      c.save();
      c.translate(x, y);
      c.scale(width, height);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, '#4512096c');
      g.addColorStop(.36, '#fff4d440');
      g.addColorStop(.75, '#ffbc6622');
      g.addColorStop(1, '#310f0400');
      c.fillStyle = g;
      c.fillRect(-1, -1, 2, 2);
      c.restore();
    }
    // The fixed lower chambers have a coarser Fresnel pattern.
    for (let y = 96; y < 190; y+=8) {
      c.fillStyle='#52020b80';
      c.fillRect(568,y,270,3);
      c.fillStyle='#ffa48d60';
      c.fillRect(568,y+3,270,1.6);
    }
    for (let x = 300; x < 876; x += 4) {
      c.fillStyle = '#1b07052a';
      c.fillRect(x, 0, 1, 194);
      c.fillStyle = '#fffad627';
      c.fillRect(x + 1, 0, .65, 194);
    }
    for (let y = 2; y < h / 2; y += 7) {
      c.fillStyle = y < 93 ? '#421c063e' : '#36000937';
      c.fillRect(300, y, y<93?576:268, 1.45);
      c.fillStyle = y < 93 ? '#fffad846' : '#ff947336';
      c.fillRect(300, y + 1.5, y<93?576:268, .8);
    }
    c.save();
    c.beginPath();
    c.transform(1,0,-.27,1,14,0);
    c.roundRect(399, 26, 143, 47, 7);
    c.strokeStyle='#813d18';
    c.lineWidth=5;
    c.stroke();
    c.lineWidth=2;
    c.strokeStyle='#f4ba6a';
    c.stroke();
    c.clip();
    band(26, 73, ['#9f9188', '#d7cfc4', '#ede8dc', '#c6c5b8', '#b0a398']);
    // The white window has a finer, colourless prismatic diffuser.
    const bulb = c.createRadialGradient(479,51,2,479,51,46);
    bulb.addColorStop(0,'#958a8166');
    bulb.addColorStop(.28,'#ffffff33');
    bulb.addColorStop(1,'#ffffff00');
    c.fillStyle=bulb;
    c.fillRect(399,26,143,47);
    for(let y=26;y<74;y+=2) {
      c.fillStyle='#6f66573c';
      c.fillRect(399,y,143,.8);
    }
    for(let x=399;x<542;x+=2) {
      c.fillStyle='#ffffff7c';
      c.fillRect(x,26,.9,47);
    }
    c.restore();

    for (let row = 0; row < 7; row++) {
      for (let x = 360 + (row % 2) * 2; x < 506; x += 4) {
        const y = 149 + row * 4;
        c.fillStyle = '#85000b';
        c.fillRect(x, y, 3.8, 3.8);
        c.fillStyle = '#ff4338';
        c.fillRect(x, y, 2.3, 2);
      }
    }
  });
  map.anisotropy = 4;
  // Diffusing ribs are on the inside, under the smooth outer cover.
  const normalMap = canvasMap(576, 194, (c, w, h) => {
    const data = c.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = 4 * (y * w + x);
      const reverse = y>=26 && y<=73 && x+.27*y>=113 && x+.27*y<=256;
      data.data[i] = 128 + 8 * Math.sin(x * Math.PI / 2);
      data.data[i + 1] = 128 + (reverse ? 3 : y<93 ? 10 : 26) * Math.sin(y * Math.PI * 2 / (x>268 && y>=93 ? 8 : 7));
      data.data[i + 2] = 253;
      data.data[i + 3] = 255;
    }
    c.putImageData(data, 0, 0);
  }, false);
  return new T.MeshPhysicalMaterial({ map, normalMap, roughness: .33, metalness: .14,
    clearcoat: 1, clearcoatRoughness: .13 });
}

// The original GLB narrows to a point on the wing. Unroll a new pair
// of housings over the openings, following their cross-section at the
// amber/red split. Arc length s and heights y are in millimetres.
function lamp(parent, side, finish, rubber) {
  // Bend the outboard end around the quarter on a 107 mm radius,
  // continuing along a tangent towards the wheel arch.
  function shell(s,y,lift=0) {
    lift += 10*T.MathUtils.smoothstep(s,625,765);
    const bend = Math.min(Math.max(0,s-626)/107,1.17);
    const tail = Math.max(0,s-626-107*1.17);
    const a = .068+bend;
    const x = 2115 + .068*Math.max(0,626-s)
      + 107*(Math.cos(a)-Math.cos(.068)) - tail*Math.sin(a);
    const z = Math.min(s,626) + 107*(Math.sin(a)-Math.sin(.068)) + tail*Math.cos(a);
    const rake = Math.max(0,y-733);
    return [(x + (y-733)*.032 + rake*.060 + lift*Math.cos(a))/1000,y/1000,
      side*(z - rake*.19*T.MathUtils.smoothstep(s,565,716) + lift*Math.sin(a))/1000];
  }
  // The slant at the plate and the shut line on the lid are distinct.
  const start = y => 302+(y-632)*.353;
  const seam = y => 548+(y-632)*.317;
  const end = y => {
    const bottom = Math.max(0,(667-y)/36);
    const top = Math.max(0,(y-739)/89);
    return 827-34*(1-Math.sqrt(1-bottom**2))-174*(1-Math.sqrt(1-top**2));
  };
  // A single rubber back and rolled perimeter under all four lenses.
  const point = (u,v) => {
    const y = 631 + 197*v;
    return [T.MathUtils.lerp(start(y),end(y),u),y];
  };
  surface(parent,40,46,(u,v)=>shell(...point(side>0?1-u:u,v),6),rubber);
  for(const edge of [0,1]) {
    for(const along of [u => point(u,edge),u => point(edge,u)]) {
      surface(parent,56,3,(u,v)=>shell(...along(u),6-19*v),rubber);
      tube(parent,Array.from({length:57}, (_,i)=>shell(...along(i/56),5)),.002,rubber);
    }
  }
  // The moulded joint continues up to the edge of the boot lid.
  tube(parent,[[2.124,.825,.608],[2.121,.855,.613],[2.118,.894,.615],
    [2.110,.9,.615],[2.102,.906,.615]].map(([x,y,z])=>[x,y,z*side]),.0025,rubber);
  // Leave a wider rubber reveal around the outer corner, a narrow
  // joint at the horizontal split, and a full panel gap at the lid.
  for(const fixed of [false,true]) for(const amber of [false,true]) {
    const bottom = amber ? 734.5 : (fixed ? 643 : 638);
    const top = amber ? (fixed ? 813 : 821) : 731.5;
    const uv = [];
    const lens = surface(parent,fixed?34:14,22,(u,v)=>{
      const y=T.MathUtils.lerp(bottom,top,v);
      const inner=fixed ? seam(y)+3.8 : start(y)+5;
      const outer=fixed ? end(y+(amber?11:-9))-14 : seam(y)-3.8;
      const s=T.MathUtils.lerp(inner,outer,side>0?1-u:u);
      const bevel=T.MathUtils.smoothstep(Math.min(s-inner,outer-s,y-bottom,top-y),0,6);
      uv.push((s-300)/576,(y-632)/194);
      return shell(s,y,7+3*bevel + 1.7*Math.sin(v*Math.PI));
    },finish);
    lens.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  }
}

// Recess the number plate into the painted lid. The original face
// continues behind this panel, so set those vertices back first.
function recess(car,parent,lid,rubber) {
  const pos = lid.geometry.attributes.position;
  const p = new T.Vector3(), inv = lid.matrixWorld.clone().invert();
  for (let i=0; i<pos.count; i++) {
    p.fromBufferAttribute(pos,i).applyMatrix4(lid.matrixWorld);
    if(p.x<2.12 || Math.abs(p.z)>.335 || Math.abs(p.y-.733)>.001) continue;
    p.x-=.096;
    p.applyMatrix4(inv);
    pos.setXYZ(i,p.x,p.y,p.z);
  }
  // The top edge overhangs the lamps illuminating the registration.
  const panel=(u,v)=>{
    const y=.632+.194*v;
    // Concentrate samples at the two bends in the stamping.
    const z=(1-2*u**2*(3-2*u))*(.306+.069*v);
    const depth=T.MathUtils.smoothstep(.306+.069*v-Math.abs(z),0,.022) *
      T.MathUtils.smoothstep(Math.min(y-.632,.826-y),0,.023);
    return [2.136+.011*v-.018*depth-.003*(z/.32)**2,y,z];
  };
  surface(parent,88,30,panel,lid.material);
  for(const edge of [0,1]) {
    const across = u=>panel(u,edge);
    surface(parent,32,1,(u,v)=>{
      const [x,y,z]=across(u);
      return [x-.010*v,y,z];
    },rubber);
    tube(parent,Array.from({length:33},(_,i)=>across(i/32)),.002,rubber);
  }
  car.getObjectByName('tablica_tyl').position.x=2.134;
  car.getObjectByName('tablica_tyl_blacha').position.x=2.131;
  box(parent,[2.129,.737,0],[.004,.128,.533],rubber,.0016);
  // Recessed barrel beside the right edge of the registration.
  const metal=material(0xc2c1bd,.28,.68);
  const ring=(r,x,m)=>surface(parent,32,4,(u,v)=>{
    const a=u*Math.PI*2, radius=r*Math.min(v/.75,1);
    return [v===1?2.118:x+.001*(1-(radius/r)**2),
      .709+radius*Math.sin(a),-.291+radius*Math.cos(a)];
  },m);
  ring(.0175,2.128,rubber);
  ring(.013,2.131,metal);
  box(parent,[2.1322,.709,-.291],[.001,.012,.0022],rubber,.00045);
}

// Multiply a pair of small pools of light by the existing artwork so that
// the plate embossing and the ribs on the tail lenses both remain legible.
function litMap(map, w, h, centres, y, rx, ry) {
  const light = canvasMap(w,h,c => {
    c.fillStyle = '#000';
    c.fillRect(0,0,w,h);
    c.globalCompositeOperation = 'lighter';
    for (const x of centres) {
      c.save();
      c.translate(x,y);
      c.scale(rx,ry);
      const g = c.createRadialGradient(0,0,0,0,0,1);
      g.addColorStop(0,'#fff');
      g.addColorStop(.45,'#ddd');
      g.addColorStop(1,'#000');
      c.fillStyle = g;
      c.fillRect(-1,-1,2,2);
      c.restore();
    }
    c.globalCompositeOperation = 'multiply';
    c.drawImage(map.image,0,0,w,h);
  });
  light.flipY = map.flipY;
  return light;
}

export function rear(car) {
  car.updateMatrixWorld(true);
  const trim = group(car, 'lampy_tylne');
  const rubber = material(0x171619,.52,0,{side:T.DoubleSide});
  const lid = car.getObjectByName('nadwozie').children.find(o => o.material.name === 'lakier');
  const finish = optics();
  // Light the outer red chambers only. The upper lenses and inner
  // reflectors on the boot lid stay dark.
  finish.emissiveMap = litMap(finish.map, 576,194,[393],140,101,47);
  const plate = car.getObjectByName('tablica_tyl');
  // The front and rear plates share a material in the GLB.
  plate.material = plate.material.clone();
  plate.material.emissiveMap = litMap(plate.material.map, 780,180,[193,587],0,335,272);
  removeNamed(car, 'tablica_wneka', 'tablica_wneka_obrys', 'lampa_cofania_L', 'lampa_cofania_P');
  for (const side of [1,-1]) {
    const suffix=side>0 ? 'L' : 'P';
    removeNamed(car,'wneka_r_amb_'+suffix,'wneka_r_red_'+suffix);
    lamp(trim,side,finish,rubber);
  }
  recess(car,trim,lid,rubber);
  return mode => {
    finish.emissive.set(0xff6550);
    finish.emissiveIntensity = mode ? 1.6 : 0;
    plate.material.emissive.set(0xffe6bc);
    plate.material.emissiveIntensity = mode ? .72 : 0;
  };
}
