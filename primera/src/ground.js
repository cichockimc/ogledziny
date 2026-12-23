import * as T from './engine.js';
import { canvasMap, mesh } from './parts.js';

// The floor and the car are stationary. Bake the softbox penumbra and
// contact shadows once, with the positive canvas Y axis pointing along +Z.
const length = 8, width = 4.5;

function fade(t) {
  t = Math.min(1, Math.max(0, t));
  return 1 - t * t * (3 - 2 * t);
}

// Signed distance to a rounded rectangle. The half sizes exclude the radius.
function footprint(x, z, a, b, radius) {
  const dx = Math.abs(x) - a, dz = Math.abs(z) - b;
  return Math.sqrt(Math.max(0, dx) ** 2 + Math.max(0, dz) ** 2)
    + Math.min(0, Math.max(dx, dz)) - radius;
}

function shadows(ctx, w, h) {
  const img = ctx.createImageData(w, h);
  for (let row = 0; row < h; row++) {
    const z = ((row + .5) / h - .5) * width;
    for (let col = 0; col < w; col++) {
      const x = ((col + .5) / w - .5) * length;
      // The broad shadow falls away from the front-left key. The darker
      // occlusion underneath the engine and sills stays centred on the car.
      const cast = footprint(x - .23, z + .30, 1.62, .36, .48);
      const body = footprint(x, z, 1.65, .37, .37);
      let light = (1 - .29 * fade((cast + .45) / 1.38))
        * (1 - .61 * fade((body + .22) / .56))
        * (1 - .34 * fade((body + .42) / .52));

      // Axle centres and tracks from build.py, relative to the GLB origin.
      // The flattened tread is about 20 by 13 cm. Keep the sharp core
      // separate from the much wider falloff of the wheel and wheel arch.
      const dx = x - (x < 0 ? -1.332 : 1.218);
      const dz = Math.abs(z) - (x < 0 ? .735 : .730);
      if (Math.abs(dx) < .58 && Math.abs(dz) < .45) {
        const contact = footprint(dx, dz, .058, .030, .039);
        const halo = (dx / .52) ** 2 + (dz / .34) ** 2;
        light *= (1 - .45 * fade(halo)) * (1 - .61 * fade(contact / .145))
          * (1 - .92 * fade((contact + .014) / .038));
      }
      const i = (row * w + col) * 4;
      img.data[i] = 8;
      img.data[i + 1] = 9;
      img.data[i + 2] = 13;
      img.data[i + 3] = 255 * (1 - light);
    }
  }
  ctx.putImageData(img, 0, 0);
}

function studio(ctx, w, h) {
  const img = ctx.createImageData(w, h);
  let seed = 19893;
  for (let row = 0; row < h; row++) {
    const z = (row + .5) / h - .5;
    for (let col = 0; col < w; col++) {
      const x = (col + .5) / w - .5;
      const r = 2 * Math.sqrt(x*x + z*z);
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      const grain = (seed / 4294967296 - .5) * 4;
      // The outer sweep resolves to the exact background colour (#c3c7cb).
      const value = 195 - (35 - grain) * fade((r - .13) / .76)
        + 10 * fade(Math.sqrt((x + .05) ** 2 + (z - .07) ** 2) / .24);
      const i = (row * w + col) * 4;
      img.data[i] = value;
      img.data[i + 1] = value + 4;
      img.data[i + 2] = value + 8;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

export function ground(scene) {
  const floor = mesh(scene, new T.PlaneGeometry(26, 26), new T.MeshBasicMaterial({
    map: canvasMap(768, 768, studio), toneMapped: false,
  }), 'podloga');
  const shadow = mesh(scene, new T.PlaneGeometry(length, width), new T.MeshBasicMaterial({
    map: canvasMap(1024, 576, shadows), transparent: true, depthWrite: false, toneMapped: false,
  }), 'cien');
  floor.rotation.x = shadow.rotation.x = -Math.PI / 2;
  floor.position.y = -.002;
  shadow.position.y = -.0002;
  return { floor, shadow };
}
