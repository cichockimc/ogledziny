import * as T from './engine.js';
import { group, material, mesh, box, surface, canvasMap, removeNamed } from './parts.js';

// P10 LHD centre stack, based on photos 25–26 of the 1991 LX.
// Dimensions here are in mm, in the tilted plane of the controls.
// Each row is [width, height, corner radius, depth, centre height, taper].
// A rounded perimeter with straight sides lets the rolled lip, inset and
// rear wall share exactly the same outline, even at the corners.
function perimeter([w,h,r,z,dy=0,taper=0],i) {
  const k=Math.floor(i/8)%4, a=(k+(i%8)/7)*Math.PI/2;
  const px=(k===0 || k===3 ? 1:-1)*(w/2-r) + r*Math.cos(a);
  const py=(k<2 ? 1:-1)*(h/2-r) + r*Math.sin(a);
  return [px*(1+taper*py/Math.max(h,1)),py+dy,z];
}

function mould(parent,x,y,rows,mat) {
  const obj=surface(parent,32,rows.length-1,(u,v)=>
    perimeter(rows[Math.round(v*(rows.length-1))],Math.round(u*32)),mat);
  obj.position.set(x,y,0);
  return obj;
}

// Lettering and pictograms use a shared transparent atlas. The same artwork
// masks backlighting so the centre of a black key never becomes emissive.
function printAtlas(face) {
  const art = [];
  function decal(x,y,w,h,z,draw) {
    const sx=120+x-w/2, sy=168-y-h/2;
    art.push({sx,sy,w,h,draw});
    const obj=surface(face,1,1,(u,v)=>[x+w*(u-.5),y+h*(v-.5),z],ink);
    const uv=obj.geometry.attributes.uv;
    for(let i=0;i<4;i++) uv.setXY(i,(sx+w*uv.getX(i))/240,1-(sy+h*(1-uv.getY(i)))/288);
  }
  const ink=material(0xffffff,.64,0,{transparent:true,depthWrite:false,
    emissive:0xffefd2,emissiveIntensity:0});
  function finish() {
    ink.map=ink.emissiveMap=canvasMap(1200,1440,c=>{
      c.scale(5,5);
      c.textAlign='center';
      c.textBaseline='middle';
      c.strokeStyle=c.fillStyle='#e7e6d9';
      c.lineJoin=c.lineCap='round';
      c.lineWidth=.88;
      const line=(...pts)=>{
        c.beginPath();
        for(let i=0;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);
        c.stroke();
      };
      const label=(s,x,y,size=3)=>{
        c.font='bold '+size+'px Arial,sans-serif';
        c.fillText(s,x,y);
      };
      for(const {sx,sy,w,h,draw} of art) {
        c.save();
        c.translate(sx,sy);
        c.beginPath();c.rect(0,0,w,h);c.clip();
        draw(c,line,label);
        c.restore();
      }
    });
    return mode=>{ink.emissiveIntensity=mode ? .88 : 0;};
  }
  return {decal,finish};
}

function vents(face, decal, trim, gap) {
  const slat=material(0x47484b,.45), tab=material(0x656667,.47);
  const vent=group(face,'nawiewy_srodkowe');
  for(const side of [-1,1]) {
    const x=side*56;
    box(vent,[x,117,20],[94,50,4],gap,1.8);
    for(let i=-2;i<=2;i++) box(vent,[x+i*15,117,26],[1.8,46,9],trim);
    for(let i=-1.5;i<=1.5;i++) {
      const blade=box(vent,[x,117+10*i,32],[92,1.95,10],slat,.9);
      blade.rotation.x=-.20;
    }
    mould(vent,x,117,[[101,56,10,32],[99,54,9,37],[94,51,8,37],
      [92,49,7,36],[92,49,7,21]],gap);
    mould(vent,x,117,[[99,54,9,36],[98,53,8,37.6],[94,51,7,37.6],
      [92,49,7,36.6]],slat);
    box(vent,[x,117,34],[44,6,6],gap,2);
    box(vent,[x,117,39],[28,6.8,7],tab,2.3);
    for(let i=-6;i<=6;i++) box(vent,[x+1.7*i,117,42.5],[.65,5,.7],slat);
  }
  box(vent,[0,117,34],[12,34,4],gap,1.8);
  // Knurled vertical thumbwheel. The grooves run across, not along, the wheel.
  surface(vent,1,64,(u,v)=>{
    const a=(v-.5)*1.55, r=20+(Math.round(64*v)%2)*.45;
    return [(u-.5)*9,117+Math.sin(a)*r,19+r*Math.cos(a)];
  },slat);
  decal(0,117,7,49,36.3,c=>{
    c.beginPath();c.arc(3.5,3,1.65,0,2*Math.PI);c.stroke();
    c.beginPath();c.arc(3.5,46,1.65,0,2*Math.PI);c.fill();
  });
}

