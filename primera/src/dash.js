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
  c.strokeStyle='#e6e6df';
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

// Print both odometers behind bezelled cutouts. The last wheel is tenths.
// The trip counter starts at zero. Keep the existing model mileage.
function drums(c, reading, y) {
  const left = -reading.length*14;
  c.fillStyle='#454540';
  c.fillRect(left-5,y-22,-2*left+10,46);
  c.fillStyle='#060708';
  c.fillRect(left-5,y-23,-2*left+10,44);
  c.font='bold 27px monospace';
  for(const [i,character] of [...reading].entries()) {
    const x=left+i*28+14;
    const decimal=i===reading.length-1;
    const roll=c.createLinearGradient(0,y-19,0,y+19);
    roll.addColorStop(0,decimal?'#777568':'#080808');
    roll.addColorStop(.48,decimal?'#eee7d3':'#292929');
    roll.addColorStop(1,decimal?'#8a887c':'#101011');
    c.fillStyle=roll;
    c.fillRect(x-13,y-18,26,36);
    c.fillStyle=decimal?'#22211e':'#efede4';
    c.fillText(character,x,y+1);
  }
}

function speedFace(c) {
  for(let i=0;i<=22;i++) {
    const a=(135+i*255/22)*rad;
    const x=Math.cos(a), y=Math.sin(a);
    const major=i%2===0;
    const end=major?209:223;
    c.strokeStyle='#e4e4dd';
    c.lineWidth=major?5.1:3;
    c.beginPath();
    c.moveTo(x*237,y*237);
    c.lineTo(x*end,y*end);
    c.stroke();
    if(major) {
      const radius=i>=16?166:172;
      const labelAngle=i===0?a-.145:a;
      number(c,10*i,radius*Math.cos(labelAngle),radius*Math.sin(labelAngle),.78);
    }
  }
  c.save();
  c.scale(1.38,1);
  c.font='24px Arial, sans-serif';
  c.fillStyle='#e6e6dd';
  c.fillText('km/h',0,167);
  c.restore();
  drums(c,'1482060',-72);
  drums(c,'0000',78);
}

// A single recessed instrument carries the two opposing arcs. The pivot
// coordinates are shared with the 3-D pointers, in millimetres from centre.
const auxRadius=44;
const auxiliaries=[
  {name:'coolant',y:20,angle:141,warning:210},
  {name:'fuel',y:-20,angle:184,warning:141},
];

function gauges(c) {
  c.save();
  c.scale(256/auxRadius,256/auxRadius);
  c.lineJoin='round';
  c.lineCap='round';
  for(const {name,y,warning} of auxiliaries) {
    c.save();
    c.translate(14,-y);
    c.strokeStyle='#dedfd7';
    c.lineWidth=.78;
    c.beginPath();
    c.arc(0,0,29,140*rad,220*rad);
    c.stroke();
    const fuel=name==='fuel';
    for(const deg of (fuel?[140,180,220]:[140,220])) {
      const a=deg*rad;
      c.beginPath();
      c.moveTo(29*Math.cos(a),29*Math.sin(a));
      c.lineTo(25*Math.cos(a),25*Math.sin(a));
      c.stroke();
    }
    if(fuel) {
      c.fillStyle='#e7e6de';
      c.font='4.8px Arial, sans-serif';
      c.fillText('½',-23,-3.1);
    }
    c.beginPath();
    c.arc(0,0,27,warning*rad,(warning+8.5)*rad);
    c.strokeStyle='#ed3b23';
    c.lineCap='butt';
    c.lineWidth=fuel?2.1:4;
    c.stroke();
    c.restore();
  }
  c.strokeStyle='#e8e7df';
  c.lineWidth=.88;
  // Thermometer with two waves, and the fuel pump and hose.
  c.translate(2,2);
  c.stroke(new Path2D('M-29 -28v7a1.65 1.65 0 1 0 1.8 0v-7a.9.9 0 0 0-1.8 0M-27 -27h1.8M-27 -25h1.8M-27 -23h1.8'));
  for(const y of [-17,-15]) {
    c.beginPath();
    c.moveTo(-34,y);
    for(let i=-34;i<-22;i+=4)c.bezierCurveTo(i+1,y-2,i+3,y+2,i+4,y);
    c.stroke();
  }
  c.translate(0,-4);
  c.stroke(new Path2D('M-30 26v-10h6v10M-31 26h8M-30 20h6M-24 21q2 0 2 2v1q0 2 1 2t1-2v-5l-2.7-3M-21.6 17.5v2h1.6'));
  c.restore();
}

