import { front } from './front.js';
import { rear } from './rear.js';
import { finish } from './finish.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const q = new URLSearchParams(location.search);
const dbg = q.has('dbg');
const view = q.get('view') || 'fl';
const sil = q.has('sil');          // tryb pomiarowy: czarna sylwetka na bialym tle
const oview = q.get('o');           // dokladny rzut prostokatny: side | front | rear | top
const MODEL = q.get('model') || ('primera.glb?v=' + (window.__BUILD || '0'));

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dbg ? 1 : 2));
// odwzorowanie tonow 'neutral' nie wyplukuje nasyconego lakieru tak jak ACES
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const BG = new THREE.Color(0xb9bdc2);
scene.background = BG;
const pmrem = new THREE.PMREMGenerator(renderer);
// srodowisko studyjne liczone w locie: jasny horyzont, ciemna podloga, softbox nad autem i dwa panele po bokach
function studioEnv() {
  const w = 1024, h = 512, d = new Float32Array(w * h * 4);
  const ss = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
  for (let j = 0; j < h; j++) {
    const el = ((j + 0.5) / h - 0.5) * Math.PI, cy = Math.sin(el), ce = Math.cos(el);
    for (let i = 0; i < w; i++) {
      const az = ((i + 0.5) / w - 0.5) * 2 * Math.PI, cx = ce * Math.cos(az), cz = ce * Math.sin(az);
      let v = cy > 0 ? 0.09 + 0.42 * Math.pow(1 - cy, 3) : 0.035 + 0.30 * Math.exp(cy * 9);
      if (cy > 0.05) {
        const px = cx / cy, pz = cz / cy;
        v += 3.4 * (1 - ss(1.5, 3.4, Math.abs(px))) * (1 - ss(0.25, 1.05, Math.abs(pz)));
      }
      if (Math.abs(cz) > 0.05) {
        const t = 4.5 / Math.abs(cz), hx = cx * t, hy = cy * t;
        v += 1.3 * (1 - ss(3.5, 7.0, Math.abs(hx))) * ss(0.3, 1.2, hy) * (1 - ss(2.0, 3.8, hy));
      }
      const k = (j * w + i) * 4;
      d[k] = v * 1.0; d[k + 1] = v * 1.0; d[k + 2] = v * 1.03; d[k + 3] = 1;
    }
  }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.FloatType);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.LinearSRGBColorSpace;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
scene.environment = q.has('room') ? pmrem.fromScene(new RoomEnvironment(), 0.03).texture : pmrem.fromEquirectangular(studioEnv()).texture;
scene.environmentIntensity = 1.0;

const sun = new THREE.DirectionalLight(0xffffff, 1.1);
sun.position.set(-3, 6, 4);
scene.add(sun);

// podloga: gradient + miekki cien pod autem
function radialTex(stops, size = 256) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(14, 64),
  new THREE.MeshBasicMaterial({ map: radialTex([[0, '#8f9499'], [0.35, '#a3a8ad'], [1, '#b9bdc2']]), toneMapped: false })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.002;
scene.add(floor);
const shadow = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.MeshBasicMaterial({
    map: radialTex([[0, 'rgba(0,0,0,0.78)'], [0.55, 'rgba(0,0,0,0.55)'], [0.8, 'rgba(0,0,0,0.18)'], [1, 'rgba(0,0,0,0)']]),
    transparent: true, depthWrite: false, toneMapped: false,
  })
);
shadow.rotation.x = -Math.PI / 2;
shadow.scale.set(5.3, 2.5, 1);
shadow.position.y = 0.001;
scene.add(shadow);
if (sil || q.has('nofloor')) { floor.visible = false; shadow.visible = false; }
if (sil) { scene.background = new THREE.Color(0xffffff); const cap = document.getElementById('cap'); if (cap) cap.style.display = 'none'; }

