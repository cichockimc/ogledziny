import * as T from './engine.js';
import { group, material, box, surface, canvasMap, tube, removeNamed } from './parts.js';

// Fluted glass. The optical pattern is split into horizontal bands with
// different focal widths. Mipmaps keep the facets quiet at normal distance.
function glass(indicator) {
  const normalMap = canvasMap(indicator ? 384 : 768, 256, (ctx, w, h) => {
    const pixels = ctx.createImageData(w, h);
    const turns = x => Math.sin(x * Math.PI * 2);
    for (let y = 0; y < h; y++) {
      const v = y / h, row = v < .22 ? 0 : v < .54 ? 1 : v < .78 ? 2 : 3;
      const count = indicator ? 26 : [58, 39, 43, 64][row];
      for (let x = 0; x < w; x++) {
        const u = x / w, t = u * count + row * .25;
        const a = .40 * turns(t) + .12 * turns(2 * t);
        const b = (indicator ? .34 : .08) * turns(v * 18) +
          (indicator ? 0 : .22 * turns(v * 4 + u * .2));
        const i = 4 * (y * w + x);
        pixels.data[i] = 128 + 127 * a;
        pixels.data[i+1] = 128 + 127 * b;
        pixels.data[i+2] = 128 + 127 * Math.sqrt(1 - a*a - b*b);
        pixels.data[i+3] = 255;
      }
    }
    ctx.putImageData(pixels, 0, 0);
  }, false);
  normalMap.anisotropy = 4;
  const map = canvasMap(768,256,(c,w,h)=>{
    const g = c.createLinearGradient(0,0,0,h);
    ['#595c61','#bfc3c6','#898e91','#e1e4e3','#757878'].forEach((color,i)=>g.addColorStop(i/4,color));
    c.fillStyle=g; c.fillRect(0,0,w,h);
    for(const [y,height,count] of [[0,55,58],[55,82,39],[137,62,43],[199,57,64]]) {
      const step=w/count;
      for(let i=0;i<count;i++) {
        c.fillStyle='rgba(19,23,24,.58)'; c.fillRect(i*step,y,step*.22,height);
        c.fillStyle='rgba(255,255,249,.63)'; c.fillRect(i*step+step*.26,y,step*.25,height);
      }
      c.fillStyle='#252728'; c.fillRect(0,y,w,2);
    }
  });
  return material(0xd7e0df, .16, .15, {map,
    normalMap, transparent: true, depthWrite: false,
    opacity: indicator ? .51 : .57, side: T.DoubleSide,
  });
}

// Sample the actual four rows of the Blender glass so both the lens and
// its seal follow the wraparound corner, including the rake at the top.
function shell(car, name, sign) {
  const bucket = car.getObjectByName(name);
  const pane = bucket.children.find(o => o.material?.name === 'klosz');
  const rows = new Map();
  const pos = pane.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const p = new T.Vector3().fromBufferAttribute(pos, i).applyMatrix4(pane.matrixWorld);
    const y = Math.round(p.y * 1000);
    if (!rows.has(y)) rows.set(y, []);
    rows.get(y).push(p);
  }
  const grid = [...rows.values()].sort((a,b) => a[0].y - b[0].y);
  for (const row of grid) row.sort((a,b) => sign * (a.z - b.z));
  const lengths = [0];
  const bottom = grid[0];
  for (let i = 1; i < bottom.length; i++)
    lengths.push(lengths[i-1] + bottom[i].distanceTo(bottom[i-1]));
  return (u, v, depth = 0) => {
    const d = u * lengths.at(-1);
    const y = bottom[0].y + v * (grid.at(-1)[0].y - bottom[0].y);
    let c = 1, r = 1;
    while (c < lengths.length - 1 && lengths[c] < d) c++;
    while (r < grid.length - 1 && grid[r][0].y < y) r++;
    const t = (d - lengths[c-1]) / (lengths[c] - lengths[c-1]);
    const at = row => row[c-1].clone().lerp(row[c], t);
    const p = at(grid[r-1]).lerp(at(grid[r]), (y - grid[r-1][0].y) / (grid[r][0].y - grid[r-1][0].y));
    const angle = name.includes('_ind_') ? .52 + .78 * u : .12 + .32 * u;
    return [p.x + Math.cos(angle) * depth, p.y, p.z - sign * Math.sin(angle) * depth];
  };
}

