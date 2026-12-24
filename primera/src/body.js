import * as T from './engine.js';
import { group, material, surface, tube, removeNamed } from './parts.js';

// The inset glass and the shell share the same asymmetric perimeter.
// Local +X is the viewing side. Angles differ because the seat is on the left.
function mirror(car, sign) {
  const suffix = sign > 0 ? 'L' : 'P';
  removeNamed(car, 'lusterko_'+suffix, 'lusterko_szklo_'+suffix, 'lusterko_stopa_'+suffix);
  const mount=group(car,'lusterko_'+suffix);
  mount.position.set(-.605,.945,sign*.869);
  mount.scale.z=sign;
  const casing=material(0x292a2e,.43,.04,{side:T.DoubleSide});
  const lip=material(0x111316,.54,0,{side:T.DoubleSide});
  const mirror=material(0xe0e5e8,.06,.95,{side:T.DoubleSide});
  const cup=group(mount,'obudowa_'+suffix);
  cup.rotation.y=sign>0 ? .284 : .456;
  cup.rotation.z=.08;
  const power=t=>Math.sign(t)*Math.pow(Math.abs(t),.49);
  const shape=(u,s,x)=>{
    const a=turn*u, width=power(Math.sin(a)), height=power(Math.cos(a));
    return [x,s*(.056*height-.004*width-.004*width*width),s*(.095*width+.008*height-.004)];
  };
  const turn=Math.PI*2;
  function rings(profile,m) {
    return surface(cup,64,profile.length-1,(u,v)=>shape(u,...profile[Math.round(v*(profile.length-1))]),m);
  }
  rings([[.001,-.067],[.27,-.065],[.51,-.060],[.72,-.052],[.85,-.043],
    [.94,-.030],[.99,-.013],[1,.007],[.997,.022],[.98,.029],[.965,.031],[.935,.031]],casing);
  rings([[.937,.031],[.918,.029],[.898,.025],[.893,.017],[.865,.016],[.85,.021],[.828,.022]],lip);
  const pane=surface(cup,64,6,(u,v)=>shape(u,.836*v,.024-.002*v*v),mirror);
  pane.name='lusterko_szklo_'+suffix;
  // Tapered foot disappearing into the quarter-window trim.
  surface(mount,32,8,(u,v)=>{
    const a=u*turn;
    return [-.081+.032*v+(.054-.030*v)*power(Math.cos(a)),
      -.012-.008*v+(.043-.025*v)*power(Math.sin(a)),-.14+.103*v];
  },casing);
  tube(mount,[[-.08,-.012,-.128],[-.08,-.012,-.111]],.043,lip,24);
}

