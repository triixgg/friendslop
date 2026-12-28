// The players you see: one skinned model per team, posed every frame from how they are moving. No canned animations.
import * as THREE from 'three';
import { gun, label } from './models.js';
import { loadFile } from './gunmodels.js';

const BAKED = [0x2fb8a6, 0xf0923e];                             // the two suit colours the model file comes with
export const TEAM_COLORS = [...BAKED];
/** Dress both teams in these colours, given as '#rrggbb'. */
export function setTeamColors(...list) {
  list.forEach((c, i) => { TEAM_COLORS[i] = parseInt(c.slice(1), 16); }); model?.materials.forEach((m, i) => { if (m.team !== TEAM_COLORS[i]) dye(m, i); });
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
    const materials = meshes.map(o => new THREE.MeshLambertMaterial({ map: o.material.map, alphaTest: .4, side: THREE.DoubleSide })); for (const m of materials) m.map.anisotropy = 4;
    const span = (a, b) => j[a].distanceTo(j[b]), local = (k, p) => p.clone().applyMatrix4(rest[k].clone().invert());
    model = { roll, suits: materials.map(m => m.map), geometry: meshes[0].geometry, far: meshes[1].geometry, materials, names, inverse: names.map(k => rest[k].clone().invert()), torso: j.chest.distanceTo(j.pelvis),
      thigh: (span('hipR', 'kneeR') + span('hipL', 'kneeL')) / 2, shin: (span('kneeR', 'ankleR') + span('kneeL', 'ankleL')) / 2, upper: span('armR', 'elbowR'), lower: span('elbowR', 'wristR'), ankle: joints.ankleR[1], bone: { finger: span('knuckleL', 'midL'), tip: span(bones.tipsL[0], bones.tipsL[1]), thumb: span(bones.thumbL[0], bones.thumbL[1]) },
      hip: { R: local('pelvis', j.hipR), L: local('pelvis', j.hipL) }, arm: { R: local('chest', j.armR), L: local('chest', j.armL) }, knuckle: { R: local('handR', j.knuckleR), L: local('handL', j.knuckleL) }, mid: { R: local('fingersR', j.midR), L: local('fingersL', j.midL) }, thumb: { R: local('handR', j.thumbR), L: local('handL', j.thumbL) } };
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
  set(k, at, along, front) { return frame(this.bones[k].matrix, at, along, front); }
  /** flags: { ground, slide, shield, vx, vz } with the velocity in world space */
  update(e, dt, speed, flags) {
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
    this.hold.translateX(lerp(READY[0], GRIP[0], up)).translateZ(lerp(READY[2], GRIP[2], up) + (e.weapon === 3 ? .055 : 0)); // the pump is a long reach

    if (e.weapon !== this.weapon) { this.weapon = e.weapon; this.hold.clear(); const g = gun(e.weapon, 'iron', true); this.hold.add(g); this.gun = g; this.grip = null; }
    if (this.mesh) { this.mesh.geometry = flags.far ? model.far : model.geometry; this.pose(e, { run, air, sl, low, dx, dz, reach: reachOut, bounce }); }
    this.bubble.visible = !!flags.shield; this.bubble.position.y = e.h / 2; this.bubble.scale.set(.6, e.h * .62, .6);
    if (this.tag) this.tag.position.y = e.h + .32;
  }
  pose(e, { run, air, sl, low, dx, dz, reach: far, bounce }) {
    const { hips, bones } = this, twist = Math.sin(this.phase) * .1 * run;
    // Trunk: hips face where the feet are going, the chest is turned side-on behind the gun.
    const spine = D1.copy(HIP).sub(NECK).normalize(), blade = -.42 + twist + hips * .2; T2.copy(DOWN).lerp(spine, .55).normalize();
    this.set('pelvis', HIP, T2, H1.set(-Math.sin(hips - twist), 0, -Math.cos(hips - twist))); this.set('spine', MID.copy(NECK).lerp(HIP, .58), spine, H1.set(-Math.sin((hips + blade) / 2), 0, -Math.cos((hips + blade) / 2))); this.set('chest', NECK, spine, H1.set(-Math.sin(blade), 0, -Math.cos(blade)));
    const nod = e.pitch * .75; this.set('head', MID.set(this.lx * .4 + .018 * this.aim, e.h - .262 + bounce * .4, NECK.z - .03), A.set(-this.lx * .25 - .15 * this.aim, -Math.cos(nod), Math.sin(nod)), H1.set(.05, Math.sin(nod), -Math.cos(nod))); // cheek down on the stock

    // Arms: both hands go to the gun, elbows down and out.
    this.grip ??= gripOf(this.gun, e.weapon); this.hold.updateMatrix(); for (const [s, side] of SIDES) setArm(bones, s, T2.copy(model.arm[s]).applyMatrix4(bones.chest.matrix), this.hold.matrix, this.grip[s], POLE.set(side * lerp(side < 0 ? .8 : 1.1, side < 0 ? .5 : .75, this.aim), -1, .25));

    // Legs: put each foot somewhere, then solve the knee.
    const hs = Math.sin(hips), hc = Math.cos(hips), fx = -hs, fz = -hc; // where the hips point
    for (const [s, side] of SIDES) {
      const p = this.phase + (side > 0 ? Math.PI : 0), swing = Math.cos(p), lift = Math.max(0, -Math.sin(p)), wide = side * lerp(.12, .075, run), front = side < 0;
      // running: planted foot travels back under the body, then folds up and whips forward
      const along = swing * far - far * .18 * run, stance = front ? .14 : -.16;
      let x = wide * hc + dx * along * run + fx * stance * (1 - run), z = -wide * hs + dz * along * run + fz * stance * (1 - run), y = model.ankle + lift * lerp(.06, .34, run) * (1 - low * .5) * Math.min(1, run * 3) + Math.max(0, -swing) * .1 * run;
      x = lerp(x, wide * hc + dx * (front ? .3 : -.34), air); z = lerp(z, -wide * hs + dz * (front ? .3 : -.34), air); y = lerp(y, front ? .34 : .2, air);
      x = lerp(x, side * .13 + dx * (front ? .78 : .32), sl); z = lerp(z, dz * (front ? .78 : .32) - .05, sl); y = lerp(y, front ? .14 : model.ankle, sl);
      const from = T2.copy(model.hip[s]).applyMatrix4(bones.pelvis.matrix); reach(from, POINT.set(x, y, z), model.thigh, model.shin, POLE.set(fx + side * .16, sl * .9, fz), -1);
      this.set('thigh' + s, from, D1, H1); this.set('shin' + s, MID, D2, H2);
      const toe = lerp(-lift * .75 * run - Math.max(0, -swing) * .55 * run + Math.max(0, swing) * .22 * run, -.5, air) * (1 - sl) + sl * (front ? .75 : .1), turn = hips - side * .16, ct = Math.cos(toe), st = Math.sin(toe);
      this.set('foot' + s, END, A.set(-Math.sin(turn) * ct, st, -Math.cos(turn) * ct), POLE.set(Math.sin(turn) * st, ct, Math.cos(turn) * st));
    }
  }
  dispose() { this.skeleton?.dispose(); this.bubble.geometry.dispose(); this.bubble.material.dispose(); if (this.stand) { this.stand.geometry.dispose(); this.stand.material.dispose(); } if (this.tag) { this.tag.material.map.dispose(); this.tag.material.dispose(); } }
}
const POINT = V(), SIDES = [['L', -1], ['R', 1]], GRIP = [.075, -.01, -.2], READY = [.11, -.18, -.19]; // at the shoulder while aiming, otherwise lower across the chest with both elbows bent

