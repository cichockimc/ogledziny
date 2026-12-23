import * as T from './engine.js';
import { canvasMap } from './parts.js';

// Small, repeatable flakes in the colour coat and coarser moulded plastic.
// The mip chain averages both back to a smooth finish at viewing distance.
function grain() {
  let seed = 521;
  const noise = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const map = canvasMap(256, 256, (ctx, w, h) => {
    const pixels = ctx.createImageData(w, h);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const angle = noise() * Math.PI * 2, r = .55 * Math.sqrt(noise());
      pixels.data[i] = 127.5 * (1 + r * Math.cos(angle));
      pixels.data[i+1] = 127.5 * (1 + r * Math.sin(angle));
      pixels.data[i+2] = 127.5 * (1 + Math.sqrt(1 - r*r));
      pixels.data[i+3] = 255;
    }
    ctx.putImageData(pixels, 0, 0);
  }, false);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

// Unroll the two ends around the bumper corners, then over the shoulders
// onto the bonnet and roof. All dimensions are in car space, in metres.
function finishSurface(o, tile) {
  const geometry = o.geometry, pos = geometry.attributes.position;
  const uv = [], colours = [], p = new T.Vector3();
  const smooth = T.MathUtils.smoothstep;
  const lining = o.material.name === 'podwozie';
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
    const {x, y, z} = p, side = Math.abs(z);
    const end = smooth(Math.abs(x), 1.72, 2.05);
    const u = x + Math.sign(x) * end * (.82 - side);
    const v = y + (1-end) * (.82 - side) * smooth(y, .50, .85);
    uv.push(u / tile, v / tile);

    // Light falls off into the wheel wells, not across the painted lip.
    const amount = lining
      ? .36 + .56 * smooth(side, .49, .84)
      : .79 + .21 * smooth(y, .155, .42);
    colours.push(amount, amount, amount);
  }
  if (!lining) geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
  o.material.vertexColors = true;
}

export function coatings(car) {
  const texture = grain();
  car.updateMatrixWorld(true);
  car.traverse(o => {
    if (!o.isMesh) return;
    const name = o.material.name;
    const trim = name === 'listwa' && o.parent.name === 'nadwozie';
    if (trim) o.material = o.material.clone(); // the cabin shares the original
    const m = o.material;
    if (name === 'lakier') {
      // Keep the original burgundy pigment. Only the base normal is textured.
      m.metalness = .61;
      m.roughness = .30;
      m.clearcoat = 1;
      m.clearcoatRoughness = .105;
      m.normalMap = texture;
      m.normalScale.set(.19, .19);
      finishSurface(o, .132);
    } else if (name === 'plastik_szary' || trim) {
      const c = trim ? .019 : .038;
      m.color.setRGB(c, c*1.02, c*1.07);
      m.roughness = trim ? .54 : .62;
      m.specularIntensity = trim ? .48 : .56;
      m.normalMap = texture;
      m.normalScale.set(.40, .40);
      finishSurface(o, .31);
    } else if (name === 'podwozie') {
      finishSurface(o, 1);
    }
  });
}
