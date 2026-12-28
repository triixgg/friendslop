// Turns the original player model into client/assets/runner.glb. Only needed if the model or its paint job changes.
// Usage: node prepare-runner.js player_model.glb logo.png runner.glb
// Needs, installed next to a copy of this file: @gltf-transform/core @gltf-transform/extensions meshoptimizer sharp
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
const [, , SRC, LOGO, OUT] = process.argv;
const SUITS = { teal: [47, 184, 166], amber: [240, 146, 62] }, SKIN = [231, 178, 152];
const src = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(SRC); await MeshoptSimplifier.ready;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

// ---- Skeleton, in the file's own units (y up, facing +z, her right side at -x)
const J = { pelvis: [.14, -4.4, -.2], spine: [.1, -3, -.25], chest: [.05, -1.05, -.3], head: [0, -.7, -.25], top: [0, .9, -.1],
  armR: [-.93, -1.4, -.25], elbowR: [-1.16, -2.9, -.58], wristR: [-1.25, -4.3, -.4],
  armL: [1.02, -1.4, -.25], elbowL: [1.32, -2.85, -.36], wristL: [1.52, -4.12, -.15],
  hipR: [-.32, -4.4, -.2], kneeR: [-.45, -7.2, -.1], ankleR: [-.2, -10.1, -.55], toeR: [-.5, -10.65, .55],
  hipL: [.6, -4.4, -.15], kneeL: [.85, -7.2, .6], ankleL: [1.02, -10.1, .3], toeL: [1.35, -10.65, 1.5] };
// bone: [from, to, reach]; a point belongs to the bone it is nearest to, relative to that reach
const BONES = { pelvis: ['pelvis', 'spine', .95], spine: ['spine', 'chest', .95], chest: ['chest', 'chest', 1.5], head: ['head', 'top', .7],
  upperR: ['armR', 'elbowR', .36], lowerR: ['elbowR', 'wristR', .3], handR: ['wristR', 'knuckleR', .3], fingersR: ['knuckleR', 'midR', .24], tipsR: ['midR', 'tipR', .24], thumbR: ['thumbR', 'nailR', .15], thighR: ['hipR', 'kneeR', .5], shinR: ['kneeR', 'ankleR', .42], footR: ['ankleR', 'toeR', .4],
  upperL: ['armL', 'elbowL', .36], lowerL: ['elbowL', 'wristL', .3], handL: ['wristL', 'knuckleL', .3], fingersL: ['knuckleL', 'midL', .24], tipsL: ['midL', 'tipL', .24], thumbL: ['thumbL', 'nailL', .15], thighL: ['hipL', 'kneeL', .5], shinL: ['kneeL', 'ankleL', .42], footL: ['ankleL', 'toeL', .4] };