/* How a gun is held, in the gun's own space: x right, y up, -z forward.
   palm: middle of the palm · along: wrist to knuckles · face: where the palm looks · curl: bend at the knuckles, then at the finger joints · thumb: where it points */
const TRIGGER = { palm: [.028, -.036, .004], along: [-.08, .04, -1], face: [-1, -.05, .05], curl: [1.25, 1.35], thumb: [-.55, -.12, -.85] };
const AHEAD = [.265, .27, .225, .352, .215];
const ray = new THREE.Raycaster(), grips = new Map(), FLESH = .0085; // half a finger's thickness
/** Works out the free hand's hold by feel: the palm goes flush under the handguard, then every joint bends until it touches the gun. */
export function gripOf(g, id) {
  // Pistols: the firing hand sits high under the slide, and the free hand closes round the front of it with both thumbs forward.
  if (id > 4) return { R: { palm: [.021, -.018, .024], along: [-.3, .06, -.95], face: [-.95, -.04, -.3], curl: [1.2, 1.5], thumb: [-.62, .02, -.78] }, L: { palm: [-.031, -.04, -.012], along: [.2, .3, -.93], face: [1, -.04, .2], curl: [1.4, 1.5], thumb: [.16, .24, -.96] } };
  if (grips.has(id)) return grips.get(id);
  const f = AHEAD[id]; g.updateWorldMatrix(true, true); const m = g.matrixWorld, inv = m.clone().invert(), feel = (o, d) => { ray.set(V(...o).applyMatrix4(m), V(...d).transformDirection(m)); return ray.intersectObject(g, true)[0]?.point.clone().applyMatrix4(inv); };
  let low = 1; for (const x of [-.01, 0, .01]) for (const z of [-.03, 0, .03]) low = Math.min(low, feel([x, -1, -f + z], [0, 1, 0])?.y ?? 1); if (low > .1) low = 0;
  // Outline of the gun where the hand is: how far it sticks out on each side, every 4 mm of height.
  const side = d => Array.from({ length: 40 }, (_, i) => Math.max(...[-.025, 0, .025].map(z => (feel([d, low + .002 + i * .004, -f + z], [-d, 0, 0])?.x ?? -9 * d) * d))), far = side(1), near = side(-1), at = (list, y) => y < low - FLESH * .7 ? -9 : list[Math.max(0, Math.round((y - low - .002) / .004))] ?? -9;
  const along = V(.74, .02, -.67).normalize(), face = V(.1, 1, .02); face.addScaledVector(along, -face.dot(along)).normalize();
  const wide = Math.max(...far.slice(0, 6), .012), palm = V(0, low - .017, -f), hand = new THREE.Matrix4(), joint = V();
  const place = () => { frame(hand, V().copy(palm).addScaledVector(along, -.045), along, face); joint.copy(model.knuckle.L).applyMatrix4(hand); }; place(); const tall = far.filter(v => v > -8).length * .004; palm.x += wide * .8 - clamp((.1 - tall) * .7, 0, .024) - joint.x; place(); // knuckles under the gun, so the fingers curve round its lower edge
  const dir = a => V().addScaledVector(along, Math.cos(a)).addScaledVector(face, Math.sin(a)), clear = (o, a, len) => { const d = dir(a); for (let t = .25; t <= 1; t += .15) { const y = o.y + d.y * len * t; if (o.x + d.x * len * t < at(far, y) + FLESH) return false; } return true; };
  const bend = (o, from, to, len) => { let a = from; while (a + .04 < to && clear(o, a + .04, len)) a += .04; return a; };
  const one = bend(joint, .1, 2.1, model.bone.finger), mid = joint.clone().addScaledVector(dir(one), model.bone.finger), two = bend(mid, one, one + 1.35, model.bone.tip);
  const root = V().copy(model.thumb.L).applyMatrix4(hand), rest = V(0, .3, -.95).normalize(), end = Math.max(at(near, root.y + .02), at(near, root.y + .01), .01) + FLESH; rest.x = clamp((-end - root.x) / model.bone.thumb, -.8, .8);
  const hold = { R: TRIGGER, L: { palm: palm.toArray(), along: along.toArray(), face: face.toArray(), curl: [one, two - one], thumb: rest.normalize().toArray() } }; grips.set(id, hold); return hold;
}
const LONG = V();
const put = (bones, k, at, along, front) => frame(bones[k].matrix, at, along, front);
/** Poses one arm so its hand holds the gun whose matrix is h. */
export function setArm(bones, s, from, h, g, pole, long = 1) {
  HAND.set(...g.along).transformDirection(h); PALM.set(...g.face).transformDirection(h); PALM.addScaledVector(HAND, -PALM.dot(HAND)).normalize();
  POINT.set(...g.palm).applyMatrix4(h).addScaledVector(HAND, -.045); reach(from, POINT, model.upper, model.lower * long, pole, 1);
  put(bones, 'upper' + s, from, D1, H1); put(bones, 'lower' + s, MID, D2, H2.normalize()).scale(LONG.set(1, long, 1));
  // Turn from the elbow's roll to the hand's, a third at a time.
  X.copy(PALM).addScaledVector(D2, -PALM.dot(D2)).normalize(); let turn = Math.atan2(Y.crossVectors(H2.addScaledVector(D2, -H2.dot(D2)).normalize(), X).dot(D2), H2.dot(X)) - model.roll[s]; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); for (let i = 1; i <= TWISTS; i++) put(bones, 'twist' + i + s, MID, D2, T1.copy(H2).applyAxisAngle(D2, turn * i / TWISTS)).scale(LONG);
  put(bones, 'wrist' + s, END, T1.copy(D2).add(HAND).normalize(), PALM); const hand = put(bones, 'hand' + s, END, HAND, PALM), bend = (out, front, a) => { const c = Math.cos(a), q = Math.sin(a); out.copy(HAND).multiplyScalar(c).addScaledVector(PALM, q); front.copy(PALM).multiplyScalar(c).addScaledVector(HAND, -q); };
  bend(D1, H1, g.curl[0]); const f = put(bones, 'fingers' + s, MID.copy(model.knuckle[s]).applyMatrix4(hand), D1, H1); bend(D1, H1, g.curl[0] + g.curl[1]); put(bones, 'tips' + s, MID.copy(model.mid[s]).applyMatrix4(f), D1, H1);
  put(bones, 'thumb' + s, MID.copy(model.thumb[s]).applyMatrix4(hand), D1.set(...g.thumb).transformDirection(h), PALM);
}

