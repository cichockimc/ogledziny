import * as T from './engine.js';
import { group, material, mesh, box, surface, canvasMap, tube, removeNamed } from './parts.js';

// Millimetres in the plane of the centre stack, right, up, towards the driver.
// One print for the fascia and raised keys. UVs are cut from the same drawing.
function fascia() {
  // Render the same layout twice. The second pass masks out the plastics,
  // the cassette door and the storage slot, leaving only translucent legends.
  const draw = backlit => (c,w) => {
    c.scale(w/192,w/192);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    const fill = (x,y,w,h,colour,r=0) => {
      c.fillStyle = backlit ? '#000' : colour;
      c.beginPath(); c.roundRect(x,y,w,h,r); c.fill();
    };
    const ink = '#e0e0d6', key = '#383b40';
    const label = (s,x,y,size=3.8,col=ink) => {
      c.font = 'bold '+size+'px Arial, sans-serif';
      c.fillStyle = col; c.fillText(s,x,y);
    };
    const line = (pts, col=ink, w=.8) => {
      c.beginPath();
      for (const [x,y] of pts) c.lineTo(x,y);
      c.lineWidth=w; c.strokeStyle=col; c.stroke();
    };
    fill(0,0,192,208,'#17181b');
    // Rear screen heater, blanking plates, hazard switch.
    for (let i=0;i<5;i++) fill(1+38*i,1,36,21,key,1.7);
    line([[12,8],[26,8],[26,16],[12,16],[12,8]]);
    for (const x of [15,19,23]) {
      line([[x,15],[x+1,12],[x,10],[x+1,6]]);
      line([[x-.5,7.5],[x+1,6],[x+2,8]]);
    }
    line([[164,17],[171,5],[178,17],[164,17]],'#fc5344',1.65);
    line([[168,15],[171,10],[174,15],[168,15]],'#fc5344');
    // Single-DIN cassette receiver. LCD and frequency match the old face.
    fill(0,27,192,51,'#0c0e10',2);
    fill(2,29,188,47,'#212326',1);
    fill(35,31,122,13,'#090a0c',1);
    fill(37,33,118,9,'#191b1c');
    if(!backlit) label('AUTO REVERSE',96,37.5,3.4,'#b1b3ad');
    fill(49,46,94,14,'#06090a',1);
    fill(51,47,90,12,'#132821');
    if(!backlit){
      label('FM 1',63,53,4.3,'#a9cd98');
      label('98.8',95,53,10,'#aed993');
      label('ST     MHz',127,53,4,'#a9cd98');
    }
    label('VOL',18,36);
    label('TUNE',174,36);
    for(let i=0;i<6;i++) {
      fill(36+20*i,63,18,10,key,1);
      label(String(i+1),45+20*i,68,4.6);
    }
    label('BASS',18,68);
    label('BAL',174,68);
    // Open storage slot between the receiver and the mechanical heater panel.
    const shade=c.createLinearGradient(0,84,0,125);
    shade.addColorStop(0,'#040506'); shade.addColorStop(.8,'#09090b'); shade.addColorStop(1,'#242527');
    fill(3,84,186,41,shade,3);
    fill(0,132,192,76,'#212326',3);
    for(let i=0;i<5;i++){
      const x=22+i*37;
      fill(x-17,135,34,17,key,1);
      if(i<4) {
        c.fillStyle=ink;
        c.beginPath(); c.arc(x-2.5,138.5,1.5,0,Math.PI*2); c.fill();
        line([[x-3,141],[x-3,146],[x+1,146],[x+4,150]],ink,1.5);
        if(i<2) line([[x+8,142],[x,142],[x+2,140],[x,142],[x+2,144]]);
        if(i>0) line([[x+8,144],[x+6,150],[x+5,148],[x+6,150],[x+8,149]]);
      }
      if(i>=3) {
        const dx=i===3? -10:0;
        line([[x+dx-4,148],[x+dx-6,140],[x+dx,139],[x+dx+6,140],[x+dx+4,148],[x+dx-4,148]]);
        for(const k of [-2,0,2]) line([[x+dx+k,146],[x+dx+k+1,142],[x+dx+k,143]]);
      }
    }
    for(const y of [162,182]) fill(13,y,117,4,'#060709',2);
    for(let i=0;i<13;i++) {
      c.fillStyle=i<6?'#3793e3':i===6?'#d7d7cf':'#ee4e37';
      c.fillRect(15+i*9.4,171,8.5,3);
    }
    for(let i=0;i<5;i++) {
      const a=(i-2)*.68;
      label(i===0?'OFF':String(i),161+22*Math.sin(a),181-22*Math.cos(a),5);
    }
    label('COOL',21,195); label('HOT',121,195);
  };
  const map=canvasMap(960,1040,draw(false));
  const emissiveMap=canvasMap(768,832,draw(true));
  return material(0xffffff,.7,0,{map,emissiveMap,emissive:0xffefd2,emissiveIntensity:0});
}

