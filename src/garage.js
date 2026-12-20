import * as THREE from 'three';
import { concreteTexture, wallTexture, doorTexture, shadowTexture, pegboardTexture } from './textures.js';

export const ROOM = { x0: -4.2, x1: 4.2, z0: -4.6, z1: 5.6, h: 3.1 };

// prostokąty, w które gracz nie wejdzie (auto + sprzęty)
export const COLLIDERS = [
  { x0: -1.0, x1: 1.0, z0: -1.75, z1: 2.25 }, // auto
  { x0: -4.2, x1: -3.45, z0: -3.4, z1: -0.4 }, // stół warsztatowy
  { x0: 3.5, x1: 4.2, z0: -4.6, z1: -2.6 }, // regał
  { x0: -4.2, x1: -3.3, z0: -4.6, z1: -3.7 }, // opony
  { x0: 3.3, x1: 4.2, z0: 0.3, z1: 1.2 }, // beczka
];

function box(scene, w, h, d, x, y, z, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  scene.add(m);
  return m;
}

export function buildGarage(scene) {
  const W = ROOM.x1 - ROOM.x0, D = ROOM.z1 - ROOM.z0, H = ROOM.h;
  const cx = (ROOM.x0 + ROOM.x1) / 2, cz = (ROOM.z0 + ROOM.z1) / 2;

  const ft = concreteTexture();
  ft.repeat.set(W / 4, D / 4);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: ft, roughness: 0.62, metalness: 0 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(cx, 0, cz);
  scene.add(floor);

  // linie stanowiska
  const lineMat = new THREE.MeshStandardMaterial({ color: 0xd8b52a, roughness: 0.8 });
  for (const x of [-1.75, 1.75]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 5.6), lineMat); l.rotation.x = -Math.PI / 2; l.position.set(x, 0.004, 0.25); scene.add(l); }

  const wt = wallTexture();
  const wallMat = (rep) => { const t = wt.clone(); t.needsUpdate = true; t.repeat.set(rep, 1); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.92 }); };
  const mk = (w, x, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, H), wallMat(w / 3)); m.position.set(x, H / 2, z); m.rotation.y = ry; scene.add(m); };
  mk(W, cx, ROOM.z0, 0);
  mk(W, cx, ROOM.z1, Math.PI);
  mk(D, ROOM.x0, cz, Math.PI / 2);
  mk(D, ROOM.x1, cz, -Math.PI / 2);

  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ color: 0x5f5d57, roughness: 1 }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(cx, H, cz); scene.add(ceil);

  // brama
  const gate = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.5), new THREE.MeshStandardMaterial({ map: doorTexture(), roughness: 0.55, metalness: 0.35 }));
  gate.position.set(0, 1.25, ROOM.z1 - 0.02); gate.rotation.y = Math.PI; scene.add(gate);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x2a2c2d, roughness: 0.7 });
  box(scene, 4.6, 0.12, 0.08, 0, 2.56, ROOM.z1 - 0.04, frameMat);
  box(scene, 0.1, 2.5, 0.08, -2.25, 1.25, ROOM.z1 - 0.04, frameMat);
  box(scene, 0.1, 2.5, 0.08, 2.25, 1.25, ROOM.z1 - 0.04, frameMat);

  // świetlówki
  const tubeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf4f7ff, emissiveIntensity: 3.2 });
  const housing = new THREE.MeshStandardMaterial({ color: 0x3a3c3d, roughness: 0.6 });
  for (const z of [-2.2, 0.5, 3.2]) {
    box(scene, 0.22, 0.06, 1.7, 0, H - 0.05, z, housing);
    box(scene, 0.07, 0.05, 1.5, -0.05, H - 0.1, z, tubeMat);
    box(scene, 0.07, 0.05, 1.5, 0.05, H - 0.1, z, tubeMat);
    const l = new THREE.PointLight(0xf2f5ff, 15, 11, 1.7);
    l.position.set(0, H - 0.35, z);
    scene.add(l);
  }
  scene.add(new THREE.HemisphereLight(0xdfe6ee, 0x3a3832, 0.3));
  // doświetlenie boków, żeby lakier miał krawędzie
  for (const [x, z] of [[-3.6, 2.4], [3.6, -1.6]]) { const l = new THREE.PointLight(0xffe9c8, 6, 8, 1.8); l.position.set(x, 2.1, z); scene.add(l); }

  // cień pod autem
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 6.3), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, opacity: 1 }));
  sh.rotation.x = -Math.PI / 2; sh.position.set(0, 0.006, 0.24); sh.renderOrder = 1; scene.add(sh);

  // stół warsztatowy + tablica z narzędziami
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a6a45, roughness: 0.8 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x4b5357, roughness: 0.5, metalness: 0.6 });
  const red = new THREE.MeshStandardMaterial({ color: 0xa5281b, roughness: 0.45, metalness: 0.2 });
  box(scene, 0.7, 0.06, 3.0, -3.82, 0.9, -1.9, wood);
  for (const z of [-3.3, -0.5]) for (const x of [-4.1, -3.55]) box(scene, 0.06, 0.88, 0.06, x, 0.44, z, steel);
  box(scene, 0.62, 0.04, 2.9, -3.82, 0.3, -1.9, steel);
  box(scene, 0.5, 0.7, 0.55, -3.85, 0.67 - 0.02, -2.9, red); // szafka na kółkach pod blatem
  box(scene, 0.3, 0.22, 0.2, -3.8, 1.04, -1.2, steel); // imadło
  box(scene, 0.34, 0.16, 0.5, -3.85, 1.01, -2.4, red); // skrzynka
  const peg = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.1), new THREE.MeshStandardMaterial({ map: pegboardTexture(), roughness: 0.9 }));
  peg.position.set(ROOM.x0 + 0.02, 1.75, -1.9); peg.rotation.y = Math.PI / 2; scene.add(peg);

  // regał z kartonami i kanistrami
  for (const y of [0.35, 0.95, 1.55, 2.1]) box(scene, 0.6, 0.04, 1.9, 3.86, y, -3.6, steel);
  for (const z of [-4.5, -2.7]) for (const x of [3.6, 4.12]) box(scene, 0.05, 2.15, 0.05, x, 1.07, z, steel);
  const card = new THREE.MeshStandardMaterial({ color: 0x9c7b52, roughness: 0.95 });
  const blue = new THREE.MeshStandardMaterial({ color: 0x1f4d7a, roughness: 0.5 });
  const yel = new THREE.MeshStandardMaterial({ color: 0xc9a21a, roughness: 0.5 });
  box(scene, 0.45, 0.36, 0.5, 3.86, 0.55, -4.1, card);
  box(scene, 0.4, 0.3, 0.6, 3.86, 0.52, -3.2, card);
  box(scene, 0.3, 0.4, 0.22, 3.86, 1.17, -4.2, blue);
  box(scene, 0.3, 0.4, 0.22, 3.86, 1.17, -3.9, yel);
  box(scene, 0.42, 0.3, 0.42, 3.86, 1.12, -3.1, card);
  box(scene, 0.3, 0.34, 0.22, 3.86, 1.74, -3.5, blue);
  box(scene, 0.44, 0.26, 0.6, 3.86, 2.25, -3.8, card);

  // opony w kącie
  const rubber = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.95 });
  for (let i = 0; i < 4; i++) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.115, 10, 22), rubber);
    t.rotation.x = Math.PI / 2; t.position.set(-3.75 + (i % 2) * 0.03, 0.115 + i * 0.235, -4.15); scene.add(t);
  }

  // beczka
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.88, 20), blue);
  drum.position.set(3.75, 0.44, 0.75); scene.add(drum);
  for (const y of [0.25, 0.63]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.295, 0.012, 6, 24), steel); r.rotation.x = Math.PI / 2; r.position.set(3.75, y, 0.75); scene.add(r); }

  // podnośnik "żaba"
  box(scene, 0.28, 0.14, 0.62, 2.9, 0.09, -3.3, red);
  const handle = box(scene, 0.035, 0.035, 0.9, 2.9, 0.42, -3.75, steel); handle.rotation.x = 0.75;
}