/** Your own arms in first person: the same model with everything but the arms left out. */
export class Arms {
  constructor(team) { this.team = team; this.root = new THREE.Group(); this.reload = 0; }
  dress() {
    const { geometry: g, names, inverse } = model, arm = names.map(k => /^(upper|lower|twist|wrist|hand|fingers|tips|thumb)/.test(k)), strongest = i => { let out = 0; for (let q = 0; q < 4; q++) if (!arm[g.attributes.skinIndex.getComponent(i, q)]) out += g.attributes.skinWeight.getComponent(i, q); return out < .001; }, idx = [];
    for (let i = 0; i < g.index.count; i += 3) { const t = [0, 1, 2].map(k => g.index.getX(i + k)); if (t.every(strongest)) idx.push(...t); }
    this.geometry = new THREE.BufferGeometry(); for (const k in g.attributes) this.geometry.setAttribute(k, g.attributes[k]); this.geometry.setIndex(idx); this.material = new THREE.MeshStandardMaterial({ map: model.materials[this.team].map, color: 0xc8c8c8, roughness: .85, metalness: 0, envMapIntensity: .3, side: THREE.DoubleSide });
    this.bones = {}; const list = names.map((k, i) => { const b = this.bones[k] = new THREE.Bone(); b.matrixAutoUpdate = false; b.matrix.copy(inverse[i]).invert(); this.root.add(b); return b; });
    this.mesh = new THREE.SkinnedMesh(this.geometry, this.material); this.mesh.frustumCulled = false; this.mesh.bind(this.skeleton = new THREE.Skeleton(list, inverse), new THREE.Matrix4()); this.root.add(this.mesh);
  }
  /** rig: the group holding the gun. aim: slides the free hand down a little, so fingertips never show in the sight. away: 0 = both hands on the gun, 1 = the free hand is down fetching a magazine. */
  update(rig, g, id, away, aim = 0) {
    if (!model) return; if (!this.mesh) this.dress(); if (this.gun !== g) { this.gun = g; this.grip = null; } rig.updateMatrix(); const h = rig.matrix; this.grip ??= gripOf(g, id);
    for (const [s, side] of SIDES) {
      let k = this.grip[s]; if (side < 0 && id < 5 && aim) k = { ...k, palm: [k.palm[0], k.palm[1] - .024 * aim, k.palm[2]] }; if (side < 0 && away) k = { ...k, palm: [k.palm[0] - .03 * away, k.palm[1] + (-.17 - k.palm[1]) * away, k.palm[2] + (-.04 - k.palm[2]) * away] };
      // The shoulder sits below the view, but never further from the hand than the arm is long.
      const palm = END.set(...k.palm).applyMatrix4(h), from = T2.set(side < 0 ? -.2 : .26, -.34, .06).sub(palm), most = (model.upper + model.lower) * .9; if (from.length() > most) from.setLength(most); from.add(palm); setArm(this.bones, s, from, h, k, POLE.set(side * .45, -1, .1));
    }
  }
  dispose() { this.skeleton?.dispose(); this.geometry?.dispose(); this.material?.dispose(); }
}
