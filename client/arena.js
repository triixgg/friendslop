// The showpieces around a map: windows, roofs and murals on its buildings, and the stadium the whole town stands in.
// Same rule as dressing.js: nothing here can be stood on or hidden behind.
import * as THREE from 'three';
import { picture } from './surfaces.js';
import { crown, drawLogo, INK, PURPLE, WHITE } from './brand.js';

const FRAME = 0xe3dccb, STONE = 0xb9ae9b;
/** poly(tex, colour, points) adds one flat polygon. f is a wall face from dressing.js: { s, axis, at, o, a0, a1, y1, g }. */
export function buildings({ solids, tall, add, poly, fix, spot, free, claim, face, sheets, pick, R, rnd, low, outdoor, night }) {
  const styles = new Map(), styleOf = s => { if (!styles.has(s)) styles.set(s, { kind: s.tex === 'brick' ? pick(['arch', 'grid']) : pick(['shutter', 'shutter', 'arch']), paint: pick([0x54737a, 0x6d7d5c, 0x8a5a48, 0x5c6270]), lit: rnd() }); return styles.get(s); };
  const P = (f, a, y, out) => spot(f, a, y, out), quad = (f, tex, c, a0, a1, y0, y1, out) => { const q = [P(f, a0, y0, out), P(f, a1, y0, out), P(f, a1, y1, out), P(f, a0, y1, out)]; poly(tex, c, f.axis === 'x' === f.o > 0 ? q : q.reverse()); };
  let pane = 'glass';
  function arch(f, a, y, r) {                                   // a stone ring over the window, and round glass inside it
    const N = 8, t = .17, at = (k, q, o) => P(f, a + Math.cos(k) * q, y + Math.sin(k) * q, o), turn = f.axis === 'x' === f.o > 0, put = (tex, c, q) => poly(tex, c, turn ? q : q.reverse());
    const half = [at(0, r, .022)]; for (let i = 0; i < N; i++) { const u = Math.PI * i / N, v = Math.PI * (i + 1) / N; put('concrete', FRAME, [at(u, r, .09), at(u, r + t, .09), at(v, r + t, .09), at(v, r, .09)]); put('concrete', STONE, [at(u, r + t, .09), at(u, r + t, 0), at(v, r + t, 0), at(v, r + t, .09)]); if (!low) put('concrete', STONE, [at(u, r, 0), at(u, r, .09), at(v, r, .09), at(v, r, 0)]); half.push(at(v, r, .022)); } put(pane, pane === 'lit' ? 0xffb45e : 0x24313c, half);
  }
  function window(f, a, y, w, h, st, shut) {
    const on = night && rnd() < .42; pane = on ? 'lit' : 'glass';
    const b = (c, a0, a1, y0, y1, d1, tex = 'concrete') => fix(f, tex, c, a0, a1, y0, y1, 0, d1), l = a - w / 2, r = a + w / 2, glass = on ? 0xffb45e : 0x24313c;
    if (st.kind === 'arch') { quad(f, pane, glass, l, r, y, y + h, .022); arch(f, a, y + h, w / 2); b(FRAME, l - .15, l, y, y + h, .09); b(FRAME, r, r + .15, y, y + h, .09); b(FRAME, l - .24, r + .24, y - .16, y, .16); if (!low) { b(0x39424a, a - .025, a + .025, y, y + h + w / 2 - .02, .05, 'plate'); b(0x39424a, l, r, y + h - .03, y + h + .03, .05, 'plate'); } return; }
    if (st.kind === 'grid') { quad(f, pane, glass, l, r, y, y + h, .022); b(STONE, l - .12, r + .12, y - .14, y, .13); b(FRAME, l - .16, r + .16, y + h, y + h + .24, .07); for (let i = 0; i <= 3; i++) b(0x333c42, l + w * i / 3 - .025, l + w * i / 3 + .025, y, y + h, .055, 'plate'); if (!low) for (let i = 0; i <= 3; i++) b(0x333c42, l, r, y + h * i / 3 - .02, y + h * i / 3 + .02, .055, 'plate'); return; }
    b(FRAME, l - .12, l, y, y + h, .06); b(FRAME, r, r + .12, y, y + h, .06); b(FRAME, l - .2, r + .2, y + h, y + h + .16, .1); b(FRAME, l - .2, r + .2, y - .12, y, .15);
    if (shut) { b(st.paint, l, r, y, y + h, .05, 'wood'); if (!low) { for (let v = y + .08; v < y + h - .06; v += .12) b(st.paint, l + .05, r - .05, v, v + .06, .075, 'wood'); b(0x2b2f33, a - .015, a + .015, y, y + h, .08, 'plate'); } return; }
    quad(f, pane, glass, l, r, y, y + h, .022); b(FRAME, a - .03, a + .03, y, y + h, .05); b(FRAME, l, r, y + h * .58 - .025, y + h * .58 + .025, .05);
    for (const [p, q] of [[l - .14 - w / 2, l - .14], [r + .14, r + .14 + w / 2]]) if (free(f, (p + q) / 2, y + h / 2)) { b(st.paint, p, q, y, y + h, .05, 'wood'); if (!low) for (let v = y + .08; v < y + h - .06; v += .13) b(st.paint, p + .05, q - .05, v, v + .065, .072, 'wood'); }
  }
  // Murals first, so windows keep clear of them
  const mural = picture('mural'), room = tall.filter(f => outdoor && mural && f.s.tex !== 'container' && Math.min(f.s.x1 - f.s.x0, f.s.z1 - f.s.z0) > 2 && f.a1 - f.a0 > 6 && f.y1 > 5.9).sort(() => rnd() - .5); let left = low ? 2 : 5; const hung = [];
  for (const f of room) { if (!left) break; const a = (f.a0 + f.a1) / 2, h = Math.min(4.6, f.y1 - 1.3), w = h * .8, y = f.y1 - .55 - h / 2; if (![[-w / 2, 0], [w / 2, 0], [0, h / 2], [0, -h / 2], [w / 2, h / 2], [-w / 2, h / 2], [w / 2, -h / 2], [-w / 2, -h / 2]].every(([p, q]) => free(f, a + p, y + q))) continue; const c = spot(f, a, y); if (hung.some(q => Math.hypot(c[0] - q[0], c[2] - q[2]) < 26)) continue; hung.push(c); claim(f, a, y, w * .62); face(sheets.mural, f, a, y, w, h, [0, 0, 1, 1], .035); fix(f, 'plate', 0x2b3036, a - w / 2 - .05, a + w / 2 + .05, y - h / 2 - .05, y + h / 2 + .05, 0, .03); left--; }
  // The crown, brushed on walls people walk past
  let tags = low ? 3 : 8; const put = []; for (const f of outdoor ? [...tall].sort(() => rnd() - .5) : []) {
    if (!tags) break; const h = 2.1, a = (f.a0 + f.a1) / 2 + R(-.8, .8), y = 1.75; if (f.a1 - f.a0 < 3.6 || f.y1 < 3 || !['brick', 'plaster', 'concrete'].includes(f.s.tex) || ![[-1, 0], [1, 0], [0, 1], [0, -1], [-1, 1], [1, 1], [-1, -1], [1, -1], [0, 0]].every(([p, q]) => free(f, a + p * 1.1, y + q))) continue;
    const c = spot(f, a, y); if (put.some(q => Math.hypot(c[0] - q[0], c[2] - q[2]) < 11)) continue; put.push(c); claim(f, a, y, 1.4); const dark = f.s.tex === 'plaster' || f.s.tex === 'concrete'; face(sheets.crown, f, a, y, h * 1.05, h, dark ? [0, 0, .5, 1] : [.5, 0, 1, 1], .02); tags--;
  }
  // Rows of windows on every solid building
  for (const f of tall) {
    const s = f.s, deep = Math.min(s.x1 - s.x0, s.z1 - s.z0); if (deep < 2 || !['brick', 'plaster', 'concrete'].includes(s.tex) || f.y1 < 5) continue;
    const st = styleOf(s), len = f.a1 - f.a0, n = Math.floor((len - .5) / (st.kind === 'grid' ? 2.5 : 2.2)); if (n < 1) continue;
    for (let k = 0; k * 2.7 + 2.6 < f.y1 - .2; k++) for (let i = 0; i < n; i++) {
      const a = f.a0 + len * (i + .5) / n, y = k ? 3.42 + (k - 1) * 2.6 : 1.02, w = st.kind === 'grid' ? 1.35 : .86, h = Math.min(st.kind === 'arch' ? 1.05 : 1.4, f.y1 - .75 - y - (st.kind === 'arch' ? .45 : 0)); if (h < .7) continue;
      if (!k && (st.kind !== 'shutter' || rnd() < .45)) continue;                                    // down where people fight: only closed shutters
      if (![[-w / 2 - .25, -.2], [w / 2 + .25, -.2], [-w / 2 - .25, h + .4], [w / 2 + .25, h + .4], [0, h / 2]].every(([p, q]) => free(f, a + p, y + q)) || !claim(f, a, y + h / 2, .62)) continue;
      window(f, a, y, w, h, st, !k || rnd() < .22);
    }
  }
  // Cornices with little blocks under them, and tiled roofs on whatever nobody can climb
  for (const s of solids) {
    if (s.dir) continue; const g = s.g ?? 0, w = s.x1 - s.x0, d = s.z1 - s.z0, h = s.y1 - g, house = (s.tex === 'brick' || s.tex === 'plaster') && Math.min(w, d) > 2.4 && h > 5.3, lid = s.tex === 'roof' && h > 6 && Math.min(w, d) > 5;
    if (house && !low) for (const [axis, at, o, a0, a1] of [['x', s.z0, -1, s.x0, s.x1], ['x', s.z1, 1, s.x0, s.x1], ['z', s.x0, -1, s.z0, s.z1], ['z', s.x1, 1, s.z0, s.z1]]) { const f = { s, axis, at, o, a0, a1, g }; if (!free(f, (a0 + a1) / 2, h - .4)) continue; const n = Math.floor((a1 - a0) / 1.05); for (let i = 0; i <= n; i++) { const a = a0 + .08 + (a1 - a0 - .16) * i / n; fix(f, 'concrete', STONE, a - .07, a + .07, h - .36, h - .16, 0, .12); } fix(f, 'concrete', FRAME, a0, a1, h - .46, h - .38, 0, .05); }
    if ((house && h > 6.7 || lid) && outdoor && !solids.some(o => o !== s && o.y0 >= s.y1 - .05 && o.y0 < s.y1 + .6 && o.x0 < s.x1 && o.x1 > s.x0 && o.z0 < s.z1 && o.z1 > s.z0)) hip(poly, s.x0 - .4, s.x1 + .4, s.z0 - .4, s.z1 + .4, s.y1 + .12, s.tex === 'roof' ? s.c : pick([0xa8553c, 0xb0603f, 0x9a4c38]), .42);
  }
}
/** A roof that slopes in from all four sides. */
export function hip(poly, x0, x1, z0, z1, y, c, pitch) {
  const w = x1 - x0, d = z1 - z0, r = Math.min(w, d) / 2, t = y + r * pitch, a = [x0, y, z0], b = [x1, y, z0], e = [x1, y, z1], f = [x0, y, z1], under = [a, b, e, f];
  const [p, q] = w > d ? [[x0 + r, t, (z0 + z1) / 2], [x1 - r, t, (z0 + z1) / 2]] : [[(x0 + x1) / 2, t, z0 + r], [(x0 + x1) / 2, t, z1 - r]];
  for (const l of w > d ? [[b, a, p, q], [f, e, q, p], [a, f, p], [e, b, q]] : [[b, a, p], [f, e, q], [a, f, q, p], [e, b, p, q]]) poly('roof', c, l); poly('wood', 0x6a5646, under);
}