const names = Object.keys(BONES), K = 1.75 / 11.86, place = ([x, y, z]) => [-(x - .1) * K, (y + 10.83) * K, -(z + .1) * K];
// Hand joints, measured in game space (metres, facing -z)
for (const [k, p] of Object.entries({ knuckleL: [-.224, .914, -.024], midL: [-.228, .866, -.03], tipL: [-.224, .816, -.038], thumbL: [-.207, .947, -.028], nailL: [-.192, .888, -.054], knuckleR: [.227, .884, .044], midR: [.231, .839, .038], tipR: [.23, .788, .026], thumbR: [.19, .91, .016], nailR: [.2, .853, .001] })) J[k] = [.1 - p[0] / K, p[1] / K - 10.83, -p[2] / K - .1];
const near = (p, a, b) => { const d = b.map((v, i) => v - a[i]), l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, t = l ? clamp(((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / l) : 0; return Math.hypot(...p.map((v, i) => v - a[i] - d[i] * t)); };

function read(node) {
  const m = node.getMesh().listPrimitives()[0], w = node.getWorldMatrix(), P = m.getAttribute('POSITION'), N = m.getAttribute('NORMAL'), U = m.getAttribute('TEXCOORD_0'), pos = [], nor = [], uv = [], v = [];
  for (let i = 0; i < P.getCount(); i++) { P.getElement(i, v); pos.push([0, 1, 2].map(r => w[r] * v[0] + w[4 + r] * v[1] + w[8 + r] * v[2] + w[12 + r])); N.getElement(i, v); const n = [0, 1, 2].map(r => w[r] * v[0] + w[4 + r] * v[1] + w[8 + r] * v[2]), l = Math.hypot(...n) || 1; nor.push(n.map(x => x / l)); uv.push([...U.getElement(i, [])]); }
  return { pos, nor, uv, idx: Array.from(m.getIndices().getArray()), image: m.getMaterial().getBaseColorTexture().getImage() };
}
const part = Object.fromEntries(src.getRoot().listNodes().filter(n => n.getMesh()).map(n => [n.getParentNode().getName(), n]).map(([k, n]) => [k, read(n)]));

/** Weights for the four strongest bones per point, blurred along the surface so limbs never tug on what they merely touch. */
function skin(o) {
  { // The loose strap under one arm can't follow a raised arm, so it goes
    const up = o.pos.map((_, i) => i), ids = new Map(), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; o.pos.forEach((p, i) => { const k = p.map(v => Math.round(v * 500)).join(); if (ids.has(k)) up[find(i)] = find(ids.get(k)); else ids.set(k, i); }); for (let i = 0; i < o.idx.length; i += 3) { up[find(o.idx[i])] = find(o.idx[i + 1]); up[find(o.idx[i + 1])] = find(o.idx[i + 2]); }
    const pieces = new Map(); for (const i of new Set(o.idx)) { const k = find(i), b = pieces.get(k) ?? [9, 9, 9, -9, -99, -9, 0]; for (let a = 0; a < 3; a++) { b[a] = Math.min(b[a], o.pos[i][a]); b[a + 3] = Math.max(b[a + 3], o.pos[i][a]); } b[6]++; pieces.set(k, b); }
    for (const [k, b] of pieces) { const strap = b[6] < 1500 && b[4] < -1 && b[1] > -3.5 && b[5] - b[2] > 1.05; console.log('piece', b.map(v => +v.toFixed(2)).join(' '), strap ? 'dropped' : ''); if (strap) o.idx = o.idx.filter((_, i) => find(o.idx[i - i % 3]) !== k); } }
  const ids = new Map(), weld = o.pos.map(p => { const k = p.map(v => Math.round(v * 500)).join(); if (!ids.has(k)) ids.set(k, ids.size); return ids.get(k); }), n = ids.size, at = []; weld.forEach((k, i) => { at[k] = o.pos[i]; });
  const next = Array.from({ length: n }, () => new Set()); for (let i = 0; i < o.idx.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const p = weld[o.idx[i + a]], q = weld[o.idx[i + b]]; next[p].add(q); next[q].add(p); }
  const nearest = (p, skip) => { let best = 0, d = 1e9; names.forEach((k, j) => { const [a, b, r] = BONES[k], s = near(p, J[a], J[b]) / r; if (s < d && !(k.startsWith('thigh') && p[1] > -4.4) && !(skip && /hand|fingers|tips|thumb|lower|upper/.test(k))) { d = s; best = j; } }); return best; };
  const own = at.map(p => nearest(p)), isH = k => /hand|fingers|tips|thumb|lower|upper/.test(names[k]), root = at.map((_, i) => i), find = i => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; }; next.forEach((l, i) => l.forEach(q => { root[find(i)] = find(q); }));
  for (const s of ['R', 'L']) { // hands hang beside the hips: only what is joined to a fingertip counts as arm
    let tip = 0; at.forEach((p, i) => { if (Math.hypot(...p.map((v, j) => v - J['tip' + s][j])) < Math.hypot(...at[tip].map((v, j) => v - J['tip' + s][j]))) tip = i; }); const seen = new Set([tip]), todo = [tip]; own[tip] = names.indexOf('tips' + s);
    while (todo.length) for (const q of next[todo.pop()]) if (!seen.has(q) && isH(own[q])) { seen.add(q); todo.push(q); }
    own.forEach((k, i) => { if (isH(k) && names[k].endsWith(s) && !seen.has(i) && find(i) === find(tip)) own[i] = nearest(at[i], true); }); }
  let w = own.map(k => { const f = new Float32Array(names.length); f[k] = 1; return f; });
  o.owner = weld.map(k => own[k]);
  for (let t = 0; t < 7; t++) w = w.map((f, i) => { if (t > 1 && /hand|fingers|tips|thumb/.test(names[own[i]])) return f; const g = f.map(v => v * .5), s = .5 / (next[i].size || 1); if (!next[i].size) return f; for (const q of next[i]) for (let j = 0; j < g.length; j++) g[j] += w[q][j] * s; return g; });
  o.w = weld.map(k => { const s = [...w[k]].map((v, j) => [v, j]).sort((a, b) => b[0] - a[0]).slice(0, 4), t = s.reduce((a, b) => a + b[0], 0); return s.map(([v, j]) => [v / t, j]); });
}
skin(part.body);

// ---- Paint. Each texel learns which body part it lies on and where that is in space.
const T = 2048, raw = await sharp(part.body.image).resize(T, T).removeAlpha().raw().toBuffer(), where = new Float32Array(T * T * 4).fill(-1);  // x, y, front-facing, bone
{ const o = part.body; for (let i = 0; i < o.idx.length; i += 3) { const t = [0, 1, 2].map(k => o.idx[i + k]), q = t.map(k => o.uv[k].map(v => v * T)), area = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]); if (!area) continue; const own = o.owner[t[0]];
  for (let y = Math.max(0, Math.floor(Math.min(...q.map(a => a[1])) - 2)); y <= Math.min(T - 1, Math.max(...q.map(a => a[1])) + 2); y++) for (let x = Math.max(0, Math.floor(Math.min(...q.map(a => a[0])) - 2)); x <= Math.min(T - 1, Math.max(...q.map(a => a[0])) + 2); x++) {
    const b = ((x - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (y - q[0][1])) / area, c = ((q[1][0] - q[0][0]) * (y - q[0][1]) - (x - q[0][0]) * (q[1][1] - q[0][1])) / area, a = 1 - b - c, out = Math.min(a, b, c), px = (y * T + x) * 4; if (out < -.12 || out < 0 && where[px + 3] >= 0) continue;
    where[px] = a * o.pos[t[0]][0] + b * o.pos[t[1]][0] + c * o.pos[t[2]][0]; where[px + 1] = a * o.pos[t[0]][1] + b * o.pos[t[1]][1] + c * o.pos[t[2]][1]; where[px + 2] = a * o.nor[t[0]][2] + b * o.nor[t[1]][2] + c * o.nor[t[2]][2]; where[px + 3] = own; } } }
