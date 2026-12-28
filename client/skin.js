// Weapon skins: paint laid over a gun from its side, whatever the model underneath looks like. Its own shading, wear and shine stay.
import * as THREE from 'three';
import { crown, scope } from './brand.js';
import { settings } from './settings.js';
import { WEAPONS } from '../shared/weapons.js';

export const SKINS = [['crown', 'Crown'], ['matte', 'Matte black'], ['ice', 'Ice white'], ['none', 'Default']];
const KINDS = ['none', 'crown', 'matte', 'ice'];                 // by number, as sent to the other players
/** The number of the camo this gun of yours wears, or the holo or red dot on it (on: 'optics'), 0 for none. The main switch turns all of them off at once. */
export const wearing = (id, on = 'skins') => settings.camo ? Math.max(0, KINDS.indexOf(settings[on][id])) : 0;
/** What to ask models.js for: a camo's number and a team in one, or null. */
export const camoOf = (kind, team) => kind ? kind * 2 + team : null;
// The crown camo's paint is always the team's colour. The other two have just the crown on one plain colour. The same objects sit in every painted gun, so changing one repaints them all.
const TINT = [new THREE.Color(), new THREE.Color()];
/** colour: 0xrrggbb. Very dark ones are lifted a little, or the paint would vanish into the black. */
export function tint(team, colour) { const c = TINT[team].set(colour), top = Math.max(c.r, c.g, c.b), low = .16; if (top < low) c.lerp(new THREE.Color(1, 1, 1), (low - top) / (1 - top)); }
/** What every gun wears, two bits each: how it travels to the other players. */
export const skinBits = () => WEAPONS.reduce((n, { id }) => n | wearing(id) << id * 2, 0);
export const camoFrom = (bits, id, team) => camoOf((bits ?? 0) >> id * 2 & 3, team);
// Where the marks go, in metres in the gun's own space: [forward, up, height]. shift and size move and scale the paint underneath.
const FIT = {
  0: { crown: [.062, .032, .056], scope: [.128, -.06, .038], shift: 0, size: 1 },
  1: { crown: [.066, .027, .05], scope: [.285, .052, .038], shift: .03, size: 1 },
  2: { crown: [.035, .022, .06], scope: [.165, .022, .042], shift: .02, size: 1.1 },
  3: { crown: [.112, .018, .056], scope: [.17, -.066, .04], shift: -.1, size: 1 },
  4: { crown: [-.012, .022, .06], scope: [.125, -.086, .078], shift: -.04, size: 1 },
  5: { crown: [.048, .033, .024], scope: [.118, .033, .018], shift: .02, size: .5 },
  6: { crown: [.2, .032, .028], scope: [-.028, .03, .024], shift: .0, size: .55 },
  7: { crown: [.05, .024, .046], scope: [.118, -.075, .034], shift: 0, size: 1 },
  holo: { crown: [.002, -.0135, .0135], scope: [0, 9, 1], shift: .02, size: .14 },
  dot: { crown: [.001, .0135, .0105], scope: [0, 9, 1], shift: .02, size: .14 },
};
const L = .8, H = .4, BACK = .3;                                // metres of gun one copy of the paint covers, and how much of it lies behind the grip
let paint = null, marks = null;
const texture = c => { const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t; };
/** Paint brushed over black, ragged where the brush ran dry. Red: how much paint. Green: lighter streaks inside the paint. */
function strokes() {
  const W = 1024, Y = 512, c = document.createElement('canvas'); c.width = W; c.height = Y; const g = c.getContext('2d'); let s = 5; const r = () => (s = s * 16807 % 2147483647) / 2147483647, R = (a, b) => a + r() * (b - a);
  g.fillStyle = '#000'; g.fillRect(0, 0, W, Y); g.lineCap = 'round';
  const X = f => (f + BACK) / L * W, V = y => (.45 - y / H) * Y;  // metres along and up the gun to a place on the canvas
  /** f0..f1 along the bore, y1 down to y0, leaning back by `lean`. rag: how far the ends of the strokes wander. */
  const slab = (f0, f1, y0, y1, lean, rag) => {
    const x0 = X(f0), x1 = X(f1), top = V(y1), low = V(y0), n = Math.round((x1 - x0) / 2.2); for (let i = 0; i <= n; i++) {
      const u = i / n, edge = Math.min(u, 1 - u) * n, x = x0 + (x1 - x0) * u + (edge < 4 ? R(-7, 7) : 0), p = top + R(-rag, rag), q = low + R(-rag, rag), at = y => x + (V(.03) - y) * lean; if (edge < 9 && r() < .35) continue;
      g.strokeStyle = `rgb(${Math.round(R(170, 255))},${r() < .2 ? Math.round(R(60, 200)) : 0},0)`; g.lineWidth = R(2.4, 5); g.beginPath(); g.moveTo(at(p), p); g.lineTo(at(q), q); g.stroke(); }
    for (let i = 0; i < n / 7; i++) { const x = R(x0, x1), p = r() < .5 ? top : low, l = R(20, 90) * (p === top ? 1 : -1), at = y => x + (V(.03) - y) * lean; g.strokeStyle = '#000'; g.lineWidth = R(1, 3); g.beginPath(); g.moveTo(at(p - l * .3), p - l * .3); g.lineTo(at(p + l), p + l); g.stroke(); } // bristle gaps
  };
  slab(.185, .4, -.25, .25, .45, 0); slab(.145, .165, -.25, .25, .45, 0);                       // the front end, and a thin line behind it
  slab(-.03, .15, -.25, -.075, .45, 16);                                                          // the foot of the magazine and grip
  slab(-.02, .13, -.006, .006, 2.2, 7);                                                           // a swipe along the bottom of the receiver
  slab(-.275, -.185, -.25, .25, .45, 0); slab(-.165, -.155, -.25, .25, .45, 0);                 // the stock
  for (let i = 0; i < 70; i++) { const x = R(X(.1), X(.48)), y = R(0, Y); g.fillStyle = r() < .55 ? '#d00000' : '#000'; g.beginPath(); g.arc(x, y, R(.8, 3.6), 0, 7); g.fill(); } // spatter
  const t = texture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
/** The crown, and beside it the crosshair. */
function decals() { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 512, 256); crown(g, 128, 128, 210, '#fff'); scope(g, 384, 128, 86, '#fff'); return texture(c); }

