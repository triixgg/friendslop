// The players you see: one skinned model per team, posed every frame from how they are moving. No canned animations.
import { GRIPS } from './grips.js';
import { WEAPONS, oneHanded } from '../shared/weapons.js';
import * as THREE from 'three';
import { gun, label } from './models.js';
import { frag } from './arsenal.js';
import { camoFrom, tint } from './skin.js';
import { loadFile } from './gunmodels.js';

const BAKED = [0x2fb8a6, 0xf0923e];                             // the two suit colours the model file comes with
export const TEAM_COLORS = [...BAKED];
/** Dress both teams in these colours, given as '#rrggbb'. */
export function setTeamColors(...list) {
  list.forEach((c, i) => { TEAM_COLORS[i] = parseInt(c.slice(1), 16); tint(i, TEAM_COLORS[i]); }); model?.materials.forEach((m, i) => { if (m.team !== TEAM_COLORS[i]) dye(m, i); });
}
/** The file's two textures differ only where the suit is, and by how much says how strongly each pixel is dyed. So any other colour can be worked out from them. */
let suits = null;
function dye(m, i) {
  m.team = TEAM_COLORS[i]; suits ??= model.suits.map(t => { const c = document.createElement('canvas'); c.width = t.image.width; c.height = t.image.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(t.image, 0, 0); return g.getImageData(0, 0, c.width, c.height); });
  const [p, q] = suits.map(s => s.data), rgb = h => [h >> 16, h >> 8 & 255, h & 255], a = rgb(BAKED[0]), b = rgb(BAKED[1]), d = a.map((v, k) => v - b[k]), n = d.reduce((s, v) => s + v * v, 0), to = rgb(m.team).map((v, k) => v - a[k]);
  const out = new ImageData(suits[0].width, suits[0].height), o = out.data; for (let k = 0; k < o.length; k += 4) { const w = Math.max(0, ((p[k] - q[k]) * d[0] + (p[k + 1] - q[k + 1]) * d[1] + (p[k + 2] - q[k + 2]) * d[2]) / n); for (let j = 0; j < 3; j++) o[k + j] = p[k + j] + (w < .03 ? 0 : w * to[j]); o[k + 3] = p[k + 3]; }
  const c = document.createElement('canvas'); c.width = out.width; c.height = out.height; c.getContext('2d').putImageData(out, 0, 0); const from = model.suits[i], t = new THREE.CanvasTexture(c); for (const k of ['flipY', 'wrapS', 'wrapT', 'colorSpace']) t[k] = from[k]; t.anisotropy = 4; if (m.map !== from) m.map.dispose(); m.map = t;
}
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), lerp = (a, b, k) => a + (b - a) * k, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const UP = V(0, 1, 0), DOWN = V(0, -1, 0), FRONT = V(0, 0, -1);
const A = V(), X = V(), Y = V(), Z = V(), T1 = V(), T2 = V(), POLE = V(), MID = V(), END = V(), D1 = V(), D2 = V(), H1 = V(), H2 = V(), PALM = V(), HAND = V(), HIP = V(), NECK = V();
/** A joint frame: sits at `at`, the limb runs along -y, and `front` says which way it is rolled. */
function frame(m, at, along, front) { Y.copy(along).negate().normalize(); X.crossVectors(Y, Z.copy(front).negate()).normalize(); Z.crossVectors(X, Y); return m.makeBasis(X, Y, Z).setPosition(at); }

/** A wrist that turns on one joint pinches like a twisted sweet wrapper. So the forearm gets extra joints, each taking a share of the turn. */
const TWISTS = 3;
function addTwists(geos, names, rest, len) {
  const back = {}; for (const s of ['R', 'L']) { back[s] = rest['lower' + s].clone().invert(); for (let i = 1; i <= TWISTS; i++) { names.push('twist' + i + s); rest['twist' + i + s] = rest['lower' + s].clone(); } }
  const index = Object.fromEntries(names.map((k, i) => [k, i])), done = new Set(), p = V();
  for (const g of geos) {
    if (done.has(g.attributes.skinWeight)) continue; done.add(g.attributes.skinWeight); const P = g.attributes.position, I = g.attributes.skinIndex, W = g.attributes.skinWeight, idx = new Uint16Array(P.count * 4), wt = new Float32Array(P.count * 4);
    for (let v = 0; v < P.count; v++) {
      const m = new Map(), put = (b, w) => m.set(b, (m.get(b) ?? 0) + w);
      for (let q = 0; q < 4; q++) { const w = W.getComponent(v, q), b = I.getComponent(v, q); if (!w) continue; const k = names[b]; if (!k.startsWith('lower')) { put(b, w); continue; }
        const s = k.at(-1), t = clamp((-p.fromBufferAttribute(P, v).applyMatrix4(back[s]).y / len - .08) / .84, 0, 1) * TWISTS, i = Math.min(TWISTS - 1, Math.floor(t)), f = t - i, at = n => n ? index['twist' + n + s] : b; put(at(i), w * (1 - f)); put(at(i + 1), w * f); }
      const top = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((n, x) => n + x[1], 0) || 1; top.forEach(([b, w], q) => { idx[v * 4 + q] = b; wt[v * 4 + q] = w / sum; });
    }
    const si = new THREE.BufferAttribute(idx, 4), sw = new THREE.BufferAttribute(wt, 4); for (const o of geos) if (o.attributes.skinWeight === W) { o.setAttribute('skinIndex', si); o.setAttribute('skinWeight', sw); } done.add(sw);
  }
}

/** The model's own wrists are little more than half as thick as its forearms. This fills them out, so the arm tapers gently into the hand,
    and spreads the bend of the wrist over a joint of its own, turned halfway, so the skin doesn't fold in on itself there. */