function switches(face,decal,trim,gap) {
  const rocker=material(0x414145,.4), hazard=material(0x951b1c,.36);
  for(let k=0;k<4;k++) {
    const x=(k-1.5)*54;
    mould(face,x,61,[[53,32,9,32],[51,31,8,36],[47,27,7,36],[46,26,6,32]],gap);
    mould(face,x,61,[[46,26,7,32],[46,26,7,38],[44,24,6,40],[41,21,5,41],
      [30,14,4,40],[0,0,0,40]],k===3 ? trim : rocker);
    if(k===0) decal(x,61,16,14,41.1,(c,line)=>{
      c.strokeRect(1.8,4,12.4,8);
      for(const i of [5,8,11]){
        c.beginPath();c.moveTo(i,10.3);c.bezierCurveTo(i+2,7,i-2,6,i,2);c.stroke();
        line(i-1,3,i,1.5,i+.8,3);
      }
    });
    if(k===1) {
      box(face,[x,61,40.5],[26,14,2],hazard,.99);
      decal(x,61,14,13,41.6,(c,line)=>{
        c.lineWidth=1.5;
        line(1.5,11,7,1.6,12.5,11,1.5,11);
        line(5.1,8.7,7,5.5,8.9,8.7,5.1,8.7);
      });
    }
    if(k===2) decal(x,61,16,14,41.1,(c,line)=>{
      c.beginPath();c.arc(6.5,7,4.6,Math.PI/2,1.5*Math.PI);c.closePath();c.stroke();
      for(const y of [4,7,10])line(8.5,y,14.5,y);
      line(11,1.4,10,5,12,9,11,12.6);
    });
  }
}

function dial(parent,x,y,z,r,depth,mat) {
  const profile=[[.94,0],[1,1],[1,depth-1],[.91,depth],[0,depth]];
  surface(parent,72,4,(u,v)=>{
    const theta=u*Math.PI*2;
    const [radius,h]=profile[Math.round(v*4)];
    const a=radius*r*(1+.023*Math.cos(theta*36));
    return [x+a*Math.cos(theta),y+a*Math.sin(theta),z+h];
  },mat);
}

function receiver(face,decal,trim,gap) {
  const radio=group(face,'radio_kasetowe');
  const body=material(0x242529,.52), key=material(0x484849,.43);
  box(radio,[0,-3,17],[193,54,13],body,3);
  box(radio,[0,-3,22],[183,50,6],trim,2.3);
  // CRH 30 layout. Tuner display stays on independently of the parking lamps.
  box(radio,[-59,8.5,25.6],[55,19,3],gap,1.4);
  const display=canvasMap(416,120,c=>{
    c.fillStyle='#0e211b'; c.fillRect(0,0,416,120);
    c.fillStyle='#afcc8c';
    c.font='bold 31px Arial'; c.fillText('FM 1',19,68);
    c.font='bold 79px monospace'; c.fillText('98.8',116,87);
    c.font='bold 26px Arial';c.fillText('ST',330,47);c.fillText('MHz',330,91);
  });
  surface(radio,1,1,(u,v)=>[-59+51*(u-.5),8.5+14*(v-.5),27.2],
    material(0xffffff,.23,0,{map:display,emissiveMap:display,emissive:0xffffff,emissiveIntensity:.55}));
  for(const x of [-73,-47]) dial(radio,x,-16,25,x===-73?8:5,x===-73?14:10,body);
  box(radio,[14,-13,25],[79,20,4],gap,1);
  box(radio,[16,-12,26.7],[70,16,2],body,.7);
  box(radio,[16,-18.6,27.8],[30,1.2,1],gap);
  for(let i=0;i<5;i++)box(radio,[-17+i*15.5,6,26],[15,10,4],key,.8);
  box(radio,[-22,-12,27],[7,16,7],body,1.2);
  for(const x of [63,79]){
    dial(radio,x,11,25,5,4,key);
    dial(radio,x,-3,25,2.2,3,key);
    box(radio,[x,-18,26.6],[15,10,5],key,1.2);
  }
  decal(0,-3,178,50,30.7,(c,line,label)=>{
    label('Clarion',11,3,4.4);
    label('VOL',6,27);label('BAL',24,27);label('TONE',42,30);
    label('PRESET STATION',103,9,2.8);
    c.lineWidth=.5;line(65,10,65,9,86,9);line(120,9,140,9,140,10);
    for(let i=0;i<5;i++) label(String(i+1),72+15.5*i,16,3.8);
    label('EJECT',67,32,2.4);
    label('CRH 30',105,32,5);
    label('RADIO CASSETTE',105,36,2.6);
    for(const [x,t,b] of [[152,'FM','ST/MO'],[168,'AM','AS']]){
      label(t,x,11,2.8);label(b,x,20,2.6);
    }
    c.lineWidth=1;line(150,39,152,41,154,39);line(166,41,168,39,170,41);
  });
}