function lever(car, trim, recess) {
  removeNamed(car,'mieszek','galka','dzwignia');
  const base = group(car,'lewarek');
  base.position.set(-.295,.515,0);
  base.scale.setScalar(.001);
  box(base,[0,-3,0],[149,14,144],trim,6).rotation.z=-.157;
  box(base,[0,3,0],[136,9,132],recess,4).rotation.z=-.157;
  const leather = material(0x28282a,.69);
  // Slightly twisted folds, following the sloping tunnel and leaning stalk.
  surface(base,48,28,(u,v)=>{
    const a=2*Math.PI*u;
    const r=11+50*(1-v)**1.35+Math.sin(Math.PI*v)*
      (4*Math.sin(6*a+v*4)+5*Math.sin(20*v+Math.sin(3*a)));
    const x=r*Math.cos(a);
    return [x+12*v,5+139*v-.158*x*(1-v),-r*Math.sin(a)];
  },leather);
  const head=group(base,'uchwyt_zmiany_biegow');
  head.position.set(17,171,0);
  head.rotation.order='YXZ';
  head.rotation.y=Math.PI/2;
  head.rotation.x=-1.25;
  const profile=[[0,-42],[12,-42],[14,-27],[22,-13],[25,-5],[25,6],[23,13],[19,18],[16,19],[0,19]];
  surface(head,36,profile.length-1,(u,v)=>{
    const [r,z]=profile[Math.round(v*(profile.length-1))];
    return [r*Math.cos(u*2*Math.PI),r*Math.sin(u*2*Math.PI),z];
  },trim);
  const map=canvasMap(192,192,c=>{
    c.fillStyle='#17181b'; c.fillRect(0,0,192,192);
    c.strokeStyle=c.fillStyle='#c9c8c0';
    c.lineWidth=5; c.font='bold 31px Arial'; c.textAlign='center';
    c.beginPath(); c.moveTo(45,96); c.lineTo(147,96);
    for(let i=0;i<3;i++){
      const x=45+i*51;
      c.moveTo(x,67); c.lineTo(x,125);
      c.fillText('135'[i],x,58); c.fillText('24R'[i],x,155);
    }
    c.stroke();
  });
  mesh(head,new T.CircleGeometry(16,40),material(0xffffff,.44,0,{map})).position.z=19.4;
}

export function consolePanel(car) {
  removeNamed(car,'radio');
  for(const side of [0,1]) for(const piece of ['dno','rama',0,1,2,3,4])
    removeNamed(car,'kratka_S'+side+'_'+piece);
  const face=group(car,'konsola_P10');
  face.position.set(-.487,.725,-.015);
  face.rotation.y=Math.PI*.45;
  face.scale.setScalar(.001);
  const trim=material(0x303135,.62), black=material(0x08090a,.9);
  const blade=material(0x47494c,.59);
  const white=material(0xe4dfce,.56,0,{emissive:0xffefd2,emissiveIntensity:0});
  const print=fascia();
  const block=(x,y,z,w,h,d,m,r=0)=>box(face,[x,y,z],[w,h,d],m,r);
  block(0,122,15,247,77,18,trim,8);
  for(const x of [-59,59]){
    block(x,122,22,109,62,9,black,4);
    for(let i=-2;i<=2;i++) block(x+i*18,122,28,1.7,57,3,trim);
    for(let i=-3;i<=3;i++) block(x,122+i*8,31,105,2.2,8,blade,.85).rotation.x=-.25;
    block(x,122,35,19,9,8,trim,2);
    block(x,123,39,13,1.4,1,blade);
  }
  block(0,-31,15,208,224,16,trim,7);
  // Keep original moulding; raised switch faces use matching portions of the atlas.
  function decal(x,y,w,h,z) {
    const item=surface(face,1,1,(u,v)=>[x+w*u-96,73-y-h*(1-v),z],print);
    const uv=item.geometry.attributes.uv;
    for(let i=0;i<uv.count;i++) uv.setXY(i,(x+w*uv.getX(i))/192,1-(y+h*(1-uv.getY(i)))/208);
    return item;
  }
  decal(0,0,192,208,23.3);
  // The receiver's green LCD has its own light, independent of the lamps.
  const lcd=material(0xffffff,.7,0,{map:print.map,emissiveMap:print.map,
    emissive:0xffffff,emissiveIntensity:.55});
  decal(51,47,90,12,23.6).material=lcd;
  for(const [count,x,y,w,h,pitch] of [[5,1,1,36,21,38],[6,36,63,18,10,20],[5,5,135,34,17,37]]){
    for(let i=0;i<count;i++){
      const left=x+pitch*i;
      block(left+w/2-96,73-y-h/2,25,w,h,6,trim,1.3);
      decal(left+.8,y+.8,w-1.6,h-1.6,28.3);
    }
  }
  block(0,-54,26,189,5,9,trim,2);
  for(const [x,y,r] of [[-78,21,11],[78,21,11],[65,-108,14]]){
    surface(face,64,4,(u,v)=>{
      const a=u*2*Math.PI;
      const radius=r*[1,1,.9,.87,0][v*4]*(1+.025*Math.cos(32*a));
      return [x+radius*Math.cos(a),y+radius*Math.sin(a),[23,32,34,35,35][v*4]];
    },trim);
    block(x,y+r*.62,35.4,1.4,r*.55,1,white);
  }
  for(const [x,y] of [[-58,-91],[-20,-111]]){
    block(x,y,29,10,6,14,black,2);
    block(x,y,37,15,10,7,blade,2);
    block(x,y+3,40.5,2,3,1,white);
  }
  lever(car,trim,black);
  return mode=>{
    print.emissiveIntensity=mode ? .85 : 0;
    white.emissiveIntensity=mode ? .54 : 0;
  };
}