const persp = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
let camera = persp;
const controls = new OrbitControls(persp, canvas);
controls.target.set(0, 0.62, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enablePan = false;
controls.minDistance = 3.2;
controls.maxDistance = 22;
controls.maxPolarAngle = Math.PI / 2 - 0.03;
controls.autoRotate = !dbg && !q.has('still');
controls.autoRotateSpeed = 0.7;
canvas.addEventListener('pointerdown', () => { controls.autoRotate = false; }, { passive: true });

// auto: przod w strone -X, +Z = lewa strona auta
const VIEWS = {
  fl: [-5.6, 1.75, 5.0], fr: [-5.6, 1.75, -5.0], rl: [5.8, 1.9, 4.8], rr: [5.8, 1.9, -4.8],
  side: [0, 0.9, 9.5], side2: [0, 0.9, -9.5], front: [-9, 0.85, 0], rear: [9, 0.85, 0], top: [0, 12, 0.001],
  low: [-4.6, 0.55, 3.2], hi: [-4.5, 4.2, 4.6], plate: [-2.9, 0.42, 0.25], plateR: [2.95, 0.78, 0.3],
  wheel: [-1.75, 0.45, 2.2], eyeF: [-4.6, 1.45, 2.3], eyeR: [4.4, 1.6, 3.4], eyeS: [-2.6, 1.35, 6.2],
};
function fitDist() {
  // odleglosc, przy ktorej auto (ok. 5.4 m po przekatnej) miesci sie na szerokosc ekranu
  const a = canvas.clientWidth / Math.max(canvas.clientHeight, 1);
  const hf = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(persp.fov) / 2) * a);
  return Math.max(7.6, 2.5 / Math.tan(hf / 2));
}
function setView(name) {
  if (q.has('cam')) {
    // zblizenie do kontroli detali: ?cam=x,y,z&tgt=x,y,z (uklad sceny: przod auta w strone -X, Y w gore)
    const c = q.get('cam').split(',').map(Number), t = (q.get('tgt') || '0,0.62,0').split(',').map(Number);
    persp.position.set(c[0], c[1], c[2]);
    controls.target.set(t[0], t[1], t[2]);
    controls.minDistance = 0.3;
    controls.update();
    return;
  }
  const v = VIEWS[name] || VIEWS.fl;
  persp.position.set(v[0], v[1], v[2]);
  if (name === 'plate') controls.target.set(-2.2, 0.39, 0);
  else if (name === 'plateR') controls.target.set(2.15, 0.75, 0);
  else if (name === 'wheel') controls.target.set(-1.34, 0.3, 0.8);
  else {
    controls.target.set(0, 0.62, 0);
    if (!q.has('ortho')) {
      const dir = persp.position.clone().sub(controls.target).normalize();
      persp.position.copy(controls.target).addScaledVector(dir, fitDist());
    }
  }
  controls.update();
}
// ---- widok z fotela kierowcy: kamera stoi w miejscu oczu, przeciaganie obraca glowe, szczypanie / kolko zmienia zblizenie
const EYE = new THREE.Vector3(0.13, 1.14, 0.36);
const drv = { on: false, yaw: 0, pitch: -0.13, zoom: 1 };
let outside = null;                 // zapamietana kamera zewnetrzna
const clamp = THREE.MathUtils.clamp;
function drvFov() {
  // szerokosc pola widzenia ok. 84 st. w poziomie, ale w pionowym telefonie nie wiecej niz 88 st. w pionie
  const a = canvas.clientWidth / Math.max(canvas.clientHeight, 1);
  const v = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(84) / 2) / a);
  return clamp(THREE.MathUtils.radToDeg(v), 40, 88) / drv.zoom;
}
function drvApply() {
  persp.fov = drvFov();
  persp.updateProjectionMatrix();
  persp.position.copy(EYE);
  const c = Math.cos(drv.pitch);
  persp.lookAt(EYE.x - Math.cos(drv.yaw) * c, EYE.y + Math.sin(drv.pitch), EYE.z - Math.sin(drv.yaw) * c);
}
function setDriver(on) {
  if (on === drv.on) return;
  drv.on = on;
  document.body.classList.toggle('kier', on);
  controls.enabled = !on;
  if (on) {
    controls.autoRotate = false;
    outside = { p: persp.position.clone(), t: controls.target.clone() };
    Object.assign(drv, { yaw: 0, pitch: -0.13, zoom: 1 });
    persp.near = 0.03;
    drvApply();
  } else {
    persp.near = 0.1;
    if (outside) { persp.position.copy(outside.p); controls.target.copy(outside.t); }
    resize();
    controls.update();
  }
}
const ptr = new Map();
let pinch = 0;
canvas.addEventListener('pointerdown', (e) => { if (drv.on) { ptr.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture?.(e.pointerId); pinch = 0; } });
canvas.addEventListener('pointermove', (e) => {
  const o = ptr.get(e.pointerId);
  if (!drv.on || !o) return;
  if (ptr.size === 1) {
    const k = THREE.MathUtils.degToRad(persp.fov) / canvas.clientHeight;     // obraz idzie za palcem
    drv.yaw = clamp(drv.yaw - (e.clientX - o[0]) * k, -2.6, 2.6);
    drv.pitch = clamp(drv.pitch + (e.clientY - o[1]) * k, -1.15, 0.7);
  }
  ptr.set(e.pointerId, [e.clientX, e.clientY]);
  if (ptr.size === 2) {
    const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (pinch) drv.zoom = clamp(drv.zoom * d / pinch, 1, 3);
    pinch = d;
  }
});
for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, (e) => { ptr.delete(e.pointerId); pinch = 0; });
canvas.addEventListener('wheel', (e) => { if (drv.on) { e.preventDefault(); drv.zoom = clamp(drv.zoom * Math.exp(-e.deltaY * 0.001), 1, 3); } }, { passive: false });