const isHand = k => k >= 0 && /hand|fingers|tips|thumb/.test(names[k]), red = i => raw[i] - (raw[i + 1] + raw[i + 2]) / 2, hands = new Uint8Array(T * T);
for (let i = 0; i < T * T; i++) { const k = where[i * 4 + 3], r = raw[i * 3], g = raw[i * 3 + 1], b = raw[i * 3 + 2]; hands[i] = isHand(k) || /lower/.test(names[k] ?? '') && g - b > 14 && r - b > 40 && r > 120 ? 1 : 0; }
// Red and blood are filled in from the clean cloth around them, coarse to fine.
let level = { n: T, c: new Float32Array(T * T), w: new Float32Array(T * T) }; for (let i = 0; i < T * T; i++) { const ok = where[i * 4 + 3] >= 0 && !hands[i] ? 1 - smooth(13, 24, red(i * 3)) : 0; level.w[i] = ok; level.c[i] = (raw[i * 3] * .3 + raw[i * 3 + 1] * .5 + raw[i * 3 + 2] * .2) * ok; }
const levels = [level]; while (level.n > 4) { const n = level.n / 2, u = { n, c: new Float32Array(n * n), w: new Float32Array(n * n) }; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let c = 0, w = 0; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const i = (y * 2 + b) * level.n + x * 2 + a; c += level.c[i]; w += level.w[i]; } const s = w > 1 ? 1 / w : 1; u.c[y * n + x] = c * s; u.w[y * n + x] = w * s; } levels.push(level = u); }
let fill = level.c.map((c, i) => level.w[i] ? c / level.w[i] : 200), fn = level.n;
for (let l = levels.length - 2; l >= 0; l--) { const u = levels[l], f = new Float32Array(u.n * u.n); for (let y = 0; y < u.n; y++) for (let x = 0; x < u.n; x++) { const X = clamp((x - .5) / 2, 0, fn - 1.001), Y = clamp((y - .5) / 2, 0, fn - 1.001), i = Math.floor(X), j = Math.floor(Y), a = X - i, b = Y - j, s = fill[j * fn + i] * (1 - a) * (1 - b) + fill[j * fn + i + 1] * a * (1 - b) + fill[(j + 1) * fn + i] * (1 - a) * b + fill[(j + 1) * fn + i + 1] * a * b, k = y * u.n + x, w = Math.min(1, u.w[k]); f[k] = u.c[k] + s * (1 - w); } fill = f; fn = u.n; }
const lg = await sharp(LOGO).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), LW = lg.info.width, LH = lg.info.height; let box = [LW, LH, 0, 0]; for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) if (lg.data[(y * LW + x) * 4 + 3] > 128) box = [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)];
const logoAt = (u, v) => { if (u < 0 || v < 0 || u > 1 || v > 1) return 0; const x = Math.round(box[0] + u * (box[2] - box[0])), y = Math.round(box[1] + v * (box[3] - box[1])); return lg.data[(y * LW + x) * 4 + 3] / 255; }, ratio = (box[3] - box[1]) / (box[2] - box[0]);
const MARKS = [{ x: .1, y: -2.95, w: 1.12, face: 1 }, { x: .1, y: -1.95, w: 1.4, face: -1 }]; // under the bust, and across the back
function suit([R, G, B]) {
  const out = Buffer.alloc(T * T * 3); for (let i = 0; i < T * T; i++) { let c;
    if (hands[i]) { const l = clamp((raw[i * 3] * .5 + raw[i * 3 + 1] * .5) / 190, .5, 1.12), k = .72 + l * .27; c = SKIN.map(v => v * k); }
    else { const l = fill[i], cloth = smooth(110, 175, l), k = Math.min(1.12, l / 204); c = [R, G, B].map(v => cloth * v * k + (1 - cloth) * (l * .92 + 6)); // light cloth takes the team colour, dark panels stay dark
      const [x, y, f, b] = where.subarray(i * 4, i * 4 + 4); if (b >= 0 && !/upper|lower/.test(names[b])) for (const m of MARKS) if (f * m.face > .1) { const a = logoAt((x - m.x) * m.face / m.w + .5, (m.y - y) / (m.w * ratio) + .5); c = c.map(v => v + (250 - v) * a); } }
    for (let j = 0; j < 3; j++) out[i * 3 + j] = clamp(c[j], 0, 255); }
  return sharp(out, { raw: { width: T, height: T, channels: 3 } }).resize(1024, 1024).ensureAlpha().png().toBuffer();
}
// ---- One 2048 x 1024 sheet: body, face, hair, eyes, brows
const hairMeta = await sharp(part.Hair.image).metadata(), hair = await sharp(part.Hair.image).extract({ left: 0, top: Math.floor(hairMeta.height * .75), width: hairMeta.width / 2, height: Math.floor(hairMeta.height / 4) }).resize(512, 512, { fit: 'fill' }).ensureAlpha().modulate({ brightness: .86 }).png().toBuffer();
const face = await sharp(part.face.image).resize(512, 512).ensureAlpha().png().toBuffer(), eye = await sharp(part.eyeInnerL.image).resize(256, 256).flatten({ background: '#ddd' }).ensureAlpha().png().toBuffer();
const ba = await sharp(part.eyebrow.image).resize(256, 256).ensureAlpha().extractChannel(3).toBuffer(), brow = await sharp({ create: { width: 256, height: 256, channels: 3, background: '#4a4038' } }).joinChannel(ba).png().toBuffer();
const sheet = async c => sharp({ create: { width: 2048, height: 1024, channels: 4, background: { r: 120, g: 110, b: 105, alpha: 0 } } }).composite([{ input: await suit(c), left: 0, top: 0 }, { input: face, left: 1024, top: 0 }, { input: hair, left: 1536, top: 0 }, { input: eye, left: 1024, top: 512 }, { input: brow, left: 1280, top: 512 }]).webp({ quality: 86, alphaQuality: 90 }).toBuffer();
const into = { body: ([u, v]) => [u / 2, v], face: q => q ? [.5 + q[0] / 4, q[1] / 2] : [.75 + .015, (.855 - .75) * 2], Hair: ([u, v]) => [.75 + u / 2, (v - .75) * 2], eyeInnerL: ([u, v]) => [.5 + u / 8, .5 + v / 4], eyeInnerR: ([u, v]) => [.5 + u / 8, .5 + v / 4], eyebrow: ([u, v]) => [.625 + u / 8, .5 + v / 4] };

