import { steeringWheel } from './steering.js';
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

// The early clock and speedometer share wide, squared numerals.
// Work in a 28 x 28 cell so their proportions don't depend on installed fonts.
const digits = [
  'M8 1 H20 Q27 1 27 9 V19 Q27 27 20 27 H8 Q1 27 1 19 V9 Q1 1 8 1 Z',
  'M5 8 L17 1 V27',
  'M1 8 Q1 1 9 1 H20 Q27 1 27 8 Q27 14 20 14 H9 Q1 14 1 21 V27 H27',
  'M1 7 Q1 1 8 1 H19 Q26 1 26 8 Q26 14 20 14 H10 M20 14 Q27 14 27 20 Q27 27 19 27 H8 Q1 27 1 21',
  'M21 27 V1 H18 L1 18 V20 H27',
  'M26 1 H3 L2 14 Q5 11 10 11 H19 Q27 11 27 19 Q27 27 19 27 H9 Q1 27 1 21',
  'M26 6 Q26 1 19 1 H10 Q1 1 1 10 V19 Q1 27 9 27 H19 Q27 27 27 19 Q27 12 19 12 H9 Q1 12 1 19',
  'M1 1 H27 L10 27',
  'M9 14 Q2 14 2 7 Q2 1 9 1 H19 Q26 1 26 7 Q26 14 19 14 H9 Q1 14 1 20 Q1 27 9 27 H19 Q27 27 27 20 Q27 14 19 14',
  'M2 22 Q2 27 9 27 H18 Q27 27 27 18 V9 Q27 1 19 1 H9 Q1 1 1 9 Q1 16 9 16 H19 Q27 16 27 9'
];

function number(c,value,x,y,scale) {
  const text=String(value);
  c.save();
  c.translate(x,y);
  c.scale(value>=100 ? scale*.86 : scale,scale);
  const widths=Array.from(text,d=>d==='1'?22:35);
  c.translate(-widths.reduce((a,b)=>a+b,0)/2,-14);
  c.lineWidth=4.15;
  c.strokeStyle='#e3e6ee';
  c.lineJoin='round';
  c.lineCap='round';
  for (let i=0;i<text.length;i++) {
    const centre=text[i]==='1'?11:14;
    c.translate(widths[i]/2-centre,0);
    c.stroke(new Path2D(digits[Number(text[i])]));
    c.translate(widths[i]/2+centre,0);
  }
  c.restore();
}

function clockFace(c) {
  // Only twelve hour marks and two hands on the original Quartz dial.
  for(let i=0;i<12;i++) {
    const a=i*Math.PI/6, x=Math.sin(a), y=-Math.cos(a);
    c.strokeStyle='#c6cbd4';
    c.lineWidth=i%3===0?5:3.8;
    c.beginPath();
    c.moveTo(x*235,y*235);
    c.lineTo(x*(i%3===0?205:217),y*(i%3===0?205:217));
    c.stroke();
    number(c,i||12,x*183,y*183,1.06);
  }
  c.save();
  c.scale(1.57,1);
  c.fillStyle='#bfc3cd';
  c.font='26px Arial, sans-serif';
  c.fillText('Quartz',0,116);
  c.restore();
}