const WRIST = [[-.125, 0, 0], [-.09, .03, .029], [-.05, .0295, .028], [0, .0285, .0275], [.014, .029, .029], [.034, 0, 0]]; // metres past the wrist, then the least half-width across and through
function fillWrists(geos, names, rest, len, s) {
  const index = Object.fromEntries(names.map((k, i) => [k, i])), p = V(), seen = new Set(), back = rest['lower' + s].clone().invert(), arm = new RegExp('^(lower|twist|hand).*' + s + '$');
  for (const g of geos) {
    const P = g.attributes.position, I = g.attributes.skinIndex, W = g.attributes.skinWeight; if (seen.has(P)) continue; seen.add(P);
    const mine = []; for (let v = 0; v < P.count; v++) { let share = 0; for (let q = 0; q < 4; q++) if (arm.test(names[I.getComponent(v, q)])) share += W.getComponent(v, q); if (share < .5) continue; p.fromBufferAttribute(P, v).applyMatrix4(back); const t = -p.y - len; if (t > -.15 && t < .06) mine.push([v, t, p.x, p.y, p.z, share]); }
    // Measure the arm every 6 mm: its middle, and how far it reaches each way
    const rings = []; for (let t = -.15; t <= .06; t += .006) { let near = mine.filter(m => Math.abs(m[1] - t) < .007); if (near.length < 7) near = mine.filter(m => Math.abs(m[1] - t) < .013); if (near.length < 7) continue; const e = k => { const l = near.map(m => m[k]), a = Math.min(...l), b = Math.max(...l); return [(a + b) / 2, (b - a) / 2]; }; rings.push([t, ...e(2), ...e(4)]); }
    const read = (list, t) => { let i = 0; while (i < list.length - 2 && list[i + 1][0] < t) i++; const a = list[i], b = list[i + 1], f = clamp((t - a[0]) / (b[0] - a[0]), 0, 1); return a.map((x, k) => lerp(x, b[k], f)); };
    for (const [v, t, x, y, z, share] of mine) {
      const [, cx, hx, cz, hz] = read(rings, t), [, wx, wz] = read(WRIST, t); p.set(cx + (x - cx) * Math.max(1, wx / hx), y, cz + (z - cz) * Math.max(1, wz / hz)).applyMatrix4(rest['lower' + s]); P.setXYZ(v, p.x, p.y, p.z);
      const k = clamp((t + .04) / .065, 0, 1) * 2, m = new Map(), put = (b, w) => w && m.set(b, (m.get(b) ?? 0) + w); if (k <= 0 || k >= 2) continue;
      for (let q = 0; q < 4; q++) if (!arm.test(names[I.getComponent(v, q)])) put(I.getComponent(v, q), W.getComponent(v, q));
      put(index['twist' + TWISTS + s], share * Math.max(0, 1 - k)); put(index['wrist' + s], share * (1 - Math.abs(1 - k))); put(index['hand' + s], share * Math.max(0, k - 1));
      const top = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((n, a) => n + a[1], 0); for (let q = 0; q < 4; q++) { I.setComponent(v, q, top[q]?.[0] ?? 0); W.setComponent(v, q, (top[q]?.[1] ?? 0) / sum); }
    }
  }
}

/** The file moves all four fingers as one slab. This finds each finger in the mesh and gives it three joints of its own, so hands can really close on things.
    Returns, per side, the fingers in order across the hand: where each starts (in the hand's own space) and how long its three parts are. */
const PARTS = [.48, .29, .23];
function addFingers(geos, names, rest, j) {
  const g = geos[0], P = g.attributes.position, I = g.attributes.skinIndex, W = g.attributes.skinWeight, ix = g.index.array, all = {}, v = V();
  for (const [s, side] of SIDES) {
    const O = j['knuckle' + s], along = j['tip' + s].clone().sub(O).normalize(), face = V(-side, 0, -.12).addScaledVector(along, side * along.x + .12 * along.z).normalize(), across = V().crossVectors(along, face), own = new RegExp('^(hand|fingers|tips).*' + s + '$'), pts = new Map(), same = new Map(), up = new Map();
    for (let i = 0; i < P.count; i++) { let share = 0, thumb = 0; for (let q = 0; q < 4; q++) { const k = names[I.getComponent(i, q)], w = W.getComponent(i, q); if (own.test(k)) share += w; else if (k === 'thumb' + s) thumb += w; } if (share < .5) continue; v.fromBufferAttribute(P, i).sub(O); const t = v.dot(along); if (t > -.012 && thumb < .1) pts.set(i, { t, x: v.dot(across), at: v.clone().add(O), share }); }
    // Past the webbing the fingers are four separate tubes
    const top = i => { while (up.get(i) !== i) i = up.get(i); return i; }, twin = new Map(); for (const [i, o] of pts) if (o.t > .02) { const k = o.at.toArray().map(n => Math.round(n * 3000)).join(); if (!same.has(k)) same.set(k, i); twin.set(i, same.get(k)); up.set(same.get(k), same.get(k)); }
    for (let i = 0; i < ix.length; i += 3) { const q = [ix[i], ix[i + 1], ix[i + 2]].filter(n => twin.has(n)).map(n => top(twin.get(n))); for (let k = 1; k < q.length; k++) up.set(top(q[k]), top(q[0])); }
    const tubes = new Map(); for (const i of twin.keys()) { const k = top(twin.get(i)); if (!tubes.has(k)) tubes.set(k, []); tubes.get(k).push(pts.get(i)); }
    const middle = l => l.reduce((n, o) => n.add(o.at), V()).divideScalar(l.length), back = rest['hand' + s].clone().invert();
    const list = [...tubes.values()].filter(l => l.length > 40).map(l => {
      const far = Math.max(...l.map(o => o.t)), a = middle(l.filter(o => o.t < .034)), b = middle(l.filter(o => o.t > far - .008)), d = b.clone().sub(a).normalize(), start = a.clone().addScaledVector(d, -.02), long = b.distanceTo(start) + .003;
      return { l: new Set(l), start, d, long, x: l.reduce((n, o) => n + o.x, 0) / l.length, len: PARTS.map(k => k * long) };
    });
    if (list.length !== 4) throw Error('expected four fingers, found ' + list.length);
    const thumbX = v.copy(j['thumb' + s]).sub(O).dot(across); list.sort((a, b) => (b.x - a.x) * Math.sign(thumbX)); // index finger first
    list.forEach((f, n) => { const at = f.start.clone(); f.bone = []; for (let k = 0; k < 3; k++) { const name = 'finger' + n + k + s; f.bone.push(names.length); names.push(name); rest[name] = frame(new THREE.Matrix4(), at, f.d, face); at.addScaledVector(f.d, f.len[k]); } });
    for (const [i, o] of pts) {
      const m = new Map(), put = (b, w) => w > 0 && m.set(b, (m.get(b) ?? 0) + w); for (let q = 0; q < 4; q++) if (!own.test(names[I.getComponent(i, q)])) put(I.getComponent(i, q), W.getComponent(i, q));
      const mine = list.find(f => f.l.has(o)), near = mine ? [[mine, 1]] : list.map(f => [f, 1 / (.002 + v.copy(o.at).sub(f.start).cross(f.d).length()) ** 3]).sort((a, b) => b[1] - a[1]).slice(0, 2), sum = near.reduce((n, a) => n + a[1], 0);
      for (const [f, k] of near) { const w = o.share * k / sum, u = v.copy(o.at).sub(f.start).dot(f.d), step = (at, soft) => clamp((u - at) / soft / 2 + .5, 0, 1), a = step(.002, .01), b = step(f.len[0], .006), c = step(f.len[0] + f.len[1], .005); put(names.indexOf('hand' + s), w * (1 - a)); put(f.bone[0], w * a * (1 - b)); put(f.bone[1], w * a * b * (1 - c)); put(f.bone[2], w * a * b * c); }
      const best = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4), t = best.reduce((n, a) => n + a[1], 0); for (let q = 0; q < 4; q++) { I.setComponent(i, q, best[q]?.[0] ?? 0); W.setComponent(i, q, (best[q]?.[1] ?? 0) / t); }
    }
    all[s] = list.map(f => ({ at: f.start.clone().applyMatrix4(back), len: f.len }));
  }
  return all;
}

