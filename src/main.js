import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { DecalGeometry } from 'three/examples/jsm/geometries/DecalGeometry.js';
import { buildGarage, COLLIDERS, ROOM } from './garage.js';
import { makeDecalTexture, makePlateTexture } from './textures.js';
import { FAULTS, ASKING_PRICE, PANELS } from './faults.js';

const params = new URLSearchParams(location.search);
const DBG = params.has('dbg');
const $ = (id) => document.getElementById(id);
const isTouch = matchMedia('(pointer: coarse)').matches;

// ---------- renderer / scene ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, isTouch ? 1.75 : 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0c0d);
const camera = new THREE.PerspectiveCamera(65, 1, 0.05, 60);
camera.rotation.order = 'YXZ';

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
scene.environmentIntensity = 0.42;

buildGarage(scene);

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w < h ? 82 : 62;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---------- player ----------
const player = { x: 2.9, z: 4.3, yaw: 0.6, pitch: -0.12, eye: 1.62, eyeTarget: 1.62, crouch: false };
const move = { x: 0, y: 0 };
const keys = {};

function collide(p) {
  const r = 0.28;
  p.x = Math.min(ROOM.x1 - r, Math.max(ROOM.x0 + r, p.x));
  p.z = Math.min(ROOM.z1 - r, Math.max(ROOM.z0 + r, p.z));
  for (const c of COLLIDERS) {
    const x0 = c.x0 - r, x1 = c.x1 + r, z0 = c.z0 - r, z1 = c.z1 + r;
    if (p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1) {
      const d = [p.x - x0, x1 - p.x, p.z - z0, z1 - p.z];
      const m = Math.min(...d);
      if (m === d[0]) p.x = x0; else if (m === d[1]) p.x = x1; else if (m === d[2]) p.z = z0; else p.z = z1;
    }
  }
}

function updatePlayer(dt) {
  let mx = move.x, my = move.y;
  if (keys.KeyW || keys.ArrowUp) my += 1;
  if (keys.KeyS || keys.ArrowDown) my -= 1;
  if (keys.KeyA || keys.ArrowLeft) mx -= 1;
  if (keys.KeyD || keys.ArrowRight) mx += 1;
  const len = Math.hypot(mx, my);
  if (len > 1) { mx /= len; my /= len; }
  const speed = player.crouch ? 1.1 : 2.1;
  const s = Math.sin(player.yaw), c = Math.cos(player.yaw);
  player.x += (-s * my + c * mx) * speed * dt;
  player.z += (-c * my - s * mx) * speed * dt;
  collide(player);
  player.eye += (player.eyeTarget - player.eye) * Math.min(1, dt * 9);
  camera.position.set(player.x, player.eye, player.z);
  camera.rotation.set(player.pitch, player.yaw, 0);
}

// ---------- car ----------
const car = { root: null, panels: {}, occluders: [], all: [], ready: false };
const faults = [];
let activeFaults = [];

function nodeBox(name) {
  const o = car.root.getObjectByName(name);
  if (!o) return null;
  return new THREE.Box3().setFromObject(o);
}

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
loader.load('car.glb', (gltf) => {
  car.root = gltf.scene;
  scene.add(car.root);
  car.root.updateMatrixWorld(true);

  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x1a2426, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.32,
    depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6,
  });
  car.root.traverse((o) => {
    if (!o.isMesh) return;
    car.all.push(o);
    const m = o.material;
    if (m && m.name === 'Glass') { o.material = glass; o.userData.glass = true; o.renderOrder = 2; }
    else {
      car.occluders.push(o);
      if (m && m.name === 'License') {
        m.map = makePlateTexture();
        m.needsUpdate = true;
      }
    }
  });

  for (const [key, def] of Object.entries(PANELS)) {
    const node = car.root.getObjectByName(def.node);
    if (!node) { console.warn('brak panelu', def.node); continue; }
    car.panels[key] = { node, def, t: 0, target: 0, base: node.quaternion.clone() };
    node.traverse((o) => { o.userData.panel = key; });
  }

  setupFaults();
  car.ready = true;
  $('load').textContent = '';
  $('start').disabled = false;
  $('start').textContent = 'Zaczynam oględziny';
  if (DBG) startGame();
}, (e) => {
  if (e.total) $('load').textContent = 'Wczytuję auto… ' + Math.round((e.loaded / e.total) * 100) + '%';
}, (err) => {
  $('load').textContent = 'Nie udało się wczytać modelu auta.';
  console.error(err);
});

function setPanel(key, open) {
  const p = car.panels[key];
  if (p) p.target = open ? 1 : 0;
}

