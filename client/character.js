// The players you see: one skinned model per team, posed every frame from how they are moving. No canned animations.
import * as THREE from 'three';
import { gun, label } from './models.js';
import { loadFile } from './gunmodels.js';

export const TEAM_COLORS = [0x2fb8a6, 0xf0923e];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), lerp = (a, b, k) => a + (b - a) * k, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const UP = V(0, 1, 0), DOWN = V(0, -1, 0), FRONT = V(0, 0, -1);
const A = V(), X = V(), Y = V(), Z = V(), T1 = V(), T2 = V(), POLE = V(), MID = V(), END = V(), D1 = V(), D2 = V(), H1 = V(), H2 = V(), PALM = V(), HAND = V(), HIP = V(), NECK = V();
/** A joint frame: sits at `at`, the limb runs along -y, and `front` says which way it is rolled. */
function frame(m, at, along, front) { Y.copy(along).negate().normalize(); X.crossVectors(Y, Z.copy(front).negate()).normalize(); Z.crossVectors(X, Y); return m.makeBasis(X, Y, Z).setPosition(at); }

let model = null; // { geometry, materials, rest, len, inverse }
export async function loadRunner(tries = 4) {
  try {
    const g = await loadFile('runner.glb'), meshes = []; g.scene.traverse(o => { if (o.isMesh) meshes.push(o); });
    const { joints, bones } = g.scene.getObjectByName('runner').userData, j = Object.fromEntries(Object.entries(joints).map(([k, p]) => [k, V(...p)])), names = Object.keys(bones), rest = {};
    for (const k of names) {
      const at = j[bones[k][0]], along = j[bones[k][1]].clone().sub(at), side = k.endsWith('R') ? 1 : -1, foot = k.startsWith('foot'), hand = /^(hand|fingers|tips|thumb)/.test(k), trunk = /^(pelvis|spine|chest|head)$/.test(k);
      if (foot) along.y = 0; rest[k] = frame(new THREE.Matrix4(), at, trunk ? DOWN : along, foot ? UP : hand ? T1.set(-side, 0, -.12) : FRONT);
    }
    const materials = meshes.map(o => new THREE.MeshLambertMaterial({ map: o.material.map, alphaTest: .4, side: THREE.DoubleSide })); for (const m of materials) m.map.anisotropy = 4;
    const span = (a, b) => j[a].distanceTo(j[b]), local = (k, p) => p.clone().applyMatrix4(rest[k].clone().invert());
    model = { geometry: meshes[0].geometry, far: meshes[1].geometry, materials, names, inverse: names.map(k => rest[k].clone().invert()), torso: j.chest.distanceTo(j.pelvis),
      thigh: (span('hipR', 'kneeR') + span('hipL', 'kneeL')) / 2, shin: (span('kneeR', 'ankleR') + span('kneeL', 'ankleL')) / 2, upper: span('armR', 'elbowR'), lower: span('elbowR', 'wristR'), ankle: joints.ankleR[1],
      hip: { R: local('pelvis', j.hipR), L: local('pelvis', j.hipL) }, arm: { R: local('chest', j.armR), L: local('chest', j.armL) }, knuckle: { R: local('handR', j.knuckleR), L: local('handL', j.knuckleL) }, mid: { R: local('fingersR', j.midR), L: local('fingersL', j.midL) }, thumb: { R: local('handR', j.thumbR), L: local('handL', j.thumbL) } };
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
    this.weapon = -1; this.phase = 0; this.run = this.air = this.slide = this.hips = this.lx = this.lz = 0; this.dir = [0, -1];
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
    this.hold.translateX(GRIP[0]).translateY(GRIP[1]).translateZ(GRIP[2]);
    if (e.weapon !== this.weapon) { this.weapon = e.weapon; this.hold.clear(); const g = gun(e.weapon, 'iron', true); this.hold.add(g); this.grip = gripOf(g, e.weapon); }
    if (this.mesh) { this.mesh.geometry = flags.far ? model.far : model.geometry; this.pose(e, { run, air, sl, low, dx, dz, reach: reachOut, bounce }); }
    this.bubble.visible = !!flags.shield; this.bubble.position.y = e.h / 2; this.bubble.scale.set(.6, e.h * .62, .6);
    if (this.tag) this.tag.position.y = e.h + .32;
  }
  pose(e, { run, air, sl, low, dx, dz, reach: far, bounce }) {
    const { hips, bones } = this, twist = Math.sin(this.phase) * .1 * run;
    // Trunk: hips face where the feet are going, the chest is turned side-on behind the gun.
    const spine = D1.copy(HIP).sub(NECK).normalize(), blade = -.42 + twist + hips * .2; T2.copy(DOWN).lerp(spine, .55).normalize();
    this.set('pelvis', HIP, T2, H1.set(-Math.sin(hips - twist), 0, -Math.cos(hips - twist))); this.set('spine', MID.copy(NECK).lerp(HIP, .58), spine, H1.set(-Math.sin((hips + blade) / 2), 0, -Math.cos((hips + blade) / 2))); this.set('chest', NECK, spine, H1.set(-Math.sin(blade), 0, -Math.cos(blade)));
    const nod = e.pitch * .75; this.set('head', MID.set(this.lx * .4 + .018, e.h - .262 + bounce * .4, NECK.z - .03), A.set(-this.lx * .25 - .15, -Math.cos(nod), Math.sin(nod)), H1.set(.05, Math.sin(nod), -Math.cos(nod))); // cheek down on the stock

    // Arms: both hands go to the gun, elbows down and out.
    this.hold.updateMatrix(); for (const [s, side] of SIDES) setArm(bones, s, T2.copy(model.arm[s]).applyMatrix4(bones.chest.matrix), this.hold.matrix, this.grip[s], POLE.set(side * (side < 0 ? .5 : .75), -1, .1));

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
const POINT = V(), SIDES = [['L', -1], ['R', 1]], GRIP = [.075, -.01, -.2];

/* How a gun is held, in the gun's own space: x right, y up, -z forward.
   palm: middle of the palm · along: wrist to knuckles · face: where the palm looks · curl: bend at the knuckles, then at the finger joints · thumb: where it points */
const TRIGGER = { palm: [.028, -.036, .004], along: [-.08, .04, -1], face: [-1, -.05, .05], curl: [1.25, 1.35], thumb: [-.55, -.12, -.85] };
const AHEAD = [.265, .275, .26, .3, .25];
const ray = new THREE.Raycaster();
/** Finds the underside of the handguard by feel, so the palm sits flush on any gun. */
export function gripOf(g, id) {
  if (id > 4) return { R: TRIGGER, L: { palm: [-.03, -.05, -.012], along: [.12, -.12, -1], face: [1, .1, .05], curl: [1.15, 1.2], thumb: [.1, .22, -1] } }; // pistols: the free hand wraps the other one
  const f = AHEAD[id]; g.updateWorldMatrix(true, true); const m = g.matrixWorld, inv = m.clone().invert(), feel = (o, d) => { ray.set(V(...o).applyMatrix4(m), V(...d).transformDirection(m)); return ray.intersectObject(g, true)[0]?.point.clone().applyMatrix4(inv); };
  let low = 1; for (const x of [-.01, 0, .01]) for (const z of [-.03, 0, .03]) low = Math.min(low, feel([x, -1, -f + z], [0, 1, 0])?.y ?? 1); if (low > .1) low = 0; const wide = Math.max(.014, Math.min(.034, -(feel([-1, low + .02, -f], [1, 0, 0])?.x ?? -.02)));
  return { R: TRIGGER, L: { palm: [-.012, low - .016, -f], along: [.66, .05, -.75], face: [-.12, 1, .06], curl: [1.3 + (.03 - wide) * 14, 1.05], thumb: [-.02, .3, -.95] } };
}
const LONG = V();
const put = (bones, k, at, along, front) => frame(bones[k].matrix, at, along, front);
/** Poses one arm so its hand holds the gun whose matrix is h. */
export function setArm(bones, s, from, h, g, pole, long = 1) {
  HAND.set(...g.along).transformDirection(h); PALM.set(...g.face).transformDirection(h); PALM.addScaledVector(HAND, -PALM.dot(HAND)).normalize();
  POINT.set(...g.palm).applyMatrix4(h).addScaledVector(HAND, -.045); reach(from, POINT, model.upper, model.lower * long, pole, 1);
  put(bones, 'upper' + s, from, D1, H1); put(bones, 'lower' + s, MID, D2, H2.normalize().addScaledVector(X.copy(PALM), .8)).scale(LONG.set(1, long, 1)); // the forearm takes part of the wrist's turn
  const hand = put(bones, 'hand' + s, END, HAND, PALM), bend = (out, front, a) => { const c = Math.cos(a), q = Math.sin(a); out.copy(HAND).multiplyScalar(c).addScaledVector(PALM, q); front.copy(PALM).multiplyScalar(c).addScaledVector(HAND, -q); };
  bend(D1, H1, g.curl[0]); const f = put(bones, 'fingers' + s, MID.copy(model.knuckle[s]).applyMatrix4(hand), D1, H1); bend(D1, H1, g.curl[0] + g.curl[1]); put(bones, 'tips' + s, MID.copy(model.mid[s]).applyMatrix4(f), D1, H1);
  put(bones, 'thumb' + s, MID.copy(model.thumb[s]).applyMatrix4(hand), D1.set(...g.thumb).transformDirection(h), PALM);
}

/** Your own arms in first person: the same model with everything but the arms left out. */
export class Arms {
  constructor(team) { this.team = team; this.root = new THREE.Group(); this.reload = 0; }
  dress() {
    const { geometry: g, names, inverse } = model, arm = names.map(k => /^(lower|hand|fingers|tips|thumb)/.test(k)), strongest = i => { let b = 0; for (let q = 1; q < 4; q++) if (g.attributes.skinWeight.getComponent(i, q) > g.attributes.skinWeight.getComponent(i, b)) b = q; return arm[g.attributes.skinIndex.getComponent(i, b)]; }, idx = [];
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
      const from = T2.set(...k.palm).applyMatrix4(h); from.x += side < 0 ? -.3 : .22; from.y -= .36; from.z += side < 0 ? .44 : .42; setArm(this.bones, s, from, h, k, POLE.set(side * .5, -1, .1), 2.3); // forearms run on past the edge of the screen
    }
  }
  dispose() { this.skeleton?.dispose(); this.geometry?.dispose(); this.material?.dispose(); }
}
