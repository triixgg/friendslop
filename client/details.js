// The small things that make a place look used: machinery, trucks, beams, lamps, pipes, stairs, litter.
// Same rule as dressing.js: flush with a surface, ankle-high or overhead, so nothing here ever hides a player or looks like cover.
const IRON = 0x3a4148, STEEL = 0x8d989c, DARK = 0x1f2428, CREAM = 0xe9e2d2, YELLOW = 0xe0ae3a;
const shade = (c, k) => [16, 8, 0].reduce((n, b) => n | Math.min(255, (c >> b & 255) * k) << b, 0);

/** Stairs drawn as real steps rather than one smooth slope. */
export const stepped = s => !!s.dir && ['wood', 'plate'].includes(s.tex) && s.y1 - s.y0 > 1.2;
const stepCount = s => Math.max(4, Math.round((s.y1 - s.y0) / .24));
/** Height of the step at a place on stairs like that. */
export const stepTop = (s, x, z) => { const n = stepCount(s), u = s.dir[1] === 'x' ? (x - s.x0) / (s.x1 - s.x0) : (z - s.z0) / (s.z1 - s.z0), i = Math.max(0, Math.min(n - 1, Math.floor(u * n))); return s.y0 + (s.y1 - s.y0) * ((s.dir[0] === '+' ? i : n - 1 - i) + .5) / n; };
export function detail(map, { add, poly, solids, tall, inside, fix, free, along, claim, spot, face, sheets, tries, scale, ground, floors, area, cross, R, rnd, pick, low, outdoor }) {
  const W = s => s.x1 - s.x0, D = s => s.z1 - s.z0, H = s => s.y1 - s.y0, G = s => s.g ?? 0, near = (a, b, e = .12) => Math.abs(a - b) < e;
  /** The four upright sides of a block; heights count from its own foot. */
  const sides = s => [['x', s.z0, -1, s.x0, s.x1], ['x', s.z1, 1, s.x0, s.x1], ['z', s.x0, -1, s.z0, s.z1], ['z', s.x1, 1, s.z0, s.z1]].map(([axis, at, o, a0, a1]) => ({ s, axis, at, o, a0, a1, g: s.y0, y1: H(s) }));
  const open = (f, a, y) => !inside(...spot(f, a, y, .1));
  /** An eight-cornered disc on a side: wheels, gauges, handwheels. */
  const disc = (f, tex, c, a, y, r, out) => { const l = []; for (let i = 0; i < 8; i++) { const k = i / 8 * Math.PI * 2 + .39; l.push(spot(f, a + Math.cos(k) * r, y + Math.sin(k) * r, out)); } poly(tex, c, f.axis === 'x' === f.o > 0 ? l : l.reverse()); };

  for (const s of solids) {
    const w = W(s), d = D(s), h = H(s), foot = s.y0 - G(s); if (s.dir) { if (stepped(s)) stairs(s); continue; }
    // Trucks: a cab with glass, doors and mirrors; a bonnet with a grille and lamps; round wheels
    if (s.tex === 'plate' && near(w, 1.8) && near(d, 2.1) && h > 1.7 && h < 2.2) {
      for (const f of sides(s)) if (f.axis === 'x') { fix(f, 'glass', 0x23343e, f.a0 + .55, f.a1 - .15, h * .55, h * .9, 0, .012); fix(f, 'plate', shade(s.c, .8), f.a0 + .45, f.a0 + .465, .1, h * .95, 0, .012); fix(f, 'plate', shade(s.c, .8), f.a1 - .1, f.a1 - .085, .1, h * .95, 0, .012); fix(f, 'plate', DARK, f.a0 + .55, f.a0 + .75, h * .45, h * .48, 0, .035); fix(f, 'plate', DARK, f.a1 - .2, f.a1 - .12, h * .6, h * .82, .03, .2); fix(f, 'plate', DARK, f.a0 + .5, f.a1 - .1, .02, .07, 0, .1); }
        else if (f.o > 0) { fix(f, 'glass', 0x23343e, f.a0 + .15, f.a1 - .15, h * .55, h * .92, 0, .012); for (const a of [f.a0 + .4, f.a1 - .8]) fix(f, 'plate', DARK, a, a + .5, h * .555, h * .57, .012, .03); }
      add('plate', shade(s.c, .9), [s.x0 + .1, s.x1 + .06, s.y1, s.y1 + .07, s.z0 + .08, s.z1 - .08]); for (const z of [.5, 1.05, 1.6]) add('glow', 0xffb347, [s.x1 - .06, s.x1 + .02, s.y1 + .07, s.y1 + .12, s.z0 + z - .06, s.z0 + z + .06]); continue;
    }
    if (s.tex === 'plate' && near(w, .8) && near(d, 2, .06) && h > .85 && h < 1.1) { const f = sides(s)[3]; for (let i = 0; i < 6; i++) fix(f, 'plate', DARK, f.a0 + .5, f.a1 - .5, .22 + i * .1, .27 + i * .1, 0, .015); for (const a of [f.a0 + .1, f.a1 - .4]) { fix(f, 'plate', IRON, a - .02, a + .32, .33, .67, 0, .02); fix(f, 'glass', 0xdfe6e4, a + .02, a + .28, .37, .63, .02, .035); } fix(f, 'plate', IRON, f.a0 + .03, f.a1 - .03, .02, .17, 0, .09); fix(f, 'plate', CREAM, f.a0 + .75, f.a1 - .75, .04, .15, .09, .1); add('plate', shade(s.c, .85), [s.x0 + .1, s.x1 - .1, s.y1, s.y1 + .012, (s.z0 + s.z1) / 2 - .012, (s.z0 + s.z1) / 2 + .012]); continue; }
    if (s.tex === 'plate' && s.c === 0x22272b && h < .55) { for (const f of sides(s)) if (f.axis === 'x') { const a = (f.a0 + f.a1) / 2; disc(f, 'plate', 0x171a1c, a, .42, .42, .1); disc(f, 'plate', STEEL, a, .42, .2, .11); disc(f, 'plate', IRON, a, .42, .07, .12); } continue; }
    // Machines and cabinets: panels, slots, gauges and a warning stripe
    if (!low && s.tex === 'plate' && Math.min(w, d) > .7 && h > 1 && h < 3.3 && foot < .4 && !(w > 5 && h > 2.8)) for (const f of sides(s)) {
      const len = f.a1 - f.a0, n = Math.max(1, Math.round(len / 1.5)), c = shade(s.c, 1.25), dk = shade(s.c, .62); if (!open(f, (f.a0 + f.a1) / 2, h / 2)) continue;
      fix(f, 'plate', dk, f.a0, f.a1, .02, .12, 0, .03); fix(f, 'plate', c, f.a0, f.a1, h - .1, h - .03, 0, .025);
      for (let i = 0; i < n; i++) { const a = f.a0 + len * i / n + .08, b = f.a0 + len * (i + 1) / n - .08, m = (a + b) / 2; if (b - a < .4) continue; for (const [p, q, y, z] of [[a, b, .2, .23], [a, b, h - .2, h - .17], [a, a + .03, .2, h - .17], [b - .03, b, .2, h - .17]]) fix(f, 'plate', dk, p, q, y, z, 0, .015);
        const kind = Math.floor(rnd() * 4); if (kind === 0) for (let y = h * .45; y < h - .3; y += .09) fix(f, 'plate', DARK, a + .12, b - .12, y, y + .045, 0, .018); else if (kind === 1) { for (let k = 0; k < 3; k++) { const x = m + (k - 1) * .24; if (b - a > .8) { disc(f, 'plate', DARK, x, h * .72, .1, .02); disc(f, 'plate', CREAM, x, h * .72, .08, .024); fix(f, 'plate', 0xb0392e, x - .006, x + .006, h * .72, h * .72 + .065, .024, .028); } } fix(f, 'plate', dk, m - .3, m + .3, h * .3, h * .5, 0, .02); } else if (kind === 2) { fix(f, 'plate', YELLOW, a + .1, a + .34, h * .6, h * .6 + .2, 0, .012); fix(f, 'plate', DARK, b - .16, b - .12, h * .4, h * .6, .01, .045); } else { fix(f, 'plate', c, a + .1, b - .1, h * .35, h * .37, 0, .02); fix(f, 'plate', c, a + .1, b - .1, h * .62, h * .64, 0, .02); }
        for (const p of [a + .05, b - .07]) for (const y of [.25, h - .25]) fix(f, 'plate', STEEL, p, p + .02, y, y + .02, .015, .024); }
    }
    if (!low && s.tex === 'crate' && Math.min(w, d, h) > .9) for (const x of [s.x0, s.x1]) for (const z of [s.z0, s.z1]) for (const y of [s.y0, s.y1]) { const o = .008, t = .13, r = (v, lo) => v === lo ? [v - o, v + t] : [v - t, v + o]; add('plate', 0x5b5f5e, [...r(x, s.x0), ...r(y, s.y0), ...r(z, s.z0)]); }
    if (s.tex === 'concrete' && h > .7 && h < 1.3 && Math.min(w, d) < 1.2 && foot < .1) { add('concrete', 0xcabfa9, [s.x0 - .035, s.x1 + .035, s.y1 - .08, s.y1 + .004, s.z0 - .035, s.z1 + .035]); if (!low) for (const f of sides(s)) if (f.a1 - f.a0 > 2) for (let a = f.a0 + 1; a < f.a1 - .4; a += 1) fix(f, 'concrete', 0x8b8374, a - .008, a + .008, .02, h - .08, 0, .004); }
    if (!low && s.tex === 'plate' && Math.min(w, d) < .4 && Math.max(w, d) < .4 && h > 2.4) { add('plate', IRON, [s.x0 - .1, s.x1 + .1, s.y0, s.y0 + .035, s.z0 - .1, s.z1 + .1]); add('plate', IRON, [s.x0 - .07, s.x1 + .07, s.y1 - .07, s.y1 - .001, s.z0 - .07, s.z1 + .07]); for (const x of [s.x0 - .07, s.x1 + .04]) for (const z of [s.z0 - .07, s.z1 + .04]) add('plate', STEEL, [x, x + .03, s.y0 + .035, s.y0 + .06, z, z + .03]); }
    if (!low && s.tex === 'plate' && Math.min(w, d) < .22 && h > .6 && h < 1.05 && Math.max(w, d) > 1.5) for (const f of sides(s)) if (f.a1 - f.a0 > 1.5) for (let a = f.a0 + .25; a < f.a1; a += .5) fix(f, 'plate', shade(s.c, 1.35), a - .02, a + .02, 0, h, 0, .014);   // ribs on railings
    if (!low && ['wood', 'roof', 'paving', 'plaster', 'concrete', 'plate'].includes(s.tex) && h < .75 && foot > 2.2 && Math.min(w, d) > 2.6) ceiling(s);
  }

  /** A full staircase: every step is solid down to the bottom, with a board on top that sticks out a little. Its middle line follows the smooth slope you really walk on. */
  function stairs(s) {
    const x = s.dir[1] === 'x', len = x ? W(s) : D(s), n = stepCount(s), up = s.dir[0] === '+', wood = s.tex === 'wood', [a0, b0, b1] = x ? [s.x0, s.z0, s.z1] : [s.z0, s.x0, s.x1];
    for (let i = 0; i < n; i++) {
      const p = a0 + i * len / n, q = p + len / n, y = s.y0 + H(s) * ((up ? i : n - 1 - i) + .5) / n, box = (c, p, q, y0, y1, out) => add(s.tex, c, x ? [p, q, y0, y1, b0 - out, b1 + out] : [b0 - out, b1 + out, y0, y1, p, q]);
      box(wood ? 0x7d5a3a : shade(STEEL, .62), p, q, s.y0, y - .035, 0); box(wood ? 0xb58a5c : STEEL, up ? p - .03 : p, up ? q : q + .03, y - .035, y, .02);
    }
  }
  // Under every floor and roof: beams, a run of pipe, and a lamp that really lights the room
  function ceiling(s) {
    const w = W(s), d = D(s), y = s.y0, x = w > d, len = x ? w : d, a0 = x ? s.x0 : s.z0, b0 = x ? s.z0 : s.x0, b1 = x ? s.z1 : s.x1, n = Math.round(len / 2), wood = s.tex !== 'plate' && s.tex !== 'concrete', box = (tex, c, p, q, y0, y1, r, t, power) => add(tex, c, x ? [p, q, y0, y1, r, t] : [r, t, y0, y1, p, q], power);
    for (let i = 1; i < n; i++) { const a = a0 + len * i / n, m = (b0 + b1) / 2; if (x ? inside(a, y - .1, m) : inside(m, y - .1, a)) continue; box(wood ? 'wood' : 'plate', wood ? 0x6e4d34 : IRON, a - .07, a + .07, y - .15, y, b0 + .02, b1 - .02); }
    if (b1 - b0 > 3) { const b = b0 + .55; box('plate', 0x8a6a4c, a0 + .3, a0 + len - .3, y - .22, y - .16, b, b + .06); if (rnd() < .6) box('plate', STEEL, a0 + .3, a0 + len - .3, y - .25, y - .16, b + .12, b + .21); }
    const m = Math.max(1, Math.round(len / 7)), rows = Math.max(1, Math.round((b1 - b0) / 8)); for (let i = 0; i < m; i++) for (let k = 0; k < rows; k++) { const a = a0 + len * (i + .5) / m + .5, b = b0 + (b1 - b0) * (k + .5) / rows + .3, p = x ? [a, y - .3, b] : [b, y - .3, a]; if (inside(...p) || inside(p[0], y - 1, p[2])) continue; box('plate', IRON, a - .012, a + .012, y - .26, y, b - .012, b + .012); box('plate', 0xd9d6cc, a - .5, a + .5, y - .3, y - .25, b - .09, b + .09); box('glow', 0xffe3b0, a - .46, a + .46, y - .325, y - .3, b - .05, b + .05, map.night ? 1.1 : .9); }
    // A worn rug on some of the floors below
    if (rnd() < .5 && w > 4 && d > 4) { const fy = G(s) + Math.round((y - G(s) - 2.95) / 3.2) * 3.2, cx = (s.x0 + s.x1) / 2 + R(-.5, .5), cz = (s.z0 + s.z1) / 2 + R(-.5, .5), q = R(1, 1.4), r = R(.7, 1), c = pick([0x7d3b34, 0x3c5a6b, 0x6b5a3c, 0x4d6048]); for (const top of [y - 2.95, G(s)]) if ([[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].every(([i, k]) => inside(cx + i * q, top - .05, cz + k * r) && !inside(cx + i * q, top + .1, cz + k * r))) { add('fabric', c, [cx - q, cx + q, top, top + .012, cz - r, cz + r]); add('fabric', CREAM, [cx - q + .12, cx + q - .12, top + .012, top + .015, cz - r + .12, cz + r - .12]); add('fabric', shade(c, 1.2), [cx - q + .2, cx + q - .2, top + .015, top + .018, cz - r + .2, cz + r - .2]); break; } }
  }
  if (low) return;

  // On walls: long pipe runs with brackets, vents, tie plates, cameras, cables
  const clear = (f, a0, a1, y) => { for (let a = a0; a <= a1; a += .4) if (!free(f, a, y)) return false; return free(f, a1, y); };
  tries(16 * scale, (f, a) => { const l = R(2.5, 7), y = R(2.75, 3.05), a0 = a - l / 2, a1 = a + l / 2; if (f.y1 < 3.3 || a0 < f.a0 || a1 > f.a1 || !clear(f, a0, a1, y) || !claim(f, a, y, l * .4)) return; const c = pick([0x8a6a4c, 0x7e8a86, 0x9a5b3e]); for (let i = 0; i < 2; i++) fix(f, 'plate', c, a0, a1, y + i * .13, y + .07 + i * .13, .04, .11); for (let p = a0 + .3; p < a1; p += 1.3) fix(f, 'plate', IRON, p, p + .04, y - .03, y + .23, 0, .125); disc(f, 'plate', 0xa8382c, a, y + .1, .1, .17); fix(f, 'plate', IRON, a - .015, a + .015, y + .08, y + .11, .1, .165); return 1; });
  tries(14 * scale, (f, a) => { const y = pick([.5, 2.5, 2.7]); if (!along(f, a, .7, y - .1, y + .3) || !claim(f, a, y, .5)) return; fix(f, 'plate', 0x9a9c94, a - .3, a + .3, y - .06, y + .3, 0, .02); for (let i = 0; i < 5; i++) fix(f, 'plate', 0x4a4f50, a - .25, a + .25, y - .02 + i * .06, y + .015 + i * .06, .02, .03); return 1; });
  tries(12 * scale, (f, a) => { if (f.s.tex !== 'brick' || f.y1 < 3.8 || !along(f, a, .5, 3.25, 3.6) || !claim(f, a, 3.4, 1.2)) return; for (const [p, q] of [[.22, .03], [.03, .22]]) fix(f, 'plate', 0x2c2f31, a - p, a + p, 3.42 - q, 3.42 + q, 0, .03); return 1; });
  tries(6 * scale, (f, a) => { if (f.y1 < 3.4 || !along(f, a, .4, 2.8, 3.2) || !claim(f, a, 3, .8)) return; fix(f, 'plate', CREAM, a - .05, a + .05, 2.95, 3.12, 0, .06); fix(f, 'plate', CREAM, a - .05, a + .05, 3, 3.1, .06, .34); fix(f, 'plate', DARK, a - .035, a + .035, 3.015, 3.085, .34, .36); return 1; });
  tries(18 * scale, (f, a) => { const l = R(1.6, 4), y = R(2.3, 2.6); if (a + l > f.a1 || !clear(f, a, a + l, y) || !free(f, a, .4) || !free(f, a, 1.4)) return; fix(f, 'plate', 0x2c2f31, a, a + .025, .1, y, 0, .02); fix(f, 'plate', 0x2c2f31, a, a + l, y, y + .025, 0, .02); for (let p = .5; p < y; p += .7) fix(f, 'plate', STEEL, a - .012, a + .037, p, p + .02, 0, .026); return 1; });
  tries(8 * scale, (f, a) => { if (!along(f, a, 1.3, .15, .8) || outdoor && f.y1 < 6 || !claim(f, a, .5, 1)) return; for (let i = 0; i < 10; i++) fix(f, 'plate', 0xcfcabb, a - .5 + i * .1, a - .43 + i * .1, .14, .72, .02, .09); fix(f, 'plate', 0xcfcabb, a - .52, a + .5, .64, .68, .03, .08); return 1; });  // radiators
  // Flower boxes under the upper windows that look outside
  for (const o of map.openings) if (!o.door && o.lo - (o.g ?? 0) > 3 && rnd() < .6) for (const side of [-1, 1]) { const at = o.at + side * (o.t + .16), m = (o.a0 + o.a1) / 2, P = (a, y, d) => o.axis === 'x' ? [a, y, d] : [d, y, a]; if (inside(...P(m, o.lo - .2, at)) || [1.5, 2.5, 3.5, 5].some(h => inside(...P(m, o.lo + h, at)))) continue; const b = (tex, c, a0, a1, y0, y1, d0, d1) => { const [p, q] = [d0, d1].map(v => o.at + side * (o.t + v)).sort((u, v) => u - v); add(tex, c, o.axis === 'x' ? [a0, a1, y0, y1, p, q] : [p, q, y0, y1, a0, a1]); }; b('wood', 0x7d5a3c, o.a0 + .05, o.a1 - .05, o.lo - .36, o.lo - .14, .05, .26); for (let a = o.a0 + .15; a < o.a1 - .1; a += .2) { const [x, , z] = P(a, 0, at); cross(x, o.lo - .15, z, .22, R(.12, .2), 2); } }

  // On the ground: bricks, boards, cans, paper, card, and cables running along the walls
  const flat = (x, y, z, w, d, turn, c, tex = 'wood', h = .012) => { const a = Math.cos(turn), b = Math.sin(turn), l = [[-w, -d], [-w, d], [w, d], [w, -d]].map(([p, q]) => [x + (p * a - q * b) / 2, y + h, z + (p * b + q * a) / 2]); poly(tex, c, l); return l; };
  const lies = (x, y, z, r) => [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([a, b]) => !inside(x + a, y + .08, z + b) && inside(x + a, y - .08, z + b));
  const drop = (x, y, z) => { const k = rnd(), q = R(.03, .05); if (k < .25) { const t = R(.05, .11); add('brick', pick([0xa85b45, 0x99897a, 0xb98f6a]), [x - t, x + t, y, y + t * .8, z - t * .5, z + t * .5]); } else if (k < .42) flat(x, y, z, R(.7, 1.3), R(.09, .15), R(0, 6), pick([0x8a6a48, 0x6e5238, 0xa3835c]), 'wood', .02); else if (k < .58) add('plate', pick([0xb9c0c0, 0x3f7f9c, 0xb8483a, 0x6f8a5c]), [x - q, x + q, y, y + .1, z - q, z + q]); else if (k < .82) flat(x, y, z, .21, .3, R(0, 6), pick([0xf0ead9, 0xe6dcc4, 0xd8d4c8]), 'cement', R(.006, .012)); else flat(x, y, z, R(.4, .8), R(.4, .6), R(0, 6), 0xb08a5e, 'cement', .009); };
  for (let i = 0; i < Math.min(1500, area / 9); i++) { const [x, y, z] = ground(); if (lies(x, y, z, .35)) drop(x, y, z); }
  for (const f of tall) { if (rnd() < .45) continue; const n = Math.ceil((f.a1 - f.a0) / 3); for (let i = 0; i < n; i++) { const a = R(f.a0 + .3, f.a1 - .3), [x, , z] = spot(f, a, 0, R(.12, .4)); for (let k = 0; k < 3; k++) { const p = x + R(-.3, .3), q = z + R(-.3, .3); if (lies(p, f.g, q, .06)) { const t = R(.02, .06); add('concrete', pick([0x9b9080, 0x8a7d6c, 0xb0a48f]), [p - t, p + t, f.g, f.g + t, q - t, q + t * .7]); } } } }
}
