import { consolePanel } from './console.js';
import { cabin } from './cabin.js';
import { seats } from './seats.js';
import { dash } from './dash.js';
import { mirrors } from './mirrors.js';
import { body } from './body.js';
import { doors } from './doors.js';
import { glazing } from './glass.js';
import { wheels } from './wheels.js';
import { studio } from './studio.js';
import { lightingControls, stalkTarget } from './lighting.js';
import { ground } from './ground.js';
import { coatings } from './coatings.js';
import { front } from './front.js';
import { rear } from './rear.js';
import { finish } from './finish.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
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
const setStudio = studio(renderer,scene,q.has('room'));
const {floor,shadow} = ground(scene);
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
let driverMirrors, lastDriverPose, updateClock, lastMinute;
let hitsStalk, cycleLights, tap;
const ptr = new Map();
let pinch = 0;
function syncClock() {
  if (!updateClock) return;
  const now = Date.now(), minute = Math.floor(now/60000);
  if (minute === lastMinute) return;
  lastMinute = minute;
  updateClock(new Date(now));
  lastDriverPose = null;
}
const drv = { on: false, yaw: 0, pitch: -0.31, zoom: 1 };
let outside = null;                 // zapamietana kamera zewnetrzna
const clamp = THREE.MathUtils.clamp;
function drvFov() {
  // szerokosc pola widzenia ok. 91 st. w poziomie, ale w pionowym telefonie nie wiecej niz 88 st. w pionie
  const a = canvas.clientWidth / Math.max(canvas.clientHeight, 1);
  const v = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(91) / 2) / a);
  return clamp(THREE.MathUtils.radToDeg(v), 61, 88) / drv.zoom;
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
  ptr.clear();
  tap = null;
  pinch = 0;
  canvas.style.cursor = '';
  lastDriverPose = null;
  driverMirrors?.(on);
  document.body.classList.toggle('kier', on);
  controls.enabled = !on;
  if (on) {
    controls.autoRotate = false;
    outside = { p: persp.position.clone(), t: controls.target.clone() };
    Object.assign(drv, { yaw: 0, pitch: -0.31, zoom: 1 });
    persp.near = 0.03;
    drvApply();
  } else {
    persp.near = 0.1;
    if (outside) { persp.position.copy(outside.p); controls.target.copy(outside.t); }
    resize();
    controls.update();
  }
}
function fingerDistance() {
  const [a,b] = ptr.values();
  return Math.hypot(a[0]-b[0],a[1]-b[1]);
}
canvas.addEventListener('pointerdown', e => {
  if (!drv.on) return;
  ptr.set(e.pointerId, [e.clientX, e.clientY]);
  tap = ptr.size===1 && e.button===0 && hitsStalk?.(e) ? e : null;
  canvas.setPointerCapture?.(e.pointerId);
  // Measure at second contact so even a short pinch works from the stalk.
  pinch = ptr.size===2 ? fingerDistance() : 0;
});
canvas.addEventListener('pointermove', (e) => {
  const o = ptr.get(e.pointerId);
  if (!drv.on) return;
  if (!o) {
    if (e.pointerType==='mouse') canvas.style.cursor = hitsStalk?.(e) ? 'pointer' : '';
    return;
  }
  if (tap) {
    if (Math.hypot(e.clientX-tap.clientX,e.clientY-tap.clientY) < 7) return;
    tap = null;
  }
  if (ptr.size === 1) {
    const k = THREE.MathUtils.degToRad(persp.fov) / canvas.clientHeight;     // obraz idzie za palcem
    drv.yaw = clamp(drv.yaw - (e.clientX - o[0]) * k, -2.6, 2.6);
    drv.pitch = clamp(drv.pitch + (e.clientY - o[1]) * k, -1.15, 0.7);
  }
  ptr.set(e.pointerId, [e.clientX, e.clientY]);
  if (ptr.size === 2) {
    const d = fingerDistance();
    if (pinch) drv.zoom = clamp(drv.zoom * d / pinch, 1, 3);
    pinch = d;
  }
});
for (const t of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(t, e => {
  if (!ptr.delete(e.pointerId)) return;
  if (t==='pointerup' && tap?.pointerId===e.pointerId &&
      Math.hypot(e.clientX-tap.clientX,e.clientY-tap.clientY)<7) cycleLights();
  tap = null;
  pinch = 0;
});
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
  lastDriverPose = null;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  persp.aspect = w / h;
  // na waskim ekranie w pionie auto musi sie miescic na szerokosc
  // Keep the whole car visible at wide aspect ratios without wide-angle distortion.
  const custom = q.has('cam') || ['wheel','plate','plateR'].includes(view);
  const fitAngle = 2 * Math.atan(2.87 / (7.6 * persp.aspect));
  persp.fov = custom ? 30 : Math.min(42, Math.max(18, THREE.MathUtils.radToDeg(fitAngle)));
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
  const switches = [];
  if (car.getObjectByName('wneka_f_head_L') && !sil) {
    switches.push(front(car),rear(car));
    finish(car);
    wheels(car);
    body(car);
    doors(car);
    seats(car);
    updateClock = dash(car);
    syncClock();
    switches.push(updateClock.setLights,consolePanel(car),cabin(car));
  }
  let tris = 0, lining;
  g.scene.traverse((o) => {
    if (!o.isMesh) return;
    tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
    const m = o.material;
    if (m.name === 'szyba') { m.transparent = true; m.depthWrite = false; m.envMapIntensity = 1.0; o.renderOrder = 2; }
    if (m.name === 'lakier') { m.envMapIntensity = 1.15; }
    if (m.map) m.map.anisotropy = 8;
    if (m.name === 'podsufitka') { lining=m; m.emissive.set(0x9a9a9c); m.emissiveIntensity = 0.28; }   // odbite swiatlo pod dachem
    if (m.name === 'zegary' || m.name === 'radio') { m.emissiveMap = m.map; m.emissive.set(0xffffff); m.emissiveIntensity = 0.7; }
    if (sil) { o.material = new THREE.MeshBasicMaterial({ color: 0x000000 }); if (/^wycieraczka/.test(o.name) || /^wycieraczka/.test(o.parent?.name || '')) o.visible = false; }
  });
  if (!sil && car.getObjectByName('nadwozie')) {
    coatings(car);
    glazing(car);
  }
  scene.add(g.scene);
  if (!sil && car.getObjectByName('lusterko_wew')) driverMirrors=mirrors(renderer,scene,car,EYE);
  if (switches.length) {
    const day=scene.background.clone();
    const patch=car.getObjectByName('snopy_swiatel');
    hitsStalk=stalkTarget(car.getObjectByName('manetka_swiatel'),persp,canvas);
    cycleLights=lightingControls(q, mode => {
      for (const apply of switches) apply(mode);
      if (!floor.visible) patch.visible=false;
      lastDriverPose=null;
    }, night => {
      setStudio(night);
      // MeshBasicMaterial bypasses the studio lights. Match the edge of
      // the baked floor texture to the current background in linear RGB.
      const {r,g,b}=scene.background;
      floor.material.color.setRGB(r/day.r,g/day.g,b/day.b);
      if (lining) lining.emissiveIntensity=night ? .015 : .28;
      if (drv.on) driverMirrors?.(true);
      lastDriverPose=null;
    });
  }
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
  syncClock();
  if (drv.on) {
    // The clock and lighting also invalidate this cached view.
    if (lastDriverPose && drv.yaw===lastDriverPose.yaw &&
        drv.pitch===lastDriverPose.pitch && drv.zoom===lastDriverPose.zoom) return;
    drvApply();
    lastDriverPose={yaw:drv.yaw,pitch:drv.pitch,zoom:drv.zoom};
  } else controls.update();
  renderer.render(scene, camera);
}
window.__drv = drv;
window.__render = (name) => { setView(name); resize(); renderer.render(scene, camera); };

