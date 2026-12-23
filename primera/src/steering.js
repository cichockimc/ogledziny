import * as T from './engine.js';
import { group, material, mesh, surface, canvasMap, tube } from './parts.js';

// Early P10, two-spoke wheel without an airbag. Coordinates in millimetres
// in the wheel frame: X to the driver's right, Y up, Z towards the driver.
function rubber(colour, roughness, scale, texture) {
  const grain = texture.clone();
  grain.wrapS = grain.wrapT = T.RepeatWrapping;
  grain.repeat.setScalar(1/scale);
  grain.needsUpdate = true;
  return material(colour,roughness,0,{ bumpMap:grain, bumpScale:.28 });
}

function mould(x,y,z) {
  const radius = Math.sqrt(x*x+y*y)-187;
  const rim = Math.sqrt(radius*radius+.9*z*z)-15;
  // One moulding. Taper the arms, then flare into the bottom half of
  // the grip. A smooth union keeps the specular band across the join.
  x = Math.abs(x);
  if (x<48 || y>4 || y< -140) return rim;
  const t = T.MathUtils.clamp((x-77)/94,0,1);
  const end = x-(77+94*t);
  const height = (y+48+23*t)*.78;
  const depth = z+12-12*t;
  const arm = Math.sqrt(end*end+height*height+depth*depth)-17.7;
  const blend = Math.max(0, 1-Math.abs(rim-arm)/37);
  return Math.min(rim,arm)-9.25*blend*blend;
}

