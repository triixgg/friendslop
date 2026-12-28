// Turns map data into a handful of merged meshes, with corner shading baked in, plus sky and light.
import * as THREE from 'three';
import { TILE, grime, surface, tint } from './surfaces.js';
import { makeSky, skyLight } from './sky.js';
import { dress } from './dressing.js';
import { stepped, stepTop } from './details.js';
import { settings } from './settings.js';
import { raycast, topAt } from '../shared/physics.js';

const RAYS = []; for (const [r, n] of [[.22, 6], [.6, 8], [1.3, 8]]) for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + r * 3; RAYS.push([Math.cos(a) * .8 * r, .6 * r, Math.sin(a) * .8 * r, r < .3 ? 1.1 : r < 1 ? 1 : .8]); }
const WEIGHT = RAYS.reduce((n, r) => n + r[3], 0);

// Rays that ask how much sky a point can see: [x, y, z, weight]
const UP = [[0, 1, 0, 1.4]]; for (const [e, n, w] of [[.95, 4, 1], [.42, 5, .8]]) for (let i = 0; i < n; i++) { const a = (i + e) / n * Math.PI * 2; UP.push([Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e), w]); }
// What shows where an edge has been knocked about, by material
const WORN = { container: 'vec3(.2, .085, .04)', plate: 'mix(diffuseColor.rgb, vec3(.42, .4, .37), .65)', metal: 'vec3(.42, .4, .37)', wood: 'diffuseColor.rgb * 1.5 + .02', crate: 'diffuseColor.rgb * 1.45 + .02', brick: 'diffuseColor.rgb * 1.3 + .03', plaster: 'vec3(.5, .46, .4)' };
const GROUND = ['cobble', 'paving', 'cement'];
/** The close-up part, for high quality only: rounded and chipped edges, rust, water streaks, plaster fallen off its bricks, puddles.
    It is all worked out per pixel from numbers the mesh already carries, so it adds no geometry and no draw calls. */
const close = (kind, wet) => `
  vec2 mm = vMapUv * ${(kind === 'crate' ? 1.3 : TILE[kind] ?? 2).toFixed(2)}; vec3 gr = texture2D(grime, mm * .23).rgb; float fine = texture2D(grime, mm * 1.9 + .4).b, broad = texture2D(grime, mm * .047 + .2).g;
  float rim = min(min(vRim.x, vRim.y), min(vRim.z, vRim.w)), up = 1. - vUpright, lift = 0.;
  diffuseColor.rgb *= (.86 + .28 * fine) * (.78 + .24 * broad + .2 * gr.g);
  ${kind === 'plaster' ? `{ float off = gr.r * .6 + broad * .4 + (fine - .5) * .16 + vUpright * .1 * exp(-max(vEnv.y, 0.) * .9), hole = smoothstep(.645, .66, off) * vUpright; vec2 bx = dFdx(mm) / 1.3, by = dFdy(mm) / 1.3; vec4 b = vec4(0.); if (hole > 0.) b = textureGrad(under, mm / 1.3, bx, by);
    diffuseColor.rgb *= 1. - .3 * smoothstep(.6, .645, off) * (1. - hole); diffuseColor.rgb = mix(diffuseColor.rgb, mix(b.rgb, vec3(dot(b.rgb, vec3(.33))), .3) * vec3(.8, .72, .66) * (.7 + .3 * smoothstep(.66, .7, off)), hole); sampledDiffuseColor.a = mix(sampledDiffuseColor.a, .95, hole); lift -= hole * .02; }` : ''}
  ${kind === 'container' || kind === 'plate' || kind === 'metal' ? `{ float rust = smoothstep(.56, .8, gr.r * .62 + fine * .12 + broad * .26 + vUpright * .14 * exp(-max(vEnv.y, 0.) * 2.2)) * ${kind === 'container' ? '.85' : '.5'}; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.21, .09, .045) * (.6 + .9 * fine), rust); sampledDiffuseColor.a = mix(sampledDiffuseColor.a, 1., rust); }` : ''}
  if (vUpright > .5) { float run = textureLod(grime, vec2(mm.x * .21, mm.y * .006), 0.).b; diffuseColor.rgb *= 1. - vUpright * smoothstep(.48, .82, run) * (.12 + .3 * exp(-min(vRim.w, 6.) * .9)); }
  { float chip = smoothstep(.012, -.012, rim - .085 * smoothstep(.5, .82, fine * .6 + gr.g * .4)); diffuseColor.rgb = mix(diffuseColor.rgb, ${WORN[kind] ?? 'diffuseColor.rgb * 1.25 + .02'}, chip * .8); lift -= chip * .006; }
  float pool = 0.; ${wet && GROUND.includes(kind) ? `{ float w = broad * .75 + gr.r * .25, open = smoothstep(.8, .93, vEnv.x) * step(.5, up); pool = smoothstep(.6, .625, w) * open; float damp = smoothstep(.53, .61, w) * open; diffuseColor.rgb *= 1. - .42 * damp; sampledDiffuseColor.a = mix(sampledDiffuseColor.a, .5, damp * .6); }` : ''}`;
