// The map in the top left corner: a picture of the real level from straight above, taken once when the match loads, with players drawn over it.
import * as THREE from 'three';
import { topAt } from '../shared/physics.js';
import { $ } from './hud.js';
import { settings } from './settings.js';

const CUT = 2.35, SIZE = 240, NEAR = 11;                        // roofs and upper floors are cut off this far above the ground · size on screen · metres shown at zoom 10

/** Photographs the level with everything above head height taken off, then inks the walls that were cut through. */
function photograph(renderer, map, scene) {
  const [X, Z] = map.bounds, K = Math.min(16, 2048 / (2 * Math.max(X, Z))), W = Math.round(X * 2 * K), H = Math.round(Z * 2 * K), level = z => map.ground ? map.ground(z) : 0;
  const strips = []; for (let z = -Z; z < Z; z += .5) { const g = level(z + .25); if (strips.at(-1)?.g === g) strips.at(-1).z1 = z + .5; else strips.push({ g, z0: z, z1: Math.min(Z, z + .5) }); }
  const target = new THREE.WebGLRenderTarget(W, H, { type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace, samples: 4 }), cam = new THREE.OrthographicCamera(-X, X, Z, -Z, .01, 60), old = { fog: scene.fog, clear: renderer.autoClear, exposure: renderer.toneMappingExposure };
  cam.up.set(0, 0, -1); scene.fog = null; renderer.autoClear = false; renderer.setRenderTarget(target); renderer.clear(); target.scissorTest = true;
  for (const s of strips) { cam.position.set(0, s.g + CUT, 0); cam.lookAt(0, -100, 0); cam.updateMatrixWorld(); const y0 = Math.round((Z - s.z1) * K), y1 = Math.round((Z - s.z0) * K); target.scissor.set(0, y0, W, y1 - y0); renderer.setRenderTarget(target); renderer.render(scene, cam); }
  const px = new Uint8Array(W * H * 4); renderer.readRenderTargetPixels(target, 0, 0, W, H, px); renderer.setRenderTarget(null); target.dispose(); scene.fog = old.fog; renderer.autoClear = old.clear;
  // Same brightness day or night, so it can always be read
  let sum = 0, n = 0; for (let i = 0; i < px.length; i += 404) { const l = px[i] * .3 + px[i + 1] * .59 + px[i + 2] * .11; if (l > 4) { sum += l; n++; } }
  const gain = Math.min(5, 92 / (sum / n || 92)), img = new ImageData(W, H), o = img.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = ((H - 1 - y) * W + x) * 4, b = (y * W + x) * 4, l = (px[a] + px[a + 1] + px[a + 2]) / 3; for (let k = 0; k < 3; k++) o[b + k] = 255 * Math.min(1, (l + (px[a + k] - l) * .8) * gain / 255) ** .78; o[b + 3] = 255; }
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.putImageData(img, 0, 0);
  const at = s => [(s.x0 + X) * K, (s.z0 + Z) * K, (s.x1 - s.x0) * K, (s.z1 - s.z0) * K], solids = map.solids.filter(s => !s.clip), rise = s => s.y1 - level((s.z0 + s.z1) / 2);
  // Stairs and ramps get chevrons that point uphill
  for (const s of solids) if (s.dir && s.y1 - s.y0 > .6 && s.y0 < level((s.z0 + s.z1) / 2) + CUT) { const [x, y, w, h] = at(s), along = s.dir[1] === 'x', len = along ? w : h, wide = along ? h : w, q = Math.min(wide * .28, 1 * K); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x + w / 2, y + h / 2); g.rotate({ '+x': Math.PI / 2, '-x': -Math.PI / 2, '+z': Math.PI, '-z': 0 }[s.dir]); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = Math.max(1.5, .16 * K); for (let i = -len / 2 + K * .5; i < len / 2; i += 1.1 * K) { g.beginPath(); g.moveTo(-q, i + q * .5); g.lineTo(0, i - q * .5); g.lineTo(q, i + q * .5); g.stroke(); } g.restore(); }
  const walls = solids.filter(s => !s.dir && rise(s) > CUT - .4 && s.y0 < level((s.z0 + s.z1) / 2) + CUT - .4 && !['fabric', 'leaf'].includes(s.tex)), cover = solids.filter(s => !s.dir && !walls.includes(s) && rise(s) > .7 && rise(s) < CUT && s.y0 < level((s.z0 + s.z1) / 2) + .5);
  for (const s of cover) { const [x, y, w, h] = at(s); if (w * h > 60 * K * K) continue; g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = Math.max(1, .09 * K); g.strokeRect(x, y, w, h); }
  g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = .5 * K; g.fillStyle = '#0d0a16'; for (const s of walls) { const [x, y, w, h] = at(s), e = .07 * K; g.fillRect(x - e, y - e, w + e * 2, h + e * 2); }
  g.shadowBlur = 0; for (const s of walls) { const [x, y, w, h] = at(s); g.fillStyle = Math.min(w, h) < .7 * K ? '#eef1f4' : '#59616c'; g.fillRect(x, y, w, h); }
  return { c, K, X, Z };
}

