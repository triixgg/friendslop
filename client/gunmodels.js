// Guns that use a real model file instead of the built-in block shapes.
// To add one: drop the .glb in client/assets, add a line here, and credit its author in index.html and README.md.
//   yaw, pitch, roll: degrees that turn the file so the barrel points down -z and the gun stands upright · mid: its centre line, in metres after turning
//   length: metres, muzzle to stock
//   grip: how far back from the muzzle the hand sits · drop: how far the hand is below the top of the gun
//   rail: where an optic sits, as [height, position along the gun, size]
//   post: the front sight, as [how far forward, how high it starts]; folded away while an optic is fitted
//   rear: everything on top higher than this (the rear sight) goes too
//   sight: aiming height above the hand · aimZ: distance from the eye when aiming
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { modelFile } from './modelfiles.js';

const FILES = {
  1: { file: 'mp5.glb', yaw: 52.15, pitch: 4.2, roll: -4.25, mid: 1.19474, length: 0.68, grip: 0.4, drop: 0.13, sight: 0.1185, aimZ: -0.2, rail: [0.102, 0.085, 1], post: [0.352, 0.1], rear: 0.106 },
};
// Files made by scripts/prepare-gun.js and prepare-pistol.js: already turned, sized and with the hand at the origin.
//   sight: aiming height of its own iron sights · rail: as above · bore: height of the barrel
//   cut: with an optic fitted, everything in these boxes goes, as [above this height, from, to along the gun]
const PACKED = {
  0: { file: 'rifle.glb', sight: .1006, rail: [.0688, .075, 1], muzzle: -.59, aimZ: -.2, bore: .0486, cut: [[.0712, -1, 1]] },
  3: { file: 'shotgun.glb', sight: .0685, rail: [.059, .174, 1], muzzle: -.604, aimZ: -.2, bore: .0404, cut: [[.0606, -1, 1], [.0493, -.137, -.046]] },
  5: { file: 'licensed/pistol.glb', sight: .0534, rail: [.0492, .012, .74], muzzle: -.1705, aimZ: -.36, bore: .034, cut: [] },   // not in the repository: see README, Credits
};
const loaded = new Map();
function unpack(gltf, f) {
  const sets = { near: [], sights: [], far: [] };
  gltf.scene.updateMatrixWorld(true); gltf.scene.traverse(o => { if (!o.isMesh) return; const m = o.material, k = /^(near|sights|far)/.exec(o.name)[1]; m.envMapIntensity = .9; if (m.map) m.map.anisotropy = 8; sets[k].push([o.geometry, m, new THREE.MeshLambertMaterial({ map: m.map, color: m.map ? 0xffffff : m.color.clone().multiplyScalar(1.15), side: m.side })]); });
  const clear = sets.near.map(([g, ...mats]) => { if (!f.cut.length) return [g, ...mats]; const p = g.attributes.position, x = g.index, keep = [], gone = j => f.cut.some(([y, z0, z1]) => p.getY(j) > y && p.getZ(j) > z0 && p.getZ(j) < z1); for (let i = 0; i < x.count; i += 3) { const t = [x.getX(i), x.getX(i + 1), x.getX(i + 2)]; if (!t.some(gone)) keep.push(...t); } return [g.clone().setIndex(keep), ...mats]; });
  return { ...f, parts: [...sets.near, ...sets.sights], clear, far: sets.far };
}

function prepare(gltf, f) {
  gltf.scene.updateMatrixWorld(true);
  const turn = new THREE.Matrix4().makeRotationZ(f.roll * Math.PI / 180).multiply(new THREE.Matrix4().makeRotationX(f.pitch * Math.PI / 180)).multiply(new THREE.Matrix4().makeRotationY(f.yaw * Math.PI / 180));
  const parts = [], box = new THREE.Box3();
  gltf.scene.traverse(o => {
    if (!o.isMesh) return;
    const geo = o.geometry.clone().applyMatrix4(o.matrixWorld).applyMatrix4(turn);
    geo.computeBoundingBox(); box.union(geo.boundingBox);
    // Reflective in your own hands, plain and cheap in everyone else's.
    const map = o.material.map, side = o.material.side; parts.push([geo, new THREE.MeshStandardMaterial({ map, side, roughness: .5, metalness: .4, envMapIntensity: .5 }), new THREE.MeshLambertMaterial({ map, side })]);
  });
  const k = f.length / (box.max.z - box.min.z);
  for (const [geo] of parts) geo.translate(-f.mid / k, -box.max.y, -box.min.z).scale(k, k, k).translate(0, f.drop, -f.grip);
  // A second copy without the iron sights, so they never stand in an optic's window.
  const clear = parts.map(([geo, ...mats]) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(), p = g.attributes.position, keep = [];
    for (let i = 0; i < p.count; i += 3) if (![i, i + 1, i + 2].some(j => -p.getZ(j) > f.post[0] && p.getY(j) > f.post[1] || p.getY(j) > f.rear)) keep.push(i, i + 1, i + 2);
    return [g.setIndex(keep), ...mats];
  });
  return { parts, clear, rail: f.rail, sight: f.sight, muzzle: -f.grip, aimZ: f.aimZ };
}
export async function loadFile(name) {
  // Plain <img> textures: the default loader fetches blob: addresses, which strict pages block.
  const loader = new GLTFLoader().register(p => { p.textureLoader = new THREE.TextureLoader(p.options.manager); return { name: 'img-textures' }; });
  return loader.parseAsync(await modelFile(name), '');
}
/** Starts loading. Until a file arrives (or if it fails) the block version is used. */
export async function loadGunModels() {
const extra = Object.entries(PACKED).map(async ([id, f]) => { try { loaded.set(+id, unpack(await loadFile(f.file), f)); } catch { console.info(`${f.file} is not installed, so that gun uses its built-in shape.`); } });
  await Promise.all(extra.concat(Object.entries(FILES).map(async ([id, f]) => {
    try { loaded.set(+id, prepare(await loadFile(f.file), f)); } catch (e) { console.warn(`Could not load ${f.file}`, e); }
  })));
}
export function gunModel(id, optic = false, lite = false) {
  const m = loaded.get(id);
  if (!m) return null;
  const g = new THREE.Group();
  for (const [geo, shiny, plain] of lite && m.far ? m.far : optic ? m.clear : m.parts) g.add(new THREE.Mesh(geo, lite ? plain : shiny));
  Object.assign(g.userData, { sight: m.sight, muzzle: m.muzzle, aimZ: m.aimZ, rail: m.rail, bore: m.bore ?? 0.075 });
  return g;
}
