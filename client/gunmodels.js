// Guns that use a real model file instead of the built-in block shapes.
// To add one: drop the .glb in client/assets, add a line here, and credit its author in index.html and README.md.
//   yaw, pitch: degrees that turn the file so the barrel points down -z · length: metres, muzzle to stock
//   grip: how far back from the muzzle the hand sits · drop: how far the hand is below the top of the gun
//   rail: where an optic sits, as [height, position along the gun, size]
//   post: the front sight, as [how far forward, how high it starts]; folded away while an optic is fitted
//   sight: aiming height above the hand · aimZ: distance from the eye when aiming
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { modelFile } from './modelfiles.js';

const FILES = {
  1: { file: 'mp5.glb', yaw: 51.4, pitch: 4.2, length: 0.68, grip: 0.4, drop: 0.13, sight: 0.148, aimZ: -0.2, rail: [0.102, 0.085, 1], post: [0.352, 0.1] },
};
const loaded = new Map();

function prepare(gltf, f) {
  gltf.scene.updateMatrixWorld(true);
  const turn = new THREE.Matrix4().makeRotationX(f.pitch * Math.PI / 180).multiply(new THREE.Matrix4().makeRotationY(f.yaw * Math.PI / 180));
  const parts = [], box = new THREE.Box3();
  gltf.scene.traverse(o => {
    if (!o.isMesh) return;
    const geo = o.geometry.clone().applyMatrix4(o.matrixWorld).applyMatrix4(turn);
    geo.computeBoundingBox(); box.union(geo.boundingBox);
    // Plain lit material: cheap to draw, and it picks up the map's light like everything else.
    parts.push([geo, new THREE.MeshLambertMaterial({ map: o.material.map, side: o.material.side })]);
  });
  const k = f.length / (box.max.z - box.min.z);
  // Centre on the muzzle, not the whole gun: bolts and levers stick out on one side.
  let lo = Infinity, hi = -Infinity;
  for (const [geo] of parts) { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) if (p.getZ(i) < box.min.z + 0.03 / k) { lo = Math.min(lo, p.getX(i)); hi = Math.max(hi, p.getX(i)); } }
  const mid = (lo + hi) / 2;
  for (const [geo] of parts) geo.translate(-mid, -box.max.y, -box.min.z).scale(k, k, k).translate(0, f.drop, -f.grip);
  // A second copy without the front sight, so it never stands in an optic's window.
  const clear = parts.map(([geo, mat]) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(), p = g.attributes.position, keep = [];
    for (let i = 0; i < p.count; i += 3) if (![i, i + 1, i + 2].some(j => -p.getZ(j) > f.post[0] && p.getY(j) > f.post[1])) keep.push(i, i + 1, i + 2);
    return [g.setIndex(keep), mat];
  });
  return { parts, clear, rail: f.rail, sight: f.sight, muzzle: -f.grip, aimZ: f.aimZ };
}
/** Starts loading. Until a file arrives (or if it fails) the block version is used. */
export async function loadGunModels() {
  // Plain <img> textures: the default loader fetches blob: addresses, which strict pages block.
  const loader = new GLTFLoader().register(p => { p.textureLoader = new THREE.TextureLoader(p.options.manager); return { name: 'img-textures' }; });
  await Promise.all(Object.entries(FILES).map(async ([id, f]) => {
    try { loaded.set(+id, prepare(await loader.parseAsync(await modelFile(f.file), ''), f)); } catch (e) { console.warn(`Could not load ${f.file}`, e); }
  }));
}
export function gunModel(id, optic = false) {
  const m = loaded.get(id);
  if (!m) return null;
  const g = new THREE.Group();
  for (const [geo, mat] of optic ? m.clear : m.parts) g.add(new THREE.Mesh(geo, mat));
  Object.assign(g.userData, { sight: m.sight, muzzle: m.muzzle, aimZ: m.aimZ, rail: m.rail, bore: 0.075 });
  return g;
}
