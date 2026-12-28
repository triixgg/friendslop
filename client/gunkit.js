// A small modelling kit for detailed guns and optics, drawn in code.
// Coordinates: f = forward (towards the muzzle), y = up, x = right, in metres. Everything merges into one mesh.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

export const STEEL = 0x44474b, BLACK = 0x292a2c, OLIVE = 0x454a3a, TAN = 0x796b52, WOOD = 0x6b3d22, SILVER = 0x8b8f93, BRASS = 0xb0853c, VOID = 0x050607, RED = 0x8e2f26, GLASS = 0x2b5563;

/** Worn metal: smudges, grain and fine scratches. Multiplied over each part's own colour. */
function wornTexture() {
  const n = 512, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d');
  let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.fillStyle = '#dedede'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 170; i++) { const x = r() * n, y = r() * n, q = 20 + r() * 70, v = r() < .55 ? 0 : 255, b = g.createRadialGradient(x, y, 0, x, y, q); b.addColorStop(0, `rgba(${v},${v},${v},${v ? .12 : .17})`); b.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = b; g.fillRect(x - q, y - q, q * 2, q * 2); }
  for (let i = 0; i < 620; i++) { const x = r() * n, y = r() * n, a = r() * 6.3, l = 4 + r() * 34, v = r() < .65 ? 255 : 0; g.strokeStyle = `rgba(${v},${v},${v},${.1 + r() * .42})`; g.lineWidth = .5 + r() * .8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  const im = g.getImageData(0, 0, n, n), d = im.data; for (let i = 0; i < d.length; i += 4) { const v = (r() - .5) * 52; d[i] += v; d[i + 1] += v; d[i + 2] += v; } g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
let tex = null; const mats = {};
/** In your hands: real metal that reflects the surroundings. In other players' hands: a cheap version. */
const metal = lite => { tex ??= wornTexture(); return mats[lite] ??= lite ? new THREE.MeshLambertMaterial({ vertexColors: true, map: tex }) : new THREE.MeshStandardMaterial({ vertexColors: true, map: tex, bumpMap: tex, bumpScale: .6, roughness: .52, metalness: .55, envMapIntensity: .42 }); };

export class Kit {
  /** lite: the version seen in other players' hands. Same shape without the tiny details. */
  constructor(lite = false) { this.parts = []; this.lite = lite; }
  /** Bake colour, edge wear and texture coordinates into a piece. */
  add(geo, color, wear = .34) {
    if (geo.index) geo = geo.toNonIndexed();
    const p = geo.attributes.position, n = geo.attributes.normal, c = new THREE.Color(color), col = new Float32Array(p.count * 3), uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [n.getX(i), n.getY(i), n.getZ(i)].map(Math.abs), top = Math.max(x, y, z);
      const edge = wear && top < .93 ? wear : 0, k = n.getY(i) < -.6 ? .62 : 1; // bevels catch light and lose their finish
      col[i * 3] = (c.r + (.42 - c.r) * edge * .5) * k; col[i * 3 + 1] = (c.g + (.44 - c.g) * edge * .5) * k; col[i * 3 + 2] = (c.b + (.46 - c.b) * edge * .5) * k;
      const [u, v] = x === top ? [p.getZ(i), p.getY(i)] : y === top ? [p.getZ(i), p.getX(i)] : [p.getX(i), p.getY(i)]; uv[i * 2] = u * 5; uv[i * 2 + 1] = v * 5;
    }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', p.clone()); out.setAttribute('normal', n.clone());
    out.setAttribute('color', new THREE.BufferAttribute(col, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); this.parts.push(out); return this;
  }
  static shape(pts, holes = []) {                             // outline one way round, holes the other, or the holes fill in
    const wind = (list, cw) => { const v = list.map(p => new THREE.Vector2(...p)); return THREE.ShapeUtils.isClockWise(v) === cw ? v : v.reverse(); };
    const s = new THREE.Shape(wind(pts, false)); s.holes = holes.map(h => new THREE.Path(wind(h, true))); return s;
  }
  /** Side profile [[f, y], ...] given a thickness across x. */
  plate(pts, w, color, { bevel = .003, x = 0, holes = [], wear } = {}) {
    const b = Math.min(bevel, w * .4), g = new THREE.ExtrudeGeometry(Kit.shape(pts, holes), { bevelEnabled: !this.lite, depth: this.lite ? w : w - b * 2, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1, curveSegments: 10 });
    return this.add(g.translate(0, 0, this.lite ? -w / 2 : b - w / 2).rotateY(Math.PI / 2).translate(x, 0, 0), color, wear);
  }
  /** Face-on shape given a depth from f0 to f1. Keep the bevel under half the thinnest wall, or holes fill in. */
  face(shape, f0, f1, color, bevel = .002, wear) {
    const d = f1 - f0, b = Math.min(bevel, d * .4), g = new THREE.ExtrudeGeometry(shape, { depth: d - b * 2, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1, curveSegments: 28 });
    return this.add(toCreasedNormals(g.translate(0, 0, b - f1), .5), color, wear);
  }
  box(f0, f1, y0, y1, w, color, o) { return this.plate([[f0, y0], [f1, y0], [f1, y1], [f0, y1]], w, color, { bevel: .002, ...o }); }
  /** Cylinder along the barrel. r1 is the radius at the front. */
  tube(r0, f0, f1, y, color, { x = 0, r1 = r0, seg = 16, wear = 0 } = {}) { if (this.lite) { if (color === VOID || Math.max(r0, r1) < .006) return this; seg = Math.min(seg, 8); } return this.add(new THREE.CylinderGeometry(r1, r0, f1 - f0, seg).rotateX(-Math.PI / 2).translate(x, y, -(f0 + f1) / 2), color, wear); }
  /** Cylinder across the gun, or upright. */
  pin(r, w, f, y, color, x = 0, seg = 12) { if (this.lite) { if (r < .008) return this; seg = 8; } return this.add(new THREE.CylinderGeometry(r, r, w, seg).rotateZ(Math.PI / 2).translate(x, y, -f), color, 0); }
  post(r, y0, y1, f, color, x = 0, seg = 12) { if (this.lite) { if (r < .008) return this; seg = 8; } return this.add(new THREE.CylinderGeometry(r, r, y1 - y0, seg).translate(x, (y0 + y1) / 2, -f), color, 0); }
  screw(f, y, w, r = .0032) { if (this.lite) return this; this.pin(r, w + .002, f, y, STEEL, 0, 10); return this.box(f - r * .8, f + r * .8, y - .0005, y + .0005, w + .0026, VOID, { bevel: 0.0001, wear: 0 }); }
  rail(f0, f1, y, w = .021) { if (this.lite) return this.box(f0, f1, y - .008, y, w, BLACK); this.box(f0, f1, y - .008, y - .004, w * .8, BLACK, { bevel: .001 }); for (let f = f0; f < f1 - .005; f += .01) this.box(f, f + .0055, y - .0045, y, w, BLACK, { bevel: .0012 }); return this; }
  muzzle(f, y, r) { return this.tube(r, f - .002, f + .0006, y, VOID); }
  grooves(f0, f1, y0, y1, w, n, slant = 0) { if (!this.lite) for (let i = 0; i < n; i++) { const f = f0 + (f1 - f0) * (i + .5) / n, t = (f1 - f0) / n * .22; this.plate([[f - t, y0], [f + t, y0], [f + t + slant, y1], [f - t + slant, y1]], w, VOID, { bevel: .0002, wear: 0 }); } return this; }
  grip(color, k = 1, dy = 0) {
    const m = ([f, y]) => [f * k, y * k + dy];
    this.plate([[-.022, .004], [.034, .004], [.024, -.03], [.012, -.062], [.002, -.112], [-.012, -.124], [-.056, -.116], [-.058, -.102], [-.04, -.05], [-.036, -.014]].map(m), .034 * k, color, { bevel: .007 * k });
    if (!this.lite) for (let i = 0; i < 6; i++) { const a = m([-.03 - i * .0036, -.042 - i * .011]), b = m([.006 - i * .002, -.036 - i * .011]); this.plate([a, b, [b[0], b[1] - .0035 * k], [a[0], a[1] - .0035 * k]], .0352 * k, BLACK, { bevel: .0004, wear: .2 }); }
    return this;
  }
  trigger(f = .07, y = -.004) {
    this.plate([[f - .04, y], [f + .034, y], [f + .034, y - .03], [f + .02, y - .044], [f - .03, y - .044], [f - .044, y - .03]], .012, BLACK, { bevel: .0015, holes: [[[f - .036, y - .003], [f - .038, y - .028], [f - .027, y - .039], [f + .017, y - .039], [f + .029, y - .027], [f + .029, y - .003]]] });
    return this.plate([[f - .006, y], [f + .003, y], [f + .002, y - .014], [f + .009, y - .029], [f + .004, y - .03], [f - .005, y - .018]], .006, STEEL, { bevel: .001 });
  }
  mesh(lite = false) { const g = mergeGeometries(this.parts); g.computeBoundingSphere(); this.parts = null; return new THREE.Mesh(g, metal(lite)); }
}