// przejscie przez krotkie przyciemnienie; stan trzyma adres (#kierowca), wiec dziala tez "wstecz" w telefonie
const fade = document.getElementById('fade');
function route() {
  const on = location.hash === '#kierowca';
  if (on === drv.on) return;
  if (!fade) { setDriver(on); return; }
  fade.classList.add('on');
  setTimeout(() => { setDriver(location.hash === '#kierowca'); fade.classList.remove('on'); }, 190);
}
window.addEventListener('hashchange', route);
let pushed = false;
document.getElementById('b-kier')?.addEventListener('click', () => { pushed = true; location.hash = 'kierowca'; });
function leave() {
  if (pushed) { pushed = false; history.back(); }
  else { history.replaceState(null, '', location.pathname + location.search); route(); }
}
document.getElementById('b-wroc')?.addEventListener('click', leave);
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && drv.on) leave(); });

let ortho = null;
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  persp.aspect = w / h;
  // na waskim ekranie w pionie auto musi sie miescic na szerokosc
  persp.fov = w / h < 1 ? 42 : 30;
  persp.updateProjectionMatrix();
  if (drv.on) return;
  if (q.has('ortho') || oview) {
    const half = 2.6, a = w / h;
    ortho = new THREE.OrthographicCamera(-half, half, half / a, -half / a, 0.1, 60);
    if (oview === 'top') { ortho.position.set(0, 12, 0); ortho.up.set(0, 0, -1); ortho.lookAt(0, 0, 0); }
    else if (oview) {
      const P = { side: [0, 0.7, 12], front: [-12, 0.7, 0], rear: [12, 0.7, 0] }[oview];
      ortho.position.set(P[0], P[1], P[2]); ortho.lookAt(0, 0.7, 0);
    } else {
      ortho.position.copy(persp.position);
      ortho.lookAt(q.get('view') === 'top' ? new THREE.Vector3(0, 0, 0) : new THREE.Vector3(0, 0.7, 0));
    }
    camera = ortho;
  }
}
window.addEventListener('resize', resize);
resize();
setView(view);
resize();

const info = document.getElementById('load');
new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(MODEL, (g) => {
  const car = g.scene;
  if (car.getObjectByName('wneka_f_head_L') && !sil) {
    front(car);
    rear(car);
    finish(car);
  }
  let tris = 0;
  g.scene.traverse((o) => {
    if (!o.isMesh) return;
    tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
    const m = o.material;
    if (m.name === 'szyba') { m.transparent = true; m.depthWrite = false; m.envMapIntensity = 1.0; o.renderOrder = 2; }
    if (m.name === 'lakier') { m.envMapIntensity = 1.15; }
    if (m.map) m.map.anisotropy = 8;
    if (m.name === 'podsufitka') { m.emissive.set(0x9a9a9c); m.emissiveIntensity = 0.28; }   // odbite swiatlo pod dachem
    if (m.name === 'zegary' || m.name === 'radio') { m.emissiveMap = m.map; m.emissive.set(0xffffff); m.emissiveIntensity = 0.7; }
    if (sil) { o.material = new THREE.MeshBasicMaterial({ color: 0x000000 }); if (/^wycieraczka/.test(o.name) || /^wycieraczka/.test(o.parent?.name || '')) o.visible = false; }
  });
  scene.add(g.scene);
  if (info) info.remove();
  window.__tris = tris;
  document.body.classList.add('gotowe');
  if (location.hash === '#kierowca') setDriver(true);
  if (q.has('yaw')) drv.yaw = +q.get('yaw');
  if (q.has('pitch')) drv.pitch = +q.get('pitch');
  if (drv.on) drvApply();
  if (dbg) { renderer.render(scene, camera); window.done = { tris }; } else loop();
}, undefined, (e) => { if (info) info.textContent = 'Nie udało się wczytać modelu.'; window.done = { err: String(e) }; });

function loop() {
  requestAnimationFrame(loop);
  if (drv.on) drvApply(); else controls.update();
  renderer.render(scene, camera);
}
window.__drv = drv;
window.__render = (name) => { setView(name); resize(); renderer.render(scene, camera); };