const _ax = new THREE.Vector3(), _q = new THREE.Quaternion();
function updatePanels(dt) {
  for (const p of Object.values(car.panels)) {
    if (p.t === p.target) continue;
    const dir = Math.sign(p.target - p.t);
    p.t = Math.min(1, Math.max(0, p.t + dir * dt / 0.7));
    const e = p.t * p.t * (3 - 2 * p.t);
    _ax.fromArray(p.def.axis);
    _q.setFromAxisAngle(_ax, p.def.angle * e);
    p.node.quaternion.copy(p.base).multiply(_q);
  }
}

// ---------- faults ----------
const ray = new THREE.Raycaster();

function decalMaterial(kind) {
  const emissive = kind === 'dash';
  return new THREE.MeshStandardMaterial({
    map: makeDecalTexture(kind), transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    roughness: kind === 'oil' || kind === 'water' || kind === 'coolant' ? 0.12 : 0.85,
    metalness: 0, side: THREE.DoubleSide,
    emissive: emissive ? 0xffffff : 0x000000,
    emissiveMap: emissive ? makeDecalTexture(kind) : null,
    emissiveIntensity: emissive ? 2.2 : 0,
  });
}

function castOnto(origin, dir, filter) {
  ray.set(origin, dir.clone().normalize());
  ray.far = 8;
  const targets = filter ? car.all.filter((o) => filter.test(o.name) || (o.parent && filter.test(o.parent.name))) : car.occluders;
  const hits = ray.intersectObjects(targets, false);
  return hits[0] || null;
}

function placeDecal(hit, size, kind, spin = 0) {
  const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
  if (n.dot(ray.ray.direction) > 0) n.negate();
  const helper = new THREE.Object3D();
  helper.position.copy(hit.point);
  helper.lookAt(hit.point.clone().add(n));
  helper.rotateZ(spin);
  let geo;
  try {
    geo = new DecalGeometry(hit.object, hit.point, helper.rotation, new THREE.Vector3(size, size, Math.max(0.12, size * 0.6)));
  } catch (e) { geo = null; }
  if (!geo || !geo.attributes.position || geo.attributes.position.count < 3) {
    geo = new THREE.PlaneGeometry(size, size);
    geo.applyMatrix4(helper.matrixWorld.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.004)));
    helper.updateMatrixWorld();
  }
  geo.applyMatrix4(hit.object.matrixWorld.clone().invert());
  const mesh = new THREE.Mesh(geo, decalMaterial(kind));
  mesh.renderOrder = 3;
  mesh.userData.decal = true;
  hit.object.add(mesh);
  return mesh;
}

function setupFaults() {
  for (const def of FAULTS) {
    const f = { def, found: false, visual: null, anchor: new THREE.Object3D(), radius: def.radius || 0.2, ok: false };
    try {
      if (def.type === 'floor') {
        const b = nodeBox(def.under);
        const c = b.getCenter(new THREE.Vector3());
        const g = new THREE.PlaneGeometry(def.size, def.size * 0.8);
        g.rotateX(-Math.PI / 2);
        const m = new THREE.Mesh(g, decalMaterial(def.kind));
        m.position.set(c.x + def.offset[0], 0.012, c.z + def.offset[2]);
        m.rotation.y = 0.7;
        m.renderOrder = 3;
        scene.add(m);
        f.visual = m; f.anchor.position.copy(m.position); scene.add(f.anchor); f.ok = true;
      } else if (def.type === 'material') {
        const o = car.root.getObjectByName(def.node);
        const mats = [];
        o.traverse((x) => { if (x.isMesh) { mats.push([x, x.material]); } });
        f.apply = () => mats.forEach(([x, m]) => {
          const n = m.clone();
          n.map = makeDecalTexture('rustdisc'); n.color.set(0xffffff); n.roughness = 0.95; n.metalness = 0.1; n.normalMap = null;
          x.material = n;
        });
        f.remove = () => mats.forEach(([x, m]) => { x.material = m; });
        const c = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
        f.anchor.position.copy(c); scene.add(f.anchor); f.ok = true;
      } else {
        let origin, dir;
        if (def.target) {
          const b = nodeBox(def.target);
          const c = b.getCenter(new THREE.Vector3());
          const aim = c.clone().add(new THREE.Vector3(...(def.aim || [0, 0, 0])));
          origin = aim.clone().add(new THREE.Vector3(...def.from));
          dir = aim.clone().sub(origin);
        } else {
          origin = new THREE.Vector3(...def.origin);
          dir = new THREE.Vector3(...def.dir);
        }
        const hit = castOnto(origin, dir, def.filter ? new RegExp(def.filter) : null);
        if (hit) {
          f.visual = placeDecal(hit, def.size, def.kind, def.spin || 0);
          hit.object.worldToLocal(f.anchor.position.copy(hit.point));
          hit.object.add(f.anchor);
          f.hitName = hit.object.name || (hit.object.parent && hit.object.parent.name);
          f.ok = true;
        } else console.warn('usterka bez trafienia', def.id);
      }
    } catch (e) { console.warn('usterka', def.id, e); }
    if (f.visual) f.visual.visible = false;
    faults.push(f);
  }
}

