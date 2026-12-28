// The players you see: a jointed runner with real knees, posed every frame from how they are moving.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { gun, label } from './models.js';

export const TEAM_COLORS = [0x2fb8a6, 0xf2785c];
const DARK = 0x262d36, PALE = 0xe6dcc6, VISOR = 0x10151b;
const cloth = new THREE.MeshLambertMaterial({ vertexColors: true });
const DOWN = new THREE.Vector3(0, -1, 0), A = new THREE.Vector3(), B = new THREE.Vector3(), HIP = new THREE.Vector3(), KNEE = new THREE.Vector3(), FOOT = new THREE.Vector3();
const lerp = (a, b, k) => a + (b - a) * k, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const THIGH = .46, SHIN = .45, TORSO = .55;

function tint(geo, color) {
  if (geo.index) geo = geo.toNonIndexed();
  const c = new THREE.Color(color), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  geo.deleteAttribute('uv'); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo;
}
/** Tapered rounded limb hanging down from the origin. */
function limb(r0, r1, len, color) {
  const g = new THREE.CapsuleGeometry(1, len, 3, 9), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = clamp((len / 2 - y) / len, 0, 1), r = lerp(r0, r1, k), over = Math.abs(y) - len / 2; p.setXYZ(i, p.getX(i) * r, (over > 0 ? Math.sign(y) * (len / 2 + over * r) : y) - len / 2, p.getZ(i) * r); }
  g.computeVertexNormals(); return tint(g, color);
}
const between = (a, b, r0, r1, color) => { A.set(...b).sub(B.set(...a)); const g = limb(r0, r1, A.length(), color); return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(DOWN, A.normalize())).translate(...a); };
const box = (w, h, d, x, y, z, color, rx = 0) => tint(new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z), color);
const ball = (r, x, y, z, color, sx = 1, sy = 1, sz = 1) => tint(new THREE.SphereGeometry(r, 14, 10).scale(sx, sy, sz).translate(x, y, z), color);

const kits = [];
/** One set of shared shapes per team. */
function kit(team) {
  if (kits[team]) return kits[team];
  const c = TEAM_COLORS[team], m = (...g) => mergeGeometries(g);
  return kits[team] = {
    // Torso: origin at the neck, hanging down to the belt
    torso: m(tint(new THREE.CapsuleGeometry(.155, .17, 4, 12).scale(1.28, 1, .82).translate(0, -.2, 0), c), tint(new THREE.CylinderGeometry(.155, .135, .2, 12).scale(1, 1, .8).translate(0, -.44, 0), DARK), box(.3, .2, .07, 0, -.19, -.115, DARK, -.08), box(.1, .05, .02, .07, -.15, -.155, PALE),
      box(.26, .28, .12, 0, -.2, .16, PALE), box(.2, .06, .13, 0, -.1, .165, DARK), box(.31, .05, .25, 0, -.52, 0, DARK), limb(.06, .07, .08, DARK).translate(0, .06, 0)),
    head: m(ball(.15, 0, .02, 0, c, .92, 1.08, 1.06), box(.24, .085, .09, 0, .03, -.115, VISOR), box(.15, .06, .06, 0, -.075, -.11, DARK), box(.045, .05, .27, 0, .17, .01, PALE), ball(.05, -.135, .01, .01, DARK, .5, 1, 1), ball(.05, .135, .01, .01, DARK, .5, 1, 1)),
    // Arms: origin between the shoulders, already wrapped round a shouldered gun
    arms: m(ball(.082, .215, -.015, 0, c), ball(.082, -.215, -.015, 0, c), between([.22, -.02, 0], [.29, -.22, -.1], .062, .05, c), between([.29, -.22, -.1], [.135, -.12, -.33], .05, .038, DARK), ball(.047, .125, -.11, -.35, PALE), between([-.22, -.02, -.01], [-.19, -.2, -.24], .062, .05, c), between([-.19, -.2, -.24], [.06, -.07, -.54], .05, .038, DARK), ball(.047, .08, -.06, -.57, PALE)),
    thigh: m(limb(.092, .066, THIGH, c)), shin: m(limb(.062, .042, SHIN, DARK), ball(.07, 0, 0, -.02, PALE, .9, 1, .8), limb(.074, .062, .16, c).translate(0, -.13, .004)),
    foot: m(tint(new THREE.CapsuleGeometry(.05, .15, 3, 8).rotateX(Math.PI / 2).scale(1, .8, 1).translate(0, -.012, -.055), DARK), box(.096, .022, .25, 0, -.045, -.055, PALE)),
  };
}

