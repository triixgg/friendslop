// Turns map data into a handful of merged meshes, plus sky and light.
import * as THREE from 'three';

const cache = new Map();
/** Small greyscale tiles drawn in code; the map's colours are multiplied in per vertex. */
function texture(kind) {
  if (cache.has(kind)) return cache.get(kind);
  const n = 256, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d');
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.fillStyle = '#e9e9e9'; g.fillRect(0, 0, n, n);
  const rect = (x, y, w, h, v) => { g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, w, h); };
  if (kind === 'brick') { rect(0, 0, n, n, 188); for (let r = 0; r < 8; r++) for (let i = -1; i < 4; i++) rect(i * 64 + (r % 2) * 32 + 2, r * 32 + 2, 60, 28, 215 + rnd() * 34); }
  if (kind === 'paving') { rect(0, 0, n, n, 196); for (let r = 0; r < 2; r++) for (let i = 0; i < 2; i++) rect(i * 128 + 2, r * 128 + 2, 124, 124, 226 + rnd() * 20); }
  if (kind === 'wood') for (let i = 0; i < 8; i++) { rect(i * 32, 0, 32, n, 212 + rnd() * 36); rect(i * 32, 0, 2, n, 160); }
  if (kind === 'metal') { rect(0, 0, n, n, 236); for (let i = 0; i < 8; i++) { rect(i * 32, 0, 5, n, 214); rect(i * 32 + 5, 0, 3, n, 252); } }
  if (kind === 'crate') { rect(0, 0, n, n, 226); rect(0, 0, n, 14, 250); rect(0, n - 14, n, 14, 196); rect(0, 0, 14, n, 244); rect(n - 14, 0, 14, n, 200); rect(40, 40, n - 80, n - 80, 238); }
  const img = g.getImageData(0, 0, n, n), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const v = (rnd() - 0.5) * 12; d[i] += v; d[i + 1] += v; d[i + 2] += v; }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  cache.set(kind, t);
  return t;
}
const TILE = { brick: 1.6, paving: 3, wood: 2, metal: 2.4, concrete: 3, plain: 2 };

export function buildWorld(map) {
  const root = new THREE.Group(), groups = {}, col = new THREE.Color();
  for (const s of map.solids) {
    if (s.clip) continue;
    const g = groups[s.tex] ??= { p: [], n: [], u: [], c: [], i: [] };
    const top = (x, z) => !s.dir ? s.y1 : ({ '+x': x === s.x1, '-x': x === s.x0, '+z': z === s.z1, '-z': z === s.z0 })[s.dir] ? s.y1 : s.y0;
    const { x0, x1, y0, z0, z1 } = s, T = TILE[s.tex] ?? 2;
    const quad = (a, b, c, d) => {
      const at = g.p.length / 3, e1 = b.map((v, i) => v - a[i]), e2 = d.map((v, i) => v - a[i]), e3 = c.map((v, i) => v - a[i]);
      let n = [e1[1] * e3[2] - e1[2] * e3[1], e1[2] * e3[0] - e1[0] * e3[2], e1[0] * e3[1] - e1[1] * e3[0]];
      let l = Math.hypot(...n);
      if (l < 1e-6) { n = [e3[1] * e2[2] - e3[2] * e2[1], e3[2] * e2[0] - e3[0] * e2[2], e3[0] * e2[1] - e3[1] * e2[0]]; l = Math.hypot(...n); }
      if (l < 1e-6) return;
      n = n.map(v => v / l);
      const unit = s.tex === 'crate' ? [[0, 0], [1, 0], [1, 1], [0, 1]] : null;
      [a, b, c, d].forEach((v, k) => {
        g.p.push(...v); g.n.push(...n);
        g.u.push(...(unit ? unit[k] : Math.abs(n[1]) > 0.5 ? [v[0] / T, v[2] / T] : Math.abs(n[0]) > 0.5 ? [v[2] / T, v[1] / T] : [v[0] / T, v[1] / T]));
        col.set(s.c); const shade = n[1] < -0.5 ? 0.6 : 1; g.c.push(col.r * shade, col.g * shade, col.b * shade);
      });
      g.i.push(at, at + 1, at + 2, at, at + 2, at + 3);
    };
    const t00 = [x0, top(x0, z0), z0], t10 = [x1, top(x1, z0), z0], t11 = [x1, top(x1, z1), z1], t01 = [x0, top(x0, z1), z1];
    const b00 = [x0, y0, z0], b10 = [x1, y0, z0], b11 = [x1, y0, z1], b01 = [x0, y0, z1];
    quad(t01, t11, t10, t00); quad(b00, b10, b11, b01);
    quad(b01, b11, t11, t01); quad(b10, b00, t00, t10); quad(b11, b10, t10, t11); quad(b00, b01, t01, t00);
  }
  for (const [tex, g] of Object.entries(groups)) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.u, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(g.c, 3));
    geo.setIndex(g.i);
    const mat = tex === 'glow' ? new THREE.MeshBasicMaterial({ vertexColors: true }) : new THREE.MeshLambertMaterial({ map: texture(tex), vertexColors: true });
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = m.receiveShadow = tex !== 'glow'; m.matrixAutoUpdate = false;
    root.add(m);
  }
  root.add(new THREE.HemisphereLight(map.sky[0], 0xb89c80, 2.9));
  const sun = new THREE.DirectionalLight(map.sunColor, 2.7);
  sun.position.set(...map.sun).multiplyScalar(1.6); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 140 });
  sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true;  // the map never moves, so draw its shadows once
  root.add(sun);
  // Sky dome and a ring of low rooftops beyond the walls
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { a: { value: new THREE.Color(map.sky[0]) }, b: { value: new THREE.Color(map.sky[1]) } },
    vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'varying float h; uniform vec3 a; uniform vec3 b; void main(){ gl_FragColor = vec4(mix(b,a,smoothstep(-.02,.5,h)),1.);\n#include <colorspace_fragment>\n}' }));
  root.add(sky);
  const far = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), 46), M = new THREE.Matrix4(), base = new THREE.Color(map.sky[1]);
  for (let i = 0; i < 46; i++) {
    const a = i / 46 * Math.PI * 2, r = 62 + (i * 37 % 40), w = 9 + i * 13 % 12, h = 14 + i * 29 % 22;
    M.makeScale(w, h, w); M.setPosition(Math.cos(a) * r, h / 2 - 8, Math.sin(a) * r); far.setMatrixAt(i, M);
    far.setColorAt(i, col.copy(base).multiplyScalar(0.55 + (i * 17 % 10) / 40));
  }
  root.add(far);
  return { root, sun, dispose() { root.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); sun.dispose(); } };
}
