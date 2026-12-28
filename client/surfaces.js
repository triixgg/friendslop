// Everything flat that goes on walls and floors: scanned materials from client/assets/tex, plus signs, plants and marks drawn in code.
import * as THREE from 'three';
import { logoReady } from './brand.js';
import { textureUrl } from './modelfiles.js';
const N = 512;
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, R = (a, b) => a + rnd() * (b - a);
let clouds = null;
/** One tileable cloud pattern, reused everywhere for dirt and wear. */
function noise() {
  if (clouds) return clouds; seed = 77; const out = new Float32Array(N * N);
  for (let cell = 128, amp = .5; cell >= 4; cell /= 2, amp *= .55) { const m = N / cell, g = Float32Array.from({ length: m * m }, rnd), s = t => t * t * (3 - 2 * t);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = Math.floor(x / cell), j = Math.floor(y / cell), u = s(x / cell - i), v = s(y / cell - j), a = g[j * m + i], b = g[j * m + (i + 1) % m], c = g[(j + 1) % m * m + i], d = g[(j + 1) % m * m + (i + 1) % m]; out[y * N + x] += (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * amp; } }
  let lo = 9, hi = -9; for (const v of out) { lo = Math.min(lo, v); hi = Math.max(hi, v); } return clouds = out.map(v => (v - lo) / (hi - lo));
}
let grimy = null;
/** The same clouds as a small picture shaders can read: three different cuts of it in red, green and blue. */
export function grime() {
  if (grimy) return grimy; const n = noise(), M = 256, d = new Uint8Array(M * M * 4), q = (x, y) => n[(y % N) * N + x % N];
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const i = (y * M + x) * 4; d[i] = q(x * 2, y * 2) * 255; d[i + 1] = q(y * 2 + 190, x * 2 + 70) * 255; d[i + 2] = q(x * 4 + 33, y * 4 + 101) * 255; d[i + 3] = 255; }
  grimy = new THREE.DataTexture(d, M, M); grimy.wrapS = grimy.wrapT = THREE.RepeatWrapping; grimy.magFilter = THREE.LinearFilter; grimy.minFilter = THREE.LinearMipmapLinearFilter; grimy.generateMipmaps = true; grimy.anisotropy = 1; grimy.needsUpdate = true; return grimy;
}
const canvas = v => { const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = v; g.fillRect(0, 0, N, N); return g; };
const grey = v => `rgb(${v | 0},${v | 0},${v | 0})`;
/** Draw a shape on both tiles, wrapping round the edges. */
const wrap = (x, y, w, h, fn) => { for (const dx of x + w > N ? [0, -N] : x < 0 ? [0, N] : [0]) for (const dy of y + h > N ? [0, -N] : y < 0 ? [0, N] : [0]) fn(x + dx, y + dy); };

// Scanned materials: [metres per tile, average colour of the picture (linear)]. scripts/prepare-textures.py makes the pictures
// and prints these numbers. <kind>-c holds colour, with roughness in its alpha channel; <kind>-n holds the relief.
const KINDS = {
  brick: [1.3, .4081, .193, .1031], plaster: [2.8, .2443, .2216, .1773], concrete: [4.4, .3639, .3319, .2964], cement: [3.4, .2444, .2216, .1773], paving: [4.2, .3973, .3059, .1745], cobble: [4.4, .2532, .2149, .1668], wood: [1.7, .1352, .1117, .0849],
  fabric: [1.6, .5387, .5387, .5387], soil: [2, .3432, .2216, .1359], container: [2.4, .747, .7465, .7464], plate: [2, .7899, .7899, .7899], roof: [2.6, .3087, .1116, .0591], crate: [1, .3288, .2723, .2102],
};
export const TILE = { leaf: 1.4, metal: 2, ...Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [k, v[0]])) };
const TONE = new THREE.Color();
/** The tint that makes a picture average out to an authored colour, a little calmer than the raw value. */
export function tint(kind, hex) {
  TONE.set(hex); const k = KINDS[kind === 'metal' ? 'plate' : kind], l = TONE.r * .3 + TONE.g * .59 + TONE.b * .11, calm = { container: .16, fabric: .1, leaf: 0, roof: .12, brick: .46 }[kind] ?? .3, v = [TONE.r, TONE.g, TONE.b].map(c => c + (l - c) * calm);
  return k ? v.map((c, i) => Math.min(3.2, c / k[i + 1])) : v;
}