let model = null; // { geometry, materials, rest, len, inverse }
export async function loadRunner(tries = 4) {
  try {
    const g = await loadFile('runner.glb'), meshes = []; g.scene.traverse(o => { if (o.isMesh) meshes.push(o); });
    const { joints, bones } = g.scene.getObjectByName('runner').userData, j = Object.fromEntries(Object.entries(joints).map(([k, p]) => [k, V(...p)])), names = Object.keys(bones), rest = {};
    for (const k of names) {
      const at = j[bones[k][0]], along = j[bones[k][1]].clone().sub(at), side = k.endsWith('R') ? 1 : -1, foot = k.startsWith('foot'), hand = /^(hand|fingers|tips|thumb)/.test(k), trunk = /^(pelvis|spine|chest|head)$/.test(k);
      if (foot) along.y = 0; rest[k] = frame(new THREE.Matrix4(), at, trunk ? DOWN : along, foot ? UP : hand ? T1.set(-side, 0, -.12) : FRONT);
    }
    addTwists(meshes.map(o => o.geometry), names, rest, j.elbowL.distanceTo(j.wristL));
    const roll = {}; for (const [s, side] of SIDES) { // how far the palm is turned from the elbow's front when the arm hangs at rest
      const d = j['wrist' + s].clone().sub(j['elbow' + s]).normalize(), h = j['knuckle' + s].clone().sub(j['wrist' + s]).normalize(), palm = V(-side, 0, -.12), a = FRONT.clone().addScaledVector(d, -FRONT.dot(d)).normalize(), b = palm.clone().addScaledVector(d, -palm.dot(d)).normalize();
      roll[s] = Math.atan2(V().crossVectors(a, b).dot(d), a.dot(b)); names.push('wrist' + s); rest['wrist' + s] = frame(new THREE.Matrix4(), j['wrist' + s], d.add(h).normalize(), palm);
    }
    for (const s of ['L', 'R']) fillWrists(meshes.map(o => o.geometry), names, rest, j['elbow' + s].distanceTo(j['wrist' + s]), s);
    const fingers = addFingers(meshes.map(o => o.geometry), names, rest, j);
    const materials = meshes.map(o => new THREE.MeshLambertMaterial({ map: o.material.map, alphaTest: .4, side: THREE.DoubleSide })); for (const m of materials) m.map.anisotropy = 4;
    const span = (a, b) => j[a].distanceTo(j[b]), local = (k, p) => p.clone().applyMatrix4(rest[k].clone().invert());
    model = { roll, fingers, suits: materials.map(m => m.map), geometry: meshes[0].geometry, far: meshes[1].geometry, materials, names, inverse: names.map(k => rest[k].clone().invert()), torso: j.chest.distanceTo(j.pelvis),
      thigh: (span('hipR', 'kneeR') + span('hipL', 'kneeL')) / 2, shin: (span('kneeR', 'ankleR') + span('kneeL', 'ankleL')) / 2, upper: span('armR', 'elbowR'), lower: span('elbowR', 'wristR'), ankle: joints.ankleR[1], bone: { finger: span('knuckleL', 'midL'), thumb: span(bones.thumbL[0], bones.thumbL[1]) },
      hip: { R: local('pelvis', j.hipR), L: local('pelvis', j.hipL) }, arm: { R: local('chest', j.armR), L: local('chest', j.armL) }, knuckle: { R: local('handR', j.knuckleR), L: local('handL', j.knuckleL) }, thumb: { R: local('handR', j.thumbR), L: local('handL', j.thumbL) } };
    materials.forEach((m, i) => { m.team = BAKED[i]; if (TEAM_COLORS[i] !== BAKED[i]) dye(m, i); });
  } catch (e) { console.warn('Could not load the player model', e); if (tries > 1) setTimeout(() => loadRunner(tries - 1), 1500); }
}
/** Two-bone reach: fills MID, END, the limb directions and which way each half is rolled. bend: 1 for elbows, -1 for knees. */
function reach(from, target, l1, l2, pole, bend) {
  A.copy(target).sub(from); const d = clamp(A.length(), Math.abs(l1 - l2) + .03, (l1 + l2) * .997); A.normalize(); END.copy(from).addScaledVector(A, d);
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)); T1.copy(pole).addScaledVector(A, -pole.dot(A)).normalize(); MID.copy(from).addScaledVector(A, a).addScaledVector(T1, h);
  D1.copy(MID).sub(from).normalize(); D2.copy(END).sub(MID).normalize(); const c = D1.dot(D2), s = Math.sqrt(Math.max(0, 1 - c * c));
  H1.copy(T1).addScaledVector(D1, -T1.dot(D1)).normalize().multiplyScalar(-bend); H2.copy(H1).multiplyScalar(c).addScaledVector(D1, -s * bend);
}

