// Tracers, sparks, bullet marks and explosions. Pools are allocated once, so firing makes no garbage meshes.
import * as THREE from 'three';
const V = new THREE.Vector3(), UP = new THREE.Vector3(0, 0, 1), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), C = new THREE.Color(), R = new THREE.Quaternion();
class Pool {
  constructor(scene, geo, mat, n) { this.m = new THREE.InstancedMesh(geo, mat, n); this.m.frustumCulled = false; this.n = n; this.i = 0; this.items = Array(n).fill(null); M.makeScale(0, 0, 0); for (let i = 0; i < n; i++) { this.m.setMatrixAt(i, M); this.m.setColorAt(i, C.set(0xffffff)); } scene.add(this.m); }
  add(it) { const i = this.i++ % this.n; this.items[i] = it; if (it.color != null) { this.m.setColorAt(i, C.set(it.color)); this.m.instanceColor.needsUpdate = true; } return i; }
  each(fn) { let any = false; for (let i = 0; i < this.n; i++) { const it = this.items[i]; if (!it) continue; any = true; if (!fn(it)) { this.items[i] = null; M.makeScale(0, 0, 0); } this.m.setMatrixAt(i, M); } if (any) this.m.instanceMatrix.needsUpdate = true; }
  dispose() { this.m.geometry.dispose(); this.m.material.dispose(); this.m.dispose(); }
}
function paint(n, fn) { const c = document.createElement('canvas'); c.width = c.height = n; fn(c.getContext('2d'), n / 2); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const glow = (g, h, stops) => { const r = g.createRadialGradient(h, h, 0, h, h, h); for (const [at, c] of stops) r.addColorStop(at, c); g.fillStyle = r; g.fillRect(0, 0, h * 2, h * 2); };
const starTexture = () => paint(128, (g, h) => {
  glow(g, h, [[0, 'rgba(255,244,205,1)'], [.16, 'rgba(255,205,90,.95)'], [.42, 'rgba(255,140,30,.3)'], [1, 'rgba(255,110,10,0)']]); g.translate(h, h); g.fillStyle = 'rgba(255,226,140,.9)';
  for (let i = 0; i < 11; i++) { g.rotate(Math.PI * 2 / 11); const l = h * (.5 + (i * 7 % 5) * .1); g.beginPath(); g.moveTo(-3.2, 0); g.lineTo(0, -l); g.lineTo(3.2, 0); g.fill(); }
});
const smokeTexture = () => paint(64, (g, h) => glow(g, h, [[0, 'rgba(255,255,255,.75)'], [.5, 'rgba(255,255,255,.3)'], [1, 'rgba(255,255,255,0)']]));
export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.stars = new Pool(scene, new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: starTexture(), transparent: true, depthWrite: false, fog: false }), 40);
    this.brass = new Pool(scene, new THREE.CylinderGeometry(.0055, .0062, .024, 8), new THREE.MeshPhongMaterial({ color: 0xc9973f, specular: 0xffe7a8, shininess: 60 }), 40);
    this.smokeMap = smokeTexture(); this.smokeI = 0;
    this.smoke = Array.from({ length: 18 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.smokeMap, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; scene.add(s); return s; });
    const box = () => new THREE.BoxGeometry(1, 1, 1);
    this.tr = new Pool(scene, box(), new THREE.MeshBasicMaterial({ transparent: true, opacity: .75, depthWrite: false }), 96);
    this.bits = new Pool(scene, box(), new THREE.MeshBasicMaterial(), 320);
    this.marks = new Pool(scene, new THREE.CircleGeometry(.022, 7), new THREE.MeshBasicMaterial({ color: 0x23282d, polygonOffset: true, polygonOffsetFactor: -4 }), 128);
    this.balls = new Pool(scene, new THREE.IcosahedronGeometry(1, 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: .55, depthWrite: false }), 12);
  }
  tracer(a, b, color) {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (d > 1.5) this.tr.add({ a, dir: [(b[0] - a[0]) / d, (b[1] - a[1]) / d, (b[2] - a[2]) / d], d, at: 0, color });
  }
  burst(p, n, color, v = 4, nrm = [0, 1, 0]) { for (let i = 0; i < n; i++) this.bits.add({ p: [...p], v: [(Math.random() - .5) * v + nrm[0] * v * .5, Math.random() * v * .6 + nrm[1] * v * .4, (Math.random() - .5) * v + nrm[2] * v * .5], t: .2 + Math.random() * .3, s: .02 + Math.random() * .04, color }); }
  casing(p, v) { this.brass.add({ p, v, t: .9, spin: 9 + Math.random() * 16, a: Math.random() * 6 }); }
  sparks(p, n, nrm, v = 6) { for (let i = 0; i < n; i++) this.bits.add({ p: [...p], v: nrm.map((d, j) => d * v * (.2 + Math.random() * .7) + (Math.random() - .5) * v + (j === 1 ? v * .25 : 0)), t: .12 + Math.random() * .3, s: .009, streak: true, color: Math.random() < .5 ? 0xffd36a : 0xff9a2e }); }
  puff(p, size, color, life = .8) { const s = this.smoke[this.smokeI++ % this.smoke.length]; s.position.set(...p); s.material.color.set(color); s.material.rotation = Math.random() * 6; s.userData = { t: 0, life, size }; s.visible = true; }
  /** The gold starburst that marks every landed shot. */
  strike(p, nrm, size = .5, n = 9) { this.stars.add({ p: p.map((v, i) => v + nrm[i] * .28), t: .075, life: .075, s: size * (.85 + Math.random() * .4), a: Math.random() * 6 }); this.sparks(p, n, nrm); }
  finish(p, color) { this.stars.add({ p, t: .2, life: .2, s: 1.7, a: 0 }); this.sparks(p, 60, [0, .4, 0], 10); this.burst(p, 22, color, 6); this.puff(p, 1.5, 0xa58f68, 1.6); }
  impact(p, n) {
    const i = this.marks.i % this.marks.n; this.marks.add({}); this.marks.items[i] = null;
    Q.setFromUnitVectors(UP, V.set(...n)); M.compose(P.set(p[0] + n[0] * .01, p[1] + n[1] * .01, p[2] + n[2] * .01), Q, S.set(1, 1, 1)); this.marks.m.setMatrixAt(i, M); this.marks.m.instanceMatrix.needsUpdate = true;
    this.strike(p, n, .4, 6); if (Math.random() < .5) this.puff(p.map((v, k) => v + n[k] * .1), .4, 0xb8a88f, .6);
  }
  boom(p) { this.balls.add({ p, t: 0, color: 0xffb35c }); this.sparks(p, 70, [0, .5, 0], 17); this.stars.add({ p, t: .16, life: .16, s: 5, a: 1 }); this.puff(p, 4, 0x9a9086, 1.6); this.burst(p, 20, 0x5b5f63, 9); }
  update(dt, cam) {
    this.stars.each(t => { if (t.t <= 0) return false; // a flash right in front of you stays small, so it never hides the view; aged after drawing, so even a slow frame shows it once
      Q.copy(cam.quaternion).multiply(R.setFromAxisAngle(UP, t.a)); M.compose(P.set(...t.p), Q, S.setScalar(Math.min(t.s, cam.position.distanceTo(P) * .45) * (.55 + .45 * t.t / t.life))); t.t -= dt; return true; });
    this.brass.each(b => { b.t -= dt; if (b.t <= 0) return false; b.v[1] -= 9 * dt; for (let i = 0; i < 3; i++) b.p[i] += b.v[i] * dt; M.compose(P.set(...b.p), Q.setFromAxisAngle(V.set(.6, .3, .74), b.a + b.t * b.spin), S.setScalar(1)); return true; });
    for (const s of this.smoke) if (s.visible) { const u = s.userData; u.t += dt / u.life; if (u.t >= 1) { s.visible = false; continue; } s.position.y += dt * .25; s.scale.setScalar(u.size * (.45 + .75 * Math.sqrt(u.t))); s.material.opacity = .75 * (1 - u.t) ** 1.5; }
    this.tr.each(t => { t.at += dt * 190; const a = Math.max(0, t.at - 7), b = Math.min(t.d, t.at); if (a >= t.d) return false; const m = (a + b) / 2; Q.setFromUnitVectors(UP, V.set(...t.dir)); M.compose(P.set(t.a[0] + t.dir[0] * m, t.a[1] + t.dir[1] * m, t.a[2] + t.dir[2] * m), Q, S.set(.022, .022, Math.max(.01, b - a))); return true; });
    this.bits.each(b => { b.t -= dt; if (b.t <= 0) return false; b.v[1] -= 14 * dt; for (let i = 0; i < 3; i++) b.p[i] += b.v[i] * dt; if (b.streak) { const l = Math.hypot(...b.v) || 1; Q.setFromUnitVectors(UP, V.set(b.v[0] / l, b.v[1] / l, b.v[2] / l)); S.set(b.s, b.s, .02 + l * .018); } else { Q.identity(); S.setScalar(b.s); } M.compose(P.set(...b.p), Q, S); return true; });
    this.balls.each(b => { b.t += dt * 4; if (b.t >= 1) return false; M.compose(P.set(...b.p), Q.identity(), S.setScalar(4 * Math.sqrt(b.t) * (1 - b.t * .5))); return true; });
  }
  dispose() { for (const p of [this.tr, this.bits, this.marks, this.balls, this.stars, this.brass]) p.dispose(); this.stars.m.material.map.dispose(); this.smokeMap.dispose(); for (const s of this.smoke) s.material.dispose(); }
}
