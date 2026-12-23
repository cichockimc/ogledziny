import * as T from './engine.js';
import { group, material, box, surface, canvasMap, removeNamed } from './parts.js';

// Domed face with a rolled perimeter, aligned to the local +Z normal.
function button(parent, x, y, z, radius, mat) {
  surface(parent, 24, 4, (u, v) => {
    const a = -u * 2 * Math.PI, r = Math.min(v / .75, 1);
    return [x + radius * r * Math.cos(a), y + radius * r * Math.sin(a),
      z - radius * (v === 1 ? .43 : .10 * r * r)];
  }, mat);
}

function handle(parent, side, front, trim, dark, steel) {
  // Frame axes follow the shoulder of the original door. The rear handle
  // also follows the outward flare above the rear wheel.
  const frame = group(parent, front ? 'uchwyt_przod' : 'uchwyt_tyl');
  frame.position.set(front ? .094 : 1.012, front ? .803 : .814, side * (front ? .809 : .821));
  frame.rotation.set(-side * .335, -side * (front ? .007 : .043), 0);
  frame.scale.z = side;
  // The painted finger cup is scalloped under the separate black paddle.
  // Keep the original body intact, with the deepest part in the lip's shade.
  const paint = new T.MeshPhysicalMaterial({
    color: new T.Color(.105, .004, .019), roughness: .31, metalness: .61,
    clearcoat: 1, clearcoatRoughness: .105, vertexColors: true,
  });
  const colours = [];
  const pocket = surface(frame, 24, 10, (u, v) => {
    const a = 2*u - 1, bend = 1 - a**4;
    const drop = .034 * Math.sqrt(bend);
    const shade = 1 - .83 * bend * v;
    colours.push(shade, shade, shade);
    return [a * .058, -.013 - drop * (1-v), .005 - .0035 * bend * v];
  }, paint);
  pocket.geometry.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  box(frame, [0, .004, -.001], [.152, .044, .016], trim, .007);
  box(frame, [0, .003, .007], [.120, .035, .004], dark, .0019);
  const flap = box(frame, [0, .004, .011], [.113, .030, .010], trim, .0045);
  flap.rotation.x = -.14;
  box(frame, [0, -.010, .014], [.108, .003, .005], trim, .0014);
  if (front) {
    button(frame, .049, -.058, .004, .014, dark);
    button(frame, .049, -.058, .005, .0104, steel);
    box(frame, [.049, -.058, .0051], [.0021, .012, .001], dark, .0004);
  }
}

function repeater() {
  const map = canvasMap(256, 96, (c, w, h) => {
    const bulb = c.createRadialGradient(w/2,h/2,0,w/2,h/2,w*.54);
    bulb.addColorStop(0,'#ffbd50');
    bulb.addColorStop(.46,'#ec8116');
    bulb.addColorStop(1,'#8e360a');
    c.fillStyle = bulb;
    c.fillRect(0,0,w,h);
    for (let x = 0; x < w; x += 9) {
      c.fillStyle = '#55230783';
      c.fillRect(x,0,2,h);
      c.fillStyle = '#fff1c863';
      c.fillRect(x+2,0,2,h);
    }
    c.fillStyle = '#65240755';
    for (let y = 0; y < h; y += 12) c.fillRect(0,y,w,2);
  });
  return new T.MeshPhysicalMaterial({ map, roughness: .32, clearcoat: 1, clearcoatRoughness: .12 });
}

function panelGaps(car) {
  // Retain the original V grooves. The outer bevel catches a little body
  // colour, while the bottom of each cut receives very little light.
  car.getObjectByName('nadwozie').traverse(o => {
    if (!o.isMesh || o.material.name !== 'szczelina') return;
    const pos = o.geometry.attributes.position, faces = o.geometry.index.array;
    const points = Array.from({length: pos.count}, (_, i) =>
      new T.Vector3().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld));
    const colour = new Float32Array(pos.count * 3).fill(.003);
    // In the door grooves the outer vertex of each short cross edge
    // stands about 5 mm proud of its neighbour. Ignore long edges along
    // the seam and leave the black rubbing strip alone.
    for (let t = 0; t < faces.length; t += 3) {
      for (let k = 0; k < 3; k++) {
        const i = faces[t + k], j = faces[t + (k + 1) % 3];
        const a = points[i], b = points[j];
        if (a.y > .86 || Math.abs(a.z) < .76 || (a.y > .46 && a.y < .53)) continue;
        if (a.distanceToSquared(b) > .008 ** 2 || Math.abs(a.z - b.z) < .003) continue;
        const outer = Math.abs(a.z) > Math.abs(b.z) ? i : j;
        colour.set([.034, .006, .011], outer * 3);
      }
    }
    o.geometry.setAttribute('color', new T.Float32BufferAttribute(colour, 3));
    o.material = material(0xffffff, .91, 0, {vertexColors:true});
  });
}

export function doors(car) {
  car.updateMatrixWorld(true);
  panelGaps(car);
  const g = group(car, 'detale_drzwi');
  const trim = material(0x2c2b2e, .49), dark = material(0x0e0c10, .88);
  const steel = material(0xbdbdb9, .31, .77), lens = repeater();
  for (const side of [1,-1]) {
    const suffix = side > 0 ? 'L' : 'P';
    removeNamed(car, 'kierunkowskaz_bok_' + suffix);
    for (const name of ['przod','tyl']) {
      removeNamed(car, 'klamka_' + name + '_' + suffix, 'klamka_' + name + '_wneka_' + suffix);
      handle(g, side, name === 'przod', trim, dark, steel);
    }
    box(g, [-1.015, .640, side*.832], [.098, .040, .009], dark, .004);
    box(g, [-1.015, .640, side*.837], [.092, .034, .011], lens, .005);
  }
  // Fill the wedge behind the original plate where the bumper slopes
  // towards the lower grille. Keep both the stamped face and black rim.
  box(g, [-2.169,.405,0], [.066,.117,.515], trim, .005);
  const plate = group(g, 'mocowanie_tablicy');
  plate.position.set(-2.206,.405,0);
  plate.rotation.y = -Math.PI / 2;
  for (const x of [-.25,.25]) button(plate, x, 0, .002, .004, steel);
}
