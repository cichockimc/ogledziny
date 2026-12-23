import * as T from './engine.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// Linear HDR panorama. Size and position of each diffusion panel determine
// which body curves pick up its reflection. No third-party image downloads.
function panorama() {
  const width=1024, height=512;
  const rgb=new Float32Array(width*height*4);
  const smooth=(lo,hi,x)=>{
    const u=Math.min(1,Math.max(0,(x-lo)/(hi-lo)));
    return u*u*(3-2*u);
  };
  const band=(x,center,half,falloff)=>1-smooth(half,half+falloff,Math.abs(x-center));
  for(let j=0;j<height;j++) {
    const el=((j+.5)/height-.5)*Math.PI;
    const y=Math.sin(el), cos=Math.cos(el);
    for(let i=0;i<width;i++) {
      const az=((i+.5)/width-.5)*Math.PI*2;
      const x=cos*Math.cos(az), z=cos*Math.sin(az);
      const k=(j*width+i)*4;
      const ceiling = .12+.22*(1-y);
      const floor = .075+.095*Math.exp(Math.min(0,y)*8);
      let base=y>0?ceiling:floor;
      base*=1-.82*band(y,.025,.085,.055);
      let cool=0, warm=0;
      if(y>0) {
        const X=x/y,Z=z/y;
        // Overhead diffusion sail, feathered towards the bonnet.
        base+=1.45*band(X,-.15,1.3,1.4)*band(Z,-.04,.25,.65);
        cool+=2.2*band(X,.14,1.2,.6)*band(Z,-.85,.055,.095);
        warm+=1.6*band(X,-.44,.95,.41)*band(Z,.8,.10,.23);
        // Side windows and negative fill. The two sides have different heights.
        if(Math.abs(z)>.09) {
          const lon=x/Math.abs(z), rise=y/Math.abs(z);
          if(z>0) {
            warm+=1.9*band(lon,-.55,.74,.37)*band(rise,.51,.185,.18);
            base+=2.9*band(lon,1.01,.22,.19)*band(rise,.44,.29,.16);
          } else {
            cool+=2.1*band(lon,.06,1.04,.48)*band(rise,.39,.128,.1);
          }
          cool+=.86*band(lon,.02,1.8,.54)*band(rise,.173,.01,.035);
        }
        if(Math.abs(x)>.2) {
          const lon=z/Math.abs(x), rise=y/Math.abs(x);
          base+=(x<0?1.3:1.7)*band(lon,-.22,.52,.58)*band(rise,.51,.16,.30);
          base+=2.85*band(lon,.73,.052,.06)*band(rise,.52,.42,.18);
        }
      }
      rgb[k]=base+warm*1.04+cool*.82;
      rgb[k+1]=base+warm*.997+cool*.92;
      rgb[k+2]=base*1.025+warm*.94+cool*1.07;
      rgb[k+3]=1;
    }
  }
  const env=new T.DataTexture(rgb,width,height,T.RGBAFormat,T.FloatType);
  env.mapping=T.EquirectangularReflectionMapping;
  env.colorSpace=T.LinearSRGBColorSpace;
  env.magFilter=env.minFilter=T.LinearFilter;
  env.needsUpdate=true;
  return env;
}

export function studio(renderer,scene,room) {
  scene.background=new T.Color(0xc3c7cb);
  const pmrem=new T.PMREMGenerator(renderer);
  const source=room?new RoomEnvironment():panorama();
  const target=room?pmrem.fromScene(source,.03):pmrem.fromEquirectangular(source);
  scene.environment=target.texture;
  scene.environmentIntensity=.88;
  source.dispose();
  pmrem.dispose();
  const key=new T.DirectionalLight(0xfff7ed,1.15);
  key.position.set(-3,6,4);
  const rim=new T.DirectionalLight(0xe2efff,.72);
  rim.position.set(4,3,-4);
  scene.add(key,rim);
  // Dim the light sources, not the exposure. The car's bulbs retain
  // their own colour and intensity, even with the studio lights off.
  return night => {
    scene.background.set(night ? 0x192234 : 0xc3c7cb);
    scene.environmentIntensity=night ? .15 : .88;
    key.color.set(night ? 0xbfd4f8 : 0xfff7ed);
    key.intensity=night ? .24 : 1.15;
    rim.color.set(night ? 0xc7daff : 0xe2efff);
    rim.intensity=night ? .29 : .72;
  };
}

