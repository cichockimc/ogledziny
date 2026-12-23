import * as T from './engine.js';
import { group, material, box, surface, canvasMap, tube, removeNamed } from './parts.js';

// Local coordinates in millimetres: right, up, towards the driver.
const rad = Math.PI / 180;
function frame(parent, name, x, y, tilt) {
  const g = group(parent, name);
  g.position.set(x, y, .36);
  g.rotation.set(-tilt * rad, Math.PI / 2, 0, 'YXZ');
  g.scale.setScalar(.001);
  return g;
}

function ink(map, strength = .48) {
  return material(0xffffff, .73, 0, { map, emissiveMap: map,
    emissive: 0xffffff, emissiveIntensity: strength });
}

function face(kind, labels, start, sweep, divisions) {
  const small = labels.length === 2;
  return canvasMap(512, 512, c => {
    c.translate(256, 256);
    const g = c.createRadialGradient(0, 34, 70, 0, 0, 252);
    g.addColorStop(0, '#1a1b1d');
    g.addColorStop(.76, '#131517');
    g.addColorStop(1, '#070809');
    c.fillStyle = g;
    c.fillRect(-256,-256,512,512);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const steps = divisions * (labels.length - 1);
    for (let i = 0; i <= steps; i++) {
      const a = (start + sweep * i / steps) * rad;
      const cos = Math.cos(a), sin = Math.sin(a);
      const major = i % divisions === 0;
      const red = (kind === 'tach' && i >= 5 * divisions) ||
        (kind === 'temp' && i >= steps - 1) || (kind === 'fuel' && i < 2);
      c.strokeStyle = c.fillStyle = red ? '#ea4031' : '#eeeede';
      c.lineWidth = major ? 6 : 3;
      const end = major ? 194 : 210;
      c.beginPath();
      c.moveTo(228*cos,228*sin);
      c.lineTo(end*cos,end*sin);
      c.stroke();
      if (major) {
        c.font = small ? 'bold 60px Arial' : kind === 'speed' ? 'bold 32px Arial' : 'bold 41px Arial';
        c.fillText(labels[i / divisions], 157*cos, 157*sin);
      }
    }
    c.fillStyle = '#dbded4';
    c.font = small ? 'bold 42px Arial' : 'bold 25px Arial';
    c.fillText({ speed:'km/h', tach:'x1000 r/min', temp:'TEMP', fuel:'FUEL' }[kind], 0, small ? 86 : -70);
    if (kind === 'speed') {
      // Retain the reading in the source GLB. Black dividers between drums.
      c.fillStyle = '#040506';
      c.fillRect(-87, 66, 174, 44);
      c.font = 'bold 29px monospace';
      [...'148206'].forEach((digit,i) => {
        const x = (i-2.5)*27;
        c.fillStyle = '#2c2d2e';
        c.fillRect(x-12,71,24,33);
        c.fillStyle = '#e0ded1';
        c.fillText(digit,x,89);
      });
    }
  });
}

function dial(g, kind, x, y, r, labels, start, sweep, divisions, value, mats) {
  const d = group(g,kind);
  d.position.set(x,y,0);
  const map = face(kind,labels,start,sweep,divisions);
  const disk = (radius,z,m) => surface(d,64,1,(u,v) => {
    const a = -u*2*Math.PI;
    return [radius*v*Math.cos(a),radius*v*Math.sin(a),z];
  },m);
  const plate = disk(r,1,ink(map));
  const uv = plate.geometry.attributes.uv, pos = plate.geometry.attributes.position;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, .5 + pos.getX(i)/(2*r), .5 + pos.getY(i)/(2*r));
  }
  // The annulus rises in front of the face, against the back of the cover.
  surface(d,64,4,(u,v) => {
    const a = -u*2*Math.PI, k = Math.round(v*4);
    const radius = r + [-.4,0,1.5,2,2.4][k];
    return [radius*Math.cos(a),radius*Math.sin(a),[.7,6,7,6.7,-1][k]];
  },mats.ring);
  const a = -(start + sweep * value)*rad;
  const pointer = group(d,'wskazowka');
  pointer.rotation.z = a;
  surface(pointer,1,1,(u,v) =>
    [(u-.16)*r*1.04,(v-.5)*(1.08-.78*u)*r*.079,3.8],mats.orange);
  disk(r*.115,4.3,mats.ring);
  disk(r*.08,4.6,mats.black);
}