function face(kind, labels, start, sweep, divisions) {
  const small = kind==='fuel'||kind==='temp';
  const map = canvasMap(1024, 1024, c => {
    c.scale(2,2);
    c.translate(256,256);
    c.textAlign='center';
    c.textBaseline='middle';
    if(kind==='clock')return clockFace(c);

    const steps = divisions*(labels.length-1);
    for(let i=0;i<=steps;i++){
      const a=(start+sweep*i/steps)*rad;
      const cos=Math.cos(a), sin=Math.sin(a);
      const major=i%divisions===0;
      const red=(kind==='temp' && i>=steps-1) || (kind==='fuel' && i<2);
      c.strokeStyle=c.fillStyle=red?'#ea4031':'#e1e4ec';
      c.lineWidth=major?5:2.6;
      const end=major ? (small ? 202 : 210) : 222;
      c.beginPath();
      c.moveTo(234*cos,234*sin);
      c.lineTo(end*cos,end*sin);
      c.stroke();
      if(!major) continue;
      if(small) {
        c.font='bold 60px Arial';
        c.fillText(labels[i/divisions],157*cos,157*sin);
      } else {
        // The wide three-digit legends need clearance from the outer ticks.
        const label=labels[i/divisions], radius=label>=160 ? 165 : 171;
        const offset=label===0 ? .14 : 0;
        number(c,label,radius*Math.cos(a-offset),radius*Math.sin(a-offset),.79);
      }
    }
    c.fillStyle='#d5d9e0';
    if(small){
      c.font='bold 42px Arial';
      c.fillText(kind==='temp'?'TEMP':'FUEL',0,86);
    } else {
      c.save();
      c.scale(1.42,1);
      c.font='25px Arial, sans-serif';
      c.fillText('km/h',0,155);
      c.font='bold 14px Arial, sans-serif';
      c.fillText('VDO',0,182);
      c.restore();
      // Retain the existing odometer reading above the spindle.
      c.font='bold 29px monospace';
      [...'148206'].forEach((digit,i)=>{
        const x=(i-2.5)*27;
        c.fillStyle='#dedfdc';
        c.fillText(digit,x,-72);
      });
    }
  });

  // Only the printed marks transmit light. Capture them before backing
  // the artwork with the odometer drums and the opaque charcoal dial.
  const emissiveMap=canvasMap(512,512,c=>{
    c.fillStyle='#000';
    c.fillRect(0,0,512,512);
    c.shadowColor='rgba(255,235,198,.48)';
    c.shadowBlur=4;
    c.drawImage(map.image,0,0,512,512);
  });
  const c=map.image.getContext('2d');
  c.globalCompositeOperation='destination-over';
  if(kind==='speed'){
    c.fillStyle='#24252a';
    for(let i=0;i<6;i++) c.fillRect((i-2.5)*27-12,-90,24,33);
    c.fillStyle='#040506';
    c.fillRect(-87,-94,174,42);
  }
  const gradient=c.createRadialGradient(0,34,70,0,0,252);
  gradient.addColorStop(0,'#15171c');
  gradient.addColorStop(.76,'#101218');
  gradient.addColorStop(1,'#07080b');
  c.fillStyle=gradient;
  c.fillRect(-256,-256,512,512);
  return material(0xffffff,.73,0,{ map,emissiveMap,emissive:0xffefd2,emissiveIntensity:0 });
}

function clock(d,disk,mats) {
  function hand(name,length,width,z) {
    const pointer=group(d,name);
    // The short hand sits behind the longer one. Both taper to a bevelled end.
    const profile=[[0,1],[.8,.80],[.96,.68],[1,.23]];
    surface(pointer,2,3,(u,v)=>{
      const [f,w]=profile[Math.round(v*3)];
      return [(u-.5)*width*w,length*f,z+(u===.5 ? .28 : 0)];
    },mats.white);
    return pointer;
  }
  const hour=hand('hourHand',28,2.85,3.2);
  const minute=hand('minuteHand',38,2.15,4.5);
  disk(5.1,4.9,mats.ring);
  disk(4.2,5.3,material(0x888b92,.42,.29));
  disk(3.4,5.6,material(0x5b6069,.49,.24));
  return now=>{
    const minutes=now.getMinutes();
    hour.rotation.z=-((now.getHours()%12)*30+minutes*.5)*rad;
    minute.rotation.z=-minutes*6*rad;
  };
}

function instrument(g, kind, x, y, r, print, mats) {
  const d = group(g,kind);
  d.position.set(x,y,0);
  const disk = (radius,z,m) => surface(d,64,1,(u,v) => {
    const a = -u*2*Math.PI;
    return [radius*v*Math.cos(a),radius*v*Math.sin(a),z];
  },m);
  const plate = disk(r,1,print);
  mats.dials.push(print);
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
  return {d,disk};
}

function dial(g, kind, x, y, r, labels, start, sweep, divisions, value, mats) {
  const {d,disk}=instrument(g,kind,x,y,r,face(kind,labels,start,sweep,divisions),mats);
  const a = -(start + sweep * value)*rad;
  const pointer = group(d,'wskazowka');
  pointer.rotation.z = a;
  if(kind==='speed'){
    const profile=[[-14.5,3.9],[0,3.0],[32,1.8],[41,.6]];
    surface(pointer,3,1,(u,v)=>{
      const [x,w]=profile[Math.round(3*u)];
      return [x,(v-.5)*w,3.8];
    },mats.white);
    disk(3.3,4.25,mats.white);
    return;
  }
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
  dial(g,'speed',-52,1,48,Array.from({length:12},(_,i)=>i*20),135,255,2,0,mats);
  const {d,disk}=instrument(g,'clock',52,1,48,face('clock'),mats);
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
  return clock(d,disk,mats);
}