/** Thin out each strand on its own, so none of them vanish and none get tangled together. */
function thin(o, keep, least) {
  const up = o.pos.map((_, i) => i), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; for (let i = 0; i < o.idx.length; i += 3) { up[find(o.idx[i])] = find(o.idx[i + 1]); up[find(o.idx[i + 1])] = find(o.idx[i + 2]); }
  const flat = Float32Array.from(o.pos.flat()), uv = Float32Array.from(o.uv.flat()), strands = new Map(), was = o.idx.length / 3; for (let i = 0; i < o.idx.length; i += 3) { const k = find(o.idx[i]); if (!strands.has(k)) strands.set(k, []); strands.get(k).push(o.idx[i], o.idx[i + 1], o.idx[i + 2]); }
  o.idx = []; for (const s of strands.values()) { const want = Math.max(least, Math.round(s.length / 3 * keep)) * 3; if (want >= s.length) { o.idx.push(...s); continue; } const [idx] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(s), flat, 3, uv, 2, [.4, .4], null, want, 1, ['Permissive']); o.idx.push(...idx); }
  console.log('strands', strands.size, 'triangles', was, '->', o.idx.length / 3);
}
thin(part.Hair, .05, 8); thin(part.eyeInnerL, .15, 20); thin(part.eyeInnerR, .15, 20);
{ // Whatever scalp shows between the strands is hair-coloured
  const f = part.face, idx = f.idx; f.w = f.pos.map(p => { const t = smooth(-1, -.62, p[1]); return [[t, names.indexOf('head')], [1 - t, names.indexOf('chest')]]; }); f.idx = []; const copy = new Map(); for (let i = 0; i < idx.length; i += 3) { const t = idx.slice(i, i + 3), c = [0, 1, 2].map(k => (f.pos[t[0]][k] + f.pos[t[1]][k] + f.pos[t[2]][k]) / 3); if (c[1] < -1 && (Math.abs(c[0]) > .42 || c[2] < -.35)) continue; if (!(c[1] > -.5 && c[2] < -.12 || c[1] > .62)) { f.idx.push(...t); continue; } for (const v of t) { if (!copy.has(v)) { copy.set(v, f.pos.length); f.pos.push(f.pos[v]); f.nor.push(f.nor[v]); f.w.push(f.w[v]); f.uv.push(null); } f.idx.push(copy.get(v)); } } }
