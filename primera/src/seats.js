import * as T from './engine.js';
import { group, material, mesh, box, surface, canvasMap, tube, removeNamed } from './parts.js';

// Grey jacquard with a small staggered dash motif, shared by the door cards.
function cloth() {
  const map = canvasMap(192,192,(ctx,w,h) => {
    const pixels = ctx.createImageData(w,h);
    let seed = 521;
    for (let j=0; j<h; j++) for (let i=0; i<w; i++) {
      seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
      const y = j%48, x = (i + 24*Math.floor(j/48) + Math.floor(y*.6))%48;
      const fleck = x > 9 && x < 15 && y > 6 && y < 25;
      const shadow = x > 17 && x < 23 && y > 16 && y < 34;
      const v = 95 + (seed/4294967296-.5)*26 + ((i+j)%2)*8 - (shadow ? 21 : 0);
      const k = 4*(i+j*w);
      pixels.data[k] = v + (fleck ? 20 : 0);
      pixels.data[k+1] = v + (fleck ? 26 : 2);
      pixels.data[k+2] = v + (fleck ? 33 : 8);
      pixels.data[k+3] = 255;
    }
    ctx.putImageData(pixels,0,0);
  });
  map.wrapS = map.wrapT = T.RepeatWrapping;
  return material(0xffffff,.96,0,{map,side:T.DoubleSide});
}

function upholstered(g, nx, ny, point, w,h,m) {
  const uv = surface(g,nx,ny,point,m).geometry.attributes.uv;
  for (let i=0; i<uv.count; i++) uv.setXY(i,uv.getX(i)*w/.108,uv.getY(i)*h/.108);
}

function pad(g, z, rear, upright, m) {
  const angle = (rear ? 22 : 17)*Math.PI/180;
  const c = Math.cos(angle), s = Math.sin(angle);
  const width = rear ? .184 : .149;
  const length = upright ? (rear ? .50 : .54) : .438;
  const centre = upright ? (rear ? 1.20 : .25) : (rear ? .88 : -.07);
  const height = upright ? (rear ? .75 : .74) : (rear ? .515 : .49);
  const transform = (side,v,relief) => {
    const along = (v-.5)*length, d = .065+relief;
    return upright ? [centre+s*along-c*d,height+c*along+s*d,z+side]
      : [centre+along,height+relief,z+side];
  };
  const round = v => .016 * Math.pow(Math.abs(2*v-1), 10);
  function cushion(u,v) {
    const seam = Math.exp(-(((v-.44)/.022)**2));
    const relief = .005 + .011*Math.sin(u*Math.PI) - round(v) - .004*seam;
    return transform((u*2-1)*width,v,relief);
  }
  upholstered(g,10,24,cushion,2*width,length,m.fabric);
  for (const k of [-1,1]) {
    const bolster = (u,v) => {
      const rise = (rear ? .021 : upright ? .052 : .036) * Math.sin(Math.PI*u);
      const fade = 1-Math.pow(2*v-1,8);
      const d = .005 + rise*fade*(.5+.5*Math.sin(v*Math.PI)) - .028*u**6 - round(v)
        - .004*Math.exp(-(((v-.44)/.022)**2))*(1-u);
      return transform(k*(width + u*(rear ? .056 : .078)),v,d);
    };
    surface(g,8,24,bolster,m.plain);
    tube(g,Array.from({length:25},(_,i) => cushion((k+1)/2,i/24)),.00155,m.thread,5);
  }
  tube(g,Array.from({length:13},(_,i) => cushion(i/12,.44)),.0012,m.thread,5);
}

function headrest(car,g,side,rear,m) {
  const z = side*.36, x = rear ? 1.303 : .336;
  const y = rear ? 1.081 : 1.137;
  removeNamed(car,(rear ? 'kanapa' : 'fotel')+'_zaglowek_'+(side>0?'L':'P'));
  for (const dz of [-.073,.073]) {
    const p = [x, rear ? .993 : 1.017,z+dz];
    tube(g,[[x,p[1]-.035,p[2]],[x,y,p[2]]],.0058,m.steel,10);
    box(g,p,[.031,.017,.029],m.trim,.004);
  }
  const pad = box(g,[x,y,z],[.107,rear ? .133 : .164,.267],m.plain,.044);
  pad.rotation.z = -.13;
}