export class Character {
  constructor(name, team, friendly) {
    const k = kit(team), r = this.root = new THREE.Group(), mesh = (g, to) => { const m = new THREE.Mesh(g, cloth); to.add(m); return m; };
    this.torso = mesh(k.torso, r); this.head = mesh(k.head, r); this.arms = mesh(k.arms, r);
    this.hold = new THREE.Group(); this.hold.position.set(.125, -.05, -.36); this.arms.add(this.hold);
    this.legs = [-1, 1].map(side => ({ side, thigh: mesh(k.thigh, r), shin: mesh(k.shin, r), foot: mesh(k.foot, r) }));
    if (friendly) { this.tag = label(name, '#c9fff4'); r.add(this.tag); }
    this.bubble = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .18, depthWrite: false })); r.add(this.bubble);
    this.weapon = -1; this.phase = 0; this.run = this.air = this.slide = this.hips = this.lx = this.lz = 0; this.dir = [0, -1];
  }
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
    const reach = lerp(.12, .6, run) * (1 - low * .45); if (flags.ground && !flags.slide) this.phase += speed * dt * Math.PI / (2 * reach);
    const bounce = Math.abs(Math.sin(this.phase)) * .05 * run * (1 - air);

    // Spine: neck height follows the hit shape; the hips take up whatever is left.
    const neckY = e.h - .325 - run * .03 * (1 - low) + bounce * .6, hipY = lerp(lerp(.87, .45, low), .27, sl) - run * .05 * (1 - low) + bounce, rise = neckY - hipY, len = clamp(rise * 1.12, TORSO * .8, TORSO);
    const tilt = Math.acos(clamp(rise / len, -1, 1)), lean = Math.max(tilt * (1 - sl), .07 + .2 * run);
    this.lx += (dx * .16 * run * (1 - sl) - this.lx) * k(9); this.lz += (dz * .12 * run * (1 - sl) - this.lz) * k(9);
    const pitch = lerp(-lean + this.lz * .6, .62, sl), out = Math.sin(-pitch) * len * .62, neckZ = -out * .5 - .02, hipX = -this.lx * .5, hipZ = neckZ + Math.sin(-pitch) * len;
    this.torso.position.set(this.lx * .35, neckY, neckZ); this.torso.scale.y = Math.hypot(rise, hipZ - neckZ) / TORSO; this.torso.rotation.set(Math.atan2(-(hipZ - neckZ), rise), this.hips * .3, -this.lx * .7);
    this.head.position.set(this.lx * .4, e.h - .19 + bounce * .4, neckZ - .03); this.head.rotation.set(e.pitch * .75, 0, -this.lx * .25);
    this.arms.position.set(this.lx * .35, neckY - .015, neckZ - .01); this.arms.rotation.set(e.pitch, 0, Math.sin(this.phase) * .025 * run);

    // Legs: put each foot somewhere, then solve the knee.
    const hs = Math.sin(this.hips), hc = Math.cos(this.hips), fx = -hs, fz = -hc; // where the hips point
    for (const leg of this.legs) {
      const p = this.phase + (leg.side > 0 ? Math.PI : 0), swing = Math.cos(p), lift = Math.max(0, -Math.sin(p)), wide = leg.side * lerp(.12, .075, run), front = leg.side < 0;
      // running: planted foot travels back under the body, then folds up and whips forward
      const along = swing * reach - reach * .18 * run, stance = front ? .14 : -.16;
      let x = wide * hc + dx * along * run + fx * stance * (1 - run), z = -wide * hs + dz * along * run + fz * stance * (1 - run), y = .07 + lift * lerp(.06, .34, run) * (1 - low * .5) * Math.min(1, run * 3) + Math.max(0, -swing) * .1 * run;
      x = lerp(x, wide * hc + dx * (front ? .3 : -.34), air); z = lerp(z, -wide * hs + dz * (front ? .3 : -.34), air); y = lerp(y, front ? .34 : .2, air);
      x = lerp(x, leg.side * .13 + dx * (front ? .78 : .32), sl); z = lerp(z, dz * (front ? .78 : .32) - .05, sl); y = lerp(y, front ? .12 : .07, sl);
      HIP.set(hipX + leg.side * .095 * hc, hipY, hipZ - leg.side * .095 * hs); FOOT.set(x, y, z); A.copy(FOOT).sub(HIP); let d = A.length(); const most = (THIGH + SHIN) * .995;
      if (d > most) { FOOT.copy(HIP).addScaledVector(A, most / d); A.copy(FOOT).sub(HIP); d = most; } d = Math.max(d, .16); A.normalize();
      const a = (THIGH * THIGH - SHIN * SHIN + d * d) / (2 * d), h = Math.sqrt(Math.max(0, THIGH * THIGH - a * a));
      B.set(fx + leg.side * .12, sl * .9, fz); B.addScaledVector(A, -B.dot(A)).normalize(); // the way the knee may bend
      KNEE.copy(HIP).addScaledVector(A, a).addScaledVector(B, h);
      this.bone(leg.thigh, HIP, KNEE); this.bone(leg.shin, KNEE, FOOT);
      const toe = lerp(-lift * .75 * run - Math.max(0, -swing) * .55 * run + Math.max(0, swing) * .22 * run, -.5, air) * (1 - sl) + sl * (front ? .75 : .1);
      leg.foot.position.copy(FOOT); leg.foot.rotation.set(toe, this.hips, 0, 'YXZ');
    }
    if (e.weapon !== this.weapon) { this.weapon = e.weapon; this.hold.clear(); this.hold.add(gun(e.weapon, 'iron', true)); }
    this.bubble.visible = !!flags.shield; this.bubble.position.y = e.h / 2; this.bubble.scale.set(.6, e.h * .62, .6);
    if (this.tag) this.tag.position.y = e.h + .32;
  }
  bone(m, from, to) {
    m.position.copy(from); A.copy(to).sub(from).normalize(); m.quaternion.setFromUnitVectors(DOWN, A);
    m.quaternion.multiply(TWIST.setFromAxisAngle(DOWN, -this.hips));
  }
  dispose() { this.bubble.geometry.dispose(); this.bubble.material.dispose(); if (this.tag) { this.tag.material.map.dispose(); this.tag.material.dispose(); } }
}
const TWIST = new THREE.Quaternion();
