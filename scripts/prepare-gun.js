// Packs a downloaded gun into one small file for client/assets: all its textures on shared sheets, barrel turned to -z,
// scaled to metres with the hand at the origin, plus a light copy ('far') for guns in other players' hands.
// Needs @gltf-transform/core, @gltf-transform/extensions, meshoptimizer and sharp. Usage: node prepare-gun.js ar|shotgun in.glb out.glb
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
// scale: metres per file unit · flip: the file's barrel points the other way · origin: [height, position along the gun] of the hand, in metres after scaling · cell: pixels per texture
const GUNS = {
  ar: { scale: .17, flip: true, shift: .0012, origin: [.141, .16], cell: 1024, far: 7000, copyright: '"AR15" by TORI106 (sketchfab.com/TORI106), CC BY 4.0. Changed: textures packed and shrunk, realigned.' },
  shotgun: { scale: .0305, origin: [-.022, .151], cell: 512, far: 7000, copyright: '"YJ12-3 Tactical Shotgun(Modernized Type 97-2)" by SpinningBolt (sketchfab.com/SpinningBolt), CC BY-NC 4.0. Changed: textures packed and shrunk, realigned.' },
};
const [, , which, from, to] = process.argv, G = GUNS[which], io = new NodeIO().registerExtensions(ALL_EXTENSIONS); await MeshoptSimplifier.ready;
const src = await io.read(from), mats = src.getRoot().listMaterials(), side = Math.ceil(Math.sqrt(mats.length)), C = G.cell, W = side * C;
const sheet = async get => sharp({ create: { width: W, height: W, channels: 3, background: '#808080' }, limitInputPixels: false }).composite(await Promise.all(mats.map(async (m, i) => ({ input: await sharp(get(m).getImage(), { limitInputPixels: false }).resize(C, C).removeAlpha().toColourspace('srgb').png({ compressionLevel: 1 }).toBuffer(), left: i % side * C, top: Math.floor(i / side) * C })))).webp({ quality: 82 }).toBuffer();
const [color, orm, normal] = await Promise.all([sheet(m => m.getBaseColorTexture()), sheet(m => m.getMetallicRoughnessTexture()), sheet(m => m.getNormalTexture())]);

const P = [], N = [], U = [], I = []; let wild = 0;
for (const node of src.getRoot().listNodes()) if (node.getMesh()) for (const p of node.getMesh().listPrimitives()) {
  const M = node.getWorldMatrix(), s = mats.indexOf(p.getMaterial()), pos = p.getAttribute('POSITION'), nor = p.getAttribute('NORMAL'), uv = p.getAttribute('TEXCOORD_0'), idx = p.getIndices(), base = P.length / 3, v = [], q = [];
  const turn = (v, w) => { const x = M[0] * v[0] + M[4] * v[1] + M[8] * v[2] + M[12] * w, y = M[1] * v[0] + M[5] * v[1] + M[9] * v[2] + M[13] * w, z = M[2] * v[0] + M[6] * v[1] + M[10] * v[2] + M[14] * w; return G.flip ? [-z, y, x] : [z, y, -x]; };
  for (let i = 0; i < pos.getCount(); i++) {
    pos.getElement(i, v); const a = turn(v, 1); P.push(a[0] * G.scale - (G.shift ?? 0), a[1] * G.scale - G.origin[0], a[2] * G.scale - G.origin[1]);
    nor.getElement(i, v); const n = turn(v, 0), l = Math.hypot(...n) || 1; N.push(...n.map(x => Math.round(x / l * 127))); uv.getElement(i, q); let [u, w] = q; if (u < -.001 || u > 1.001 || w < -.001 || w > 1.001) { wild++; u -= Math.floor(u); w -= Math.floor(w); }
    const e = 1.5 / C; U.push((s % side + Math.min(1 - e, Math.max(e, u))) / side, (Math.floor(s / side) + Math.min(1 - e, Math.max(e, w))) / side);
  }
  for (let i = 0; i < idx.getCount(); i++) I.push(base + idx.getScalar(i));
}
const lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]); }
const [far] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(I), Float32Array.from(P), 3, Float32Array.from(U), 2, [3, 3], null, G.far * 3, 1, ['Prune']);

const out = new Document(), buf = out.createBuffer(), scene = out.createScene(); out.createExtension(EXTTextureWebP).setRequired(true); out.getRoot().getAsset().copyright = G.copyright;
const tex = (n, b) => out.createTexture(n).setImage(b).setMimeType('image/webp'), mat = out.createMaterial('gun').setDoubleSided(true).setBaseColorTexture(tex('color', color)).setMetallicRoughnessTexture(tex('orm', orm)).setNormalTexture(tex('normal', normal)).setMetallicFactor(1).setRoughnessFactor(1);
for (const [name, ix] of [['near', I], ['far', far]]) {
  const ids = new Map(), p = [], n = [], u = [], idx = []; for (const i of ix) { if (!ids.has(i)) { ids.set(i, ids.size); p.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); n.push(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); u.push(Math.round(U[i * 2] * 65535), Math.round(U[i * 2 + 1] * 65535)); } idx.push(ids.get(i)); }
  const a = (t, arr, norm) => out.createAccessor().setType(t).setArray(arr).setNormalized(!!norm).setBuffer(buf); scene.addChild(out.createNode(name).setMesh(out.createMesh(name).addPrimitive(out.createPrimitive().setMaterial(mat).setIndices(a('SCALAR', ids.size < 65536 ? new Uint16Array(idx) : new Uint32Array(idx))).setAttribute('POSITION', a('VEC3', new Float32Array(p))).setAttribute('NORMAL', a('VEC3', new Int8Array(n), true)).setAttribute('TEXCOORD_0', a('VEC2', new Uint16Array(u), true))))); console.log(name, 'triangles', idx.length / 3, 'points', ids.size);
}
await io.write(to, out); console.log('bounds', lo.map(v => +v.toFixed(3)), hi.map(v => +v.toFixed(3)), 'points outside 0..1:', wild, 'textures kB', color.length >> 10, orm.length >> 10, normal.length >> 10);