function lamp(car, parent, sign, indicator, m) {
  const name = 'wneka_f_' + (indicator ? 'ind_' : 'head_') + (sign > 0 ? 'L' : 'P');
  const point = shell(car, name, sign);
  removeNamed(car, name);
  const body = group(parent, name + '_optics');
  const field = (nx, ny, fn, mat) =>
    surface(body, nx, ny, (u,v) => fn(sign > 0 ? u : 1-u, v), mat);
  const bulge = (u,v) => 16*u*(1-u)*v*(1-v);

  // A recessed, continuous silvered bowl, with a slightly flatter base
  // behind the main bulb. The indicator wraps the corner with a shallower cup.
  field(40, 18, (u,v) => point(u,v,.005 + (indicator ? .027 : .051) * bulge(u,v)), m.silver);
  const center = indicator ? .34 : .52;
  const radius = indicator ? .10 : .041;
  field(28, 8, (u,v) => {
    const a = u * Math.PI * 2, r = .001 + v * .999;
    const cap = indicator ? .28 : .123;
    return point(center + radius * r * Math.cos(a), .47 + cap * r * Math.sin(a),
      (indicator ? .011 : .026) + (indicator ? .006 : .011) * r*r);
  }, indicator ? m.amber : m.cap);
  // Return edges and rubber channel sit outside the cut-out.
  for (const k of [0,1]) {
    const across = u => point(u, k, -.001);
    const upright = v => point(k, v, -.001);
    for (const edge of (indicator && !k ? [across] : [across, upright])) {
      tube(body, Array.from({length: 33}, (_,i) => edge(i/32)), .0035, m.seal);
    }
    field(32, 1, (u,v) => point(u,k,.0055*v), m.seal);
    field(1, 16, (u,v) => point(k,v,.0055*u), m.seal);
  }
  field(36, 16, (u,v) => point(u,v,-.0015 - .002 * bulge(u,v)),
    indicator ? m.sideGlass : m.mainGlass);
}

// Fold each louvre back into the intake. Coordinates below are measured
// from the bumper nose, following the centre and corner apertures in the GLB.
function grille(parts, sign, m) {
  function blade(y, width, curve) {
    const profile = [[0,0],[.001,.002],[.012,.003],[.012,-.003],[.001,-.002],[0,0]];
    surface(parts, curve.length - 1, profile.length - 1, (u,v) => {
      const [z,x] = curve[Math.round(u * (curve.length - 1))];
      const [dx,dy] = profile[Math.round(v * (profile.length - 1))];
      return [x + dx - 2.2, y + dy*width, sign * z];
    }, m.fin);
  }
  blade(.589, 1.5, [[.029,.069],[.100,.070],[.180,.074],[.250,.081],[.287,.086]]);
  for (const z of [.114,.200]) {
    box(parts, [-2.114 + .18*z*z, .587, sign*z], [.009,.052,.0035], m.seal);
  }
  for (const y of [.300,.324]) {
    const x = .079 - (y - .300) * .53;
    blade(y,1, [[0,x],[.100,x+.002],[.18,x+.006],[.25,x+.013],[.323,x+.022]]);
    blade(y,1, [[.481,x+.055],[.536,x+.068],[.597,x+.089],[.646,x+.112],[.685,x+.138],[.703,x+.154]]);
  }
}

export function front(car) {
  car.updateMatrixWorld(true);
  const parts = group(car, 'przod_optyka');
  const both = {side: T.DoubleSide};
  const m = {
    seal: material(0x202124, .64, 0, both),
    fin: material(0x24252a, .60, .04, both),
    silver: material(0xbfc2c3, .22, .84, both),
    amber: material(0xe37c13, .25, .23, both),
    cap: material(0x838381, .33, .73, both),
    mainGlass: glass(false), sideGlass: glass(true),
  };
  removeNamed(car, 'atrapa_poprzeczka_L', 'atrapa_poprzeczka_P');
  for (const sign of [1, -1]) {
    lamp(car, parts, sign, false, m);
    lamp(car, parts, sign, true, m);
    grille(parts, sign, m);
  }
}