function pickFaults() {
  const ok = faults.filter((f) => f.ok);
  let chosen;
  const forced = params.get('faults');
  if (forced === 'all') chosen = ok;
  else {
    const pool = ok.slice();
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    chosen = pool.slice(0, Math.min(6, pool.length));
  }
  for (const f of faults) {
    f.found = false;
    const on = chosen.includes(f);
    if (f.visual) f.visual.visible = on;
    if (f.remove) f.remove();
    if (on && f.apply) f.apply();
  }
  activeFaults = chosen;
}

// ---------- interaction ----------
const _v = new THREE.Vector3(), _c = new THREE.Vector3();
const ndc = new THREE.Vector2();
const REACH = 3.2;

function tap(cx, cy) {
  if (!game.running || !car.ready) return;
  ndc.set((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  ray.far = 12;
  const hits = ray.intersectObjects(car.occluders, false);
  const first = hits[0];
  const d0 = first ? first.distance : Infinity;

  let best = null, bestD = Infinity;
  for (const f of activeFaults) {
    if (f.found) continue;
    if (f.def.needs && !(car.panels[f.def.needs] && car.panels[f.def.needs].t > 0.6)) continue;
    f.anchor.getWorldPosition(_c);
    const along = _v.copy(_c).sub(ray.ray.origin).dot(ray.ray.direction);
    if (along < 0 || along > REACH + 0.6) continue;
    const dist = ray.ray.distanceToPoint(_c);
    const rad = f.radius + along * 0.035;
    if (dist > rad) continue;
    if (along > d0 + 0.3) continue;
    if (dist < bestD) { bestD = dist; best = f; }
  }
  if (best) return foundFault(best);

  if (first && first.distance < REACH) {
    const key = first.object.userData.panel;
    if (key) {
      const p = car.panels[key];
      setPanel(key, p.target < 0.5);
      hint(p.target > 0.5 ? p.def.openMsg : p.def.closeMsg);
      return;
    }
    pulse(cx, cy);
  }
}

// ---------- game state / UI ----------
const game = { running: false, t0: 0, misses: 0 };
const zl = (n) => n.toLocaleString('pl-PL').replace(/\u00a0/g, ' ') + ' zł';

function hud() {
  const n = activeFaults.filter((f) => f.found).length;
  $('count').textContent = n + ' / ' + activeFaults.length;
  const off = activeFaults.filter((f) => f.found).reduce((s, f) => s + f.def.cost, 0);
  $('price').textContent = zl(ASKING_PRICE - off);
}

let hintTimer = 0;
function hint(text, ms = 1800) {
  const el = $('hint');
  el.textContent = text;
  el.classList.add('on');
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => el.classList.remove('on'), ms);
}

function pulse(x, y) {
  const el = $('pulse');
  el.style.left = x + 'px'; el.style.top = y + 'px';
  el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
}

function foundFault(f) {
  f.found = true;
  if (navigator.vibrate) navigator.vibrate(30);
  const card = $('card');
  $('card-name').textContent = f.def.name;
  $('card-desc').textContent = f.def.desc;
  $('card-cost').textContent = '− ' + zl(f.def.cost);
  card.classList.add('on');
  clearTimeout(card._t);
  card._t = setTimeout(() => card.classList.remove('on'), 4200);
  hud();
  if (activeFaults.every((x) => x.found)) setTimeout(endGame, 1600);
}

function startGame() {
  pickFaults();
  for (const k of Object.keys(car.panels)) { const p = car.panels[k]; p.target = 0; }
  Object.assign(player, { x: 2.9, z: 4.3, yaw: 0.6, pitch: innerWidth < innerHeight ? -0.34 : -0.14, crouch: false, eyeTarget: 1.62 });
  perf.n = 0; perf.sum = 0;
  $('crouch').classList.remove('on');
  game.running = true;
  game.t0 = performance.now();
  document.body.classList.add('playing');
  $('intro').classList.add('hide');
  $('end').classList.add('hide');
  hud();
  if (!DBG) hint(isTouch ? 'Lewy kciuk: chodzenie. Prawy: rozglądanie. Stuknij w auto.' : 'WASD: chodzenie. Przeciągnij myszą: rozglądanie. Kliknij w auto.', 5200);
}

function endGame() {
  if (!game.running) return;
  game.running = false;
  document.body.classList.remove('playing');
  $('card').classList.remove('on'); $('hint').classList.remove('on'); $('stick').classList.remove('on');
  touches.clear(); move.x = move.y = 0;
  const found = activeFaults.filter((f) => f.found);
  const missed = activeFaults.filter((f) => !f.found);
  const off = found.reduce((s, f) => s + f.def.cost, 0);
  const hidden = missed.reduce((s, f) => s + f.def.cost, 0);
  const secs = Math.round((performance.now() - game.t0) / 1000);
  const time = Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0');
  let verdict;
  if (!missed.length) verdict = 'Nic ci nie umknęło. Sprzedający przestał się uśmiechać.';
  else if (found.length === 0) verdict = 'Kupiłeś oczami. Sprzedający już liczy pieniądze.';
  else if (hidden > off) verdict = 'Więcej przeoczyłeś, niż utargowałeś. Mechanik się ucieszy.';
  else verdict = 'Niezłe oględziny, ale auto ma jeszcze coś do powiedzenia.';
  $('end-verdict').textContent = verdict;
  $('end-stats').innerHTML = '';
  const rows = [
    ['Znalezione usterki', found.length + ' z ' + activeFaults.length],
    ['Czas oględzin', time],
    ['Cena wywoławcza', zl(ASKING_PRICE)],
    ['Utargowane', '− ' + zl(off)],
    ['Płacisz', zl(ASKING_PRICE - off)],
    ['Naprawy, o których nie wiesz', zl(hidden)],
  ];
  for (const [a, b] of rows) {
    const dt = document.createElement('dt'); dt.textContent = a;
    const dd = document.createElement('dd'); dd.textContent = b;
    $('end-stats').append(dt, dd);
  }
  const ul = $('end-list'); ul.innerHTML = '';
  for (const f of activeFaults) {
    const li = document.createElement('li');
    li.className = f.found ? 'ok' : 'miss';
    const b = document.createElement('b'); b.textContent = f.def.name;
    const s = document.createElement('span'); s.textContent = f.found ? 'znalezione' : f.def.where;
    li.append(b, s); ul.append(li);
  }
  $('end').classList.remove('hide');
}

$('start').addEventListener('click', startGame);
$('again').addEventListener('click', startGame);
$('finish').addEventListener('click', () => {
  const b = $('finish');
  if (b.dataset.sure) { delete b.dataset.sure; b.textContent = 'Kupuję'; endGame(); return; }
  b.dataset.sure = '1'; b.textContent = 'Na pewno?';
  setTimeout(() => { delete b.dataset.sure; b.textContent = 'Kupuję'; }, 2500);
});
$('crouch').addEventListener('click', () => {
  player.crouch = !player.crouch;
  player.eyeTarget = player.crouch ? 0.42 : 1.62;
  $('crouch').classList.toggle('on', player.crouch);
});
$('info-btn').addEventListener('click', () => $('credits').classList.toggle('hide'));
$('credits-close').addEventListener('click', () => $('credits').classList.add('hide'));

// ---------- input ----------
const stick = $('stick'), knob = $('knob');
const touches = new Map();
const STICK_R = 46;

function isUi(t) { return t.closest && t.closest('button, .panel, a'); }

canvas.addEventListener('pointerdown', (e) => {
  if (!game.running) return;
  canvas.setPointerCapture(e.pointerId);
  const left = e.pointerType === 'touch' && e.clientX < innerWidth * 0.42 && ![...touches.values()].some((t) => t.role === 'move');
  const t = { role: left ? 'move' : 'look', x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), moved: 0 };
  touches.set(e.pointerId, t);
  if (left) {
    stick.style.left = e.clientX + 'px'; stick.style.top = e.clientY + 'px';
    stick.classList.add('on'); knob.style.transform = 'translate(-50%,-50%)';
  }
});
canvas.addEventListener('pointermove', (e) => {
  const t = touches.get(e.pointerId);
  if (!t) return;
  const dx = e.clientX - t.x, dy = e.clientY - t.y;
  t.x = e.clientX; t.y = e.clientY;
  t.moved = Math.max(t.moved, Math.hypot(t.x - t.x0, t.y - t.y0));
  if (t.role === 'move') {
    let ox = t.x - t.x0, oy = t.y - t.y0;
    const l = Math.hypot(ox, oy);
    if (l > STICK_R) { ox *= STICK_R / l; oy *= STICK_R / l; }
    knob.style.transform = `translate(calc(-50% + ${ox}px), calc(-50% + ${oy}px))`;
    move.x = ox / STICK_R; move.y = -oy / STICK_R;
  } else if (t.moved > 6) {
    const k = (camera.fov / 62) * 0.0042;
    player.yaw -= dx * k;
    player.pitch = Math.max(-1.35, Math.min(1.2, player.pitch - dy * k));
  }
});
function up(e) {
  const t = touches.get(e.pointerId);
  if (!t) return;
  touches.delete(e.pointerId);
  if (t.role === 'move') { move.x = move.y = 0; stick.classList.remove('on'); }
  if (t.moved < 9 && performance.now() - t.t0 < 450) tap(e.clientX, e.clientY);
}
canvas.addEventListener('pointerup', up);
canvas.addEventListener('pointercancel', (e) => { const t = touches.get(e.pointerId); if (t && t.role === 'move') { move.x = move.y = 0; stick.classList.remove('on'); } touches.delete(e.pointerId); });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keydown', (e) => { keys[e.code] = true; if (e.code === 'KeyC') $('crouch').click(); });
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; move.x = move.y = 0; });