function heater(face,decal,trim,gap) {
  const heat=group(face,'nawiew_i_ogrzewanie');
  const key=material(0x292a2e,.56);
  box(heat,[0,-63,17],[186,57,11],key,3);
  for(let k=0;k<6;k++) {
    const x=k===0 ? -34 : -31+k*22;
    box(heat,[x,-49,23],[21,19,6],gap,1.6);
    box(heat,[x,-48,25],[20,16,6],trim,1.4);
    box(heat,[x,-57,26],[6,1.5,1],k===1?material(0xcf883b,.36):key);
  }
  decal(22,-48,137,14,28.2,(c,line)=>{
    line(6,9,6,6,9,6,11,4,16,4,19,6,20,6,20,9,6,9);
    line(11,7,16,7,14,5.5);
    for(let k=1;k<=5;k++){
      const x=15.5+22*k+(k===4 ? 2 : 0);
      if(k<5) {
        c.beginPath();c.arc(x-2,2.6,1.5,0,Math.PI*2);c.fill();
        c.lineWidth=1.7;line(x-2,5,x-2,9,x+1,9,x+3,12);
        c.lineWidth=1;
        if(k<3)line(x+6,6,x,6,x+1.6,4.4,x,6,x+1.6,7.6);
        if(k>1)line(x+5,7,x+4,12,x+2.6,10,x+4,12,x+5.8,10.8);
      }
      if(k>=4){
        const dx=k===4?-8:0;
        c.save();c.translate(x+dx,7);
        if(k===4)c.scale(.61,.76);
        c.translate(-x-dx,-7);
        line(x+dx-4,11,x+dx-6,4,x+dx,3,x+dx+6,4,x+dx+4,11,x+dx-4,11);
        for(const i of [-2,0,2])line(x+dx+i,9,x+dx+i,5,x+dx+i+1,6);
        c.restore();
      }
    }
  });
  // Four-speed blower at left. The handle points to the selected speed.
  dial(heat,-69,-67,23,14,9,key);
  const bar=box(heat,[-69,-67,33],[24,7,7],trim,2.9);
  bar.rotation.z=.59;
  decal(-70,-63,46,54,28,(c,line,label)=>{
    for(let i=0;i<5;i++) {
      const a=(i-2)*.45;
      label(String(i),24+21*Math.cos(a),29+21*Math.sin(a),4.6);
    }
    for(let i=0;i<4;i++) {
      c.save();c.translate(23,6);c.rotate(Math.PI*i/2);
      c.beginPath();c.ellipse(1,-1.7,1,1.7,.55,0,2*Math.PI);c.fill();c.restore();
    }
  });
  // Single mechanical temperature slider, with a blue-to-red scale.
  box(heat,[22,-77,23],[132,7,3],gap,1.4);
  box(heat,[28,-77,29],[16,10,14],trim,2.5);
  box(heat,[28,-77,36],[1.3,6,1],material(0xcccbbc,.5));
  decal(24,-65,74,5,23,(c,line)=>{
    const tint=c.createLinearGradient(0,0,74,0);
    tint.addColorStop(0,'#3698ef');tint.addColorStop(1,'#fb3c29');
    c.fillStyle=tint;c.beginPath();c.roundRect(0,1,74,3,1.5);c.fill();
  });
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

// The outer cap rolls into the dashboard. The receiver, heater panel and bin
// share a single tapering recess with two small cross-members.
function bezel(face,trim,gap) {
  const body=material(0x2f3035,.65);
  const edge=material(0x101114,.6);
  const skin=material(0x39393f,.59);
  mould(face,0,0,[
    [258,345,31,-123,0,.12],[259,345,31,-1,0,.12],[258,344,31,13,0,.12],
    [252,338,29,23,0,.12],[245,331,25,27,0,.12],[238,324,22,28,0,.12]
  ],body);
  mould(face,0,0,[
    [239,325,22,28,0,.12],[236,322,21,28.4,0,.12],[232,318,20,28,0,.12]
  ],edge);
  // Flat carrier punched for two independent louvres. The wheel and
  // switches sit on the bridge, with the vertical fins visible behind it.
  const lip=[222,307,17,34.4,0,.12], opening=[206,188,9,34.4,-58,.075];
  const loop=(row,x=0)=>Array.from({length:32},(_,i)=>{
    const [px,py]=perimeter(row,i);
    return new T.Vector2(px+x,py);
  });
  const panel=new T.Shape(loop(lip));
  for(const x of [-56,56])panel.holes.push(new T.Path(loop([96,52,8,0,117],x)));
  panel.holes.push(new T.Path(loop(opening)));
  mesh(face,new T.ShapeGeometry(panel),skin).position.z=lip[3];
  mould(face,0,0,[
    [232,318,20,28,0,.12],[231,317,20,31,0,.12],[227,312,18,34,0,.12],lip
  ],skin);
  mould(face,0,0,[
    opening,[203,186,8,33,-58,.075],[201,184,7,30,-58,.075],[200,182,7,21,-58,.075]
  ],skin);
  box(face,[0,-30,7],[206,129,13],gap,3);
  for (const y of [-32,-94]) box(face,[0,y,23],[199,5,16],trim,2);
  const cubby=group(face,'polka_pod_ogrzewaniem');
  const lining=material(0x131416,.88,0,{envMapIntensity:.14,vertexColors:true});
  const well=mould(cubby,0,-122,[
    [198,57,5,20],[192,58,5,28],[181,54,5,29],[177,50,4,28],
    [175,48,4,26],[171,45,4,14],[165,39,5,-21],[160,34,5,-27]
  ],lining);
  const vertices=well.geometry.attributes.position;
  const tones=[];
  for(let i=0;i<vertices.count;i++){
    const tone=.025+.975*T.MathUtils.smoothstep(vertices.getZ(i),-15,29);
    tones.push(tone,tone,tone);
  }
  well.geometry.setAttribute('color',new T.Float32BufferAttribute(tones,3));
  box(cubby,[0,-122,-28],[163,40,4],gap,1.8);
}

// Recess the smaller corner outlets into the vinyl pad.
function sideOutlets(car) {
  const gap=material(0x0e0f11,.7), trim=material(0x393a3e,.53);
  const steel=material(0x47484b,.45);
  for(const side of [1,-1]){
    const name='kratka_'+(side>0?'L':'P');
    for(const piece of ['dno','rama',0,1,2,3,4])removeNamed(car,name+'_'+piece);
    const g=group(car,name);
    g.position.set(-.513,.819,.644*side);
    g.rotation.y=Math.PI/2+side*.055;
    g.scale.set(.001*side,.001,.001);
    mould(g,0,0,[[118,75,15,-24],[116,74,14,6],[112,70,13,12],[108,67,12,13],
      [105,64,12,10]],gap);
    mould(g,0,0,[[107,65,12,10],[105,64,12,15],[101,61,11,17],[87,52,9,17],
      [84,50,9,15],[84,50,9,8]],trim);
    box(g,[0,0,7],[101,60,3],gap);
    for(let j=-2;j<=2;j++){
      box(g,[14*j,0,11],[1.4,48,5],trim);
      box(g,[0,9*j,16],[82,2,7],steel,.8).rotation.x=-.22;
    }
    box(g,[0,0,20],[19,6,4],steel,1.7);
  }
}

export function consolePanel(car) {
  removeNamed(car,'radio','konsola');
  for(const side of [0,1]) for(const piece of ['dno','rama',0,1,2,3,4])
    removeNamed(car,'kratka_S'+side+'_'+piece);
  const face=group(car,'konsola_P10');
  face.position.set(-.487,.725,-.015);
  face.rotation.order='YXZ';
  face.rotation.y=Math.PI*.45;
  face.rotation.x=-.092;
  face.scale.setScalar(.001);
  const trim=material(0x303135,.56), gap=material(0x08090a,.91);
  const {decal,finish}=printAtlas(face);
  bezel(face,trim,gap);
  vents(face,decal,trim,gap);
  switches(face,decal,trim,gap);
  receiver(face,decal,trim,gap);
  heater(face,decal,trim,gap);
  // Close the gap between the centre stack and the gear lever with
  // the shallow lower moulding and the lip of the ashtray.
  const foot=group(face,'podstawa_konsoli');
  box(foot,[0,-193,-6],[211,62,76],trim,9);
  box(foot,[9,-183,32],[146,19,5],gap,2);
  box(foot,[9,-183,34],[143,16,6],trim,2);
  box(foot,[9,-179,37],[112,4,5],gap,1.7);
  dial(foot,-82,-183,31,10,7,gap);
  dial(foot,-82,-183,38,8,5,trim);
  // Rubber mat on the sloping tunnel just ahead of the boot.
  const mat=group(car,'wkladka_tunelu');
  mat.position.set(-.395,.531,0);
  mat.rotation.z=-.157;
  box(mat,[0,0,0],[.056,.008,.152],trim,.0039);
  box(mat,[0,.004,0],[.045,.004,.14],gap,.0019);
  for(let i=-3;i<=3;i++)box(mat,[i*.006,.006,0],[.0016,.0015,.13],trim);
  sideOutlets(car);
  lever(car,trim,gap);
  return finish();
}
