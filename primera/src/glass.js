import * as T from './engine.js';
import { group, material, box, tube, removeNamed } from './parts.js';

// Work in metres, after the quantized GLB transforms. Weld coincident
// points for the boundary walk only (the cowl has split shading normals).
function panes(o) {
  const p = o.geometry.attributes.position;
  const points = [], ids = new Map();
  const vertex = Array.from({length:p.count}, (_,i) => {
    const v = new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);
    const key = v.toArray().map(n => Math.round(n * 100000)).join(',');
    if (!ids.has(key)) { ids.set(key, points.length); points.push(v); }
    return ids.get(key);
  });
  const indices = o.geometry.index.array;
  const edges = new Map(), faces = [];
  for (let i=0; i<indices.length; i+=3) {
    const t = [vertex[indices[i]], vertex[indices[i+1]], vertex[indices[i+2]]];
    if (new Set(t).size !== 3) continue;
    for (let j=0; j<3; j++) {
      const a = t[j], b = t[(j+1)%3], key = Math.min(a,b)*p.count + Math.max(a,b);
      if (!edges.delete(key)) edges.set(key, [a,b]);
    }
    const [a,b,c] = t.map(n => points[n]);
    const ab = b.clone().sub(a), ac = c.clone().sub(a);
    const det = ab.x*ac.z - ab.z*ac.x;
    if (Math.abs(det)>1e-10) faces.push({a, ab, ac, det});
  }
  // Vertical intersection with the actual triangle, not an ideal plane.
  function height(x,z) {
    for (const {a,ab,ac,det} of faces) {
      const u = ((x-a.x)*ac.z - (z-a.z)*ac.x)/det;
      if (u < -1e-6 || u > 1.000001) continue;
      const v = (ab.x*(z-a.z) - ab.z*(x-a.x))/det;
      if (v >= -1e-6 && u+v <= 1.000001) return a.y + u*ab.y + v*ac.y;
    }
  }
  const next = new Map(edges.values()), loops = [];
  while (next.size) {
    const loop = [];
    let id = next.keys().next().value;
    while (next.has(id)) {
      loop.push(points[id].toArray());
      const n = next.get(id);
      next.delete(id);
      id = n;
    }
    if (loop.length > 2) loops.push([...loop, loop[0]]);
  }
  return {height,loops};
}

function heater(g, height) {
  const copper = material(0x754631,.65,.17,{transparent:true,opacity:.65,depthWrite:false});
  // Follow the crown of the backlight. Wires sit just inside the window.
  for (let row=0; row<12; row++) {
    const t = row/11, w = .467 + .095*t;
    const path = [];
    for (let i=0; i<=44; i++) {
      const f = i/22-1, z = w*f, x = 1.119 + .512*t - .157*f*f;
      const y = height(x,z);
      if (y !== undefined) path.push([x,y-.001,z]);
    }
    if (path.length>1) tube(g,path,.00064,copper,4);
  }
}

function blades(g, height, rubber) {
  const steel = material(0x27282c,.48,.35);
  const sample = (n,f) => Array.from({length:n+1},(_,i) => f(i/n));
  // Left-hand drive, two parked tandem blades. The blade and the bridge
  // sit at different heights, with a small central hinge on each arm.
  for (const [a,b,pivot] of [[-.521,-.055,-.006], [.013,.55,.606]]) {
    function point(t,lift) {
      const z = a + (b-a)*t;
      const x = -.955 + .176*z*z + .016*(1-t);
      return [x,height(x,z)+lift,z];
    }
    tube(g,sample(32,t=>point(t,.003)),.003,rubber);
    tube(g,sample(24,t=>point(t,.007)),.003,steel);
    for (const k of [0,.5]) {
      tube(g,sample(10,t=>point(k+.044+.412*t,.008+.009*Math.sin(t*Math.PI))),.0026,steel);
    }
    tube(g,sample(14,t=>point(.25+.5*t,.017+.009*Math.sin(t*Math.PI))),.0036,steel);
    box(g,point(.5,.026),[.014,.012,.035],steel,.003);
    const x = -1.056 + .17*pivot*pivot;
    const y = .922 - .064*pivot*pivot;
    box(g,[x,y,pivot],[.027,.028,.031],rubber,.007);
    const [cx,cy,cz] = point(.5,.03);
    tube(g,[[x,y+.008,pivot],[x+.006,y+.021,pivot-.017],
      [cx-.042,cy-.012,cz+.068],[cx-.014,cy,cz+.023],[cx,cy,cz]],.0055,steel);
  }
}

export function glazing(car) {
  const pane = car.getObjectByName('nadwozie')?.children.find(o => o.material?.name === 'szyba');
  if (!pane) return;
  car.updateMatrixWorld(true);
  const {height,loops} = panes(pane);
  const g = group(car,'oszklenie');
  const rubber = material(0x191a1b,.64);
  for (const loop of loops) tube(g,loop,.0042,rubber);
  removeNamed(car,'wycieraczka_0','wycieraczka_1');
  blades(g,height,rubber);
  heater(g,height);

  const m = pane.material;
  m.color.setRGB(.038,.079,.066);
  m.roughness = .085;
  m.side = T.DoubleSide;
  m.transparent = true;
  m.depthWrite = false;
  m.envMapIntensity = .83;
  // Use the existing studio reflection and vary only the glazing opacity.
  // An interior view through the same sheet needs a much fainter reflection.
  m.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float edge = 1.0 - clamp(abs(dot(normal, normalize(vViewPosition))),0.0,1.0);
      diffuseColor.a = gl_FrontFacing ? .24 + .55*edge*edge : .068 + .1*edge*edge;
      #include <opaque_fragment>
    `);
  };
  m.needsUpdate = true;
}
