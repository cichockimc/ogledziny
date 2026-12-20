import * as THREE from 'three';

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function tex(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function cv(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function blob(g, r, cx, cy, rad, n, jitter, color) {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = rad * (1 - jitter + r() * jitter * 2);
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.closePath();
  g.fill();
}

const cache = {};
export function makeDecalTexture(kind) {
  if (cache[kind]) return cache[kind];
  const S = 256;
  const [c, g] = cv(S, S);
  const r = rng(kind.length * 7919 + kind.charCodeAt(0));
  if (kind === 'oil' || kind === 'water' || kind === 'coolant') {
    const col = kind === 'oil' ? [12, 9, 6] : kind === 'water' ? [150, 185, 200] : [60, 190, 70];
    const a = kind === 'oil' ? 0.93 : kind === 'water' ? 0.5 : 0.85;
    g.filter = 'blur(5px)';
    blob(g, r, 128, 128, 78, 22, 0.22, `rgba(${col},${a})`);
    for (let i = 0; i < 7; i++) blob(g, r, 128 + (r() - 0.5) * 170, 128 + (r() - 0.5) * 170, 6 + r() * 16, 10, 0.25, `rgba(${col},${a})`);
    g.filter = 'none';
    if (kind === 'oil') {
      const gr = g.createRadialGradient(110, 105, 4, 128, 128, 80);
      gr.addColorStop(0, 'rgba(120,90,140,0.25)'); gr.addColorStop(0.5, 'rgba(60,110,120,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalCompositeOperation = 'source-atop'; g.fillStyle = gr; g.fillRect(0, 0, S, S);
      g.globalCompositeOperation = 'source-over';
    }
  } else if (kind === 'rust') {
    g.filter = 'blur(3px)';
    blob(g, r, 128, 128, 70, 26, 0.3, 'rgba(66,34,18,0.96)');
    g.filter = 'blur(1px)';
    for (let i = 0; i < 60; i++) blob(g, r, 128 + (r() - 0.5) * 130, 128 + (r() - 0.5) * 130, 3 + r() * 10, 8, 0.35, `rgba(${105 + r() * 45 | 0},${52 + r() * 28 | 0},${22 + r() * 18 | 0},0.9)`);
    for (let i = 0; i < 40; i++) blob(g, r, 128 + (r() - 0.5) * 110, 128 + (r() - 0.5) * 110, 1.5 + r() * 4, 6, 0.3, 'rgba(40,18,8,0.9)');
    g.filter = 'none';
  } else if (kind === 'rustdisc') {
    g.fillStyle = '#6b3a1c'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${110 + r() * 90 | 0},${50 + r() * 45 | 0},${15 + r() * 25 | 0},0.7)`; g.fillRect(r() * S, r() * S, 2 + r() * 7, 2 + r() * 7); }
    for (let i = 0; i < 200; i++) { g.fillStyle = 'rgba(35,18,10,0.7)'; g.fillRect(r() * S, r() * S, 1 + r() * 3, 1 + r() * 3); }
  } else if (kind === 'scratch') {
    g.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      let x = 14, y = 120 + k * 9 + (r() - 0.5) * 8;
      g.beginPath(); g.moveTo(x, y);
      while (x < 240) { x += 10 + r() * 14; y += (r() - 0.5) * 5 - 0.6; g.lineTo(x, y); }
      g.strokeStyle = 'rgba(225,225,220,0.95)'; g.lineWidth = k === 0 ? 3.2 : 1.6; g.stroke();
      g.strokeStyle = 'rgba(60,60,60,0.6)'; g.lineWidth = 0.8; g.stroke();
    }
  } else if (kind === 'crack') {
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(235,245,245,0.95)';
    const arms = 9;
    for (let i = 0; i < arms; i++) {
      let a = (i / arms) * Math.PI * 2 + r() * 0.5, x = 128, y = 128, len = 40 + r() * 75;
      g.beginPath(); g.moveTo(x, y);
      for (let d = 0; d < len; d += 9) { a += (r() - 0.5) * 0.5; x += Math.cos(a) * 9; y += Math.sin(a) * 9; g.lineTo(x, y); }
      g.lineWidth = 1 + r() * 1.3; g.stroke();
    }
    for (const rad of [16, 30, 47]) {
      g.beginPath();
      for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI * 2; const rr = rad * (0.8 + r() * 0.4); const x = 128 + Math.cos(a) * rr, y = 128 + Math.sin(a) * rr; if (i === 0 || r() < 0.22) g.moveTo(x, y); else g.lineTo(x, y); }
      g.lineWidth = 0.9; g.stroke();
    }
    g.fillStyle = 'rgba(245,250,250,0.9)'; g.beginPath(); g.arc(128, 128, 6, 0, 7); g.fill();
  } else if (kind === 'dash') {
    // prosty, własny symbol silnika
    g.translate(128, 132); g.scale(1.15, 1.15);
    g.fillStyle = '#ff9a1a'; g.strokeStyle = '#ff9a1a'; g.lineWidth = 12; g.lineJoin = 'round';
    g.strokeRect(-52, -30, 96, 64);
    g.fillRect(-24, -56, 46, 14); g.fillRect(-8, -46, 14, 18);
    g.fillRect(-84, -12, 26, 12); g.fillRect(-84, -26, 12, 44);
    g.fillRect(50, -8, 28, 28);
    g.fillStyle = '#1a0d00'; g.font = '900 46px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ff9a1a'; g.fillText('!', -4, 4);
  }
  return (cache[kind] = tex(c));
}

export function makePlateTexture() {
  const [c, g] = cv(512, 128);
  g.fillStyle = '#e9e9e4'; g.fillRect(0, 0, 512, 128);
  g.strokeStyle = '#111'; g.lineWidth = 6; g.strokeRect(5, 5, 502, 118);
  g.fillStyle = '#111'; g.font = '700 86px "Arial Narrow", Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('GARAŻ 004', 256, 70);
  const t = tex(c);
  t.flipY = false;
  return t;
}

export function concreteTexture() {
  const S = 1024;
  const [c, g] = cv(S, S);
  const r = rng(11);
  g.fillStyle = '#585956'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 9000; i++) {
    const v = 70 + r() * 50 | 0;
    g.fillStyle = `rgba(${v},${v},${v - 4},${0.08 + r() * 0.16})`;
    const s = 1 + r() * 5;
    g.fillRect(r() * S, r() * S, s, s);
  }
  g.filter = 'blur(18px)';
  for (let i = 0; i < 40; i++) blob(g, r, r() * S, r() * S, 30 + r() * 110, 12, 0.3, `rgba(${r() < 0.5 ? '40,40,38' : '150,150,145'},${0.05 + r() * 0.09})`);
  g.filter = 'none';
  g.strokeStyle = 'rgba(30,30,28,0.55)'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, S / 2); g.lineTo(S, S / 2); g.moveTo(S / 2, 0); g.lineTo(S / 2, S); g.stroke();
  g.strokeStyle = 'rgba(25,25,24,0.5)'; g.lineWidth = 1.2;
  for (let k = 0; k < 5; k++) { let x = r() * S, y = r() * S, a = r() * 6; g.beginPath(); g.moveTo(x, y); for (let i = 0; i < 26; i++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * 16; y += Math.sin(a) * 16; g.lineTo(x, y); } g.stroke(); }
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function wallTexture() {
  const [c, g] = cv(512, 512);
  const r = rng(5);
  g.fillStyle = '#8f8c80'; g.fillRect(0, 0, 512, 512);
  g.fillStyle = '#2f4843'; g.fillRect(0, 512 - 200, 512, 200);
  g.fillStyle = '#2b2b29'; g.fillRect(0, 512 - 204, 512, 5);
  for (let i = 0; i < 2600; i++) { const v = r() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${0.02 + r() * 0.05})`; g.fillRect(r() * 512, r() * 512, 1 + r() * 4, 1 + r() * 9); }
  g.filter = 'blur(10px)';
  for (let i = 0; i < 14; i++) blob(g, r, r() * 512, 300 + r() * 220, 20 + r() * 50, 10, 0.3, 'rgba(20,20,18,0.10)');
  g.filter = 'none';
  const t = tex(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

export function doorTexture() {
  const [c, g] = cv(512, 512);
  g.fillStyle = '#8d9396'; g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 64) {
    const gr = g.createLinearGradient(0, y, 0, y + 64);
    gr.addColorStop(0, 'rgba(255,255,255,0.16)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.35)');
    g.fillStyle = gr; g.fillRect(0, y, 512, 64);
  }
  return tex(c);
}

export function shadowTexture() {
  const [c, g] = cv(256, 512);
  g.filter = 'blur(30px)';
  g.fillStyle = 'rgba(0,0,0,0.75)';
  g.beginPath(); g.roundRect(40, 50, 176, 412, 50); g.fill();
  g.filter = 'blur(12px)';
  g.fillStyle = 'rgba(0,0,0,0.95)';
  g.beginPath(); g.roundRect(66, 84, 124, 344, 30); g.fill();
  // koła: x = +-0.98, z = 1.49 / -1.31 przy płaszczyźnie 3.5 x 6.3 ze środkiem w z = 0.24
  g.filter = 'blur(5px)';
  for (const [x, z] of [[-0.98, 1.49], [0.98, 1.49], [-0.98, -1.31], [0.98, -1.31]]) {
    const u = (x / 3.5 + 0.5) * 256, v = (0.5 - (z - 0.24) / 6.3) * 512;
    g.beginPath(); g.ellipse(u, v, 13, 30, 0, 0, 7); g.fill();
  }
  return tex(c);
}

export function pegboardTexture() {
  const [c, g] = cv(512, 256);
  g.fillStyle = '#7a5a3a'; g.fillRect(0, 0, 512, 256);
  g.fillStyle = 'rgba(30,20,10,0.75)';
  for (let y = 12; y < 256; y += 20) for (let x = 12; x < 512; x += 20) { g.beginPath(); g.arc(x, y, 2.4, 0, 7); g.fill(); }
  // sylwetki narzędzi
  g.fillStyle = '#23272a';
  g.fillRect(40, 40, 14, 150); g.fillRect(28, 30, 38, 26);
  g.fillRect(100, 50, 10, 140); g.beginPath(); g.arc(105, 46, 17, 0, 7); g.fill();
  g.fillRect(150, 60, 10, 120); g.beginPath(); g.arc(155, 56, 14, 0, 7); g.fill();
  g.fillRect(196, 70, 8, 100); g.beginPath(); g.arc(200, 66, 11, 0, 7); g.fill();
  g.fillStyle = '#b5321e'; g.fillRect(260, 40, 20, 70); g.fillStyle = '#9aa0a3'; g.fillRect(266, 110, 8, 90);
  g.fillStyle = '#b5321e'; g.fillRect(310, 40, 16, 60); g.fillStyle = '#9aa0a3'; g.fillRect(315, 100, 6, 70);
  g.fillStyle = '#23272a'; g.fillRect(380, 50, 90, 12); g.fillRect(380, 50, 12, 120); g.fillRect(380, 158, 60, 12);
  return tex(c);
}