const CLOSE_NORMAL = `
  { vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), fN = normalize(vNormal), r1 = cross(dy, fN), r2 = cross(fN, dx); float det = dot(dx, r1), wide = max(.016, fwidth(rim) * 1.2);
    if (abs(det) > 1e-12) { vec3 g = (r1 * dFdx(rim) + r2 * dFdy(rim)) / det; float gl = length(g); if (rim < wide && gl < 1.6) normal = normalize(normal - g * (1. - rim / wide) * .95 * smoothstep(.12, .03, fwidth(rim)));
      vec3 h = (r1 * dFdx(lift) + r2 * dFdy(lift)) / det; normal = normalize(normal - clamp(h, -.7, .7)); }
    normal = normalize(mix(normal, fN, pool)); }`;
/** Teaches a lit material the extras of our maps: roughness kept in the colour picture's alpha, broad stains so tiles never look
    repeated, dirt near the ground, and light from the sky only where the sky can be seen. */
function patch(mat, kind, low, wet) {
  const near = !low && !['fabric', 'leaf', 'soil'].includes(kind);
  mat.onBeforeCompile = s => {
    if (near) { s.uniforms.grime = { value: grime() }; if (kind === 'plaster') s.uniforms.under = { value: surface('brick', false).map }; }
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 env; varying vec3 vEnv; varying float vUpright;${near ? 'attribute vec4 rim; varying vec4 vRim;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvEnv = env; vUpright = 1. - abs(normal.y);${near ? 'vRim = rim;' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vEnv; varying float vUpright;${near ? 'varying vec4 vRim; uniform sampler2D grime;' + (kind === 'plaster' ? 'uniform sampler2D under;' : '') : ''}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        #ifdef USE_MAP
          ${near || kind === 'fabric' || kind === 'leaf' ? '' : `vec3 far1 = texture2D(map, vMapUv * .137 + .31, 2.).rgb, far2 = texture2D(map, vMapUv.yx * .043 + .17, 3.).rgb; float stain = dot(far1, vec3(.4)) / (dot(far2, vec3(.4)) + .02);
          diffuseColor.rgb *= clamp(mix(1., stain, .4), .72, 1.25);`}
          float dirt = vUpright * exp(-max(vEnv.y, 0.) * 1.7) * .42; diffuseColor.rgb *= 1. - dirt * vec3(.8, .92, 1.);
          ${near ? close(kind, wet) : ''}
        #endif`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n#ifdef USE_MAP\nroughnessFactor = clamp(sampledDiffuseColor.a * roughness, .06, 1.);\n${near ? 'roughnessFactor = mix(roughnessFactor, .07, pool);' : ''}\n#endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${near ? '#ifdef USE_MAP' + CLOSE_NORMAL + '\n#endif' : ''}`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * vEnv.x + diffuseColor.rgb * vec3(1., .62, .3) * vEnv.z;\n' + (low ? '' : 'reflectedLight.indirectSpecular *= vEnv.x * vEnv.x * .8;\n'));
  };
  mat.customProgramCacheKey = () => 'map' + kind + low + wet; return mat;
}

/** What night changes: moonlight and floodlights instead of the sun. */
const NIGHT = { night: true, sky: [0x1b2c52, 0x33466e], sunColor: 0xb9cdf5 };
/** Cuts a big mesh into square blocks that share its points, so blocks out of view cost nothing. */
function blocks(geo, size) {
  const ix = geo.index.array, p = geo.attributes.position.array; if (!size || ix.length < 6000) return [geo]; const lists = new Map();
  for (let i = 0; i < ix.length; i += 3) { const k = Math.floor((p[ix[i] * 3] + p[ix[i + 1] * 3] + p[ix[i + 2] * 3]) / 3 / size) * 100 + Math.floor((p[ix[i] * 3 + 2] + p[ix[i + 1] * 3 + 2] + p[ix[i + 2] * 3 + 2]) / 3 / size); if (!lists.has(k)) lists.set(k, []); lists.get(k).push(ix[i], ix[i + 1], ix[i + 2]); }
  return [...lists.values()].map(l => { const g = new THREE.BufferGeometry(), b = new THREE.Box3(), v = new THREE.Vector3(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(l); for (const i of l) b.expandByPoint(v.fromArray(p, i * 3)); g.boundingBox = b; g.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); return g; });
}

/** renderer is optional: without it there are no reflections from the sky. time: 'day' or 'night'. */
export function buildWorld(place, renderer, time = 'day') {
  const night = time === 'night', map = night ? { ...place, ...NIGHT } : place, lamps = [];
  const root = new THREE.Group(), groups = {}, col = new THREE.Color(), low = settings.detail === 'low', solids = map.solids.filter(s => !s.clip);
  // Look-up grid, so "is this point inside something?" only checks what is near
  const cells = new Map(), C = 3; for (const s of solids) for (let i = Math.floor(s.x0 / C); i <= Math.floor(s.x1 / C); i++) for (let k = Math.floor(s.z0 / C); k <= Math.floor(s.z1 / C); k++) { const q = i * 1000 + k; if (!cells.has(q)) cells.set(q, []); cells.get(q).push(s); }
  const inside = (x, y, z) => { const l = cells.get(Math.floor(x / C) * 1000 + Math.floor(z / C)); if (l) for (const s of l) if (x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 && y > s.y0 && y < (!s.dir ? s.y1 : stepped(s) ? stepTop(s, x, z) : topAt(s, x, z))) return true; return false; };
  /** 1 in the open, darker in corners. The normal is always along one axis, or nearly up. */
  const light = (x, y, z, n) => { let hit = 0; for (const [a, b, c, w] of RAYS) { const p = n[1] > .5 ? [a, b, c] : n[1] < -.5 ? [a, -b, c] : Math.abs(n[0]) > .5 ? [b * Math.sign(n[0]), a, c] : [a, c, b * Math.sign(n[2])]; if (inside(x + p[0] + n[0] * .02, y + p[1] + n[1] * .02, z + p[2] + n[2] * .02)) hit += w; } return 1 - .62 * Math.min(1, hit / WEIGHT * 1.35); };
  const around = new Map(), REACH = 14, nearby = (x, z) => { const i = Math.floor(x / 8), k = Math.floor(z / 8), q = i * 1000 + k; let l = around.get(q); if (!l) around.set(q, l = solids.filter(s => s.x1 > i * 8 - REACH && s.x0 < i * 8 + 8 + REACH && s.z1 > k * 8 - REACH && s.z0 < k * 8 + 8 + REACH)); return l; };
  const seen = new Map(), Q = low ? 2.2 : 1.5;
  /** How open the sky is above a point, from about a half deep indoors to 1 in the open. */
  const sky = (x, y, z, n) => {
    x += n[0] * .5; y += Math.max(.35, n[1] * .5); z += n[2] * .5; const k = `${Math.round(x / Q)},${Math.round(y / Q)},${Math.round(z / Q)},${n.map(v => Math.round(v)).join('')}`; let v = seen.get(k); if (v !== undefined) return v;
    if (inside(x, y, z)) v = .45; else { let open = 0, all = 0; for (const [a, b, c, w] of UP) { if (a * n[0] + b * n[1] + c * n[2] < -.05) continue; all += w; if (!raycast(nearby(x, z), x, y, z, a, b, c, REACH)) open += w; } v = .6 + .4 * (all ? open / all : 0) ** .8; } seen.set(k, v); return v;
  };
  const bucket = tex => groups[tex] ??= { p: [], n: [], u: [], c: [], e: [], r: [], i: [] }, floor = map.low ?? 0;
  const uvOf = (v, n, T, out) => Math.abs(n[1]) > .5 ? out.push(v[0] / T, v[2] / T) : Math.abs(n[0]) > .5 ? out.push(v[2] / T * -Math.sign(n[0]), v[1] / T) : out.push(v[0] / T * Math.sign(n[2]), v[1] / T);

  // Big surfaces are cut into cells, finer where something touches them, so the corner shading has somewhere to land
  const cuts = (a, b, near) => { const l = [a, b]; for (const [p, q] of near) for (const v of [p - .5, p, q, q + .5]) if (v > a + .15 && v < b - .15) l.push(v); l.sort((x, y) => x - y); const out = [l[0]]; for (const v of l.slice(1)) { const from = out.at(-1); if (v - from < .15 && v !== b) continue; const n = Math.ceil((v - from) / 2.2); for (let i = 1; i <= n; i++) out.push(from + (v - from) * i / n); } return out; };
  for (const s of solids) {
    if (stepped(s)) continue; // drawn step by step in details.js
    const whole = s.tex === 'crate', base = s.g ?? floor, { x0, x1, y0, y1, z0, z1 } = s, near = low ? [] : solids.filter(o => o !== s && o.x1 > x0 - .1 && o.x0 < x1 + .1 && o.z1 > z0 - .1 && o.z0 < z1 + .1 && o.y1 > y0 - .1 && o.y0 < y1 + .1);
    const X = cuts(x0, x1, near.map(o => [o.x0, o.x1])), Y = cuts(y0, y1, near.map(o => [o.y0, o.y1])), Z = cuts(z0, z1, near.map(o => [o.z0, o.z1])), topY = (x, z) => s.dir ? topAt(s, x, z) : y1;
    const face = (U, W, at, n) => { // at(u, w) -> point; n = outward normal
      const tex = s.tex === 'concrete' && n[1] > .5 ? 'cement' : s.tex, g = bucket(tex), T = TILE[tex] ?? 2, hue = tint(tex, s.c), flip = (() => { const [a, b, c, d] = [at(U[0], W[0]), at(U.at(-1), W[0]), at(U.at(-1), W.at(-1)), at(U[0], W.at(-1))], e = c.map((v, i) => v - a[i]), f = d.map((v, i) => v - b[i]); return (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2] < 0; })(), ids = new Map();
      // How far each point is from the four edges of this face. An edge that runs on into another block, or ends in a corner, does not count.
      const ends = [[0, 0], [U.length - 1, 0], [0, 1], [W.length - 1, 1]].map(([k, w]) => { if (low) return 1; let shut = 0; for (const f of [.15, .5, .85]) { const other = w ? U : W, o = other[0] + (other.at(-1) - other[0]) * f, l = w ? W : U, p = w ? at(o, l[k]) : at(l[k], o), q = w ? at(o, l[k ? 0 : l.length - 1]) : at(l[k ? 0 : l.length - 1], o), d = p.map((v, i) => v - q[i]), m = Math.hypot(...d) || 1, t = s => p.map((v, i) => v + d[i] / m * .04 + n[i] * s); if (inside(...t(-.04)) || inside(...t(.04))) shut++; } return shut > 1; });
      const upright = Math.abs(n[0]) > .5, rimOf = (i, j) => { const r = [U[i] - U[0], U.at(-1) - U[i], W[j] - W[0], W.at(-1) - W[j]].map((v, k) => ends[k] ? v + 50 : v); return upright ? [r[2], r[3], r[0], r[1]] : r; };
      const point = (i, j) => { const k = i * 512 + j; if (ids.has(k)) return ids.get(k); const v = at(U[i], W[j]), id = g.p.length / 3, near1 = light(...v, n), shade = .45 + .55 * near1; if (!low) g.r.push(...rimOf(i, j)); g.e.push(sky(...v, n) * near1 * (n[1] < -.5 ? .7 : 1), v[1] - base); g.p.push(...v); g.n.push(...n); if (whole) { const u = (U[i] - U[0]) / (U.at(-1) - U[0]), w = (W[j] - W[0]) / (W.at(-1) - W[0]); Math.abs(n[0]) > .5 ? g.u.push(w, u) : g.u.push(u, w); } else uvOf(v, n, T, g.u); g.c.push(hue[0] * shade, hue[1] * shade, hue[2] * shade); ids.set(k, id); return id; };
      for (let i = 0; i + 1 < U.length; i++) for (let j = 0; j + 1 < W.length; j++) { const m = at((U[i] + U[i + 1]) / 2, (W[j] + W[j + 1]) / 2), q = (u, w) => { const v = at(U[i] + (U[i + 1] - U[i]) * u, W[j] + (W[j + 1] - W[j]) * w); return inside(v[0] + n[0] * .03, v[1] + n[1] * .03, v[2] + n[2] * .03); };
        // Left out only when something covers it right up to its edges; a strip left over would be a gap you could see under the map through.
        const e = Math.min(.08, .012 / (U[i + 1] - U[i])), o2 = Math.min(.08, .012 / (W[j + 1] - W[j])); if (q(.5, .5) && q(e, o2) && q(1 - e, o2) && q(e, 1 - o2) && q(1 - e, 1 - o2)) continue; if (m[1] < floor - 6) continue; const a = point(i, j), b = point(i + 1, j), c = point(i + 1, j + 1), d = point(i, j + 1); const o = g.e, dark = (x, y) => o[x * 2] + o[y * 2]; const [p, r, t, v] = flip ? [a, d, c, b] : [a, b, c, d]; dark(p, t) > dark(r, v) ? g.i.push(p, r, t, p, t, v) : g.i.push(r, t, v, r, v, p); }
    };
    let up = [0, 1, 0]; if (s.dir) { const k = (y1 - y0) / (s.dir[1] === 'x' ? x1 - x0 : z1 - z0), l = Math.hypot(1, k), o = s.dir[0] === '+' ? -k / l : k / l; up = s.dir[1] === 'x' ? [o, 1 / l, 0] : [0, 1 / l, o]; }
    face(X, Z, (x, z) => [x, topY(x, z), z], up); if (y0 > -.9 + floor && y0 !== base) face(X, Z, (x, z) => [x, y0, z], [0, -1, 0]);
    const part = v => (v - y0) / (y1 - y0), side = (x, v, z) => [x, y0 + (topY(x, z) - y0) * part(v), z];
    face(X, Y, (x, v) => side(x, v, z0), [0, 0, -1]); face(X, Y, (x, v) => side(x, v, z1), [0, 0, 1]); face(Y, Z, (v, z) => side(x0, v, z), [-1, 0, 0]); face(Y, Z, (v, z) => side(x1, v, z), [1, 0, 0]);
  }
  /** One small decorative box, shaded by whatever is around its middle. */
  const add = (tex, c, [x0, x1, y0, y1, z0, z1], power = 0) => {
    if (power) lamps.push([(x0 + x1) / 2, (y0 + y1) / 2 - .1, (z0 + z1) / 2, power]); else if (night && tex === 'glow' && y1 < 17) lamps.push([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, (x1 - x0) * (y1 - y0) + (z1 - z0) * (y1 - y0) > .03 ? 1 : .34]);
    const g = bucket(tex), T = TILE[tex] ?? 1, [r, gr, b] = tint(tex, c), chunky = Math.min(x1 - x0, y1 - y0, z1 - z0) > .24, mid = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], size = [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2];
    for (const [n, q] of [[[0, 1, 0], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]]], [[0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]], [[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]], [[0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]], [[1, 0, 0], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]], [[-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]]]) {
      const m = [0, 1, 2].map(i => (q[0][i] + q[2][i]) / 2 + n[i] * .02); if (inside(...m)) { const k = q.every(v => inside(v[0] * .96 + m[0] * .04 + n[0] * .02, v[1] * .96 + m[1] * .04 + n[1] * .02, v[2] * .96 + m[2] * .04 + n[2] * .02)); if (k) continue; }
      const at = g.p.length / 3, open = sky(...mid.map((v, i) => v + n[i] * size[i]), n) * (n[1] < -.5 ? .7 : 1); for (const v of q) { if (!low) chunky ? n[1] ? g.r.push(v[0] - x0, x1 - v[0], v[2] - z0, z1 - v[2]) : n[0] ? g.r.push(v[2] - z0, z1 - v[2], v[1] - y0, y1 - v[1]) : g.r.push(v[0] - x0, x1 - v[0], v[1] - y0, y1 - v[1]) : g.r.push(50, 50, 50, 50); g.p.push(...v); g.n.push(...n); uvOf(v, n, T, g.u); g.c.push(r, gr, b); g.e.push(open, 9); } g.i.push(at, at + 1, at + 2, at, at + 2, at + 3); }
  };
  const ico = new THREE.IcosahedronGeometry(1, 2).attributes.position;
  /** A lumpy ball of leaves. */
  const blob = (c, x, y, z, r) => { const g = bucket('leaf'); for (let i = 0; i < ico.count; i++) { const a = ico.getX(i), b = ico.getY(i), d = ico.getZ(i), k = r * (1 + .17 * Math.sin(a * 5 + x) * Math.cos(d * 6 + z) + .1 * Math.sin(b * 9)), shade = .62 + .38 * (b * .5 + .5); g.i.push(g.p.length / 3); g.p.push(x + a * k, y + b * k * .85, z + d * k); g.n.push(a, b, d); g.u.push((a + x) * r / 1.6, (b + d) * r / 1.6); col.set(c); g.c.push(col.r * shade, col.g * shade, col.b * shade); g.e.push(shade, 9); if (!low) g.r.push(50, 50, 50, 50); } };
  /** One flat polygon, corners counter-clockwise seen from outside. */
  const poly = (tex, c, l) => {
    const g = bucket(tex), T = TILE[tex] ?? 1, hue = tint(tex, c), a = l[0], sub = (p, q) => p.map((v, i) => v - q[i]), cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], unit = v => { const k = Math.hypot(...v) || 1; return v.map(q => q / k); }, dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
    const n = unit(cross(sub(l[1], a), sub(l[2], a))), e = Math.abs(n[1]) > .99 ? [1, 0, 0] : unit(cross([0, 1, 0], n)), u = cross(n, e), at = g.p.length / 3, mid = [0, 1, 2].map(i => l.reduce((t, p) => t + p[i], 0) / l.length), open = sky(...mid, n);
    for (const v of l) { g.p.push(...v); g.n.push(...n); g.u.push(dot(v, e) / T, dot(v, u) / T); g.c.push(...hue); g.e.push(open, 9); if (!low) g.r.push(50, 50, 50, 50); } for (let i = 1; i + 1 < l.length; i++) g.i.push(at, at + i, at + i + 1);
  };
  dress(map, { add, poly, blob, inside, root, low });

  // At night every lamp warms the walls and ground around it
  const pools = new Map(); for (const l of lamps) for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) { const c = (Math.floor(l[0] / 7) + i) * 1000 + Math.floor(l[2] / 7) + k; if (!pools.has(c)) pools.set(c, []); pools.get(c).push(l); }
  const lampAt = (x, y, z, a, b, c) => { let sum = 0; for (const [p, q, r, w] of pools.get(Math.floor(x / 7) * 1000 + Math.floor(z / 7)) ?? []) { const u = p - x, v = q - y, t = r - z, d = u * u + v * v + t * t; if (d < 49) sum += w * Math.max(.12, (u * a + v * b + t * c) / Math.sqrt(d + .01)) / (1 + d * .32) * (1 - d / 49); } return Math.min(1.5, sum * 1.9); };

  for (const [tex, g] of Object.entries(groups)) {
    const geo = new THREE.BufferGeometry(), flat = tex === 'glow' || tex === 'glass' || tex === 'lit', metal = tex === 'metal' || tex === 'plate' || tex === 'container';
    geo.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.u, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(g.c, 3)); const e = new Float32Array(g.e.length / 2 * 3); for (let i = 0, j = 0, p = 0; j < e.length; i += 2, j += 3, p += 3) { e[j] = g.e[i]; e[j + 1] = g.e[i + 1]; if (lamps.length && !flat) e[j + 2] = lampAt(g.p[p], g.p[p + 1], g.p[p + 2], g.n[p], g.n[p + 1], g.n[p + 2]); } geo.setAttribute('env', new THREE.BufferAttribute(e, 3)); if (!low && !flat && !['fabric', 'leaf', 'soil'].includes(tex)) geo.setAttribute('rim', new THREE.Float32BufferAttribute(g.r, 4)); geo.setIndex(g.i);
    const mat = tex === 'glow' || tex === 'lit' ? new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xffffff }) : low ? tex === 'glass' ? new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 90, specular: 0x9ab4c0 }) : patch(new THREE.MeshLambertMaterial({ ...surface(tex, false), vertexColors: true }), tex, true)
      : tex === 'glass' ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .08, metalness: .55, envMapIntensity: 1.6 }) : patch(new THREE.MeshStandardMaterial({ ...surface(tex, true), vertexColors: true, metalness: metal ? .12 : 0 }), tex, false, !map.indoor);
    if (tex === 'glow') mat.color.setScalar(low ? 1.4 : 5); if (tex === 'lit') mat.color.setScalar(1.1);
    if (!flat) mat.shadowSide = THREE.FrontSide;
    for (const part of blocks(geo, map.bounds[0] > 40 ? 52 : 0)) { const m = new THREE.Mesh(part, mat); m.castShadow = !flat; m.receiveShadow = !flat || tex === 'glass'; m.matrixAutoUpdate = false; root.add(m); }
  }
  root.add(new THREE.HemisphereLight(new THREE.Color(map.sky[0]).lerp(new THREE.Color(0xf3ece2), map.indoor ? .72 : .35), 0xb89c84, night ? low || !renderer ? 2.1 : 1.6 : (map.indoor ? 2.4 : 1.15) + (low || !renderer ? .5 : 0)));
  const sun = new THREE.DirectionalLight(map.sunColor, night ? 1.7 : map.indoor ? 3.4 : 4.6), reach = Math.hypot(...map.bounds) + 3;
  sun.position.set(...map.sun).normalize().multiplyScalar(reach + 40); sun.castShadow = true;
  sun.shadow.mapSize.setScalar(low ? 2048 : 4096); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: reach * 2 + 80 });
  sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true;  // the map never moves, so draw its shadows once
  root.add(sun, sun.target);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(880, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: new THREE.Color(map.sky[1]).multiplyScalar(.62) })); ground.position.y = map.roof ? -16 : floor - 3.2; root.add(ground);
  const dome = makeSky(map, sun.position); root.add(dome);           // drawn last, so it only fills what the map leaves open
  const env = renderer && !low ? skyLight(renderer, dome) : null;
  return { root, sun, env, night, fog: new THREE.Color(night ? 0x16223e : map.sky[1]).lerp(new THREE.Color(0xbfd4ea), map.indoor || night ? 0 : .5), envLevel: night ? .8 : map.indoor ? .35 : .55, dispose() { env?.dispose(); root.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); sun.dispose(); } };
}