export class Minimap {
  constructor(renderer, map, scene) {
    this.map = map; this.pic = photograph(renderer, map, scene); this.canvas = $('radar'); this.g = this.canvas.getContext('2d'); this.at = null; this.zoom = null;
  }
  /** v: { x, z, yaw, team, me, seen, info, bomb: {p, st} | null, site, colors, watching } */
  frame(v, dt) {
    const el = this.canvas; if (el.parentElement.hidden === settings.mapShow) el.parentElement.hidden = !settings.mapShow; if (!settings.mapShow) return;
    const D = Math.round(SIZE * Math.min(2, (devicePixelRatio || 1) * settings.hudScale)); if (el.width !== D) el.width = el.height = D;
    const g = this.g, { c, K, X, Z } = this.pic, long = Math.max(X, Z), follow = settings.mapCenter && settings.mapZoom > 1, turn = follow && settings.mapTurn ? v.yaw : 0;
    // Zoom 1 shows the whole level. With you in the middle that needs twice the reach, so nothing drops off when you stand at an edge.
    const t = (settings.mapZoom - 1) / 9, wide = long * (follow ? 2 : 1) * 1.03, reach = wide * (NEAR / wide) ** t, s = D / (reach * 2);
    if (follow || !this.at) this.at = [v.x, v.z];
    if (!follow) { // the picture stays put while you walk across it, and only moves on when you get near its edge
      const room = reach * .62, want = [v.x, v.z].map((p, i) => { const lim = Math.max(0, [X, Z][i] * 1.03 - reach); return Math.max(-lim, Math.min(lim, Math.max(p - room, Math.min(p + room, this.at[i])))); }), k = this.zoom === settings.mapZoom ? 1 - Math.exp(-9 * dt) : 1; this.at = this.at.map((a, i) => a + (want[i] - a) * k);
    }
    this.zoom = settings.mapZoom; const [cx, cz] = this.at, sin = Math.sin(turn), cos = Math.cos(turn), put = (x, z) => { const a = (x - cx) * s, b = (z - cz) * s; return [D / 2 + a * cos - b * sin, D / 2 + a * sin + b * cos]; }, u = D / SIZE;
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#0d0a16'; g.fillRect(0, 0, D, D); g.save(); g.translate(D / 2, D / 2); g.rotate(turn); g.scale(s / K, s / K); g.translate(-(cx + X) * K, -(cz + Z) * K); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0); g.restore();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const q of this.map.sites ?? []) if (v.sites) { const [x, y] = put((q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2), w = (q.x1 - q.x0) * s, h = (q.z1 - q.z0) * s, hot = v.site === q.id; g.save(); g.translate(x, y); g.rotate(turn); g.fillStyle = hot ? 'rgba(255,91,77,.28)' : 'rgba(156,29,251,.28)'; g.fillRect(-w / 2, -h / 2, w, h); g.strokeStyle = hot ? '#ff5b4d' : '#c46bff'; g.lineWidth = 1.5 * u; g.strokeRect(-w / 2, -h / 2, w, h); g.restore(); g.font = `800 ${17 * u}px Saira, system-ui, sans-serif`; g.lineWidth = 3.5 * u; g.strokeStyle = 'rgba(0,0,0,.8)'; g.strokeText(q.id, x, y); g.fillStyle = '#fff'; g.fillText(q.id, x, y); }
    const arrow = (x, y, a, r, fill) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -r * 1.25); g.lineTo(r * .85, r * .85); g.lineTo(0, r * .4); g.lineTo(-r * .85, r * .85); g.closePath(); g.lineWidth = 3 * u; g.strokeStyle = 'rgba(0,0,0,.85)'; g.lineJoin = 'round'; g.stroke(); g.fillStyle = fill; g.fill(); g.restore(); };
    const hold = ([x, y], m) => [Math.max(m, Math.min(D - m, x)), Math.max(m, Math.min(D - m, y))];
    for (const [id, e] of v.seen ?? []) { if (id === v.me || !(e.flags & 1) || v.info.get(id)?.team !== v.team) continue; const [x, y] = hold(put(e.x, e.z), 7 * u); arrow(x, y, turn - e.yaw, 5.5 * u, v.color); }
    if (v.bomb) { const [x, y] = hold(put(v.bomb[0], v.bomb[2]), 10 * u), beat = .5 + .5 * Math.sin(performance.now() / 180); g.beginPath(); g.arc(x, y, (8 + beat * 5) * u, 0, 7); g.fillStyle = `rgba(255,70,55,${.35 - beat * .2})`; g.fill(); g.beginPath(); g.arc(x, y, 6.5 * u, 0, 7); g.fillStyle = '#ff4a3a'; g.fill(); g.lineWidth = 2 * u; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = '#fff'; g.fillRect(x - 2.6 * u, y - 1.4 * u, 5.2 * u, 3.6 * u); g.fillRect(x - .7 * u, y - 3.6 * u, 1.4 * u, 2.6 * u); }
    if (v.alive) { const [x, y] = hold(put(v.x, v.z), 8 * u); const f = turn - v.yaw; g.save(); g.translate(x, y); g.rotate(f); const q = g.createRadialGradient(0, 0, 0, 0, 0, 46 * u); q.addColorStop(0, 'rgba(255,255,255,.38)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 46 * u, -Math.PI / 2 - .7, -Math.PI / 2 + .7); g.fill(); g.restore(); arrow(x, y, f, 7.5 * u, '#fff'); }
  }
}