export class Character {
  constructor(name, team, friendly) {
    const r = this.root = new THREE.Group(); this.team = team;
    this.hold = new THREE.Group(); r.add(this.hold); if (model) this.dress(); else r.add(this.stand = new THREE.Mesh(new THREE.CapsuleGeometry(.24, 1.2, 4, 10).translate(0, .85, 0), new THREE.MeshLambertMaterial({ color: TEAM_COLORS[team] })));
    if (friendly) { this.tag = label(name, '#c9fff4'); r.add(this.tag); }
    this.bubble = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .18, depthWrite: false })); r.add(this.bubble);
    this.weapon = -1; this.phase = this.aim = 0; this.run = this.air = this.slide = this.hips = this.lx = this.lz = 0; this.dir = [0, -1];
  }
  dress() {
    this.bones = {}; const list = model.names.map((k, i) => { const b = this.bones[k] = new THREE.Bone(); b.matrixAutoUpdate = false; b.matrix.copy(model.inverse[i]).invert(); this.root.add(b); return b; });
    const m = this.mesh = new THREE.SkinnedMesh(model.geometry, model.materials[this.team]); m.boundingSphere = new THREE.Sphere(V(0, .9, 0), 1.5); m.bind(this.skeleton = new THREE.Skeleton(list, model.inverse), new THREE.Matrix4()); this.root.add(m);
    if (this.stand) { this.root.remove(this.stand); this.stand.geometry.dispose(); this.stand.material.dispose(); this.stand = null; }
  }
  /** Shows the parts of the body that are behind something, as a flat shape in team color. */
  ghost(on) {
    if (on && !this.shade && this.mesh) { const m = this.shade = new THREE.SkinnedMesh(this.mesh.geometry, new THREE.MeshBasicMaterial({ color: new THREE.Color(TEAM_COLORS[this.team]).lerp(new THREE.Color(0xffffff), .15).multiplyScalar(1.8), transparent: true, opacity: .85, depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -60 })); m.boundingSphere = this.mesh.boundingSphere; m.renderOrder = 50; m.bind(this.skeleton, new THREE.Matrix4()); this.root.add(m); }
    if (this.shade) this.shade.visible = on;
  }
  set(k, at, along, front) { return frame(this.bones[k].matrix, at, along, front); }
  /** flags: { ground, slide, shield, vx, vz, work: { at, grip } } with the velocity in world space; work is the bomb they have their hands on */
  update(e, dt, speed, flags) {
    const job = flags.work; if (job) e = { ...e, pitch: -.75 }; this.job = job; // kneeling over the bomb: look at it, not where the aim points
    const r = this.root, k = q => 1 - Math.exp(-q * dt); r.position.set(e.x, e.y, e.z); r.rotation.y = e.yaw;
    // Which way are the legs going, seen from the body? x is right, z is back.
    const s = Math.sin(e.yaw), c = Math.cos(e.yaw), vx = (flags.vx ?? 0) * c - (flags.vz ?? 0) * s, vz = (flags.vx ?? 0) * s + (flags.vz ?? 0) * c, v = Math.hypot(vx, vz);
    if (v > .6) { const q = k(14), x = lerp(this.dir[0], vx / v, q), z = lerp(this.dir[1], vz / v, q), l = Math.hypot(x, z) || 1; this.dir = [x / l, z / l]; }
    const [dx, dz] = this.dir, low = clamp((1.75 - e.h) / .65, 0, 1);
    this.run += ((flags.ground ? Math.min(1, speed / 7) : this.run) - this.run) * k(12); this.air += ((flags.ground ? 0 : 1) - this.air) * k(11); this.slide += ((flags.slide ? 1 : 0) - this.slide) * k(12);
    const run = this.run, air = this.air, sl = this.slide, back = dz > .25;
    // Hips swing towards the direction of travel while the chest keeps facing the aim.
    const want = v > .6 ? clamp(Math.atan2(back ? dx : -dx, Math.abs(dz) + .001), -1.1, 1.1) * .75 * run : 0; this.hips += (want - this.hips) * k(12);
    const reachOut = lerp(.12, .6, run) * (1 - low * .45); if (flags.ground && !flags.slide) this.phase += speed * dt * Math.PI / (2 * reachOut);
    const bounce = Math.abs(Math.sin(this.phase)) * .05 * run * (1 - air);

    // Spine: neck height follows the hit shape; the hips take up whatever is left.
    if (!this.mesh && model) this.dress();
    const TORSO = model?.torso ?? .5, neckY = e.h - .31 - run * .03 * (1 - low) + bounce * .6, hipY = lerp(lerp(.9, .5, low), .25, sl) - run * .05 * (1 - low) + bounce, rise = neckY - hipY, len = clamp(rise * 1.1, TORSO * .82, TORSO * 1.03);
    const tilt = Math.acos(clamp(rise / len, -1, 1)), lean = Math.max(tilt * (1 - sl), .07 + .2 * run);
    this.lx += (dx * .16 * run * (1 - sl) - this.lx) * k(9); this.lz += (dz * .12 * run * (1 - sl) - this.lz) * k(9);
    const pitch = lerp(-lean + this.lz * .6, .62, sl), neckZ = -Math.sin(-pitch) * len * .31 - .02;
    NECK.set(this.lx * .35, neckY, neckZ); HIP.set(-this.lx * .5, hipY, neckZ + Math.sin(-pitch) * len);
    this.hold.position.set(this.lx * .35, neckY - .01, neckZ - .02); this.hold.rotation.set(e.pitch, 0, Math.sin(this.phase) * .025 * run);
    this.aim += ((flags.ads ? 1 : 0) - this.aim) * k(14); const up = this.aim, y = lerp(READY[1], GRIP[1], up); this.hold.position.y += y; this.hold.rotation.x -= .1 * (1 - up); this.hold.rotation.y = .1 * (1 - up);
    this.hold.translateX(lerp(READY[0], GRIP[0], up)).translateZ(lerp(READY[2], GRIP[2], up) + (e.weapon === 3 ? .055 : e.weapon === 4 ? .075 : 0)); // the pump and the machine gun are a long reach

    // Running with nothing to shoot at: a big gun comes down to the waist, pointing at the ground and across the body; a small one goes straight up in the right hand while the left arm swings.
    this.carry = (this.carry ?? 0) + ((speed > 6.1 && !flags.busy && !flags.slide && !job && low < .4 ? 1 : 0) - (this.carry ?? 0)) * k(flags.busy ? 26 : 9);
    const q = this.carry * this.carry * (3 - 2 * this.carry), one = q > .001 && !flags.frag && !flags.climb?.k && oneHanded(WEAPONS[e.weapon]);
    this.free = one ? { k: q, at: [-.27, neckY - .4 + Math.cos(this.phase) * .05, neckZ - .1 + Math.cos(this.phase) * .24] } : null;
    if (one) { this.hold.position.lerp(A.set(this.lx * .35 + .2, neckY - .1, neckZ - .27), q); this.hold.rotation.x = lerp(this.hold.rotation.x, 1.42, q); this.hold.rotation.y *= 1 - q; }
    else if (q > .001) { this.hold.position.x -= .02 * q; this.hold.position.y -= .13 * q; this.hold.position.z += .02 * q; this.hold.rotation.x = lerp(this.hold.rotation.x, -.62, q); this.hold.rotation.y += .55 * q; }
    if (flags.frag) { this.hold.position.set(this.lx * .35 + .3, neckY + .1, neckZ - .2); this.hold.rotation.set(e.pitch * .6 + .25, .1, -.2); } // up beside the head, ready to throw
    if (flags.climb?.k) { this.hold.updateMatrix(); const k2 = flags.climb.k, to = V(.05, neckY - .22, neckZ + .2); this.grip ??= this.weapon === 'frag' ? FRAG_UP : this.gun && gripOf(this.gun, this.weapon); this.carried = this.grip && { L: moved(this.grip.L, this.hold.matrix), R: moved(this.grip.R, this.hold.matrix) }; this.hold.position.lerp(to, k2); this.hold.quaternion.slerp(SLUNG, k2); } // both hands are needed, so the gun swings onto the back
    if (job) { this.hold.position.set(.05, neckY - .22, neckZ + .2); this.hold.rotation.set(.5, Math.PI / 2, 0, 'YXZ'); this.hold.rotation.order = 'XYZ'; } // the gun hangs across the back
    const held = flags.frag ? 'frag' : e.weapon, skin = camoFrom(this.skins, e.weapon, this.team); if (held !== this.weapon || skin !== this.skin) { this.weapon = held; this.skin = skin; this.hold.clear(); const g = held === 'frag' ? frag(true) : gun(e.weapon, 'iron', true, skin); if (held === 'frag') g.scale.setScalar(1.45); // a little large, so it reads from across the street
      this.hold.add(g); this.gun = g; this.grip = null; }
    if (this.mesh) { this.mesh.geometry = flags.far ? model.far : model.geometry; this.pose(e, { run, air, sl, low, dx, dz, reach: reachOut, bounce, climb: flags.climb }); }
    this.bubble.visible = !!flags.shield; this.bubble.position.y = e.h / 2; this.bubble.scale.set(.6, e.h * .62, .6);
    if (this.tag) this.tag.position.y = e.h + .32;
  }
  pose(e, { run, air, sl, low, dx, dz, reach: far, bounce, climb }) {
    const { hips, bones } = this, twist = Math.sin(this.phase) * .1 * run;
    // Trunk: hips face where the feet are going, the chest is turned side-on behind the gun.
    const spine = D1.copy(HIP).sub(NECK).normalize(), blade = -.42 + twist + hips * .2; T2.copy(DOWN).lerp(spine, .55).normalize();
    this.set('pelvis', HIP, T2, H1.set(-Math.sin(hips - twist), 0, -Math.cos(hips - twist))); this.set('spine', MID.copy(NECK).lerp(HIP, .58), spine, H1.set(-Math.sin((hips + blade) / 2), 0, -Math.cos((hips + blade) / 2))); this.set('chest', NECK, spine, H1.set(-Math.sin(blade), 0, -Math.cos(blade)));
    const nod = e.pitch * .75; this.set('head', MID.set(this.lx * .4 + .018 * this.aim, e.h - .262 + bounce * .4, NECK.z - .03), A.set(-this.lx * .25 - .15 * this.aim, -Math.cos(nod), Math.sin(nod)), H1.set(.05, Math.sin(nod), -Math.cos(nod))); // cheek down on the stock

    // Arms: both hands go to the gun, elbows down and out.
    this.grip ??= this.weapon === 'frag' ? FRAG_UP : gripOf(this.gun, this.weapon); this.hold.updateMatrix(); let at = this.hold.matrix, grip = this.grip; if (this.job) { this.root.updateMatrix(); at = WORK.copy(this.root.matrix).invert().multiply(this.job.at); grip = this.job.grip; } if (climb?.k && this.carried) { this.root.updateMatrix(); at = IDENTITY; const h = ROOT.copy(this.root.matrix).invert().multiply(climb.at), g = ledgeGrip(climb.up, clamp((h.elements[13] - e.h - .35) * 3, 0, 1)); grip = {}; for (const [s] of SIDES) { const from = T2.copy(model.arm[s]).applyMatrix4(bones.chest.matrix).toArray(), on = moved(g[s], h); on.palm = within(on.palm, from, model.upper + model.lower); grip[s] = between(this.carried[s], on, climb.k); } }
    if (this.free) { const { k, at: palm } = this.free, h = at; at = IDENTITY; grip = { R: moved(grip.R, h), L: between(moved(grip.L, h), { palm, along: [.12, .35, -.93], face: [.96, -.15, .1], thumb: [.2, .6, -.75], fingers: fist(1, 1.3) }, k) }; }
    for (const [s, side] of SIDES) setArm(bones, s, T2.copy(model.arm[s]).applyMatrix4(bones.chest.matrix), at, grip[s], side < 0 && grip.L.under ? inLine(T2, at, grip.L) : POLE.set(side * lerp(side < 0 ? .8 : 1.1, side < 0 ? .5 : .75, this.aim), -1, .25));

    // Legs: put each foot somewhere, then solve the knee.
    const hs = Math.sin(hips), hc = Math.cos(hips), fx = -hs, fz = -hc; // where the hips point
    for (const [s, side] of SIDES) {
      const p = this.phase + (side > 0 ? Math.PI : 0), swing = Math.cos(p), lift = Math.max(0, -Math.sin(p)), wide = side * lerp(.12, .075, run), front = side < 0;
      // running: planted foot travels back under the body, then folds up and whips forward
      const along = swing * far - far * .18 * run, stance = front ? .14 : -.16;
      let x = wide * hc + dx * along * run + fx * stance * (1 - run), z = -wide * hs + dz * along * run + fz * stance * (1 - run), y = model.ankle + lift * lerp(.06, .34, run) * (1 - low * .5) * Math.min(1, run * 3) + Math.max(0, -swing) * .1 * run;
      x = lerp(x, wide * hc + dx * (front ? .3 : -.34), air); z = lerp(z, -wide * hs + dz * (front ? .3 : -.34), air); y = lerp(y, front ? .34 : .2, air);
      x = lerp(x, side * .13 + dx * (front ? .78 : .32), sl); z = lerp(z, dz * (front ? .78 : .32) - .05, sl); y = lerp(y, front ? .14 : model.ankle, sl);
      if (climb?.k) { const k = climb.k, kick = Math.sin(climb.step + (side > 0 ? Math.PI : 0)), over = climb.up * climb.up; x = lerp(x, side * .13, k); z = lerp(z, lerp(-.27 + Math.max(0, -kick) * .12, front ? -.3 : .12, over), k); y = lerp(y, lerp(.28 + kick * .2, front ? .42 : .12, over), k); } // feet walk up the wall, then the left knee comes over the edge
      const from = T2.copy(model.hip[s]).applyMatrix4(bones.pelvis.matrix); reach(from, POINT.set(x, y, z), model.thigh, model.shin, POLE.set(fx + side * .16, sl * .9, fz), -1);
      this.set('thigh' + s, from, D1, H1); this.set('shin' + s, MID, D2, H2);
      const toe = lerp(-lift * .75 * run - Math.max(0, -swing) * .55 * run + Math.max(0, swing) * .22 * run, -.5, air) * (1 - sl) + sl * (front ? .75 : .1), turn = hips - side * .16, ct = Math.cos(toe), st = Math.sin(toe);
      this.set('foot' + s, END, A.set(-Math.sin(turn) * ct, st, -Math.cos(turn) * ct), POLE.set(Math.sin(turn) * st, ct, Math.cos(turn) * st));
    }
  }
  dispose() { this.shade?.material.dispose(); this.skeleton?.dispose(); this.bubble.geometry.dispose(); this.bubble.material.dispose(); if (this.stand) { this.stand.geometry.dispose(); this.stand.material.dispose(); } if (this.tag) { this.tag.material.map.dispose(); this.tag.material.dispose(); } }
}
const WORK = new THREE.Matrix4(), POINT = V(), SIDES = [['L', -1], ['R', 1]], GRIP = [.075, -.01, -.2], READY = [.11, -.18, -.19]; // at the shoulder while aiming, otherwise lower across the chest with both elbows bent