// Filter reflected highlights in car space. Do not weld shut lines or
// displace the vertices used by the production silhouette checks.
function smoothPaint(o) {
  const {position,normal}=o.geometry.attributes;
  const points=[], normals=[], buckets=new Map();
  const cell=.10, key=(x,y,z)=>x+80*y+2400*z;
  for(let i=0;i<position.count;i++) {
    const p = new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(o.matrixWorld);
    const n = new T.Vector3().fromBufferAttribute(normal,i).normalize();
    points.push(p); normals.push(n);
    const hash=key(Math.floor(p.x/cell),Math.floor(p.y/cell),Math.floor(p.z/cell));
    if(!buckets.has(hash))buckets.set(hash,[]);
    buckets.get(hash).push(i);
  }
  const result=new Float32Array(position.count*3);
  const avg=new T.Vector3();
  points.forEach((p,i)=>{
    const {x,y,z}=p,n=normals[i];
    const quarter=x>1.025 && x<2.1 && Math.abs(z)>.50 && y>.54 && y<1.21;
    const hood=x<-.98 && x>-2.13 && y>.65 && n.y>.62;
    if (!quarter && !hood) { n.toArray(result,i*3); return; }
    avg.set(0,0,0);
    const ix=Math.floor(x/cell),iy=Math.floor(y/cell),iz=Math.floor(z/cell);
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let c=-1;c<=1;c++) {
      const bin=buckets.get(key(ix+a,iy+b,iz+c));
      if(!bin)continue;
      for(const j of bin) {
        const d=p.distanceToSquared(points[j]),align=n.dot(normals[j]);
        const pillar=x>1.035 && x<1.21 && y>.76 && y<.97 && Math.abs(z)>.75;
        if (d>.0099 || align<(pillar ? .68 : .84))continue;
        avg.addScaledVector(normals[j], Math.exp(-d*(pillar ? 205 : 270))*T.MathUtils.smoothstep(align,pillar ? .68 : .84,.975));
      }
    }
    if(quarter && y<.77 && x>1.58 && Math.abs(n.z)>.65) {
      // The triangulation fans out beside the lamp cutout. Continue the
      // wing's taper into the corner instead of reflecting each triangle.
      const slope=.156+.42*Math.max(0,x-1.9)+2.8*Math.max(0,x-1.975);
      const tangent=new T.Vector3(slope,.026+.14*(1-T.MathUtils.smoothstep(y,.565,.625)),Math.sign(z)).normalize();
      const blend=T.MathUtils.smoothstep(x,1.58,1.89)*(1-T.MathUtils.smoothstep(y,.724,.77));
      avg.normalize().lerp(tangent,blend*.94);
    }
    if(quarter && y<.60 && x>1.86 && Math.abs(z)>.73) {
      // The last two painted vertices share a normal with the upper
      // bumper ledge. Keep the highlight on the plastic, off the wing.
      const roll = new T.Vector3(.16+1.4*(x-1.86),.065,Math.sign(z)).normalize();
      avg.normalize().lerp(roll,1-T.MathUtils.smoothstep(y,.565,.60));
    }
    if(quarter && y>.82 && y<.975 && Math.abs(z)>.62) {
      // The side crease ends at the foot of the C-pillar. Farther aft,
      // two nearly coincident rows in the source mesh have opposite
      // vertical slopes. Roll the reflection over those rows together.
      const step=T.MathUtils.smoothstep;
      const weight=step(x,1.25,1.57)*(1-step(x,1.956,2.10)) *
        step(y,.82,.895)*(1-step(y,.932,.973))*step(Math.abs(z),.62,.69);
      const angle=.37+.12*step(y,.82,.898)+.66*step(y,.898,.960);
      const taper=.135-.05*step(y,.90,.955);
      const roll=new T.Vector3(taper,Math.sin(angle),Math.sign(z)*Math.cos(angle)).normalize();
      avg.normalize().lerp(roll,weight);
    }
    n.clone().lerp(avg.normalize(),quarter ? .94 : .58).normalize().toArray(result,i*3);
  });
  o.geometry.setAttribute('normal',new T.Float32BufferAttribute(result,3));
}

