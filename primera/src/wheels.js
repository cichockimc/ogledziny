import * as T from './engine.js';
import { group, material, mesh, surface, tube, canvasMap, removeNamed } from './parts.js';
import { tyre } from './tyre.js';

const turn = Math.PI * 2;
const polar = (r,a,z) => [r*Math.cos(a),r*Math.sin(a),z];

function lathe(parent,profile,finish) {
  return surface(parent,profile.length-1,96,(u,v)=>{
    const [r,z]=profile[Math.round(u*(profile.length-1))];
    return polar(r,turn*v,z);
  },finish);
}

// One annular sector per vent. The first loop joins the two continuous
// rings. The next loops roll the lip into the opening down to the steel.
function vents(parent,finish) {
  const positions=[], indices=[];
  const segments=32;
  const step=turn/12;
  for(let k=0;k<12;k++) {
    for(let i=0;i<=segments;i++) {
      const angle=turn*i/segments;
      const c=Math.cos(angle), s=Math.sin(angle);
      const edge=Math.max(Math.abs(c),Math.abs(s));
      const r=.133+.033*c/edge, a=s/edge*step/2;
      // A rounded trapezoid, narrower at the hub.
      const t=Math.pow(c**6+s**6,-1/6);
      const holeR=.134+.022*c*t, holeA=.100*s*t;
      const start=positions.length/3;
      const loops=[[r,a,.087-(r-.1)*.08],
        [.134+.029*c*t,.155*s*t,.086-.002*c*t],
        [.134+.026*c*t,.133*s*t,.085-.002*c*t],
        [.134+.023*c*t,.11*s*t,.0825-.002*c*t],
        [holeR,holeA,.079-.002*c*t],
        [holeR,holeA,.069]];
      for(const [radius,theta,z] of loops) positions.push(...polar(radius,k*step+theta,z));
      if(i) for(let j=0;j<loops.length-1;j++){
        const b=start+j, a=b-loops.length;
        indices.push(a,b,b+1,a,b+1,a+1);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  mesh(parent,g,finish,'otwory_kolpaka');
}

function buildWheel() {
  const wheel=new T.Group();
  const silver=material(0xb3b5b7,.39,.32,{side:T.DoubleSide});
  const ring=material(0x73767a,.38,.46,{side:T.DoubleSide});
  const steel=material(0x262729,.59,.37,{side:T.DoubleSide});
  const rubber=material(0x17191b,.72);
  tyre(wheel);
  lathe(wheel,[[0,.054],[.095,.055],[.118,.048],[.13,.040],[.15,.038],
    [.162,.057],[.167,.072],[.174,.078],[.179,.073],[.179,-.067],[.17,-.073],[.04,-.018],[0,-.018]],steel);
  lathe(wheel,[[0,.097],[.041,.0965],[.05,.095],[.053,.093],[.055,.09],
    [.057,.089],[.082,.088],[.091,.086],[.095,.085],[.10,.087]],silver);
  lathe(wheel,[[.053,.0935],[.054,.0919],[.056,.0903],[.057,.0895]],ring);
  lathe(wheel,[[.166,.08172],[.17,.082],[.174,.080],[.176,.077],[.175,.074]],silver);
  vents(wheel,silver);
  const map=canvasMap(512,112,(c,w,h)=>{
    c.textAlign='center'; c.font='bold 90px Arial, sans-serif';
    c.fillStyle='#eee'; c.fillText('NISSAN',w/2,94,500);
    c.fillStyle='#434649'; c.fillText('NISSAN',w/2,87,500);
  });
  surface(wheel,1,1,(u,v)=>[(u-.5)*.076,(v-.5)*.017,.0974],
    new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
  tube(wheel,[[0,-.146,.044],[0,-.151,.082],[0,-.15,.094]],.0045,rubber);
  tube(wheel,[[0,-.15,.088],[0,-.149,.098]],.0052,rubber);
  return wheel;
}

// Follow the measured cut edge rather than drawing circles over the wings.
function archLip(car, parent, x,y,rx,ry,side,paint) {
  const samples=[],p=new T.Vector3();
  car.getObjectByName('nadwozie').traverse(o=>{
    if(!o.isMesh || o.material.name!=='lakier') return;
    const attr=o.geometry.attributes.position;
    for(let i=0;i<attr.count;i++){
      p.fromBufferAttribute(attr,i).applyMatrix4(o.matrixWorld);
      const dx=(p.x-x)/rx, dy=(p.y-y)/ry;
      if(side*p.z<.74 || dy<.04 || Math.abs(Math.hypot(dx,dy)-1)>.0016)continue;
      samples.push([Math.atan2(dy,dx),p.x,p.y,p.z]);
    }
  });
  samples.sort((a,b)=>a[0]-b[0]);
  const arc=samples.filter((a,i)=>!i || a[0]-samples[i-1][0]>.001);
  if(arc.length<8)return;
  surface(parent,arc.length-1,4,(u,v)=>{
    const [t,px,py,pz]=arc[Math.round(u*(arc.length-1))];
    const [dr,dz]=[[-.002,-.012],[-.002,-.001],[0,.002],[.004,.0025],[.012,-.004]][Math.round(v*4)];
    const blend=T.MathUtils.smoothstep(py-y,.015,.16);
    return [px+dr*Math.cos(t)*blend,py+dr*Math.sin(t)*blend,pz+side*(dz*blend-.003*(1-blend))];
  },paint);
}

export function wheels(car) {
  const prototype=buildWheel();
  const arches=group(car,'ranty_nadkoli');
  const paint=material(0x5c1026,.3,.48,{side:T.DoubleSide});
  car.updateMatrixWorld(true);
  for(const side of [1,-1]) for (const front of [true,false]) {
    const key='kolo_'+(side>0?'L':'P')+(front?'P':'T');
    removeNamed(car,key);
    const wheel=prototype.clone();
    wheel.name=key;
    wheel.rotation.y=side>0?0:Math.PI;
    wheel.position.set(front?-1.332:1.218,.277,side*(front ? .735 : .730));
    car.add(wheel);
    if(front)archLip(car,arches,-1.332,.295,.357,.357,side,paint);
    else archLip(car,arches,1.226,.270,.366,.351,side,paint);
  }
}