function cluster(car, mats) {
  const g = frame(car,'wskazniki',-.533,.902,11);
  // The face clears the existing dash slope. Front of the hood is X=-506.
  box(g,[0,0,-19],[354,127,38],mats.ring,10);
  box(g,[0,0,-2.6],[343,116,6],mats.black,3);
  dial(g,'speed',-52,1,48,Array.from({length:12},(_,i)=>i*20),135,270,4,0,mats);
  dial(g,'tach',52,1,48,[0,1,2,3,4,5,6],135,270,5,0,mats);
  dial(g,'temp',-134,-3,27,['C','H'],205,130,6,0,mats);
  dial(g,'fuel',134,-3,27,['E','F'],205,130,8,.55,mats);
  // Unlit telltale windows, either side of the instrument binnacle.
  for (const side of [-1,1]) {
    for (const h of [-42,38]) for (let i=0;i<3;i++) {
      box(g,[side*(115 + i*17),h,1.2],[15,10,1.2],mats.ring,.5);
    }
  }
  const glass = material(0x657585,.12,.12,{ transparent:true, opacity:.085,
    envMapIntensity:.52, depthWrite:false });
  surface(g,24,4,(u,v)=>[(u-.5)*342,(v-.5)*115,8+4*u*(1-u)],glass);
}

function steering(car,mats) {
  const g = frame(car,'kierownica_P10',-.365,.862,22);
  const grip = material(0x2b292a,.68), pad = material(0x393738,.59);
  // Moulded rim, slightly thicker at the thumb rests.
  surface(g,96,16,(u,v)=>{
    const a = 2*Math.PI*u, b = 2*Math.PI*v;
    const bulge = 4*Math.exp(-(((Math.sin(a)-.18)/.13)**2));
    const r = 187 + (15+bulge)*Math.cos(b) - bulge;
    return [r*Math.cos(a),r*Math.sin(a),16*Math.sin(b)];
  },grip);
  box(g,[0,-8,-27],[97,92,57],grip,16);
  for (const side of [-1,1]) {
    const spoke = box(g,[side*127,-21,-8],[122,39,27],grip,11);
    spoke.rotation.z = side*.145;
    box(g,[side*129,-18,5],[54,21,4],mats.ring,1.8).rotation.z = side*.145;
    // Switches behind the wheel. The ends point slightly towards the driver.
    tube(g,[[side*27,4,-71],[side*96,10,-66],[side*142,22,-56],
      [side*170,26,-47]],7,grip,12);
    const stalk = group(g,'manetka');
    stalk.position.set(side*168,26,-47);
    stalk.rotation.z = side*.12;
    box(stalk,[0,0,0],[71,21,23],mats.ring,7);
    box(stalk,[side*27,0,0],[19,23,25],grip,6);
    const legend = canvasMap(384,96,c=>{
      c.font = 'bold 57px Arial';
      c.textAlign = 'center';
      c.fillStyle = '#d8d8d2';
      c.fillText(side < 0 ? '◀   ▶  OFF' : 'INT   LO   HI',192,68);
    });
    surface(stalk,1,1,(u,v)=>[(u-.5)*41-side*6,(v-.5)*10,11.8],
      new T.MeshBasicMaterial({map:legend,transparent:true,depthWrite:false}));
  }
  box(g,[0,-19,1],[177,102,37],grip,17);
  box(g,[0,-19,13],[166,93,25],pad,12);
  const logo = canvasMap(512,120,c=>{
    c.font = 'bold 96px Arial';
    c.textAlign = 'center';
    c.fillStyle = '#171616';
    c.fillText('NISSAN',256,93);
    c.fillStyle = '#aaa8a5';
    c.fillText('NISSAN',256,87);
  });
  surface(g,1,1,(u,v)=>[(u-.5)*72,(v-.5)*17-15,25.9],
    new T.MeshBasicMaterial({map:logo,transparent:true,depthWrite:false}));
}

export function dash(car) {
  removeNamed(car,'zegary','kierownica','kierownica_poduszka','kierownica_znak','manetka_L','manetka_P');
  const mats = { ring:material(0x202023,.53), black:material(0x0e0e10,.82),
    orange:material(0xff5920,.5,0,{emissive:0xff4c12,emissiveIntensity:.36}) };
  cluster(car,mats);
  steering(car,mats);
}