const files = new Map(), cache = new Map(), loader = new THREE.TextureLoader();
const load = name => { if (!files.has(name)) files.set(name, (async () => { try { return await loader.loadAsync(await textureUrl(name)); } catch { console.warn(`Could not load ${name}`); return null; } })()); return files.get(name); };
/** Fetches every picture once. Matches wait for it, so walls never pop in half-way. */
export const surfacesReady = () => Promise.all([logoReady(), ...Object.keys(KINDS).flatMap(k => ['c', 'n'].map(async p => { const t = await load(`${k}-${p}.webp`); if (!t || cache.has(k + p)) return; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (p === 'c') t.colorSpace = THREE.SRGBColorSpace; cache.set(k + p, t); })),
  ...['clouds', 'mural'].map(async n => { const t = await load(n + '.webp'); if (!t) return; t.wrapS = THREE.RepeatWrapping; t.colorSpace = n === 'mural' ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; if (n === 'clouds') { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } cache.set(n, t); })]);
export const picture = name => cache.get(name) ?? null;

/** { map, normalMap } for a material. relief = false skips the second one. */
export function surface(kind, relief) {
  if (kind === 'leaf') return leaves(relief); const k = kind === 'metal' ? 'plate' : kind, out = { map: cache.get(k + 'c') ?? null }; if (relief) out.normalMap = cache.get(k + 'n') ?? null; return out;
}
/** Hedges have no scan, so they are drawn here. */
function leaves(relief) {
  const key = 'leaf' + relief; if (cache.has(key)) return cache.get(key); const strength = 3, dirt = .2, draw = (c, h) => { c.fillStyle = '#4d5a40'; c.fillRect(0, 0, N, N); h.fillStyle = grey(20); h.fillRect(0, 0, N, N); for (let i = 0; i < 1500; i++) { const k = i / 1500, v = 105 + k * 135 + R(-18, 18), a = R(0, 6.3), l = R(9, 19); wrap(R(0, N), R(0, N), 20, 20, (x, y) => { c.fillStyle = `rgb(${v * R(.78, 1) | 0},${v | 0},${v * .7 | 0})`; h.fillStyle = grey(40 + k * 205); for (const g of [c, h]) { g.beginPath(); g.ellipse(x, y, l, l * .45, a, 0, 7); g.fill(); } }); } }, c = canvas('#fff'), h = canvas('#888'), n = noise(); seed = 4211; draw(c, h);
  const ci = c.getImageData(0, 0, N, N), hi = h.getImageData(0, 0, N, N), C = ci.data, H = hi.data, z = new Float32Array(N * N);
  for (let i = 0; i < z.length; i++) z[i] = H[i * 4] / 255 + (n[(i * 5 + (i >> 9) * 77) % z.length] - .5) * .1;
  for (let i = 0; i < z.length; i++) { const big = n[i], fine = n[(i * 4 + 9973) % z.length], k = 1 - dirt * Math.max(0, big - .42) * 1.1 - (1 - Math.min(1, z[i] * 1.5)) * .16 + (fine - .5) * .11, w = dirt * Math.max(0, big - .5) * .12; C[i * 4] *= k; C[i * 4 + 1] *= k * (1 - w * .3); C[i * 4 + 2] *= k * (1 - w); }
  c.putImageData(ci, 0, 0); const wrapUp = (g, srgb) => { const t = new THREE.CanvasTexture(g.canvas); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const out = { map: wrapUp(c, true) };
  if (relief) { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, dx = (z[y * N + (x + 1) % N] - z[y * N + (x + N - 1) % N]) * strength, dy = (z[(y + 1) % N * N + x] - z[(y + N - 1) % N * N + x]) * strength, l = 1 / Math.hypot(dx, dy, 1); H[i * 4] = (-dx * l * .5 + .5) * 255; H[i * 4 + 1] = (dy * l * .5 + .5) * 255; H[i * 4 + 2] = (l * .5 + .5) * 255; H[i * 4 + 3] = 255; } h.putImageData(hi, 0, 0); out.normalMap = wrapUp(h, false); }
  cache.set(key, out); return out;
}