function safety(g,s,m) {
  // Unlatched belt hangs down the B pillar from the upper guide.
  const guide = [.304,1.139,s*.641];
  box(g,guide,[.068,.06,.046],m.trim,.012);
  const path = [[.304,1.148,.622],[.292,1.055,.649],[.256,.868,.68],
    [.23,.663,.684],[.208,.471,.675],[.155,.31,.647]];
  surface(g,1,path.length-1,(u,v) => {
    const [x,y,z] = path[Math.round(v*(path.length-1))];
    return [x+(u-.5)*.046,y,z*s];
  },m.belt);
  box(g,[.155,.309,.647*s],[.058,.061,.032],m.trim);
  box(g,[.259,.865,.678*s],[.058,.027,.018],m.trim,.004);
  box(g,[.259,.839,.674*s],[.025,.031,.004],m.steel);
  for (const [x,y,z] of [[.061,.498,.104],[1.015,.532,.153]]) {
    box(g,[x,y-.039,z*s],[.042,.102,.027],m.trim,.006);
    box(g,[x-.007,y+.012,z*s],[.023,.007,.023],m.release);
    box(g,[x+.01,y+.012,z*s],[.006,.003,.018],m.dark);
  }
}

function door(g,s,rear,m) {
  const x = rear ? .27 : -.60, len = rear ? .55 : .79;
  const start = x+.034, width = len-.071;
  const insert = (u,v) => [
    start+width*u+.008*(1-2*u)*(2*v-1)**8,
    .568+.236*v, s*(.712-.004*Math.sin(v*Math.PI))
  ];
  upholstered(g,12,8,insert,width,.236,m.fabric);
  for (const k of [0,1]) tube(g, [insert(0,k),insert(1,k)],.0018,m.thread,6);
  // Recessed interior latch over the original surround, plus lock slider.
  const latch=x+(rear ? 0 : .124);
  box(g,[latch+.099,.745,s*.699],[.082,.036,.008],m.dark,.003);
  box(g,[latch+.098,.743,s*.694],[.065,.014,.009],m.handle,.004);
  box(g,[latch+.165,.747,s*.703],[.029,.018,.014],m.trim,.004);
  // Keep hand-operated windows. The knob sits on a short spindle.
  const knob = x+.258;
  tube(g,[[knob,.548,s*.692],[knob,.548,s*.673]],.009,m.trim,12);
  const cap = box(g,[knob,.548,s*.667],[.03,.03,.021],m.handle,.01);
  cap.rotation.z = .12;
  const pull = x+.5*len+.05;
  box(g,[pull,.649,s*.685],[len*.215,.006,.031],m.dark,.002);
  box(g,[pull,.651,s*.67],[len*.237,.009,.012],m.trim,.004);
  if (!rear) {
    box(g,[x+.427,.416,s*.696],[.54,.112,.041],m.handle,.014);
    box(g,[x+.427,.47,s*.697],[.5,.007,.024],m.dark);
  }
}

// Everything attached to this group is static and indexed. Keep the extra
// cabin detail to one draw per finish, including all four patterned inserts.
function batch(g) {
  const batches = new Map();
  for (const o of [...g.children]) {
    if (!batches.has(o.material)) batches.set(o.material,{position:[],normal:[],uv:[],indices:[]});
    const b = batches.get(o.material), offset = b.position.length/3;
    o.updateMatrix();
    const geom = o.geometry.applyMatrix4(o.matrix);
    for (const key of ['position','normal','uv']) b[key].push(...geom.attributes[key].array);
    for (const i of geom.index.array) b.indices.push(i+offset);
    o.removeFromParent();
    geom.dispose();
  }
  for (const [mat,b] of batches) {
    const geom = new T.BufferGeometry();
    for (const key of ['position','normal','uv'])
      geom.setAttribute(key,new T.Float32BufferAttribute(b[key],key === 'uv' ? 2 : 3));
    geom.setIndex(b.indices);
    mesh(g,geom,mat);
  }
}

export function seats(car) {
  const g = group(car,'tapicerka_i_pasy');
  const m = {
    fabric: cloth(), plain: material(0x494b52,.94,0,{side:T.DoubleSide}),
    trim: material(0x25262a,.65), handle: material(0x414146,.56),
    dark: material(0x121315,.8), thread: material(0x36373b,.95),
    belt: material(0x333439,.84,0,{side:T.DoubleSide}),
    steel: material(0xa1a4a5,.31,.67), release: material(0x99332c,.56)
  };
  car.traverse(o => {
    if (o.isMesh && o.material.name === 'tapicerka') o.material = m.plain;
  });
  for (const s of [-1,1]) {
    const frontCatch=car.getObjectByName('klamka_wew_przod_'+(s>0?'L':'P'));
    if(frontCatch)frontCatch.position.x+=.124;
    safety(g,s,m);
    for (const rear of [false,true]) {
      for (const upright of [false,true]) pad(g,s*.36,rear,upright,m);
      headrest(car,g,s,rear,m);
      door(g,s,rear,m);
    }
  }
  batch(g);
}