/** How bright a gun's own surface is on average, so dark and light models take the paint alike. */
function level(m, geo) {
  let l = 1; if (m.map?.image) { const c = document.createElement('canvas'); c.width = c.height = 24; const g = c.getContext('2d'); g.drawImage(m.map.image, 0, 0, 24, 24); const d = g.getImageData(0, 0, 24, 24).data; let n = 0; l = 0; for (let i = 0; i < d.length; i += 4) { l += (d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) / 255; n++; } l = (l / n) ** 2.2; }
  const k = m.vertexColors && geo.attributes.color; if (k) { let a = 0; for (let i = 0; i < k.count; i += 7) a += k.getX(i) * .3 + k.getY(i) * .59 + k.getZ(i) * .11; l *= a / Math.ceil(k.count / 7); } else l *= m.color.r * .3 + m.color.g * .59 + m.color.b * .11;
  return Math.max(.004, l);
}
const done = new Map();
function dress(m, geo, id, camo) {
  const team = camo & 1, key = m.uuid + id + '.' + camo; if (done.has(key)) return done.get(key); paint ??= strokes(); marks ??= decals();
  const f = FIT[id], n = m.clone(), at = ([x, y, h]) => new THREE.Vector3(x, y, h), u = { skinKind: { value: camo >> 1 }, skinTint: { value: TINT[team] }, skinPaint: { value: paint }, skinMarks: { value: marks }, skinFit: { value: new THREE.Vector4(f.shift + BACK * f.size, 1 / (L * f.size), 1 / (H * f.size), 1 / level(m, geo)) }, skinCrown: { value: at(f.crown) }, skinScope: { value: at(f.scope) } };
  n.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSkinP, vSkinN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkinP = position; vSkinN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vSkinP, vSkinN; uniform sampler2D skinPaint, skinMarks; uniform float skinKind; uniform vec4 skinFit; uniform vec3 skinCrown, skinScope, skinTint;
      float skinMark(vec3 at, float cell, float side) { vec2 q = (vec2(-vSkinP.z, vSkinP.y) - at.xy) / at.z; q.x *= side * .82; vec2 t = vec2((clamp(q.x, -.5, .5) + .5 + cell) * .5, clamp(q.y, -.5, .5) + .5); return texture2D(skinMarks, t).r * step(max(abs(q.x), abs(q.y)), .49); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec4 skinP = texture2D(skinPaint, vec2((-vSkinP.z + skinFit.x) * skinFit.y, vSkinP.y * skinFit.z + .55)); vec3 skinN = normalize(vSkinN);
      float skinL = dot(diffuseColor.rgb, vec3(.3, .59, .11)) * skinFit.w, skinOn = smoothstep(.2, .6, skinP.r) * smoothstep(.56, .64, length((vec2(-vSkinP.z, vSkinP.y) - skinCrown.xy) * vec2(.8, 1.) / skinCrown.z)), skinWhite = max(skinMark(skinCrown, 0., sign(skinN.x)), skinMark(skinScope, 1., sign(skinN.x))) * smoothstep(.45, .7, abs(skinN.x));
      vec3 skinC = mix(vec3(.0085, .007, .0135), mix(skinTint * .82, skinTint * .85 + .11, skinP.g), skinOn); float skinPale = smoothstep(.2, .27, dot(skinTint, vec3(.2126, .7152, .0722))) * step(.5, skinOn); // white marks turn dark where the paint itself is pale
      skinC = mix(skinC, mix(vec3(.86, .84, .9), vec3(.012), skinPale), smoothstep(.35, .65, skinWhite));
      if (skinKind > 1.5) { float only = smoothstep(.35, .65, skinMark(skinCrown, 0., sign(skinN.x)) * smoothstep(.45, .7, abs(skinN.x))); skinC = skinKind > 2.5 ? mix(vec3(.72, .84, .95), vec3(.008), only) : mix(vec3(.0085), vec3(.86), only); }
      diffuseColor.rgb = skinC * (skinKind > 2.5 ? clamp(.45 + skinL * .45, .42, 1.05) : clamp(.5 + skinL * .5, .55, 1.5));`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= .3; roughnessFactor = mix(roughnessFactor, skinKind > 2.5 ? .3 : skinKind > 1.5 ? .85 : .42, skinKind > 1.5 ? .85 : .6);');
  };
  n.customProgramCacheKey = () => 'skin'; done.set(key, n); return n;
}
/** Puts a camo on every part of a gun. camo: from camoOf. */
export function wear(g, id, camo) { g.traverse(o => { if (o.isMesh) o.material = dress(o.material, o.geometry, id, camo); }); return g; }