/** Cut-out plants on one sheet: [grass, fern, flowers, ivy] left to right. */
let plants = null;
export function plantSheet() {
  if (plants) return plants; const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const g = c.getContext('2d'); seed = 4242;
  const leaf = (x, y, a, l, w, col) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(w, -l * .5, 0, -l); g.quadraticCurveTo(-w, -l * .5, 0, 0); g.fill(); g.restore(); }, green = () => `hsl(${R(74, 118) | 0} ${R(28, 48) | 0}% ${R(24, 50) | 0}%)`;
  for (let i = 0; i < 46; i++) leaf(R(70, 186), 254, R(-.75, .75), R(80, 230), R(4, 9), green());
  for (let i = 0; i < 9; i++) { const a = -1.15 + i * .29; for (let k = 1; k < 13; k++) { const x = 384 + Math.sin(a) * k * 15, y = 254 - Math.cos(a) * k * 16 + k * k * .5; leaf(x, y, a + 1.1, 34 - k * 1.8, 8, green()); leaf(x, y, a - 1.1, 34 - k * 1.8, 8, green()); } }
  for (let i = 0; i < 40; i++) leaf(R(560, 720), 254, R(-.6, .6), R(70, 170), R(7, 13), green()); for (let i = 0; i < 24; i++) { const x = R(555, 725), y = R(50, 160), col = ['#f3c24f', '#ef7a5a', '#f7efe0', '#c978b8'][i % 4]; for (let k = 0; k < 6; k++) leaf(x, y, k * 1.05, 17, 9, col); g.fillStyle = '#6b4a20'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
  for (let i = 0; i < 300; i++) { const y = R(0, 250); leaf(R(790 + y * .12, 1002 - y * .12), y + 16, R(2.2, 4.1), R(17, 32), R(9, 15), green()); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return plants = t;
}
/** Ground marks on one sheet of 4 x 2: crack, oil, leaves, manhole, puddle, drain, arrow, scuffs. */
let marks = null;
export function markSheet() {
  if (marks) return marks; const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'); seed = 911; const at = (i, fn) => { g.save(); g.translate(i % 4 * 256 + 128, (i >> 2) * 256 + 128); g.beginPath(); g.rect(-126, -126, 252, 252); g.clip(); fn(); g.restore(); };
  at(0, () => { for (let i = 0; i < 6; i++) { let x = 0, y = 0, a = i * 1.05; for (let k = 0; k < 12; k++) { g.strokeStyle = `rgba(28,24,20,${.7 - k * .05})`; g.lineWidth = 3.4 - k * .25; g.beginPath(); g.moveTo(x, y); a += R(-.5, .5); x += Math.cos(a) * 11; y += Math.sin(a) * 11; g.lineTo(x, y); g.stroke(); } } });
  at(1, () => { for (let i = 0; i < 22; i++) { const q = R(14, 60), x = R(-55, 55), y = R(-55, 55), f = g.createRadialGradient(x, y, 0, x, y, q); f.addColorStop(0, 'rgba(22,20,20,.3)'); f.addColorStop(1, 'rgba(22,20,20,0)'); g.fillStyle = f; g.fillRect(-128, -128, 256, 256); } });
  at(2, () => { for (let i = 0; i < 40; i++) { g.save(); g.translate(R(-105, 105), R(-105, 105)); g.rotate(R(0, 6)); g.fillStyle = `hsl(${R(24, 62) | 0} 52% ${R(30, 52) | 0}%)`; g.beginPath(); g.ellipse(0, 0, R(6, 11), R(3, 5), 0, 0, 7); g.fill(); g.restore(); } });
  at(3, () => { g.fillStyle = '#43474a'; g.beginPath(); g.arc(0, 0, 106, 0, 7); g.fill(); g.strokeStyle = '#1e2224'; g.lineWidth = 8; g.stroke(); g.lineWidth = 5; for (let r = 24; r < 100; r += 20) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); } for (let i = 0; i < 16; i++) { g.save(); g.rotate(i / 16 * 6.283); g.beginPath(); g.moveTo(24, 0); g.lineTo(98, 0); g.stroke(); g.restore(); } });
  at(4, () => { g.fillStyle = 'rgba(52,72,84,.6)'; g.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * 6.283, q = 74 + Math.sin(a * 3 + 1) * 14 + Math.sin(a * 5) * 9; g.lineTo(Math.cos(a) * q * 1.3, Math.sin(a) * q); } g.fill(); g.strokeStyle = 'rgba(214,234,240,.35)'; g.lineWidth = 3; g.stroke(); g.fillStyle = 'rgba(226,240,246,.28)'; g.beginPath(); g.ellipse(-20, -24, 46, 12, -.3, 0, 7); g.fill(); });
  at(5, () => { g.fillStyle = '#2c3032'; g.fillRect(-110, -44, 220, 88); g.fillStyle = '#6b7072'; for (let i = 0; i < 14; i++) g.fillRect(-104 + i * 15.4, -38, 8, 76); g.fillRect(-110, -4, 220, 8); });
  at(6, () => { g.fillStyle = 'rgba(244,236,214,.75)'; g.beginPath(); g.moveTo(0, -108); g.lineTo(52, -34); g.lineTo(18, -34); g.lineTo(18, 108); g.lineTo(-18, 108); g.lineTo(-18, -34); g.lineTo(-52, -34); g.fill(); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(0,0,0,${R(.3, 1)})`; g.beginPath(); g.arc(R(-60, 60), R(-110, 110), R(1, 6), 0, 7); g.fill(); } });
  at(7, () => { for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(30,28,26,${R(.04, .15)})`; g.lineWidth = R(2, 7); g.beginPath(); const x = R(-90, 90), y = R(-90, 90); g.arc(x, y, R(30, 110), R(0, 6), R(0, 1) + 1); g.stroke(); } });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return marks = t;
}
/** Painted shop signs and posters, sixteen rows on one sheet. */
const SIGNS = [['SALT MARKET', '#1d5a68', '#f7ecd2'], ['TRAM 7 · HARBOUR', '#7d3b34', '#f7ecd2'], ['BAKERY', '#e9c46a', '#3a2a18'], ['FISH & ICE', '#2f7f8c', '#ffffff'], ['PUMP HOUSE No. 2', '#3b4650', '#f6bd4b'], ['LOCK GATE', '#c4783a', '#1b1b1b'], ['GLASSHOUSE', '#3d6b45', '#f1efe0'], ['KILN ROOM', '#5b2f22', '#ffbf7a'], ['TEAS', '#f1e7d0', '#7d3b34'], ['ROPE · TAR · PAINT', '#25404a', '#e8d9b0'], ['NO MOORING', '#f7ecd2', '#a83a2c'], ['HOTEL MIRADOR', '#a8483c', '#fff3dc'], ['MIND THE STEP', '#f6bd4b', '#22201c'], ['CLAY · SLIP · GLAZE', '#3f7f9c', '#fff3dc'], ['ROOF GARDEN', '#6b8f5a', '#fbf6e4'], ['CLOCK REPAIRS', '#2b2b33', '#e9c46a']];
let signs = null;
export function signSheet() {
  if (signs) return signs; const c = document.createElement('canvas'); c.width = 1024; c.height = 2048; const g = c.getContext('2d'); seed = 5; g.textAlign = 'center'; g.textBaseline = 'middle';
  SIGNS.forEach(([t, bg, ink], i) => { const y = i * 128; g.fillStyle = bg; g.fillRect(0, y, 1024, 128); g.strokeStyle = ink; g.lineWidth = 5; g.strokeRect(12, y + 11, 1000, 106); g.fillStyle = ink; let q = 82; do g.font = `800 ${q -= 2}px Georgia, serif`; while (g.measureText(t).width > 930); g.fillText(t, 512, y + 68); for (let k = 0; k < 130; k++) { g.fillStyle = `rgba(30,24,18,${R(.03, .16)})`; g.fillRect(R(0, 1024), y + R(0, 128), R(1, 26), R(1, 4)); } });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return signs = t;
}
/** Eight worn picture posters: shapes only, no words. */
let posters = null;
export function posterSheet() {
  if (posters) return posters; const c = document.createElement('canvas'); c.width = 1024; c.height = 716; const g = c.getContext('2d'); seed = 77; const P = [['#1d5a68', '#f6bd4b', '#f7ecd2'], ['#c4553c', '#f7ecd2', '#25404a'], ['#efe3c8', '#3f8f99', '#c4743c'], ['#2b3340', '#e98a5c', '#f4dfbd'], ['#e7b04a', '#25404a', '#f7ecd2'], ['#3d6b45', '#f1e7d0', '#e7b04a'], ['#7a4a63', '#f4c9a0', '#2b3340'], ['#f1efe0', '#c4553c', '#3a5068']];
  P.forEach(([a, b, d], i) => { g.save(); g.translate(i % 4 * 256, (i >> 2) * 358); g.beginPath(); g.rect(0, 0, 256, 358); g.clip(); g.fillStyle = '#efe8d8'; g.fillRect(0, 0, 256, 358); g.fillStyle = a; g.fillRect(12, 12, 232, 334); g.beginPath(); g.rect(12, 12, 232, 334); g.clip(); const disc = (x, y, q, f) => { g.fillStyle = f; g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); }, poly = (f, ...p) => { g.fillStyle = f; g.beginPath(); p.forEach(q => g.lineTo(...q)); g.fill(); };
    if (i % 4 === 0) { disc(128, 130, 74, b); for (let k = 0; k < 5; k++) { g.fillStyle = d; g.fillRect(12, 214 + k * 26, 232, 11 - k); } } if (i % 4 === 1) { poly(b, [60, 270], [196, 270], [172, 310], [84, 310]); poly(d, [122, 60], [122, 256], [40, 256]); poly(b, [134, 90], [134, 256], [206, 256]); } if (i % 4 === 2) { poly(b, [12, 346], [12, 200], [90, 110], [160, 220], [200, 170], [244, 240], [244, 346]); disc(180, 86, 34, d); } if (i % 4 === 3) { for (let k = 5; k > 0; k--) disc(128, 178, k * 26, k % 2 ? b : d); }
    g.fillStyle = d; g.fillRect(30, 322, 196, 7); for (let k = 0; k < 90; k++) { g.fillStyle = `rgba(240,232,214,${R(.05, .3)})`; g.fillRect(R(0, 256), R(0, 358), R(1, 16), R(1, 3)); } g.restore(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return posters = t;
}
/** A house front for the skyline: rows of windows, some lit. */
let facade = null;
export function facadeSheet() {
  if (facade) return facade; const g = canvas('#e6e0d6'); seed = 31; for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++) { const x = i * 128 + 36, y = r * 128 + 26; g.fillStyle = '#c9c0b2'; g.fillRect(x - 7, y - 7, 70, 90); g.fillStyle = rnd() < .16 ? '#ffd890' : '#4b5a66'; g.fillRect(x, y, 56, 74); g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(x, y, 56, 22); g.fillStyle = '#ddd5c8'; g.fillRect(x + 26, y, 4, 74); g.fillRect(x, y + 34, 56, 4); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x - 9, y + 80, 74, 6); }
  const t = new THREE.CanvasTexture(g.canvas); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return facade = t;
}
/** The same windows after dark: only the lit ones, on black. */
let lamps = null;
export function facadeGlow() {
  if (lamps) return lamps; const g = canvas('#000'); seed = 57; for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++) if (rnd() < .45) { const x = i * 128 + 36, y = r * 128 + 26; g.fillStyle = ['#ffbe6a', '#ffd59a', '#e89a4c'][Math.floor(rnd() * 3)]; g.fillRect(x, y, 26, 34); g.fillRect(x + 30, y, 26, 34); g.fillRect(x, y + 38, 26, 36); g.fillRect(x + 30, y + 38, 26, 36); }
  const t = new THREE.CanvasTexture(g.canvas); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return lamps = t;
}
