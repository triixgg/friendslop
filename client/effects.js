// Tracers, sparks, bullet marks and explosions. Pools are allocated once, so firing makes no garbage meshes.
import * as THREE from 'three';
const V = new THREE.Vector3(), UP = new THREE.Vector3(0, 0, 1), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), C = new THREE.Color();
class Pool {
  constructor(scene, geo, mat, n) { this.m = new THREE.InstancedMesh(geo, mat, n); this.m.frustumCulled = false; this.n = n; this.i = 0; this.items = Array(n).fill(null); M.makeScale(0, 0, 0); for (let i = 0; i < n; i++) { this.m.setMatrixAt(i, M); this.m.setColorAt(i, C.set(0xffffff)); } scene.add(this.m); }
  add(it) { const i = this.i++ % this.n; this.items[i] = it; if (it.color != null) { this.m.setColorAt(i, C.set(it.color)); this.m.instanceColor.needsUpdate = true; } return i; }
  each(fn) { let any = false; for (let i = 0; i < this.n; i++) { const it = this.items[i]; if (!it) continue; any = true; if (!fn(it)) { this.items[i] = null; M.makeScale(0, 0, 0); } this.m.setMatrixAt(i, M); } if (any) this.m.instanceMatrix.needsUpdate = true; }
  dispose() { this.m.geometry.dispose(); this.m.material.dispose(); this.m.dispose(); }
}
export class Effects {
  constructor(scene) {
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
  casing(p, v) { this.bits.add({ p, v, t: .7, s: .012, long: 3, color: 0xd9a441 }); }
  impact(p, n) {
    const i = this.marks.i % this.marks.n; this.marks.add({}); this.marks.items[i] = null;
    Q.setFromUnitVectors(UP, V.set(...n)); M.compose(P.set(p[0] + n[0] * .01, p[1] + n[1] * .01, p[2] + n[2] * .01), Q, S.set(1, 1, 1)); this.marks.m.setMatrixAt(i, M); this.marks.m.instanceMatrix.needsUpdate = true;
    this.burst(p, 4, 0xffe2a8, 3, n);
  }
  boom(p) { this.balls.add({ p, t: 0, color: 0xffb35c }); this.burst(p, 46, 0xffc36b, 14); this.burst(p, 20, 0x5b5f63, 9); }
  update(dt) {
    this.tr.each(t => { t.at += dt * 190; const a = Math.max(0, t.at - 7), b = Math.min(t.d, t.at); if (a >= t.d) return false; const m = (a + b) / 2; Q.setFromUnitVectors(UP, V.set(...t.dir)); M.compose(P.set(t.a[0] + t.dir[0] * m, t.a[1] + t.dir[1] * m, t.a[2] + t.dir[2] * m), Q, S.set(.022, .022, Math.max(.01, b - a))); return true; });
    this.bits.each(b => { b.t -= dt; if (b.t <= 0) return false; b.v[1] -= 14 * dt; for (let i = 0; i < 3; i++) b.p[i] += b.v[i] * dt; M.compose(P.set(...b.p), b.long ? Q.setFromAxisAngle(V.set(.6, .8, 0), b.t * 24) : Q.identity(), S.set(b.s, b.s, b.s * (b.long ?? 1))); return true; });
    this.balls.each(b => { b.t += dt * 4; if (b.t >= 1) return false; M.compose(P.set(...b.p), Q.identity(), S.setScalar(4 * Math.sqrt(b.t) * (1 - b.t * .5))); return true; });
  }
  dispose() { for (const p of [this.tr, this.bits, this.marks, this.balls]) p.dispose(); }
}
