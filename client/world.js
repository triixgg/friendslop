// Turns map data into a handful of merged meshes, with corner shading baked in, plus sky and light.
import * as THREE from 'three';
import { TILE, surface } from './surfaces.js';
import { dress } from './dressing.js';
import { settings } from './settings.js';
import { topAt } from '../shared/physics.js';

const RAYS = []; for (const [r, n] of [[.22, 6], [.6, 8], [1.3, 8]]) for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + r * 3; RAYS.push([Math.cos(a) * .8 * r, .6 * r, Math.sin(a) * .8 * r, r < .3 ? 1.1 : r < 1 ? 1 : .8]); }
const WEIGHT = RAYS.reduce((n, r) => n + r[3], 0);

export function buildWorld(map) {
  const root = new THREE.Group(), groups = {}, col = new THREE.Color(), low = settings.detail === 'low', solids = map.solids.filter(s => !s.clip);
  // Look-up grid, so "is this point inside something?" only checks what is near
  const cells = new Map(), C = 3; for (const s of solids) for (let i = Math.floor(s.x0 / C); i <= Math.floor(s.x1 / C); i++) for (let k = Math.floor(s.z0 / C); k <= Math.floor(s.z1 / C); k++) { const q = i * 1000 + k; if (!cells.has(q)) cells.set(q, []); cells.get(q).push(s); }
  const inside = (x, y, z) => { const l = cells.get(Math.floor(x / C) * 1000 + Math.floor(z / C)); if (l) for (const s of l) if (x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 && y > s.y0 && y < (s.dir ? topAt(s, x, z) : s.y1)) return true; return false; };
  /** 1 in the open, darker in corners. The normal is always along one axis, or nearly up. */
  const light = (x, y, z, n) => { let hit = 0; for (const [a, b, c, w] of RAYS) { const p = n[1] > .5 ? [a, b, c] : n[1] < -.5 ? [a, -b, c] : Math.abs(n[0]) > .5 ? [b * Math.sign(n[0]), a, c] : [a, c, b * Math.sign(n[2])]; if (inside(x + p[0] + n[0] * .02, y + p[1] + n[1] * .02, z + p[2] + n[2] * .02)) hit += w; } return 1 - .62 * Math.min(1, hit / WEIGHT * 1.35); };
  const bucket = tex => groups[tex] ??= { p: [], n: [], u: [], c: [], i: [] };
  const uvOf = (v, n, T, out) => Math.abs(n[1]) > .5 ? out.push(v[0] / T, v[2] / T) : Math.abs(n[0]) > .5 ? out.push(v[2] / T * -Math.sign(n[0]), v[1] / T) : out.push(v[0] / T * Math.sign(n[2]), v[1] / T);

  // Big surfaces are cut into cells, finer where something touches them, so the corner shading has somewhere to land
  const cuts = (a, b, near) => { const l = [a, b]; for (const [p, q] of near) for (const v of [p - .5, p, q, q + .5]) if (v > a + .15 && v < b - .15) l.push(v); l.sort((x, y) => x - y); const out = [l[0]]; for (const v of l.slice(1)) { const from = out.at(-1); if (v - from < .15 && v !== b) continue; const n = Math.ceil((v - from) / 2.2); for (let i = 1; i <= n; i++) out.push(from + (v - from) * i / n); } return out; };
  for (const s of solids) {
    const g = bucket(s.tex), T = TILE[s.tex] ?? 2, whole = s.tex === 'crate', { x0, x1, y0, y1, z0, z1 } = s, near = low ? [] : solids.filter(o => o !== s && o.x1 > x0 - .1 && o.x0 < x1 + .1 && o.z1 > z0 - .1 && o.z0 < z1 + .1 && o.y1 > y0 - .1 && o.y0 < y1 + .1);
    const X = cuts(x0, x1, near.map(o => [o.x0, o.x1])), Y = cuts(y0, y1, near.map(o => [o.y0, o.y1])), Z = cuts(z0, z1, near.map(o => [o.z0, o.z1])), topY = (x, z) => s.dir ? topAt(s, x, z) : y1;
    const face = (U, W, at, n) => { // at(u, w) -> point; n = outward normal
      const flip = (() => { const a = at(U[0], W[0]), b = at(U.at(-1), W[0]), c = at(U.at(-1), W.at(-1)), e = b.map((v, i) => v - a[i]), f = c.map((v, i) => v - a[i]); return (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2] < 0; })(), ids = new Map();
      const point = (i, j) => { const k = i * 512 + j; if (ids.has(k)) return ids.get(k); const v = at(U[i], W[j]), id = g.p.length / 3, shade = light(...v, n) * (n[1] < -.5 ? .62 : 1); g.p.push(...v); g.n.push(...n); if (whole) { const u = (U[i] - U[0]) / (U.at(-1) - U[0]), w = (W[j] - W[0]) / (W.at(-1) - W[0]); Math.abs(n[0]) > .5 ? g.u.push(w, u) : g.u.push(u, w); } else uvOf(v, n, T, g.u); col.set(s.c); g.c.push(col.r * shade, col.g * shade, col.b * shade); ids.set(k, id); return id; };
      for (let i = 0; i + 1 < U.length; i++) for (let j = 0; j + 1 < W.length; j++) { const m = at((U[i] + U[i + 1]) / 2, (W[j] + W[j + 1]) / 2), q = (u, w) => { const v = at(U[i] + (U[i + 1] - U[i]) * u, W[j] + (W[j + 1] - W[j]) * w); return inside(v[0] + n[0] * .03, v[1] + n[1] * .03, v[2] + n[2] * .03); };
        if (q(.5, .5) && q(.08, .08) && q(.92, .08) && q(.08, .92) && q(.92, .92)) continue; if (m[1] < -8) continue; const a = point(i, j), b = point(i + 1, j), c = point(i + 1, j + 1), d = point(i, j + 1); const o = g.c, dark = (x, y) => o[x * 3] + o[y * 3]; const [p, r, t, v] = flip ? [a, d, c, b] : [a, b, c, d]; dark(p, t) > dark(r, v) ? g.i.push(p, r, t, p, t, v) : g.i.push(r, t, v, r, v, p); }
    };
    let up = [0, 1, 0]; if (s.dir) { const k = (y1 - y0) / (s.dir[1] === 'x' ? x1 - x0 : z1 - z0), l = Math.hypot(1, k), o = s.dir[0] === '+' ? -k / l : k / l; up = s.dir[1] === 'x' ? [o, 1 / l, 0] : [0, 1 / l, o]; }
    face(X, Z, (x, z) => [x, topY(x, z), z], up); if (y0 > -.9 && y0 !== 0) face(X, Z, (x, z) => [x, y0, z], [0, -1, 0]);
    const part = v => (v - y0) / (y1 - y0), side = (x, v, z) => [x, y0 + (topY(x, z) - y0) * part(v), z];
    face(X, Y, (x, v) => side(x, v, z0), [0, 0, -1]); face(X, Y, (x, v) => side(x, v, z1), [0, 0, 1]); face(Y, Z, (v, z) => side(x0, v, z), [-1, 0, 0]); face(Y, Z, (v, z) => side(x1, v, z), [1, 0, 0]);
  }
  /** One small decorative box, shaded by whatever is around its middle. */
  const add = (tex, c, [x0, x1, y0, y1, z0, z1]) => {
    const g = bucket(tex), T = TILE[tex] ?? 1; col.set(c); const { r, g: gr, b } = col;
    for (const [n, q] of [[[0, 1, 0], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]]], [[0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]], [[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]], [[0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]], [[1, 0, 0], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]], [[-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]]]) {
      const m = [0, 1, 2].map(i => (q[0][i] + q[2][i]) / 2 + n[i] * .02); if (inside(...m)) { const k = q.every(v => inside(v[0] * .96 + m[0] * .04 + n[0] * .02, v[1] * .96 + m[1] * .04 + n[1] * .02, v[2] * .96 + m[2] * .04 + n[2] * .02)); if (k) continue; }
      const at = g.p.length / 3, shade = n[1] < -.5 ? .62 : 1; for (const v of q) { g.p.push(...v); g.n.push(...n); uvOf(v, n, T, g.u); g.c.push(r * shade, gr * shade, b * shade); } g.i.push(at, at + 1, at + 2, at, at + 2, at + 3); }
  };
  const ico = new THREE.IcosahedronGeometry(1, 2).attributes.position;
  /** A lumpy ball of leaves. */
  const blob = (c, x, y, z, r) => { const g = bucket('leaf'); for (let i = 0; i < ico.count; i++) { const a = ico.getX(i), b = ico.getY(i), d = ico.getZ(i), k = r * (1 + .17 * Math.sin(a * 5 + x) * Math.cos(d * 6 + z) + .1 * Math.sin(b * 9)), shade = .62 + .38 * (b * .5 + .5); g.i.push(g.p.length / 3); g.p.push(x + a * k, y + b * k * .85, z + d * k); g.n.push(a, b, d); g.u.push((a + x) * r / 1.6, (b + d) * r / 1.6); col.set(c); g.c.push(col.r * shade, col.g * shade, col.b * shade); } };
  dress(map, { add, blob, inside, root, low });

  for (const [tex, g] of Object.entries(groups)) {
    const geo = new THREE.BufferGeometry(), flat = tex === 'glow' || tex === 'glass';
    geo.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.u, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(g.c, 3)); geo.setIndex(g.i);
    const mat = tex === 'glow' ? new THREE.MeshBasicMaterial({ vertexColors: true }) : tex === 'glass' ? new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 90, specular: 0x9ab4c0 }) : new THREE.MeshLambertMaterial({ ...surface(tex, !low), vertexColors: true });
    const m = new THREE.Mesh(geo, mat); m.castShadow = !flat; m.receiveShadow = tex !== 'glow'; m.matrixAutoUpdate = false; root.add(m);
  }
  root.add(new THREE.HemisphereLight(new THREE.Color(map.sky[0]).lerp(new THREE.Color(0xf3ece2), .72), 0xb89c84, map.indoor ? 2.7 : 2.1));
  const sun = new THREE.DirectionalLight(map.sunColor, 3.2), reach = Math.hypot(...map.bounds) + 3;
  sun.position.set(...map.sun).normalize().multiplyScalar(90); sun.castShadow = true;
  sun.shadow.mapSize.setScalar(low ? 2048 : 4096); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 190 });
  sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true;  // the map never moves, so draw its shadows once
  root.add(sun, sun.target);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(260, 32).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: new THREE.Color(map.sky[1]).multiplyScalar(.62) })); ground.position.y = map.roof ? -16 : -3.2; root.add(ground);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { a: { value: new THREE.Color(map.sky[0]) }, b: { value: new THREE.Color(map.sky[1]) }, s: { value: sun.position.clone().normalize() }, sc: { value: new THREE.Color(map.sunColor) } },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 a, b, s, sc;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec3 v=normalize(d); vec3 c=mix(b,a,smoothstep(-.02,.5,v.y)); float k=max(0.,dot(v,s));
        if(v.y>.02){ vec2 p=v.xz/(v.y+.18)*1.7; float f=n(p)*.5+n(p*2.1+3.)*.27+n(p*4.3+7.)*.15+n(p*9.)*.08; float m=smoothstep(.5,.78,f)*smoothstep(.02,.2,v.y); c=mix(c,mix(b*.92,vec3(1.),smoothstep(.45,.8,f)),m*.8); }
        c+=sc*(pow(k,900.)*2.+pow(k,24.)*.16); gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }` }));
  sky.renderOrder = 9; root.add(sky);                          // last, so it only fills what the map leaves open
  return { root, sun, dispose() { root.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); sun.dispose(); } };
}
