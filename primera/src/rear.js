import * as T from './engine.js';
import { group, material, box, surface, canvasMap, tube, removeNamed } from './parts.js';

// One optical pattern in millimetres for the two mirror-image lamps.
// The horizontal flutes continue across the reversing light on the lid.
function optics() {
  const map = canvasMap(1152, 388, (c, w, h) => {
    c.scale(2, 2);
    c.translate(-300, 0);
    function band(top, bottom, colours) {
      const g = c.createLinearGradient(0, top, 0, bottom);
      colours.forEach((col, i) => g.addColorStop(i / (colours.length - 1), col));
      c.fillStyle = g;
      c.fillRect(300, top, w / 2, bottom - top);
    }
    band(0, 93, ['#502310', '#cc601b', '#f08c22', '#b3460d', '#64240b']);
    band(93, 194, ['#680709', '#ae0910', '#cb1118', '#ae060c', '#500306']);
    c.save();
    c.beginPath();
    c.roundRect(357, 14, 199, 66, 9);
    c.clip();
    band(14, 80, ['#653f27', '#b3aba0', '#ede8dc', '#c6c5b8', '#847364']);
    c.restore();

    // Individual reflector chambers and the prismatic return strip.
    for (const [x, y, width, height] of [[454, 49, 92, 34], [674, 45, 77, 45],
      [402, 139, 59, 47], [515, 140, 48, 46], [659, 140, 86, 46]]) {
      c.save();
      c.translate(x, y);
      c.scale(width, height);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, '#320b063d');
      g.addColorStop(.36, '#ffdcb620');
      g.addColorStop(.75, '#ffbc6611');
      g.addColorStop(1, '#310f0400');
      c.fillStyle = g;
      c.fillRect(-1, -1, 2, 2);
      c.restore();
    }
    for (let x = 300; x < 876; x += 4) {
      c.fillStyle = '#1b07052a';
      c.fillRect(x, 0, 1, 194);
      c.fillStyle = '#fffad627';
      c.fillRect(x + 1, 0, .65, 194);
    }
    for (let y = 2; y < h / 2; y += 7) {
      c.fillStyle = y < 93 ? '#1a0b0877' : '#36000965';
      c.fillRect(300, y, 576, 1.45);
      c.fillStyle = y < 93 ? '#fffad846' : '#ff947336';
      c.fillRect(300, y + 1.5, 576, .8);
    }
    for (let row = 0; row < 7; row++) {
      for (let x = 360 + (row % 2) * 2; x < 506; x += 4) {
        const y = 149 + row * 4;
        c.fillStyle = '#62000b';
        c.fillRect(x, y, 3.8, 3.8);
        c.fillStyle = '#f5332c';
        c.fillRect(x, y, 2.3, 2);
      }
    }
  });
  map.anisotropy = 4;
  // Diffusing ribs are on the inside, under the smooth outer cover.
  const normalMap = canvasMap(576, 194, (c, w, h) => {
    const data = c.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = 4 * (y * w + x);
      data.data[i] = 128 + 13 * Math.sin(x * Math.PI / 2);
      data.data[i + 1] = 128 + 18 * Math.sin(y * Math.PI * 2 / 7);
      data.data[i + 2] = 253;
      data.data[i + 3] = 255;
    }
    c.putImageData(data, 0, 0);
  }, false);
  return new T.MeshPhysicalMaterial({ map, normalMap, roughness: .33, metalness: .14,
    clearcoat: 1, clearcoatRoughness: .13 });
}

// Project onto the actual GLB lens strips. Unwrap the corner by extending
// the UV distance along X where the lamp curves around the rear wing.
function dressLens(parent, lens, amber, finish, rubber) {
  const pos = lens.geometry.attributes.position;
  const uv = [], rim = [], split = [];
  const p = new T.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).applyMatrix4(lens.matrixWorld);
    const s = Math.abs(p.z) + Math.max(0, 2.11 - p.x) * .82;
    uv.push((s - .300) / .576, (p.y - .632) / .194);
    const onSplit = Math.abs(p.y - .733) < .001;
    (onSplit ? split : rim).push([p.x, p.y, p.z]);
  }
  lens.geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  lens.material = finish;
  const byDistance = (a, b) => Math.abs(a[2]) - a[0] - Math.abs(b[2]) + b[0];
  rim.sort(byDistance);
  split.sort(byDistance);
  tube(parent, rim, .0032, rubber);
  if (amber) tube(parent, split, .0017, rubber);
}

