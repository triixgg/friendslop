// Fits both hands to the long guns by feel. Not part of the running game: it only makes the numbers in grips.js.
// After changing a gun model or the player model, open the game, run this in the browser console and save the result as client/grips.js:
//   const { fitAll } = await import('/gripfit.js'); console.log(await fitAll());
import * as THREE from 'three';
import { fitting, loadRunner } from './character.js';
import { gun } from './models.js';
import { WEAPONS } from '../shared/weapons.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0); let model, frame, TRIGGER, trigger;
const AHEAD = { 0: .265, 1: .27, 2: .225, 3: .352, 4: .34, 7: .285 }; // how far in front of the trigger hand each gun is held
const FLESH = .0085, CELL = .004; // half a finger's thickness, and how finely the gun's surface is felt
/** Feels out the surface of a gun around a point. Gives a function: how far is this place from the gun? Anything beyond 14 mm counts as far away. */
function surface(g, centre, half) {
  const n = Math.ceil(half * 2 / CELL) + 1, map = new Float32Array(n * n * n).fill(.03), low = V(...centre).subScalar(half), high = V(...centre).addScalar(half), T = [V(), V(), V()], m = new THREE.Matrix4(), seen = new Set(), wide = n * 2 + 16; g.updateWorldMatrix(true, true); const inv = g.matrixWorld.clone().invert();
  const mark = (px, py, pz) => {
    const x0 = (px - low.x) / CELL, y0 = (py - low.y) / CELL, z0 = (pz - low.z) / CELL, id = ((Math.round(x0 * 2) + 8) * wide + Math.round(y0 * 2) + 8) * wide + Math.round(z0 * 2) + 8; if (seen.has(id)) return; seen.add(id); const X = Math.round(x0), Y = Math.round(y0), Z = Math.round(z0);
    for (let x = Math.max(0, X - 4); x <= Math.min(n - 1, X + 4); x++) for (let y = Math.max(0, Y - 4); y <= Math.min(n - 1, Y + 4); y++) for (let z = Math.max(0, Z - 4); z <= Math.min(n - 1, Z + 4); z++) { const k = (x * n + y) * n + z, far = Math.hypot(x - x0, y - y0, z - z0) * CELL; if (far < map[k]) map[k] = far; }
  };
  // Halve every triangle along its longest side until the pieces are small, dropping whatever lies outside the space of interest.
  const cut = (a, b, c) => {
    for (const k of ['x', 'y', 'z']) if (Math.max(a[k], b[k], c[k]) < low[k] - .008 || Math.min(a[k], b[k], c[k]) > high[k] + .008) return;
    const ab = a.distanceToSquared(b), bc = b.distanceToSquared(c), ca = c.distanceToSquared(a), top = Math.max(ab, bc, ca); if (top < 1.6e-5) return mark((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, (a.z + b.z + c.z) / 3);
    if (top === ab) { const h = a.clone().lerp(b, .5); cut(a, h, c); cut(h, b, c); } else if (top === bc) { const h = b.clone().lerp(c, .5); cut(a, b, h); cut(a, h, c); } else { const h = c.clone().lerp(a, .5); cut(a, b, h); cut(h, b, c); }
  };
  g.traverse(o => { if (!o.isMesh || !o.visible) return; const P = o.geometry.attributes.position, I = o.geometry.index, count = I ? I.count : P.count; m.copy(inv).multiply(o.matrixWorld); for (let i = 0; i < count; i += 3) { T.forEach((v, k) => v.fromBufferAttribute(P, I ? I.getX(i + k) : i + k).applyMatrix4(m)); cut(...T); } });
  return v => { const x = (v.x - low.x) / CELL, y = (v.y - low.y) / CELL, z = (v.z - low.z) / CELL, i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); if (i < 0 || j < 0 || k < 0 || i > n - 2 || j > n - 2 || k > n - 2) return .03; let sum = 0; for (let q = 0; q < 8; q++) { const a = q & 1, b = q >> 1 & 1, c = q >> 2; sum += map[((i + a) * n + j + b) * n + k + c] * (a ? x - i : 1 - x + i) * (b ? y - j : 1 - y + j) * (c ? z - k : 1 - z + k); } return sum; };
}
const palmAt = (hold, out = new THREE.Matrix4()) => { const along = V(...hold.along).normalize(); return frame(out, V(...hold.palm).addScaledVector(along, -.045), along, V(...hold.face).addScaledVector(along, -V(...hold.face).dot(along)).normalize()); };
/** Closes the fingers of one hand round the gun: each joint in turn bends until that part of the finger meets it. from: how bent they start. */
function close(s, hold, far, from, skip = 0) {
  const hand = palmAt(hold), one = V(...(hold.under ?? V().setFromMatrixColumn(hand, 1).negate().toArray())).normalize(), up = hold.under ? UP.clone() : V(...hold.face); up.addScaledVector(one, -up.dot(one)).normalize(); const p = V();
  const hits = (at, a, len) => { for (let t = .25; t <= 1; t += .15) if (far(p.copy(at).addScaledVector(one, Math.cos(a) * len * t).addScaledVector(up, Math.sin(a) * len * t)) < FLESH) return true; return false; };
  return { ...hold, fingers: model.fingers[s].map((f, n) => { if (n < skip) return hold.fingers[n]; const at = f.at.clone().applyMatrix4(hand); let a = from; return f.len.map((len, k) => { const stop = a + [1.5, 1.75, 1.3][k]; while (a > from - (s === 'L' ? .6 : .2) && hits(at, a, len)) a -= .04; while (a < stop && !hits(at, a + .04, len)) a += .04; at.addScaledVector(one, Math.cos(a) * len).addScaledVector(up, Math.sin(a) * len); return a; }); }) };
}
export function fit(g, id) {
  ({ model, frame, TRIGGER, trigger } = fitting());
  const f = AHEAD[id], far = surface(g, [0, .01, -f], .09), p = V();
  let low = -.07; while (low < .06 && far(p.set(0, low, -f)) > .004) low += .001;
  // The palm lies against the lower left of the gun, the fingers cross beneath it and close up the far side, the thumb runs forward along the near side.
  const along = V(.5, 0, -.866).normalize(), face = V(0, 1, 0); face.addScaledVector(along, -face.dot(along)).normalize(); // level, so all four fingers cross under the gun side by side
  const under = V(along.x, 0, along.z * .5).normalize(), hand = new THREE.Matrix4(), palm = V(), knuckles = model.fingers.L.map(k => k.at);
  // Bring the open hand in towards the middle of the gun until it touches.
  const touch = d => { palm.set(0, low + .022, -f).addScaledVector(along, -.032).addScaledVector(face, -d); frame(hand, p.copy(palm).addScaledVector(along, -.045), along, face); if (far(palm) < .013) return true; for (const k of knuckles) for (const back of [0, .02]) if (far(p.copy(k).applyMatrix4(hand).addScaledVector(along, -back)) < FLESH + back * .15) return true; return false; };
  let d = .1; while (d > 0 && !touch(d - .001)) d -= .001; touch(d);
  // The thumb rests on the near side, pointing forward.
  const root = V().copy(model.thumb.L).applyMatrix4(hand), rest = V(); let swing = -.8; const lie = () => { rest.set(swing, .4, -.9).normalize(); for (const t of [.5, .75, 1]) if (far(p.copy(root).addScaledVector(rest, model.bone.thumb * t)) < FLESH) return true; return false; }; while (swing < .8 && !lie()) swing += .03;
  const hold = { R: close('R', { ...TRIGGER, palm: [.028, -.038, .016], fingers: trigger }, surface(g, [0, -.05, -.02], .09), 1.25, 1), L: close('L', { palm: palm.toArray(), along: along.toArray(), face: face.toArray(), under: under.toArray(), thumb: rest.toArray() }, far, Math.asin(along.y)) }; return hold;
}
export async function fitAll() {
  await loadRunner(); const round = v => Array.isArray(v) ? v.map(round) : typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, round(x)])) : +v.toFixed(4);
  return `// How each long gun is held, by weapon number. Made by gripfit.js; do not edit by hand.\nexport const GRIPS = {\n${WEAPONS.filter(w => !w.slot).map(({ id }) => `  ${id}: ` + JSON.stringify(round(fit(gun(id, 'iron'), id))) + ',\n').join('')}};\n`;
}