// ---------- loop ----------
const perf = { n: 0, sum: 0, lowered: false };
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (game.running && !perf.lowered && !DBG) {
    perf.n++; perf.sum += now - (frame.prev || now);
    if (perf.n === 90) {
      if (perf.sum / 89 > 27) { perf.lowered = true; renderer.setPixelRatio(Math.min(devicePixelRatio, 1.15)); resize(); }
      perf.n = 0; perf.sum = 0;
    }
  }
  frame.prev = now;
  if (game.running) updatePlayer(dt);
  else if (!DBG) {
    const a = now * 0.00012;
    camera.position.set(Math.sin(a) * 4.6, 1.45, Math.cos(a) * 4.6 + 0.3);
    camera.lookAt(0, 0.6, 0.2);
  }
  updatePanels(dt);
  renderer.render(scene, camera);
  if (!DBG) requestAnimationFrame(frame);
}
if (!DBG) requestAnimationFrame(frame);

// ---------- debug hooks (tylko z ?dbg) ----------
if (DBG) {
  window.__g = {
    cam(x, y, z, yaw, pitch) { camera.position.set(x, y, z); camera.rotation.set(pitch, yaw, 0); player.x = x; player.z = z; player.eye = y; player.yaw = yaw; player.pitch = pitch; },
    look(x, y, z, tx, ty, tz) { camera.position.set(x, y, z); camera.lookAt(tx, ty, tz); player.yaw = camera.rotation.y; player.pitch = camera.rotation.x; },
    open(key, t = 1) { const p = car.panels[key]; p.t = t === 1 ? 0.999 : 0.001; p.target = t; updatePanels(1); },
    render() { renderer.render(scene, camera); },
    tap(x, y) { tap(x, y); },
    end() { endGame(); },
    info() {
      const out = { ready: car.ready, boxes: {}, panels: {}, faults: [] };
      for (const n of ['BodyUnderside', 'BodyHood', 'Engine', 'BodyDoorLColor1', 'BodyDoorRColor1', 'BodyRearPanelsColor1', 'InteriorRearHatch', 'BodyWindshield', 'InteriorSteeringDash', 'InteriorDashMid', 'WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelFrontRBrakeDisc', 'License Plate', 'BodyHeadlights', 'InteriorSeatsColor1']) {
        const o = car.root.getObjectByName(n) || car.root.getObjectByName(n.replace(/ /g, '_'));
        if (!o) { out.boxes[n] = null; continue; }
        const b = new THREE.Box3().setFromObject(o);
        out.boxes[n] = [b.min.toArray().map((v) => +v.toFixed(2)), b.max.toArray().map((v) => +v.toFixed(2)), o.getWorldPosition(new THREE.Vector3()).toArray().map((v) => +v.toFixed(2))];
      }
      for (const f of faults) out.faults.push([f.def.id, f.ok, f.hitName || '', f.anchor.getWorldPosition(new THREE.Vector3()).toArray().map((v) => +v.toFixed(2)), f.visual && f.visual.geometry.attributes.position.count]);
      out.active = activeFaults.map((f) => f.def.id);
      out.tris = renderer.info.render.triangles; out.calls = renderer.info.render.calls;
      return out;
    },
    project(id) { const f = faults.find((x) => x.def.id === id); const p = f.anchor.getWorldPosition(new THREE.Vector3()).project(camera); return [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight, p.z]; },
    names() { const a = []; car.root.traverse((o) => a.push(o.name)); return a; },
  };
}