const P = [], N = [], U = [], JN = [], W = [], I = [], head = names.indexOf('head');
for (const [k, f] of Object.entries(into)) { const o = part[k], map = new Map(); for (const i of o.idx) { if (!map.has(i)) { map.set(i, P.length / 3); P.push(...place(o.pos[i])); const n = o.nor[i]; N.push(-n[0], n[1], -n[2]); U.push(...f(o.uv[i])); const w = o.w?.[i] ?? [[1, head]]; for (let q = 0; q < 4; q++) { W.push(w[q]?.[0] ?? 0); JN.push(w[q]?.[1] ?? 0); } } I.push(map.get(i)); } }
/** The same points joined by about a quarter of the triangles. */
function distant() {
  const flat = Float32Array.from(P), uv = Float32Array.from(U), parts = new Map(), up = Array.from({ length: P.length / 3 }, (_, i) => i), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; for (let i = 0; i < I.length; i += 3) { up[find(I[i])] = find(I[i + 1]); up[find(I[i + 1])] = find(I[i + 2]); }
  const hair = [], rest = []; for (let i = 0; i < I.length; i += 3) (U[I[i] * 2] >= .75 ? hair : rest).push(I[i], I[i + 1], I[i + 2]); for (let i = 0; i < hair.length; i += 3) { const k = find(hair[i]); if (!parts.has(k)) parts.set(k, []); parts.get(k).push(...hair.slice(i, i + 3)); }
  const out = [...MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(rest), flat, 3, uv, 2, [.3, .3], null, 3400 * 3, 1, ['Permissive'])[0]]; for (const s of parts.values()) out.push(...(s.length <= 12 ? s : MeshoptSimplifier.simplify(Uint32Array.from(s), flat, 3, Math.max(4, Math.round(s.length / 3 * .3)) * 3, 1)[0]));
  console.log('distant triangles', out.length / 3); return Uint16Array.from(out);
}
const d = new Document(), buf = d.createBuffer(), acc = (type, a) => d.createAccessor().setType(type).setArray(a).setBuffer(buf); d.createExtension(EXTTextureWebP).setRequired(true);
const mats = []; for (const [k, c] of Object.entries(SUITS)) { const img = await sheet(c); console.log(k, img.length); mats.push(d.createMaterial(k).setAlphaMode('MASK').setAlphaCutoff(.4).setDoubleSided(true).setBaseColorTexture(d.createTexture(k).setImage(img).setMimeType('image/webp'))); }
const prim = ix => d.createPrimitive().setIndices(ix).setAttribute('POSITION', at.p).setAttribute('NORMAL', at.n).setAttribute('TEXCOORD_0', at.u).setAttribute('JOINTS_0', at.j).setAttribute('WEIGHTS_0', at.w), full = acc('SCALAR', Uint16Array.from(I)), far = acc('SCALAR', distant()), at = { p: acc('VEC3', Float32Array.from(P)), n: acc('VEC3', Float32Array.from(N)), u: acc('VEC2', Float32Array.from(U)), j: acc('VEC4', Uint8Array.from(JN)), w: acc('VEC4', Float32Array.from(W)) };
if (P.length / 3 > 65535) throw Error('too many points'); const mesh = d.createMesh('runner'); mats.forEach((m, i) => mesh.addPrimitive(prim(i ? far : full).setMaterial(m))); // the first shape is for up close, the second for a distance
const joints = Object.fromEntries(Object.entries(J).map(([k, p]) => [k, place(p).map(v => +v.toFixed(4))])); d.createScene().addChild(d.createNode('runner').setMesh(mesh).setExtras({ joints, bones: Object.fromEntries(Object.entries(BONES).map(([k, b]) => [k, b.slice(0, 2)])) }));
Object.assign(d.getRoot().getAsset(), { copyright: '"Player model" by Just8 (sketchfab.com/Just8), CC BY 4.0. Changed: recoloured, logo added, simplified, skinned.' });
await new NodeIO().registerExtensions(ALL_EXTENSIONS).write(OUT, d); console.log('points', P.length / 3, 'triangles', I.length / 3);
