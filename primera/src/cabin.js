import * as T from './engine.js';
import { group, material, box, tube, surface, removeNamed, canvasMap } from './parts.js';

// Break up the original flat dash with a continuous reveal, blower tabs,
// a demister grille and a recessed latch. Vehicle coordinates are metres.
export function cabin(car) {
  const g=group(car,'wykonczenie_kabiny');
  const dark=material(0x141517,.85), trim=material(0x303137,.63);
  const edge=material(0x58595d,.55), carpet=material(0x26262b,.99);
  const steel=material(0x999a9f,.39,.6);
  removeNamed(car,'deska');
  const vinyl=canvasMap(256,256,(c,w,h)=>{
    const pixels=c.createImageData(w,h);
    let seed=6423;
    for(let i=0;i<pixels.data.length;i+=4){
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      const n=40+((seed>>>24)/255)*14;
      pixels.data.set([n,n,n+4,255],i);
    }
    c.putImageData(pixels,0,0);
  });
  vinyl.wrapS=vinyl.wrapT=T.RepeatWrapping;
  // Follow build.py's section through the binnacle. Sample a continuous
  // quadratic fillet at each step instead of the faceted GLB crease.
  const top=material(0xffffff,.78,0,{map:vinyl,bumpMap:vinyl,bumpScale:.00055,side:T.DoubleSide});
  const board=surface(g,64,88,(u,v)=>{
    const z=1.47*(v-.5);
    const h=1-T.MathUtils.smoothstep(Math.abs(z-.36),.18,.285);
    const d=.035*T.MathUtils.smoothstep(Math.abs(z),.62,.735);
    const row=[[-1.013+.105*(z/.735)**2,.922-d],[-.74,.925-d+.022*h],
      [-.6,.922-d+.066*h],[-.535+.012*h,.908-d+.080*h],
      [-.51+.004*h,.888-d+.092*h],[-.508-.055*h,.868-d+.102*h],
      [-.51-.075*h,.80],[-.512-.03*h,.752]];
    const t=u*8, i=Math.min(7,Math.floor(t)), f=t-i;
    const section=k=>row[Math.min(7,Math.max(0,i+k))];
    const sample=k=>.5*(1-f)**2*section(-1)[k]+(.5+f-f*f)*section(0)[k]+.5*f*f*section(1)[k];
    return [sample(0),sample(1),z];
  },top);
  const {position,uv}=board.geometry.attributes;
  for(let i=0;i<position.count;i++)uv.setXY(i,position.getZ(i)/.28,(position.getX(i)-position.getY(i))/.28);
  for (const side of [1,-1]){
    const z=side*.655;
    box(g,[-.227,.871,side*.744],[.81,.025,.053],trim,.007);
    box(g,[.551,.875,side*.747],[.57,.022,.053],trim,.007);
    for(let i=0;i<5;i++){
      const blade=car.getObjectByName('kratka_'+(side>0?'L':'P')+'_'+i);
      blade.material=trim;
      blade.scale.y*=.68;
    }
    box(g,[-.488,.816,z],[.008,.010,.022],dark,.003);
    box(g,[-.483,.818,z],[.002,.0014,.017],edge);
    // Ambient shadow at the bottom of each footwell.
    box(g,[-.391,.266,side*.377],[.846,.036,.545],carpet,.015);
    box(g,[-.396,.286,side*.377],[.712,.008,.493],dark,.003);
    box(g,[-.396,.290,side*.377],[.692,.005,.475],carpet,.002);
    box(g,[-.855,.434,side*.392],[.019,.347,.594],dark);
  }
  const demist=canvasMap(512,64,c=>{
    c.fillStyle='#222326'; c.fillRect(0,0,512,64);
    c.fillStyle='#0a0a0b';
    for(let x=6;x<508;x+=12)c.fillRect(x,7,8,50);
  });
  const slats=material(0xffffff,.85,0,{map:demist,side:T.DoubleSide});
  for(const side of [1,-1]){
    surface(g,2,18,(u,v)=>{
      const z=side*(.075+v*.43), x=-.87+.047*(u-.5);
      const hood=1-T.MathUtils.smoothstep(Math.abs(z-.36),.19,.27);
      return [x,.924+(x+1.013-.105*(z/.735)**2)/(.273-.105*(z/.735)**2)*(.003+.022*hood),z];
    },slats);
  }
  tube(g,[[-.51,.759,-.697],[-.508,.759,-.601],[-.508,.759,-.147]],.002,dark);
  removeNamed(car,'schowek_klamka');
  box(g,[-.504,.702,-.43],[.013,.038,.109],dark,.006);
  box(g,[-.497,.709,-.43],[.012,.019,.103],trim,.004);
  tube(g,[[-.504,.708,-.35],[-.496,.708,-.35]],.008,steel,18);
  box(g,[-.495,.708,-.35],[.002,.009,.0015],dark);
  // The European diesel has three rubber pedal pads. Ribs follow the
  // original tilt and the throttle has longitudinal grooves.
  for(const [name,z] of [['gaz',.235],['hamulec',.35],['sprzeglo',.47]]){
    const pedal=car.getObjectByName('pedal_'+name);
    pedal.material=dark;
    const ribs=group(g,'nakladka_'+name);
    ribs.position.set(-.730,.36,z);
    ribs.rotation.z=.44;
    const gas=name==='gaz';
    for(let i=-2;i<=2;i++)box(ribs,[.010,gas?0:i*.009,gas?i*.008:0],
      gas?[.003,.1,.003]:[.003,.003,.057],trim);
    tube(g,[[-.743,.363,z],[-.79,.471,z],[-.777,.565,z]],.009,dark);
  }
  const icons=canvasMap(240,96,c=>{
    c.lineWidth=5;
    c.strokeStyle='#c4c4b8';
    c.beginPath(); c.arc(52,47,22,-Math.PI/2,Math.PI/2); c.closePath();c.stroke();
    for(let i=0;i<3;i++){
      c.beginPath();c.moveTo(10,30+i*16);c.lineTo(43,30+i*16);c.stroke();
    }
    c.beginPath();c.moveTo(24,16);c.bezierCurveTo(8,36,45,59,25,78);c.stroke();
    c.beginPath();c.arc(119,53,19,Math.PI,2*Math.PI);c.lineTo(119,53);c.closePath();c.stroke();
    for(let i=0;i<5;i++){
      c.save();c.translate(119,53);c.rotate(i*Math.PI/4);
      c.fillStyle='#c4c4b8';c.fillRect(-31,-2,6,4);c.restore();
    }
  });
  for(let i=-1;i<=1;i++)box(g,[-.502,.736,.655+i*.027],[.012,.036,.025],trim,.003);
  const switches=material(0xffffff,.7,0,{map:icons,transparent:true,depthWrite:false,
    emissiveMap:icons,emissive:0xffefd1,emissiveIntensity:0});
  surface(g,1,1,(u,v)=>[-.495,.736+.03*(v-.5),.655+.081*(.5-u)],switches);
  return mode => { switches.emissiveIntensity=mode ? .88 : 0; };
}