function lock(parent, rubber) {
  const metal = material(0xa6a39d, .28, .82);
  const ring = (radius, x, m) => surface(parent, 32, 4, (u, v) => {
    const angle = u * Math.PI * 2;
    const r = Math.min(v / .75, 1);
    return [v === 1 ? 2.116 : x + .0015 * (1 - r * r),
      .597 + r * radius * Math.sin(angle), -.439 + r * radius * Math.cos(angle)];
  }, m);
  ring(.015, 2.128, rubber);
  ring(.0115, 2.130, metal);
  box(parent, [2.1317, .597, -.439], [.001, .002, .013], rubber, .00045);
}

// Multiply a pair of small pools of light by the existing artwork so that
// the plate embossing and the ribs on the tail lenses both remain legible.
function litMap(map, w, h, centres, y, rx, ry) {
  const light = canvasMap(w,h,c => {
    c.fillStyle = '#000';
    c.fillRect(0,0,w,h);
    c.globalCompositeOperation = 'lighter';
    for (const x of centres) {
      c.save();
      c.translate(x,y);
      c.scale(rx,ry);
      const g = c.createRadialGradient(0,0,0,0,0,1);
      g.addColorStop(0,'#fff');
      g.addColorStop(.45,'#ddd');
      g.addColorStop(1,'#000');
      c.fillStyle = g;
      c.fillRect(-1,-1,2,2);
      c.restore();
    }
    c.globalCompositeOperation = 'multiply';
    c.drawImage(map.image,0,0,w,h);
  });
  light.flipY = map.flipY;
  return light;
}

export function rear(car) {
  car.updateMatrixWorld(true);
  const trim = group(car, 'lampy_tylne');
  const rubber = material(0x161417, .52), surround = material(0x272428, .4);
  const finish = optics();
  // Light the outer red chambers only. The upper lenses and inner
  // reflectors on the boot lid stay dark.
  finish.emissiveMap = litMap(finish.map, 576,194,[359],143,115,49);
  const plate = car.getObjectByName('tablica_tyl');
  // The front and rear plates share a material in the GLB.
  plate.material = plate.material.clone();
  plate.material.emissiveMap = litMap(plate.material.map, 780,180,[193,587],0,335,272);
  removeNamed(car, 'tablica_wneka', 'tablica_wneka_obrys', 'lampa_cofania_L', 'lampa_cofania_P');
  for (const side of ['L', 'P']) {
    for (const type of ['amb', 'red']) {
      const bucket = car.getObjectByName('wneka_r_' + type + '_' + side);
      bucket.traverse(o => {
        if (o.isMesh && o.material.name.startsWith('klosz_')) {
          dressLens(trim, o, type === 'amb', finish, rubber);
        }
      });
    }
  }
  // The licence plate sits in the recess, below the raised upper lip.
  const panel = (u, v) => {
    const z = (.5 - u) * (.675 + .018 * v);
    const lip = Math.min(1, Math.max(0, (Math.abs(z) - .263) / .028, (v - .84) / .12));
    return [2.135 + .005 * v + .006 * lip - .004 * (z / .345) ** 2, .631 + .196 * v, z];
  };
  surface(trim, 40, 16, panel, surround);
  rubber.side = T.DoubleSide;
  for (const edge of [0, 1]) {
    for (const along of [u => panel(edge, u), u => panel(u, edge)]) {
      surface(trim, 40, 1, (u, v) => {
        const [x, y, z] = along(u);
        return [x - v * .012, y, z];
      }, rubber);
      tube(trim, Array.from({length:41}, (_, i) => along(i / 40)), .0024, rubber);
    }
  }
  box(trim, [2.139, .737, 0], [.003, .132, .539], rubber, .0014);
  lock(trim, rubber);
  return mode => {
    finish.emissive.set(0xff6550);
    finish.emissiveIntensity = mode ? 1.6 : 0;
    plate.material.emissive.set(0xffe6bc);
    plate.material.emissiveIntensity = mode ? .72 : 0;
  };
}
