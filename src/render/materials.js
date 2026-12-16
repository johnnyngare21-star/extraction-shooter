import * as THREE from 'three';
import { createRng } from '../core/rng.js';

// Procedural textures painted on canvases, plus a shared material palette.
// Everything is built here: no image files.

const cache = new Map();

function canvasTex(size, paint, repeat = 1) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  paint(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function speckle(g, size, rng, count, colours, rMin, rMax, alpha) {
  for (let i = 0; i < count; i++) {
    g.globalAlpha = alpha * rng.range(0.3, 1);
    g.fillStyle = rng.pick(colours);
    const r = rng.range(rMin, rMax);
    g.beginPath();
    g.arc(rng.next() * size, rng.next() * size, r, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}

function streaks(g, size, rng, count, colour, alpha) {
  // Vertical grime/rust runs
  for (let i = 0; i < count; i++) {
    const x = rng.next() * size;
    const y = rng.next() * size * 0.6;
    const len = rng.range(size * 0.15, size * 0.6);
    const w = rng.range(1, 5);
    const grad = g.createLinearGradient(0, y, 0, y + len);
    grad.addColorStop(0, colour);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = alpha * rng.range(0.4, 1);
    g.fillStyle = grad;
    g.fillRect(x, y, w, len);
  }
  g.globalAlpha = 1;
}

function tex(name, size, paint, repeat) {
  if (!cache.has(name)) cache.set(name, canvasTex(size, paint, repeat));
  return cache.get(name);
}

const T = {
  concrete: () =>
    tex('concrete', 256, (g, s) => {
      const rng = createRng(11);
      g.fillStyle = '#5a554d';
      g.fillRect(0, 0, s, s);
      speckle(g, s, rng, 900, ['#4a453f', '#67615a', '#3e3a34', '#57524a'], 1, 5, 0.5);
      speckle(g, s, rng, 40, ['#2e2a25', '#3a3128'], 8, 26, 0.25);
      streaks(g, s, rng, 30, 'rgba(30,24,18,0.9)', 0.35);
      // panel seams
      g.strokeStyle = 'rgba(20,18,15,0.6)';
      g.lineWidth = 2;
      g.strokeRect(0, 0, s, s);
      g.beginPath();
      g.moveTo(0, s / 2);
      g.lineTo(s, s / 2);
      g.stroke();
    }),
  asphalt: () =>
    tex('asphalt', 256, (g, s) => {
      const rng = createRng(23);
      g.fillStyle = '#45413b';
      g.fillRect(0, 0, s, s);
      speckle(g, s, rng, 1600, ['#504b44', '#36322d', '#5a544c', '#2e2a26'], 0.5, 2.5, 0.7);
      speckle(g, s, rng, 30, ['#171513', '#3a2e22'], 10, 40, 0.25);
      // cracks
      g.strokeStyle = 'rgba(20,18,15,0.45)';
      for (let i = 0; i < 3; i++) {
        g.lineWidth = rng.range(0.6, 1.6);
        g.beginPath();
        let x = rng.next() * s, y = rng.next() * s;
        g.moveTo(x, y);
        for (let k = 0; k < 6; k++) {
          x += rng.range(-22, 22);
          y += rng.range(-22, 22);
          g.lineTo(x, y);
        }
        g.stroke();
      }
    }),
  rust: () =>
    tex('rust', 256, (g, s) => {
      const rng = createRng(37);
      g.fillStyle = '#5e3420';
      g.fillRect(0, 0, s, s);
      speckle(g, s, rng, 1200, ['#7a4126', '#4a2816', '#8a5230', '#3a1f12', '#6b3a22'], 1, 6, 0.55);
      speckle(g, s, rng, 60, ['#2a1a10', '#9a6036'], 6, 22, 0.3);
      streaks(g, s, rng, 40, 'rgba(40,20,10,0.9)', 0.4);
    }),
  metal: () =>
    tex('metal', 256, (g, s) => {
      const rng = createRng(41);
      g.fillStyle = '#3f3d3a';
      g.fillRect(0, 0, s, s);
      speckle(g, s, rng, 700, ['#4a4844', '#34322f', '#55524c'], 1, 3, 0.5);
      speckle(g, s, rng, 70, ['#5e3420', '#6b3a22', '#4a2816'], 3, 14, 0.45); // rust patches
      streaks(g, s, rng, 35, 'rgba(70,35,15,0.9)', 0.35);
      g.strokeStyle = 'rgba(15,14,12,0.7)';
      g.lineWidth = 2;
      g.strokeRect(1, 1, s - 2, s - 2);
      // rivets
      g.fillStyle = '#2a2826';
      for (let i = 8; i < s; i += 32) {
        g.beginPath(); g.arc(i, 6, 2, 0, 7); g.fill();
        g.beginPath(); g.arc(i, s - 6, 2, 0, 7); g.fill();
      }
    }),
  brick: () =>
    tex('brick', 256, (g, s) => {
      const rng = createRng(53);
      g.fillStyle = '#2e2620';
      g.fillRect(0, 0, s, s);
      const bh = 16, bw = 40;
      for (let y = 0; y < s; y += bh) {
        const off = (y / bh) % 2 ? bw / 2 : 0;
        for (let x = -bw; x < s + bw; x += bw) {
          const v = rng.int(0, 3);
          g.fillStyle = ['#5a3626', '#4e2e22', '#64402c', '#442a20'][v];
          g.fillRect(x + off + 1, y + 1, bw - 2, bh - 2);
        }
      }
      speckle(g, s, rng, 500, ['#2a201a', '#6a4a36'], 1, 3, 0.35);
      streaks(g, s, rng, 30, 'rgba(15,12,10,0.95)', 0.45);
    }),
  grime: () =>
    tex('grime', 128, (g, s) => {
      const rng = createRng(67);
      g.fillStyle = '#3a342c';
      g.fillRect(0, 0, s, s);
      speckle(g, s, rng, 500, ['#2a251f', '#463f35', '#31291f'], 1, 4, 0.6);
    }),
  cloth: () =>
    tex('cloth', 64, (g, s) => {
      const rng = createRng(71);
      g.fillStyle = '#3d3a2a';
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < s; i += 2) {
        g.fillStyle = i % 4 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.03)';
        g.fillRect(0, i, s, 1);
      }
      speckle(g, s, rng, 60, ['#2a271c', '#4a4632'], 1, 3, 0.5);
    }),
  hazard: () =>
    tex('hazard', 128, (g, s) => {
      const rng = createRng(83);
      g.fillStyle = '#7a5a1e';
      g.fillRect(0, 0, s, s);
      g.fillStyle = '#1c1a17';
      for (let i = -s; i < s * 2; i += 32) {
        g.beginPath();
        g.moveTo(i, 0); g.lineTo(i + 16, 0); g.lineTo(i + 16 - s, s); g.lineTo(i - s, s);
        g.fill();
      }
      speckle(g, s, rng, 400, ['#3a2a14', '#5e3420', '#2a2420'], 1, 4, 0.55);
      streaks(g, s, rng, 20, 'rgba(30,20,10,0.9)', 0.5);
    }),
};

function std(opts) {
  return new THREE.MeshStandardMaterial(opts);
}

let palette = null;

export function getMaterials() {
  if (palette) return palette;
  const rep = (t, r) => {
    const c = t.clone();
    c.needsUpdate = true;
    c.repeat.set(r, r);
    return c;
  };
  palette = {
    concrete: std({ map: T.concrete(), color: 0xb8ae9e, roughness: 0.95 }),
    concreteDark: std({ map: T.concrete(), color: 0x948c80, roughness: 0.95 }),
    asphalt: std({ map: rep(T.asphalt(), 18), color: 0xffffff, roughness: 0.92 }),
    pavement: std({ map: rep(T.concrete(), 10), color: 0xb8b0a2, roughness: 0.95 }),
    brick: std({ map: T.brick(), color: 0xb0a090, roughness: 0.95 }),
    rust: std({ map: T.rust(), roughness: 0.85, metalness: 0.35 }),
    metal: std({ map: T.metal(), roughness: 0.7, metalness: 0.55 }),
    metalDark: std({ map: T.metal(), color: 0x6a6660, roughness: 0.6, metalness: 0.6 }),
    grime: std({ map: T.grime(), roughness: 1 }),
    hazard: std({ map: T.hazard(), roughness: 0.8, metalness: 0.3 }),
    cloth: std({ map: T.cloth(), roughness: 1 }),
    clothDark: std({ map: T.cloth(), color: 0x6a6458, roughness: 1 }),
    skin: std({ color: 0x6a4c3a, roughness: 0.8 }),
    rubber: std({ color: 0x151412, roughness: 0.9 }),
    glass: std({ color: 0x1a1d1f, roughness: 0.15, metalness: 0.6 }),
    wood: std({ color: 0x4a3626, roughness: 0.95 }),
    tarp: std({ map: T.cloth(), color: 0x7a6a48, roughness: 1, side: THREE.DoubleSide }),
    robotPlate: std({ map: T.metal(), color: 0xb08a4a, roughness: 0.6, metalness: 0.5 }),
    robotDark: std({ map: T.metal(), color: 0x55524c, roughness: 0.55, metalness: 0.7 }),
    robotRust: std({ map: T.rust(), color: 0xc08060, roughness: 0.75, metalness: 0.45 }),
    eyeRed: std({ color: 0x2a0806, emissive: 0xb8240e, emissiveIntensity: 2.2 }),
    coreGlow: std({ color: 0x3a1a06, emissive: 0xff7a1a, emissiveIntensity: 2.6 }),
    sodium: std({ color: 0x3a2a10, emissive: 0xffae42, emissiveIntensity: 3.2 }),
    sodiumOff: std({ color: 0x2a2418, emissive: 0x000000 }),
    beacon: std({ color: 0x3a2a10, emissive: 0xffb050, emissiveIntensity: 2.5, transparent: true, opacity: 0.85 }),
    fire: std({ color: 0x3a1a06, emissive: 0xff8a2a, emissiveIntensity: 3 }),
    windowLit: std({ color: 0x1a1208, emissive: 0xc07a30, emissiveIntensity: 0.9 }),
    windowDark: std({ color: 0x0e0f10, roughness: 0.2, metalness: 0.5 }),
    corrugated: std({ map: T.metal(), color: 0x9a8a78, roughness: 0.75, metalness: 0.45 }),
    lootGlow: std({ color: 0x3a2a10, emissive: 0xd89a3a, emissiveIntensity: 1.6 }),
  };
  return palette;
}