/* How a gun is held, in the gun's own space: x right, y up, -z forward.
   palm: middle of the palm · along: wrist to knuckles · face: where the palm looks · fingers: how far each part of each finger is bent, index finger first · thumb: where it points
   under: which way the fingers cross beneath the barrel, if not straight on from the hand */
const TRIGGER = { palm: [.028, -.036, .004], along: [-.08, .04, -1], face: [-1, -.05, .05], thumb: [-.55, -.12, -.85] };
/** Round the grenade with the right hand, the left at its pin. */
const FRAG_GRIP = { get R() { return { palm: [.041, -.006, .012], along: [-.12, .1, -.98], face: [-.98, -.02, -.12], fingers: fist(1.12, 1.2), thumb: [-.62, .35, -.7] }; }, get L() { return { palm: [-.062, .012, .05], along: [.42, .42, -.8], face: [.8, -.1, .4], fingers: fist(.8, 1.2, [.35, .6, .4]), thumb: [.62, .35, -.7] }; } };
/** The same as others see it: the throwing hand up, the other arm out in front for balance. */
const FRAG_UP = { get R() { return { ...FRAG_GRIP.R, palm: [.058, -.008, .02], fingers: fist(.85, 1.1) }; }, get L() { return { palm: [-.4, -.2, -.24], along: [.25, .15, -.95], face: [.35, -.9, 0], fingers: fist(.25, .35), thumb: [.75, .1, -.6] }; } };
const fist = (a, b, index) => [0, 1, 2, 3].map(n => n || !index ? [a, a + b * .7, a + b * 1.15] : index), BESIDE = [-.12, .04, .22]; // the trigger finger lies along the gun, by the trigger
/** Where both hands go on a weapon. The long guns' holds come from grips.js, fitted to each model by gripfit.js. */
/** For gripfit.js. */
export const fitting = () => ({ model, frame, TRIGGER, trigger: fist(1.25, 1.35, BESIDE) });
export function gripOf(g, id) {
  if (id === 'frag') return FRAG_GRIP;
  // Pistols: the firing hand sits high under the slide, and the free hand closes round the front of it with both thumbs forward.
  // The revolver's handle is further back, lower and thinner at the front, so both hands follow it there.
  if (id === 6) return { R: { fingers: fist(1.25, 1.5, [-.05, .1, .3]), palm: [.021, -.044, .08], along: [-.3, .06, -.95], face: [-.95, -.04, -.3], thumb: [-.62, .02, -.78] }, L: { fingers: fist(1.4, 1.5), palm: [-.031, -.066, .046], along: [.2, .3, -.93], face: [1, -.04, .2], thumb: [.16, .24, -.96] } };
  if (WEAPONS[id].slot) return { R: { fingers: fist(1.2, 1.5, BESIDE), palm: [.021, -.018, .024], along: [-.3, .06, -.95], face: [-.95, -.04, -.3], thumb: [-.62, .02, -.78] }, L: { fingers: fist(1.4, 1.5), palm: [-.031, -.04, -.012], along: [.2, .3, -.93], face: [1, -.04, .2], thumb: [.16, .24, -.96] } };
  return GRIPS[id];
}
/** Hands on the bomb, in the bomb's own space (its front is towards you, +z). carry: held by both sides. type: one steadies it, the other works the keypad. */
const CARRY = { L: { palm: [-.245, .05, .02], along: [.1, -.12, -1], face: [1, .06, .08], fingers: fist(.6, 1), thumb: [.3, .75, -.6] }, R: { palm: [.245, .05, .02], along: [-.1, -.12, -1], face: [-1, .06, .08], fingers: fist(.6, 1), thumb: [-.3, .75, -.6] } };
const TYPE = { palm: [-.035, .235, .125], along: [-.16, -.5, -.85], face: [.05, -.86, .5], fingers: [[.25, .35, .25], ...fist(1.15, 1.2).slice(1)], thumb: [-.75, -.35, -.55] };
export function bombGrip(typing, tap, side = 0) {
  if (!typing) return CARRY; const m = (a, b) => a.map((v, i) => Array.isArray(v) ? m(v, b[i]) : lerp(v, b[i], typing)), R = {}; for (const k in TYPE) R[k] = m(CARRY.R[k], TYPE[k]);
  R.palm = [R.palm[0] + side * .03 * typing, R.palm[1] - tap * .035 * typing, R.palm[2] - tap * .012 * typing]; return { L: CARRY.L, R };
}
/** Hands on a ledge, in the ledge's own space: y up, -z over the top of it. up: 0 hanging by the fingers, 1 pushing down on it with straight arms. wall: 1 while they are still on the wall below it. */
export function ledgeGrip(up, wall = 0) {
  const flat = (a, b) => a.map((v, i) => lerp(v, b[i], wall)), m = (a, b) => a.map((v, i) => lerp(v, b[i], up)), hand = side => ({ palm: m([side * .2, -.015, .035], [side * .2, .03, -.075]), along: m(flat([side * -.08, .8, -.6], [side * -.12, .98, -.12]), [side * -.3, -.05, -1]), face: m(flat([side * -.05, -.6, -.8], [0, -.12, -1]), [0, -1, .05]), fingers: fist(lerp(.5 - .38 * wall, .06, up), lerp(1.05 - .85 * wall, .12, up)), thumb: m([side * -.8, .5, -.35], [side * -.85, -.05, -.55]) });
  return { L: hand(-1), R: hand(1) };
}
const LONG = V(), ROOT = new THREE.Matrix4(), PART = { L: {}, R: {} }, SLUNG = new THREE.Quaternion().setFromEuler(new THREE.Euler(.5, Math.PI / 2, 0, 'YXZ')), IDENTITY = new THREE.Matrix4();
/** A grip in the space of the matrix h, given in the space h leads to. */
const moved = (g, h) => { const d = k => V(...g[k]).transformDirection(h).toArray(); return { ...g, palm: V(...g.palm).applyMatrix4(h).toArray(), along: d('along'), face: d('face'), thumb: d('thumb'), under: g.under && d('under') }; };
const between = (a, b, k) => { const m = (p, q) => p.map((v, i) => Array.isArray(v) ? m(v, q[i]) : lerp(v, q[i], k)); return { palm: m(a.palm, b.palm), along: m(a.along, b.along), face: m(a.face, b.face), thumb: m(a.thumb, b.thumb), fingers: m(a.fingers, b.fingers), under: k < .4 ? a.under : null }; };
/** Keeps a hand where an arm from this shoulder can reach, pointing the right way even when the ledge is still far above. */
const within = (palm, from, far) => { const d = V(palm[0] - from[0], palm[1] - from[1], palm[2] - from[2]), l = d.length(); return l <= far ? palm : d.multiplyScalar(far / l).add(V(...from)).toArray(); };
const put = (bones, k, at, along, front) => frame(bones[k].matrix, at, along, front);
/** Which way the elbow has to point for the forearm to run straight on into the hand. */
function inLine(from, h, g) { HAND.set(...g.along).transformDirection(h); return POLE.set(...g.palm).applyMatrix4(h).addScaledVector(HAND, -.045 - model.lower).addScaledVector(POINT.set(...g.palm).applyMatrix4(h).add(from), -.5).addScaledVector(UP, -.06); }
/** Poses one arm so its hand holds the gun whose matrix is h. */
export function setArm(bones, s, from, h, g, pole, long = 1) {
  HAND.set(...g.along).transformDirection(h); PALM.set(...g.face).transformDirection(h); PALM.addScaledVector(HAND, -PALM.dot(HAND)).normalize();
  POINT.set(...g.palm).applyMatrix4(h).addScaledVector(HAND, -.045); reach(from, POINT, model.upper, model.lower * long, pole, 1);
  put(bones, 'upper' + s, from, D1, H1); put(bones, 'lower' + s, MID, D2, H2.normalize()).scale(LONG.set(1, long, 1));
  // Turn from the elbow's roll to the hand's, a third at a time.
  X.copy(PALM).addScaledVector(D2, -PALM.dot(D2)).normalize(); let turn = Math.atan2(Y.crossVectors(H2.addScaledVector(D2, -H2.dot(D2)).normalize(), X).dot(D2), H2.dot(X)) - model.roll[s]; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); for (let i = 1; i <= TWISTS; i++) put(bones, 'twist' + i + s, MID, D2, T1.copy(H2).applyAxisAngle(D2, turn * i / TWISTS)).scale(LONG);
  put(bones, 'wrist' + s, END, T1.copy(D2).add(HAND).normalize(), PALM); const hand = put(bones, 'hand' + s, END, HAND, PALM), bend = (out, front, a) => { const c = Math.cos(a), q = Math.sin(a); out.copy(HAND).multiplyScalar(c).addScaledVector(PALM, q); front.copy(PALM).multiplyScalar(c).addScaledVector(HAND, -q); };
  if (g.under) { HAND.set(...g.under).transformDirection(h); PALM.set(0, 1, 0).transformDirection(h); } // fingers that close round the barrel, whichever way the hand points
  model.fingers[s].forEach((f, n) => { const a = g.fingers[n]; MID.copy(f.at).applyMatrix4(hand); for (let k = 0; k < 3; k++) { bend(D1, H1, a[k]); put(bones, 'finger' + n + k + s, MID, D1, H1); MID.addScaledVector(D1, f.len[k]); } });
  put(bones, 'thumb' + s, MID.copy(model.thumb[s]).applyMatrix4(hand), D1.set(...g.thumb).transformDirection(h), PALM);
}