function face(draw) {
  const map=canvasMap(1024,1024,c=>{
    c.scale(2,2);
    c.translate(256,256);
    c.textAlign='center';
    c.textBaseline='middle';
    draw(c);
  });
  const emissiveMap=canvasMap(512,512,c=>{
    c.fillStyle='#000';
    c.fillRect(0,0,512,512);
    c.shadowColor='rgba(255,235,198,.38)';
    c.shadowBlur=3;
    c.drawImage(map.image,0,0,512,512);
  });
  const c=map.image.getContext('2d');
  c.globalCompositeOperation='destination-over';
  const gradient=c.createRadialGradient(0,34,70,0,0,252);
  gradient.addColorStop(0,'#212220');
  gradient.addColorStop(.78,'#191a1a');
  gradient.addColorStop(1,'#0a0b0c');
  c.fillStyle=gradient;
  c.fillRect(-256,-256,512,512);
  return material(0xffffff,.73,0,{map,emissiveMap,emissive:0xffefd2,emissiveIntensity:0});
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

// Matt pictograms printed behind smoked telltale windows. With the car at
// rest the bulbs are off, even when the dial illumination is switched on.
function telltales(g) {
  const map=canvasMap(2048,696,c=>{
    c.scale(2048/342,696/116);
    c.translate(171,58);
    c.fillStyle='#161718';
    c.fillRect(-171,-58,342,116);
    c.lineCap='round';
    c.lineJoin='round';
    function mark(x,y,path,scale=.86) {
      c.save();
      c.translate(x,y);
      c.scale(scale,scale);
      c.strokeStyle='#72726c';
      c.lineWidth=.88;
      c.stroke(new Path2D(path));
      c.restore();
    }
    for(const side of [-1,1]){
      c.save();
      c.scale(side,1);
      mark(47,-42,'M-5 -2h5v-3l5 5-5 5v-3h-5Z');
      c.restore();
    }
    // Oil pressure, fuel reserve, main beam.
    mark(-151,5,'M-5 -1h6l4 -2-3 4H1L0 3h-5zM-5 0l-2 -2h2M-2 -1v-2m-2 0h4M6 0q-2 3 0 3t0-3');
    mark(-158,24,'M-5 5v-10h6v10M-6 5h8M-5 -1h6M1 0q2 0 2 2v2q0 2 2 0v-6l-3-3');
    mark(-143,24,'M-1 -4v8C8 4 8 -4 -1 -4M-3 -3h-4M-3 -1h-4M-3 1h-4M-3 3h-4');
    // Glow plug spiral and diesel filter, brake, door, alternator.
    mark(148,-7,'M-7 3h2C-3 3 -2 -4 -4 -4S-5 3 -3 3H3C5 3 6 -4 4 -4S3 3 5 3H7M-2 3C0 3 1 -4 0 -4S-1 3 1 3');
    mark(162,-7,'M-5 -5h10l-2 6h-6ZM-4 -2h8M0 1v2M-3 4h6M-1 6h2');
    mark(148,10,'M-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M-5 -4q-3 4 0 8M5 -4q3 4 0 8M0 -2v2M0 2v.1');
    mark(145,27,'M-3 -3Q-3 -6 0 -6T3 -3v8h-6ZM-3 -1l-3 4M3 -1l3 4M-2 -2h4M-2 2h4');
    mark(160,27,'M-6 -3h12v7h-12ZM-4 -5h2M2 -5h2M-4 0h2M2 0h2M3 -1v2');
  });
  surface(g,1,1,(u,v)=>[(u-.5)*342,(v-.5)*116,.55],material(0xffffff,.69,0,{map}));
}

function needle(d,x,y,angle,length,width,mats) {
  const holder=group(d,'wskazowka');
  holder.position.set(x,y,3.8);
  holder.rotation.z=-angle*rad;
  const profile=[[-.28,1.12],[0,1],[.78,.52],[1,.23]];
  surface(holder,3,1,(u,v)=>{
    const [t,w]=profile[Math.round(3*u)];
    return [length*t,(v-.5)*w*width,0];
  },mats.white);
  surface(holder,32,2,(u,v)=>{
    const a=-u*2*Math.PI;
    return [width*v*Math.cos(a),width*v*Math.sin(a),.7*(1-v*v)];
  },mats.white);
}

function adjuster(g,name,x,y,mats) {
  const profile=[[4.1,7],[4.1,10],[2.2,11],[2.2,21],[2.95,22],[2.95,26],[2.3,26.7],[0,26.7]];
  const pin=surface(g,32,profile.length-1,(u,v)=>{
    const [r,z]=profile[Math.round(v*(profile.length-1))], a=u*2*Math.PI;
    return [x+r*Math.cos(a),y+r*Math.sin(a),z];
  },mats.ring);
  pin.name=name;
}

function cluster(car,mats) {
  const g=frame(car,'wskazniki',-.533,.902,11);
  box(g,[0,0,-19],[354,127,38],mats.ring,10);
  box(g,[0,0,-2.6],[343,116,6],mats.black,3);
  telltales(g);
  const aux=instrument(g,'temperature_fuel',-93,1,auxRadius,face(gauges),mats);
  for(const {name,y,angle} of auxiliaries) {
    const pointer=group(aux.d,name);
    needle(pointer,14,y,angle,29.5,2.25,mats);
  }
  const speed=instrument(g,'speed',0,1,45,face(speedFace),mats);
  needle(speed.d,0,0,135,40.5,3.1,mats);
  const {d,disk}=instrument(g,'clock',93,1,44,face(clockFace),mats);
  adjuster(g,'reset_przebiegu',30,-38,mats);
  adjuster(g,'nastawa_zegara',55,-44,mats);
  const glass=material(0x7d8a96,.115,.09,{transparent:true,opacity:.085,
    envMapIntensity:.72,depthWrite:false});
  surface(g,32,10,(u,v)=>[(u-.5)*342,(v-.5)*115,8+10*u*(1-u)+2*v*(1-v)],glass);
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
    white:material(0xf3f0de,.51,.03,{emissive:0xffefd2,emissiveIntensity:0}) };
  const updateClock=cluster(car,mats);
  const setSwitch=steering(car,mats);
  updateClock.setLights=mode=>{
    setSwitch(mode);
    for(const dial of mats.dials) dial.emissiveIntensity=mode ? 1.42 : 0;
    mats.white.emissiveIntensity=mode ? .83 : 0;
  };
  updateClock.setLights(0);
  return updateClock;
}