// Surface nets: one vertex per cell crossed by the mould. Join neighbouring
// cells around each crossing edge. Normals come from the continuous profile.
function casting(parent,mat) {
  // Bounds ±216 mm across the grip, -44 to +36 mm in depth, including
  // the extra thickness where the spokes blend into the rim.
  const n=109, stride=[1,n,n*n], step=4, layers=21;
  const middle=(n-1)/2, originZ=11;
  const field=new Float32Array(n*n*layers), vertex=new Int32Array(field.length);
  const pos=[], norm=[], uv=[], faces=[];
  const corners=[0,1,n,n+1,n*n,n*n+1,n*n+n,n*n+n+1];
  const at=(x,y,z)=>mould((x-middle)*step,(y-middle)*step,(z-originZ)*step);
  let i=0;
  for(let z=0;z<layers;z++) for(let y=0;y<n;y++) for(let x=0;x<n;x++)
    field[i++]=at(x,y,z);

  function add(x,y,z) {
    const dx=mould(x+.1,y,z)-mould(x-.1,y,z);
    const dy=mould(x,y+.1,z)-mould(x,y-.1,z);
    const dz=mould(x,y,z+.1)-mould(x,y,z-.1);
    const len=Math.hypot(dx,dy,dz);
    const move=.2*mould(x,y,z)/(len*len);
    pos.push(x-move*dx,y-move*dy,z-move*dz);
    norm.push(dx/len,dy/len,dz/len);
    uv.push(x+.45*z,y+.41*z);
  }
  for(let z=0;z<layers-1;z++) for(let y=0;y<n-1;y++) for(let x=0;x<n-1;x++){
    const index=x+n*(y+n*z);
    let mask=0;
    for(let c=0;c<8;c++) if(field[index+corners[c]]<0) mask|=1<<c;
    if(!mask || mask===255)continue;
    let sx=0,sy=0,sz=0,count=0;
    for(let axis=0;axis<3;axis++) {
      const bit=1<<axis;
      for(let c=0;c<8;c++) {
        if(c & bit)continue;
        const a=field[index+corners[c]], b=field[index+corners[c+bit]];
        if((a<0)===(b<0))continue;
        const f=a/(a-b);
        sx+=(c&1)+(axis===0?f:0);
        sy+=((c>>1)&1)+(axis===1?f:0);
        sz+=(c>>2)+(axis===2?f:0);
        count++;
      }
    }
    const a=vertex[index]=pos.length/3;
    add(step*(x-middle+sx/count),step*(y-middle+sy/count),step*(z-originZ+sz/count));
    for(let k=0;k<3;k++){
      if((field[index]<0)===(field[index+stride[k]]<0))continue;
      const s=stride[(k+1)%3], t=stride[(k+2)%3];
      const b=vertex[index-s], c=vertex[index-s-t], d=vertex[index-t];
      if(field[index]<0) faces.push(a,b,c,a,c,d);
      else faces.push(a,d,c,a,c,b);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(faces);
  mesh(parent,geo,mat,'wieniec_i_ramiona');
}

// Each half outline runs from the top centre, along the right shoulder,
// to the bottom centre. Mirror the curves to keep the pad symmetrical.
function cover(parent,curves,centre,face,mat,name) {
  const section=[ [0,-48],[.65,-47],[.89,-36],[.98,-23],[1,-10],[1,-5],
    [.997,-2.8],[.989,-1.4],[.977,-.45],[.96,0] ];
  for(let i=1;i<=24;i++)section.push([.96*(1-i/24),0]);
  const panel=surface(parent,96,section.length-1,(u,v)=>{
    const t=Math.abs(u-.5)*2*curves.length;
    const i=Math.min(Math.floor(t),curves.length-1);
    const f=t-i, b=1-f;
    const [a,c,d,e]=curves[i];
    const cubic=j=>a[j]*b*b*b+3*c[j]*b*b*f+3*d[j]*b*f*f+e[j]*f*f*f;
    const [radius,dz]=section[Math.round(v*(section.length-1))];
    const x=(u<.5?1:-1)*radius*cubic(0);
    const y=centre+(cubic(1)-centre)*radius;
    return [x,y,face(x,y)+dz];
  },mat);
  panel.name=name;
  const {position,uv}=panel.geometry.attributes;
  for(let i=0;i<position.count;i++)uv.setXY(i,position.getX(i),position.getY(i));
}

function horn(parent,grain) {
  const pad=rubber(0x414346,.50,111,grain);
  const lip=rubber(0x4a4b4d,.42,60,grain);
  lip.bumpScale=.08;
  const black=material(0x111213,.72);
  const height=(x,y)=>24-.00088*x*x-.00175*(y-5)**2;
  const upper=[
    [[0,55],[54,55],[72,23],[104,-25]],
    [[104,-25],[110,-34],[108,-38],[104,-38]],
    [[104,-38],[70,-33],[40,-32],[0,-32]]
  ];
  const lower=[
    [[0,-34],[40,-34],[70,-35],[104,-40]],
    [[104,-40],[108,-41],[106,-49],[96,-60]],
    [[96,-60],[84,-74],[81,-73],[61,-73]],
    [[61,-73],[42,-73],[21,-72],[0,-72]]
  ];
  // Recess the emblem in the top moulding. Leave a narrow shadow line
  // between the horn switch and the lower, smoother trim.
  cover(parent,upper,9,(x,y)=>height(x,y)-4*(1-T.MathUtils.smoothstep(Math.hypot(x,y-7),18,24)),pad,'klakson');
  cover(parent,lower,-54,(x,y)=>{
    const t=T.MathUtils.clamp((-y-34-6*(x/104)**2)/38,0,1);
    return height(x,y)-1+4.8*Math.sin(t*Math.PI);
  },lip,'nakladka_dolna');
  const join=Array.from({length:49},(_,i)=>{
    const x=(i-24)*4.33, y=-33-6*(x/107)**2;
    return [x,y,height(x,y)-4];
  });
  tube(parent,join,2.1,black,10);

  // Embossed horn symbol just below the round badge.
  const mark=[[-7,1],[-7,-2],[-2,-2],[3,-4],[3,4],[-2,1],[-7,1]];
  for(const [delta,colour] of [[-.5,0x68696b],[0,0x212225]]) {
    const ink=material(colour,.73);
    function line(points) {
      tube(parent,points.map(([x,h])=>{
        const y=-21+h+delta;
        return [x,y,height(x,y)+.26];
      }),.45,ink,6);
    }
    line(mark);
    for(const x of [5,7])line([[x,-2],[x+.65,0],[x,2]]);
  }
}

function emblem(parent) {
  const badge=group(parent,'emblemat_Nissan');
  badge.position.set(0,7,20);
  const chrome=material(0xb2b5b8,.33,.67);
  const graphite=material(0x242629,.45,.26);
  function disc(profile,mat) {
    surface(badge,64,profile.length-1,(u,v)=>{
      const [radius,z]=profile[Math.round(v*(profile.length-1))];
      return [radius*Math.cos(-u*2*Math.PI),radius*Math.sin(-u*2*Math.PI),z];
    },mat);
  }
  disc([[0,2],[17,2],[19,2.3],[21,1.9],[22,-3]],graphite);
  disc([[14.7,2],[15.4,3.4],[17,3.8],[18,3.5],[18.8,2.1]],chrome);
  const letters=canvasMap(768,220,c=>{
    const enamel=c.createLinearGradient(0,0,0,220);
    enamel.addColorStop(0,'#b5b6b8');
    enamel.addColorStop(.1,'#46484a');
    enamel.addColorStop(.64,'#212328');
    enamel.addColorStop(1,'#737578');
    c.fillStyle=enamel;
    c.fillRect(0,0,768,220);
    c.font='bold 157px Arial, sans-serif';
    c.fillStyle='#f1f2f2';
    c.textAlign='center';
    c.fillText('NISSAN',384,172,698);
  });
  surface(badge,12,1,(u,v)=>[(u-.5)*36,(v-.5)*10,4+2*u*(1-u)],
    material(0xd2d4d6,.34,.29,{map:letters,emissiveMap:letters,emissive:0xffffff,emissiveIntensity:.21}));
}

export function steeringWheel(parent) {
  const grain=canvasMap(256,256,(c,w,h)=>{
    let seed=1991;
    const pixels=c.createImageData(w,h);
    for(let k=0;k<pixels.data.length;k+=4) {
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      pixels.data[k]=pixels.data[k+1]=pixels.data[k+2]=seed>>>24;
      pixels.data[k+3]=255;
    }
    c.putImageData(pixels,0,0);
  },false);
  casting(parent,rubber(0x404245,.405,76,grain));
  horn(parent,grain);
  emblem(parent);
}