const FOREARM = { L: [.27, .24, -.93], R: [-.22, .3, -.93] }, REACH = { L: 1.7, R: 1 }; // elbow to wrist, as you see it, and how much longer than life so the elbow stays off screen
/** Your own arms in first person: the same model with everything but the arms left out. */
export class Arms {
  constructor(team) { this.team = team; this.root = new THREE.Group(); this.reload = 0; }
  dress() {
    const { geometry: g, names, inverse } = model, arm = names.map(k => /^(upper|lower|twist|wrist|hand|finger|tips|thumb)/.test(k)), strongest = i => { let out = 0; for (let q = 0; q < 4; q++) if (!arm[g.attributes.skinIndex.getComponent(i, q)]) out += g.attributes.skinWeight.getComponent(i, q); return out < .001; }, idx = [];
    for (let i = 0; i < g.index.count; i += 3) { const t = [0, 1, 2].map(k => g.index.getX(i + k)); if (t.every(strongest)) idx.push(...t); }
    this.geometry = new THREE.BufferGeometry(); for (const k in g.attributes) this.geometry.setAttribute(k, g.attributes[k]); this.geometry.setIndex(idx); this.material = new THREE.MeshStandardMaterial({ map: model.materials[this.team].map, color: 0xc8c8c8, roughness: .85, metalness: 0, envMapIntensity: .3, side: THREE.DoubleSide });
    this.bones = {}; const list = names.map((k, i) => { const b = this.bones[k] = new THREE.Bone(); b.matrixAutoUpdate = false; b.matrix.copy(inverse[i]).invert(); this.root.add(b); return b; });
    this.mesh = new THREE.SkinnedMesh(this.geometry, this.material); this.mesh.frustumCulled = false; this.mesh.bind(this.skeleton = new THREE.Skeleton(list, inverse), new THREE.Matrix4()); this.root.add(this.mesh);
  }
  /** rig: the group holding the gun. away: 0 = both hands on the gun, 1 = the free hand is down fetching a magazine. drop: how far the free hand has let go altogether. */
  update(rig, g, id, away, drop = 0) {
    if (!model) return; if (!this.mesh) this.dress(); if (this.gun !== g) { this.gun = g; this.grip = null; } rig.updateMatrix(); const h = rig.matrix; this.grip ??= gripOf(g, id);
    for (const [s, side] of SIDES) {
      let k = this.grip[s]; if (side < 0 && away) k = { ...k, palm: [k.palm[0] - .03 * away, k.palm[1] + (-.17 - k.palm[1]) * away, k.palm[2] + (-.04 - k.palm[2]) * away] };
      if (side < 0 && drop > .98) { for (const n in this.bones) if (n.endsWith('L')) this.bones[n].matrix.makeScale(0, 0, 0); continue; } // out of view
      if (side < 0 && drop) k = { ...k, palm: [k.palm[0] - .25 * drop, k.palm[1] - .3 * drop, k.palm[2] + .5 * drop] };
      // Your shoulders are out of sight, so the arm is laid out from the hand back: the forearm keeps close to the line of the hand.
      const f = D1.set(...FOREARM[s]).normalize(), u = POLE.set(side * -.1, .8, -.6).normalize(), from = T2.set(...k.palm).applyMatrix4(h).addScaledVector(HAND.set(...k.along).transformDirection(h), -.045).addScaledVector(f, -model.lower * REACH[s]).addScaledVector(u, -model.upper); setArm(this.bones, s, from, h, k, POLE, REACH[s]);
    }
  }
  /** Both hands on the bomb, whose place in view is the matrix h. */
  bomb(h, grip) {
    if (!model) return; if (!this.mesh) this.dress();
    for (const [s, side] of SIDES) { const from = T2.set(side * .22, -.3, .1), far = POINT.set(...grip[s].palm).applyMatrix4(h).distanceTo(from); setArm(this.bones, s, from, h, grip[s], POLE.set(side * .8, -.5, .3), clamp((far * 1.03 - model.upper) / model.lower, 1.1, 3)); }   // the sleeve ends just past the elbow, so the forearm is long enough to keep the elbow off screen
  }
  /** Both hands on a ledge whose place in view is the matrix h. up: how far through the pull, k: how far the hands have come up from below. */
  climb(h, up, k, step) {
    if (!model) return; if (!this.mesh) this.dress(); const high = clamp((POINT.setFromMatrixPosition(h).length() - .58) * 4, 0, 1), g = ledgeGrip(up, high);
    for (const [s, side] of SIDES) {
      const from = [side * .24, -.34 - .1 * up, .1], on = moved(g[s], h), p = within(on.palm, [side * .2, -.1, 0], .78), short = Math.min(1, Math.hypot(...p.map((v, i) => v - on.palm[i])) * 2);
      p[2] = Math.min(p[2], -.36); p[1] = Math.min(Math.max(p[1], p[2] * .5), p[2] * -.42) + short * Math.sin(step + side * Math.PI / 2) * .045; // kept where you can see them work, wherever the edge is, and hand over hand until they reach it
      on.palm = [lerp(side * .3, p[0], k), lerp(-.62, p[1], k), lerp(-.3, p[2], k)]; const far = Math.hypot(...on.palm.map((v, i) => v - from[i])); setArm(this.bones, s, T2.set(...from), IDENTITY, on, POLE.set(side * .9, -.5, .3), clamp((far * 1.03 - model.upper) / model.lower, 1, 3));
    }
  }
  dispose() { this.skeleton?.dispose(); this.geometry?.dispose(); this.material?.dispose(); }
}
