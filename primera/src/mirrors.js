import * as T from './engine.js';
import { group, material, tube, box, surface, removeNamed } from './parts.js';

function centre(car) {
  removeNamed(car,'lusterko_wew_szklo','lusterko_wew','lusterko_wew_noga');
  const frame=group(car,'lusterko_wew');
  frame.position.set(-.40,1.232,0);
  frame.rotation.y=-.287;
  frame.rotation.z=-.11;
  const plastic=material(0x242529,.57);
  tube(frame,[[-.013,.019,0],[-.016,.038,0],[.064,.068,-.019]],.009,plastic,12);
  box(frame,[.064,.068,-.019],[.031,.012,.042],plastic,.005);
  box(frame,[0,0,0],[.033,.068,.244],plastic,.014);
  box(frame,[.017,0,0],[.004,.055,.230],material(0x101115,.65),.002);
  box(frame,[.009,-.035,0],[.018,.012,.035],plastic,.004);
  return surface(frame,12,4,(u,v)=>[.0195,(v-.5)*.051,(.5-u)*.226],
    material(0xe2e7ea,.08,.94));
}

// All rotations and zooms in driver mode have the same eye point. Reflect
// this eye in each mirror and project the result directly onto its glass.
// The side mirrors have a slightly wider, convex field of view.
export function mirrors(renderer,scene,car,eye) {
  const panes=[
    [centre(car),0],
    [car.getObjectByName('lusterko_szklo_L'),1],
    [car.getObjectByName('lusterko_szklo_P'),-1],
  ].filter(([pane])=>pane).map(([pane,side])=>({pane,side,original:pane.material}));
  const housings=['lusterko_wew','lusterko_L','lusterko_P'].map(n=>car.getObjectByName(n)).filter(Boolean);
  const V=T.Vector3;
  function reflect(item) {
    const {pane,side}=item;
    const middle=new V(side ? .023 : .0195,0,0).applyMatrix4(pane.matrixWorld);
    const look=new V(1,side ? -.14 : -.105,side*.046).normalize();
    const offset=eye.clone().sub(middle);
    const normal=offset.clone().normalize().add(look).normalize();
    const distance=offset.length();
    const camera=new T.PerspectiveCamera(side ? 12 : 10,side ? 1.72 : 3.1,distance-.076,60);
    camera.position.copy(eye).addScaledVector(normal,-2*offset.dot(normal));
    camera.lookAt(middle);
    camera.updateMatrixWorld(true);
    const target=item.target ??= new T.WebGLRenderTarget(side ? 384 : 640,side ? 224 : 208);
    renderer.setRenderTarget(target);
    renderer.render(scene,camera);
    if (item.image) return; // Same eye and projection, only the lighting changed.
    const attr=pane.geometry.attributes.position, uv=[], p=new V();
    const magnification=side ? 1.52 : 1.22;
    for(let i=0;i<attr.count;i++){
      p.fromBufferAttribute(attr,i).applyMatrix4(pane.matrixWorld).project(camera);
      uv.push(.5+p.x*.5*magnification,.5+p.y*.5*magnification);
    }
    pane.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    item.image=new T.MeshBasicMaterial({map:target.texture,color:side ? 0xdce3eb : 0xeef1f6,side:T.DoubleSide});
  }
  let lastLight;
  return on=>{
    if(on && lastLight !== scene.environmentIntensity){
      const previous=renderer.getRenderTarget();
      scene.updateMatrixWorld(true);
      for(const housing of housings)housing.visible=false;
      try {
        for(const item of panes)reflect(item);
        lastLight=scene.environmentIntensity;
      } finally {
        renderer.setRenderTarget(previous);
        for(const housing of housings)housing.visible=true;
      }
    }
    for(const item of panes)item.pane.material=on ? item.image : item.original;
  };
}

