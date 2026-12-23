import * as T from './engine.js';

// All accessory meshes are in metres, Y up, with their origin midway between bumpers.
export function group(parent, name) {
  const g = new T.Group();
  g.name = name;
  parent.add(g);
  return g;
}

export function material(color, roughness = .5, metalness = 0, extra = {}) {
  return new T.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

export function mesh(parent, geometry, mat, name = '') {
  const m = new T.Mesh(geometry, mat);
  m.name = name;
  parent.add(m);
  return m;
}

export function removeNamed(parent, ...names) {
  for (const name of names) parent.getObjectByName(name)?.removeFromParent();
}

export function surface(parent, nu, nv, sample, mat) {
  const coords = [], uv = [], indices = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv;
    coords.push(...sample(u, v));
    uv.push(u, v);
    if (i && j) {
      const d = j * (nu + 1) + i, a = d - nu - 2;
      indices.push(a, a+1, d, a, d, d-1);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(coords, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return mesh(parent, g, mat);
}

export function box(parent, center, size, mat, radius = 0) {
  const r = Math.min(radius, ...size.map(x => x * .499));
  const n = r > 0 ? 5 : 1;
  const g = new T.BoxGeometry(...size, n,n,n);
  if (r > 0) {
    const p = g.attributes.position, normal = g.attributes.normal;
    const core = new T.Vector3(...size).multiplyScalar(.5).addScalar(-r);
    const lo = core.clone().negate(), v = new T.Vector3(), dir = new T.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      // Keep the middle span flat even for long and very thin parts.
      for (const axis of ['x','y','z']) {
        const t = v[axis] / (core[axis] + r);
        v[axis] = Math.sign(t) * (core[axis] + r * Math.max(0,(Math.abs(t) - .2) / .8));
      }
      dir.copy(v);
      v.clamp(lo,core);
      dir.sub(v).normalize();
      if (dir.lengthSq() === 0) dir.fromBufferAttribute(normal,i);
      v.addScaledVector(dir,r);
      p.setXYZ(i,v.x,v.y,v.z);
      normal.setXYZ(i,dir.x,dir.y,dir.z);
    }
  }
  const obj = mesh(parent,g,mat);
  obj.position.set(...center);
  return obj;
}

export function tube(parent, points, radius, mat, sides = 8) {
  const path = points.map(p => new T.Vector3(...p));
  const rings = [];
  let axis;
  for (let i = 0; i < path.length; i++) {
    const dir = path[Math.min(i+1,path.length-1)].clone().sub(path[Math.max(i-1,0)]).normalize();
    if (!axis) axis = Math.abs(dir.y) < .92 ? new T.Vector3(0,1,0) : new T.Vector3(0,0,1);
    const b = dir.clone().cross(axis).normalize();
    axis = b.clone().cross(dir).normalize();
    rings.push([axis, b]);
  }
  return surface(parent, sides, path.length-1, (u,v) => {
    const k = Math.round(v * (path.length-1)), a = u*Math.PI*2;
    return path[k].clone().addScaledVector(rings[k][0],radius*Math.cos(a))
      .addScaledVector(rings[k][1],radius*Math.sin(a)).toArray();
  }, mat);
}

export function canvasMap(w,h,draw,color=true) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'),w,h);
  const map = new T.CanvasTexture(cv);
  if (color) map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