// Give the quarter light, rubber and rear door cut the same gradual bend.
// Bisect only the long edges in the C-pillar area. The bend is a function of
// the endpoints, so both faces sharing an edge meet even across materials.
function rearDoorArc(o) {
  const g=o.geometry, attr=g.attributes;
  const world=Array.from({length:attr.position.count},(_,i)=>
    new T.Vector3().fromBufferAttribute(attr.position,i).applyMatrix4(o.matrixWorld));
  const inverse=o.matrixWorld.clone().invert(), split=new Map(), triangles=[];
  const index=g.index.array, samples=[];
  function bend(a,b) {
    const x=(a.x+b.x)/2, y=(a.y+b.y)/2;
    if(Math.abs(a.y-b.y)<.029 || Math.abs(a.z+b.z)<1.21 ||
      y<.59 || y>1.26 || x<.80 || x>1.34) return 0;
    const step=T.MathUtils.smoothstep;
    const weight=step(x,.80,1.02)*(1-step(x,1.20,1.34));
    const curvature=1.9+5*Math.exp(-((y-1.105)**2)/.007)+2*Math.exp(-((y-.695)**2)/.003);
    return weight*curvature*(a.y-b.y)**2/8;
  }
  function face(i,j,k) {
    const ids=[i,j,k];
    let lift=0, edge;
    for(let n=0;n<3;n++) {
      const d=bend(world[ids[n]],world[ids[(n+1)%3]]);
      if(d>lift) { lift=d; edge=n; }
    }
    if(lift<.00019) {triangles.push(i,j,k);return;}
    const a=ids[edge], b=ids[(edge+1)%3], c=ids[(edge+2)%3];
    const key=Math.max(a,b)*1000000+Math.min(a,b);
    let m=split.get(key);
    if(m===undefined) {
      const v=world[a].clone().lerp(world[b],.5);
      v.x+=lift;
      m=world.push(v)-1;
      samples.push([a,b,v.clone().applyMatrix4(inverse)]);
      split.set(key,m);
    }
    face(a,m,c); face(m,b,c);
  }
  for(let i=0;i<index.length;i+=3)face(index[i],index[i+1],index[i+2]);
  if(!samples.length)return;
  for(const [name,source] of Object.entries(attr)) {
    const size=source.itemSize, data=new Float32Array(size*world.length);
    for(let i=0;i<source.count;i++)for(let j=0;j<size;j++)data[i*size+j]=source.getComponent(i,j);
    let offset=source.count*size;
    for(const [a,b,p] of samples) {
      if(name==='position')p.toArray(data,offset);
      else for(let j=0;j<size;j++)data[offset+j]=(data[a*size+j]+data[b*size+j])/2;
      offset+=size;
    }
    g.setAttribute(name,new T.Float32BufferAttribute(data,size));
  }
  g.setIndex(triangles);
}

// Two vertices at the corner of the bumper lip run back in the
// opposite direction. Realign both copies of that short edge at the
// join between the plastic ledge and the painted return.
function bumperJoin(o) {
  const pos=o.geometry.attributes.position, p=new T.Vector3();
  const inverse=o.matrixWorld.clone().invert();
  for(let i=0;i<pos.count;i++) {
    p.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);
    if(p.x<1.96 || p.x>2.01 || Math.abs(p.z)<.75 || p.y<.55 || p.y>.56) continue;
    if(p.x>2) p.set(1.984,.564,Math.sign(p.z)*.754);
    else p.set(1.961,.566,Math.sign(p.z)*.765);
    p.applyMatrix4(inverse);
    pos.setXYZ(i,p.x,p.y,p.z);
  }
}

export function body(car) {
  car.updateMatrixWorld(true);
  // Pull the rear cabin lining inside the wheel housing. Without the cutout
  // the reverse of the door cards catches light through the wheel wells.
  car.getObjectByName('wnetrze_skorupa')?.traverse(o=>{
    if(!o.isMesh)return;
    const pos=o.geometry.attributes.position, v=new T.Vector3();
    const inverse=o.matrixWorld.clone().invert();
    for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);
      const distance=Math.hypot((v.x-1.226)/.366,Math.max(0,v.y-.27)/.351);
      if(distance<1.08 && Math.abs(v.z)>.39) {
        const blend=T.MathUtils.smoothstep(distance,.995,1.08);
        v.z=Math.sign(v.z)*(.39+(Math.abs(v.z)-.39)*blend);
        v.applyMatrix4(inverse);
        pos.setXYZ(i,v.x,v.y,v.z);
      }
    }
    pos.needsUpdate=true;
  });
  car.getObjectByName('nadwozie').traverse(o=>{
    if (!o.isMesh) return;
    rearDoorArc(o);
    if(o.material.name==='lakier' || o.material.name==='plastik_szary') bumperJoin(o);
    if(o.material.name==='lakier')smoothPaint(o);
  });
  for(const s of [1,-1])mirror(car,s);
  // Keep the lower edge of the firewall inside the rocker panels.
  const bulkhead=car.getObjectByName('grodz');
  if(bulkhead){bulkhead.scale.y*=.94; bulkhead.position.y+=.0228;}
}