// Printed position lamps and dipped beam symbols, with a white index mark.
function lightSwitch(stalk) {
  const legend=canvasMap(440,140,c=>{
    c.fillStyle=c.strokeStyle='#e3e1d8';
    c.lineWidth=7;
    c.lineCap='round';
    c.font='bold 53px Arial';
    c.fillText('OFF',10,82);
    c.beginPath();
    for(const side of [-1,1]){
      c.save();
      c.translate(220,62);
      c.scale(side,1);
      c.moveTo(8,-27);
      c.lineTo(8,27);
      c.bezierCurveTo(42,27,42,-27,8,-27);
      for(const y of [-17,0,17]){
        c.moveTo(45,y); c.lineTo(61,y*1.3);
      }
      c.restore();
    }
    c.moveTo(363,32);
    c.bezierCurveTo(435,32,435,90,363,90);
    c.quadraticCurveTo(351,61,363,32);
    for(const y of [31,47,63,79]){
      c.moveTo(343,y); c.lineTo(304,y+16);
    }
    c.stroke();
  });
  surface(stalk,1,1,(u,v)=>[44*u-16,14*v-7,11.8],
    material(0xffffff,.6,0,{map:legend,transparent:true,depthWrite:false}));
  const index=box(stalk,[0,-5.1,11.85],[5.4,1.2,.3],material(0xf0ede0,.6));
  return mode=>{ index.position.x=[-9,6,20][mode]; };
}

function steering(car,mats) {
  const g = frame(car,'kierownica_P10',-.365,.862,22);
  const grip = material(0x2b292a,.68);
  steeringWheel(g);
  box(g,[0,-8,-27],[97,92,57],grip,16);
  let setSwitch;
  for (const side of [-1,1]) {
    // Switches behind the wheel. The ends point slightly towards the driver.
    tube(g,[[side*27,4,-71],[side*96,10,-66],[side*142,22,-56],
      [side*170,26,-47]],7,grip,12);
    const stalk = group(g,side < 0 ? 'manetka_swiatel' : 'manetka');
    stalk.position.set(side*168,26,-47);
    stalk.rotation.z = side*.12;
    box(stalk,[0,0,0],[71,21,23],mats.ring,7);
    box(stalk,[side*27,0,0],[19,23,25],grip,6);
    if(side < 0) {
      setSwitch=lightSwitch(stalk);
      continue;
    }
    const legend = canvasMap(384,96,c=>{
      c.font = 'bold 57px Arial';
      c.textAlign = 'center';
      c.fillStyle = '#d8d8d2';
      c.fillText('INT   LO   HI',192,68);
    });
    surface(stalk,1,1,(u,v)=>[(u-.5)*41-side*6,(v-.5)*10,11.8],
      material(0xffffff,.6,0,{map:legend,transparent:true,depthWrite:false}));
  }
  return setSwitch;
}

export function dash(car) {
  removeNamed(car,'zegary','kierownica','kierownica_poduszka','kierownica_znak','manetka_L','manetka_P');
  const mats = { ring:material(0x202023,.53), black:material(0x0e0e10,.82),
    dials:[],
    white:material(0xf0f3ff,.51,.03,{emissive:0xffefd2,emissiveIntensity:0}),
    orange:material(0xff5920,.5,0,{emissive:0xff4c12,emissiveIntensity:0}) };
  const updateClock=cluster(car,mats);
  const setSwitch=steering(car,mats);
  updateClock.setLights=mode=>{
    setSwitch(mode);
    for(const dial of mats.dials) dial.emissiveIntensity=mode ? 1.42 : 0;
    mats.white.emissiveIntensity=mode ? .83 : 0;
    mats.orange.emissiveIntensity=mode ? .76 : 0;
  };
  updateClock.setLights(0);
  return updateClock;
}