const draw = (w, h, fn, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
/** Stands full of people, floodlights and a ring of screens hanging over the middle. */
export function stadium(map, { root, add, low }) {
  const shine = map.night ? .75 : .25;
  const [BX, BZ] = map.bounds, D = 47, X = BX + D, Z = BZ + D, C = 34, path = [], group = new THREE.Group(), geo = { p: [], u: [], i: [], n: [] };
  for (const [cx, cz, from] of [[X - C, Z - C, 0], [-X + C, Z - C, 1], [-X + C, -Z + C, 2], [X - C, -Z + C, 3]]) for (let i = 0; i <= 8; i++) { const a = (from + i / 8) * Math.PI / 2; path.push([cx + Math.cos(a) * C, cz + Math.sin(a) * C, Math.cos(a), Math.sin(a)]); } path.push(path[0]);
  const run = [0]; for (let i = 1; i < path.length; i++) run.push(run[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1])); const total = run.at(-1);
  /** A band that follows the stands: from (out, y) to (out, y). */
  const band = (mat, [o0, y0], [o1, y1], tile, pieces = path.length - 1) => { const g = new THREE.BufferGeometry(), p = [], u = [], n = [], ix = [], reps = Math.max(1, Math.round(total / tile)), l = Math.hypot(o1 - o0, y1 - y0) || 1; path.forEach(([x, z, a, b], i) => { for (const [o, y, v] of [[o0, y0, 0], [o1, y1, 1]]) { p.push(x + a * o, y, z + b * o); u.push(run[i] / total * reps, v); n.push(-a * (y1 - y0) / l, (o1 - o0) / l, -b * (y1 - y0) / l); } if (i < path.length - 1) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); }); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix); const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; group.add(m); };
  let seed = 9; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, lit = (tex, o = {}) => new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide, ...(map.night ? { emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: .16 } : {}), ...o });
  const crowd = draw(1024, 256, (g, w, h) => { g.fillStyle = '#2a2c34'; g.fillRect(0, 0, w, h); for (let r = 0; r < 26; r++) { g.fillStyle = r % 2 ? '#3a3d47' : '#33363f'; g.fillRect(0, r * 10, w, 5); for (let x = 0; x < w; x += 6) if (rnd() < .86) { const c = ['#d8cfc0', '#b8472f', '#e2ad3d', '#3d6f92', '#efe9dc', '#7a3f5c', '#4b5563', '#8c9aa5', '#c97a4a'][Math.floor(rnd() * 9)], X = x + rnd() * 2; g.fillStyle = c; g.fillRect(X, r * 10 + 3, 4.4, 6); g.fillStyle = ['#e8b996', '#c98d68', '#8c5b3f', '#f0cbb0'][Math.floor(rnd() * 4)]; g.fillRect(X + 1, r * 10 - .5, 2.6, 3.4); } } for (let x = 0; x < w; x += 256) { g.fillStyle = '#9a9da3'; g.fillRect(x, 0, 9, h); } });
  const slash = (g, w, h, step, c) => { g.fillStyle = c; for (let x = -100; x < w; x += step) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h * .7, 0); g.lineTo(x + h * 1.05, 0); g.lineTo(x + h * .35, h); g.fill(); } };
  const banner = draw(2048, 128, (g, w, h) => { g.fillStyle = INK; g.fillRect(0, 0, w, h); slash(g, w, h, 170, 'rgba(156,29,251,.3)'); g.fillStyle = PURPLE; g.fillRect(0, h - 9, w, 9); for (const x of [256, 1280]) { drawLogo(g, x, 60, 112); crown(g, x + 512, 60, 84, WHITE); } });
  const truss = draw(256, 128, (g, w, h) => { g.strokeStyle = '#d5dadd'; g.lineWidth = 9; g.beginPath(); g.moveTo(0, 7); g.lineTo(w, 7); g.moveTo(0, h - 7); g.lineTo(w, h - 7); g.stroke(); g.lineWidth = 6; g.beginPath(); g.moveTo(0, h); g.lineTo(w / 2, 0); g.lineTo(w, h); g.stroke(); });
  const grey = new THREE.MeshLambertMaterial({ color: 0x8b9096, side: THREE.DoubleSide }), dark = new THREE.MeshLambertMaterial({ color: 0x343a42, side: THREE.DoubleSide }), H = 14 + BX * .06;
  band(dark, [-2, -6], [-2, H], 30); band(lit(crowd), [-2, H], [13, H + 11], 34); band(lit(banner, map.night ? { emissiveIntensity: .7 } : {}), [12.4, H + 11], [12.4, H + 15], 64); band(lit(crowd), [13, H + 15], [27, H + 27], 34); band(grey, [27, H + 27], [27, H + 28.2], 40);
  if (!low) { band(lit(truss, { alphaTest: .5 }), [14, H + 40], [14, H + 43], 7); band(lit(truss, { alphaTest: .5 }), [27, H + 33], [14, H + 41.5], 16); }
  // Floodlights on masts
  for (let i = 0; i < 12; i++) { const k = (i + .5) / 12 * total; let j = run.findIndex(v => v > k); const t = (k - run[j - 1]) / (run[j] - run[j - 1]), [x, z] = [0, 1].map(q => path[j - 1][q] + (path[j][q] - path[j - 1][q]) * t), nx = path[j][2], nz = path[j][3], y = H + 42; for (let r = 0; r < 2; r++) for (let c = -2; c <= 2; c++) { const px = x + nx * 4 - nz * c * 2.1, pz = z + nz * 4 + nx * c * 2.1; add('glow', 0xfff4dc, [px - .62, px + .62, y + r * 1.7, y + r * 1.7 + 1.2, pz - .62, pz + .62]); } add('plate', 0x596068, [x + nx * 5.6 - .35, x + nx * 5.6 + .35, -4, y + 4, z + nz * 5.6 - .35, z + nz * 5.6 + .35]); }
  // The ring
  const rad = Math.min(BX, BZ) * .42 + 5, y = Math.max(17, H + 3) + (map.top ?? 0) * .3, side = draw(4096, 160, (g, w, h) => { for (let i = 0; i < 16; i++) { const x = i * w / 16, dark = i % 2 === 0; g.fillStyle = dark ? INK : '#7a14cc'; g.fillRect(x, 0, w / 16, h); g.fillStyle = dark ? PURPLE : INK; g.fillRect(x, h - 12, w / 16, 12); g.fillRect(x, 0, w / 16, 8); g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x, 0, 5, h); if (dark) drawLogo(g, x + w / 32, h / 2 - 2, 104); else crown(g, x + w / 32, h / 2 - 2, 92, WHITE); } });
  const inner = side.clone(); inner.repeat.x = -1; const hoop = (r0, r1, mat) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, 2.8, 64, 1, true), mat); m.position.y = y; group.add(m); }; hoop(rad, rad, new THREE.MeshLambertMaterial({ map: side, emissive: 0xffffff, emissiveMap: side, emissiveIntensity: shine })); hoop(rad - .7, rad - .9, new THREE.MeshLambertMaterial({ map: inner, side: THREE.BackSide, emissive: 0xffffff, emissiveMap: inner, emissiveIntensity: shine }));
  for (const dy of [-1.4, 1.4]) { const m = new THREE.Mesh(new THREE.RingGeometry(rad - (dy < 0 ? .9 : .7), rad, 64).rotateX(Math.PI / 2), dark); m.position.y = y + dy; group.add(m); }
  const wires = []; for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = Math.min(X / Math.max(.01, Math.abs(c)), Z / Math.max(.01, Math.abs(s))) * .97; wires.push(c * rad, y + 1.4, s * rad, c * k, H + 43, s * k); } const wire = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)), new THREE.LineBasicMaterial({ color: 0x3b4148 })); group.add(wire);
  root.add(group);
}
/** A cloth banner on a pole, high on a wall. */
export const flagSheet = () => draw(128, 256, (g, w, h) => { g.fillStyle = '#7a14cc'; g.fillRect(0, 0, w, h); g.fillStyle = INK; g.fillRect(0, 0, w, 14); g.fillRect(0, h - 30, w, 30); crown(g, w / 2, 78, 78, WHITE); g.save(); g.translate(w / 2, h - 88); g.rotate(-Math.PI / 2); drawLogo(g, 8, 0, 42); g.restore(); for (let i = 0; i < 5; i++) { const x = i * 28, f = g.createLinearGradient(x, 0, x + 28, 0); f.addColorStop(0, 'rgba(0,0,0,.16)'); f.addColorStop(.5, 'rgba(255,255,255,.1)'); f.addColorStop(1, 'rgba(0,0,0,.16)'); g.fillStyle = f; g.fillRect(x, 0, 28, h); } });

/** Crowns brushed on walls, two across: dark on light walls, purple on the rest. */
export const crownSheet = () => { const t = draw(512, 256, g => { crown(g, 128, 128, 220, 'rgba(38,33,48,.82)'); crown(g, 384, 128, 220, 'rgba(140,40,225,.9)'); }); t.generateMipmaps = true; return t; };
