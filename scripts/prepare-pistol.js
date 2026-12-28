// Turns the "Glock 19 Gen 6" download into client/assets/licensed/pistol.glb: drops what is hidden inside the gun,
// simplifies the rest, and turns it so the barrel points down -z with the hand near the origin.
// Needs @gltf-transform/core, @gltf-transform/extensions and meshoptimizer. Usage: node prepare-pistol.js in.glb out.glb
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptSimplifier } from 'meshoptimizer';
const [, , from, to] = process.argv, io = new NodeIO().registerExtensions(ALL_EXTENSIONS); await MeshoptSimplifier.ready; MeshoptSimplifier.useExperimentalFeatures = true;
const src = await io.read(from), K = 1.16, AT = [.147, -.0215];                             // scale, and the point of the file (along, up) that becomes the origin
const KEEP = { frame: [12000, 900], slide: [6500, 700], backstrap: [2600, 160], barrel: [1500, 120], trigger: [700, 40], trigger_safety: [260, 0], slide_stop: [700, 40], slide_lock: [260, 0], mag_catch: [500, 0], mag_floorplate: [700, 60], mag_insert: [300, 0], extractor: [300, 0], trigger_pin: [160, 0], housing_pin: [160, 0], guide_rod_tip: [120, 0], rod: [160, 0], backplate: [260, 40], grip_studs_frame: [900, 0], front_sight: [260, 60], rear_sight: [420, 90] };
const LOOK = { body: [[.047, .049, .052], 0, .56], steel: [[.075, .078, .084], .75, .36], bare: [[.3, .3, .31], .8, .3], white: [[.85, .85, .83], 0, .5] };
const look = m => /White/.test(m) ? 'white' : /Bright|Plate|Grey/.test(m) ? 'bare' : /Slide|Dark|Barrel/.test(m) ? 'steel' : 'body';

const out = new Document(), buffer = out.createBuffer(), scene = out.createScene(), mats = {};
for (const [k, [c, m, r]] of Object.entries(LOOK)) mats[k] = out.createMaterial(k).setBaseColorFactor([...c, 1]).setMetallicFactor(m).setRoughnessFactor(r).setDoubleSided(true);
const bins = {}; let before = 0, after = 0;
for (const node of src.getRoot().listNodes()) {
  const part = node.getName().replace(/_\d+$/, ''), want = KEEP[part]; if (!want || !node.listChildren().length) continue;
  const tris = {}, all = node.listChildren().flatMap(c => c.getMesh().listPrimitives()).filter(p => p.getMaterial().getName() !== 'Mark'); // engraved lettering is left out
  for (const p of all) { const pos = p.getAttribute('POSITION'), idx = p.getIndices(), k = look(p.getMaterial().getName()), v = [0, 0, 0]; const l = tris[k] ??= []; for (let i = 0; i < idx.getCount(); i++) { pos.getElement(idx.getScalar(i), v); l.push(-v[2] * K, (v[1] - AT[1]) * K, (v[0] - AT[0]) * K); } }
  const total = Object.values(tris).reduce((n, l) => n + l.length / 9, 0);
  for (const [k, soup] of Object.entries(tris)) {
    before += soup.length / 9; const ids = new Map(), pts = [], index = []; for (let i = 0; i < soup.length; i += 3) { const q = [0, 1, 2].map(j => Math.round(soup[i + j] * 2e5)).join(); if (!ids.has(q)) { ids.set(q, pts.length / 3); pts.push(soup[i], soup[i + 1], soup[i + 2]); } index.push(ids.get(q)); }
    const P = Float32Array.from(pts), clean = []; for (let i = 0; i < index.length; i += 3) if (index[i] !== index[i + 1] && index[i + 1] !== index[i + 2] && index[i] !== index[i + 2]) clean.push(index[i], index[i + 1], index[i + 2]);
    want.forEach((n, far) => { if (!n) return; const goal = Math.max(8, Math.round(n * soup.length / 9 / total)) * 3; const [ix] = goal >= clean.length ? [clean] : MeshoptSimplifier.simplify(Uint32Array.from(clean), P, 3, goal, 1, ['Permissive', 'Prune']); after += far ? 0 : ix.length / 3; ((bins[(far ? 'far' : /sight/.test(part) ? 'sights' : 'near') + ':' + (far ? 'body' : k)] ??= [])).push(...crease(P, ix)); });
  }
}
/** Loose triangles with smooth normals, except over sharp edges. */
function crease(P, ix) {
  const at = Array.from(ix), N = [], around = new Map(); for (let i = 0; i < at.length; i += 3) { const [a, b, c] = [0, 1, 2].map(j => P.subarray(at[i + j] * 3, at[i + j] * 3 + 3)), e = b.map((v, j) => v - a[j]), f = c.map((v, j) => v - a[j]); N.push([e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]); for (let j = 0; j < 3; j++) { if (!around.has(at[i + j])) around.set(at[i + j], []); around.get(at[i + j]).push(i / 3); } }
  const U = N.map(n => { const l = Math.hypot(...n) || 1; return n.map(v => v / l); });
  return at.map((v, i) => { const u = U[i / 3 | 0], s = [0, 0, 0]; for (const t of around.get(v)) if (U[t][0] * u[0] + U[t][1] * u[1] + U[t][2] * u[2] > .8) for (let j = 0; j < 3; j++) s[j] += N[t][j]; const l = Math.hypot(...s) || 1; return [P[v * 3], P[v * 3 + 1], P[v * 3 + 2], ...(l === 1 && !s.some(Boolean) ? u : s.map(q => q / l))]; });
}
for (const [key, list] of Object.entries(bins)) {
  const [name, k] = key.split(':'), ids = new Map(), pos = [], nor = [], idx = []; for (const v of list) { const n = v.slice(3).map(q => Math.round(q * 127)), q = v.slice(0, 3).map(q => q.toFixed(6)) + ',' + n; if (!ids.has(q)) { ids.set(q, ids.size); pos.push(v[0], v[1], v[2]); nor.push(...n); } idx.push(ids.get(q)); }
  const prim = out.createPrimitive().setMaterial(mats[k]).setAttribute('POSITION', out.createAccessor().setType('VEC3').setArray(new Float32Array(pos)).setBuffer(buffer)).setAttribute('NORMAL', out.createAccessor().setType('VEC3').setNormalized(true).setArray(new Int8Array(nor)).setBuffer(buffer)).setIndices(out.createAccessor().setType('SCALAR').setArray(ids.size < 65536 ? new Uint16Array(idx) : new Uint32Array(idx)).setBuffer(buffer));
  scene.addChild(out.createNode(name).setMesh(out.createMesh(name).addPrimitive(prim))); console.log(key, 'triangles', idx.length / 3, 'points', ids.size);
}
out.getRoot().getAsset().copyright = '"Glock 19 Gen 6" by AisuruArmy (sketchfab.com/AisuruArmy), Sketchfab Standard licence. Simplified. Not for redistribution as a model file.';
await io.write(to, out); console.log(before | 0, '->', after | 0);
