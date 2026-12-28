// Maps are lists of axis-aligned solids. A solid may be a ramp (its top slopes up towards `dir`).
// Maps are built from one half and rotated 180 degrees, so neither team has the better side. Switchyard is not: its teams swap sides instead.
//   solid: { x0,y0,z0,x1,y1,z1, c: colour, tex, g: ground level it stands on, dir?: '+x'|'-x'|'+z'|'-z', clip?: players only }

const flip = { '+x': '-x', '-x': '+x', '+z': '-z', '-z': '+z' };
const rot = s => ({ ...s, x0: -s.x1, x1: -s.x0, z0: -s.z1, z1: -s.z0, ...(s.dir ? { dir: flip[s.dir] } : {}) });

function builder(lone = false) {                                // lone: every part is placed by hand, nothing is mirrored
  const half = [], mid = [], holesAt = [];
  let out = lone ? mid : half, dz = 0, dy = 0;
  const b = {
    openings: () => lone ? holesAt : holesAt.flatMap(o => [o, { ...o, at: -o.at, a0: -o.a1, a1: -o.a0 }]),       // doors and windows, for the frames
    move(z, y = 0) { dz = z; dy = y; },                          // everything placed from here on is shifted along z and up
    // Corner to corner: x0..x1, y0..y1, z0..z1
    box(x0, x1, y0, y1, z0, z1, c, tex = 'concrete') { out.push({ x0, x1, y0: y0 + dy, y1: y1 + dy, z0: z0 + dz, z1: z1 + dz, c, tex, g: dy }); },
    ramp(x0, x1, y0, y1, z0, z1, dir, c, tex = 'concrete') { out.push({ x0, x1, y0: y0 + dy, y1: y1 + dy, z0: z0 + dz, z1: z1 + dz, dir, c, tex, g: dy }); },
    // Wall along x (thin in z) with openings [from, to, bottom, top]
    wallX(z, x0, x1, y0, y1, c, holes = [], tex = 'brick', t = 0.15) { for (const [a0, a1, lo, hi] of holes) holesAt.push({ axis: 'x', at: z + dz, t, a0, a1, lo: lo + dy, hi: hi + dy, g: dy, door: lo <= y0 || lo === 3.25 || lo === 3.4 }); wall((a, d, lo, hi) => b.box(a, d, lo, hi, z - t, z + t, c, tex), x0, x1, y0, y1, holes); },
    wallZ(x, z0, z1, y0, y1, c, holes = [], tex = 'brick', t = 0.15) { for (const [a0, a1, lo, hi] of holes) holesAt.push({ axis: 'z', at: x, t, a0: a0 + dz, a1: a1 + dz, lo: lo + dy, hi: hi + dy, g: dy, door: lo <= y0 || lo === 3.25 || lo === 3.4 }); wall((a, d, lo, hi) => b.box(x - t, x + t, lo, hi, a, d, c, tex), z0, z1, y0, y1, holes); },
    centre(fn) { out = mid; fn(); out = half; },
    solids(X, Z, top) {
      const clip = [[-X - 1, -X, -Z - 1, Z + 1], [X, X + 1, -Z - 1, Z + 1], [-X - 1, X + 1, -Z - 1, -Z], [-X - 1, X + 1, Z, Z + 1]]
        .map(([x0, x1, z0, z1]) => ({ x0, x1, z0, z1, y0: -10, y1: top, clip: true }));
      return [...half, ...half.map(rot), ...mid, ...clip];
    },
  };
  return b;
}
function wall(put, a0, a1, y0, y1, holes) {
  // Cut into strips at every hole's edge; holes in the same strip are open one above the other.
  const cuts = [...new Set([a0, a1, ...holes.flatMap(h => [h[0], h[1]])])].filter(v => v >= a0 && v <= a1).sort((p, q) => p - q); let solid = a0;
  for (let i = 1; i < cuts.length; i++) {
    const p = cuts[i - 1], q = cuts[i], open = holes.filter(h => h[0] < q && h[1] > p).sort((u, v) => u[2] - v[2]); if (!open.length) continue;
    if (p > solid) put(solid, p, y0, y1); solid = q; let y = y0;
    for (const [, , lo, hi] of open) { if (lo > y) put(p, q, y, lo); y = Math.max(y, hi); }
    if (y < y1) put(p, q, y, y1);
  }
  if (solid < a1) put(solid, a1, y0, y1);
}
// Team 0 spawns are listed, team 1 gets the rotated copies. yaw 0 looks down -z.
const spawns = list => [list, list.map(([x, y, z, yaw]) => [-x, y, -z, yaw + Math.PI])];

// ---- Floodgate: a drained shipping canal, two pump houses on opposite banks, a lock gate in the middle.
function floodgate() {
  const b = builder();
  const stone = 0xb9a98c, silt = 0x7d8a74, brick = 0xb5674a, steel = 0x4e6a78, rust = 0xc4783a, cream = 0xe3d6b8, moss = 0x6f8f5a, dark = 0x3b4650;
  // North bank, and the spawn deck that closes the canal's east end
  b.box(-30, 30, -3, 0, 4, 21, stone, 'paving');
  b.box(23, 30, -3, 0, -4, 4, stone, 'paving');
  b.ramp(17, 23, -2.4, 0, -1.6, 1.6, '+x', cream);            // slide straight from spawn into the canal
  b.ramp(6, 12, -2.4, 0, 2.2, 4, '+x', cream);                // canal bed up to the north bank
  b.box(12, 13.5, -2.4, 0, 2.2, 4, cream);
  b.box(14.5, 16.7, -0.25, 0, -4, 4, rust, 'metal');          // footbridge
  b.box(14.5, 14.65, 0, 0.45, -4, 4, dark, 'metal');
  b.box(16.55, 16.7, 0, 0.45, -4, 4, dark, 'metal');
  // Canal cover
  b.box(6.2, 8.4, -2.4, -1.3, -2.6, -1.2, moss, 'crate');
  b.box(12.5, 13.8, -2.4, -0.9, -2.2, -0.4, rust, 'crate');
  // Lock gate piers; the tunnel runs between them
  b.box(-2.2, 2.2, -2.4, 0, 2.3, 4, steel, 'metal');
  b.box(-2.2, -1.9, 0.35, 1.35, 0.9, 3.4, steel, 'metal');
  b.box(-2.2, 2.2, 0, 0.35, 4, 4.8, steel, 'metal');
  // Pump house
  b.wallX(9, 8, 20, 0, 6.4, brick, [[9.6, 11.6, 0, 2.5], [13, 15.5, 1, 2.3], [17, 18.6, 1, 2.3], [11.6, 13, 3.25, 5.6], [15.5, 18, 4.15, 5.5]]);
  b.wallX(19, 8, 20, 0, 6.4, brick, [[11, 14, 4.3, 5.7]]);
  b.wallZ(8, 9.15, 18.85, 0, 6.4, brick, [[13, 15, 0, 2.5], [10.5, 12, 4.15, 5.5]]);
  b.wallZ(20, 9.15, 18.85, 0, 6.4, brick, [[10.4, 12.4, 0, 2.5], [13.5, 15.5, 4.15, 5.5]]);
  b.box(8.15, 19.85, 3, 3.25, 9.15, 16.9, cream, 'wood');
  b.box(16.6, 19.85, 3, 3.25, 16.9, 18.85, cream, 'wood');
  b.ramp(10, 16.6, 0, 3.25, 16.9, 18.85, '+x', dark, 'metal');
  b.box(7.7, 20.3, 6.4, 6.65, 8.7, 14, steel, 'metal');       // half roof, open at the back
  b.box(10, 19, 3, 3.25, 7.4, 8.85, steel, 'metal');          // balcony over the bank
  b.box(10, 19, 3.25, 4.05, 7.4, 7.55, steel, 'metal');
  b.box(10.1, 10.4, 0, 3, 7.5, 7.8, dark, 'metal'); b.box(18.6, 18.9, 0, 3, 7.5, 7.8, dark, 'metal');
  b.box(13.2, 16.2, 0, 1.25, 12.2, 14.2, steel, 'metal');     // pump block
  b.box(14.2, 15.2, 1.25, 2.6, 12.7, 13.7, rust, 'metal');
  b.box(12.8, 14, 3.25, 4.3, 13, 14.2, moss, 'crate');
  // The open yard on the other half of the bank: settling terrace, silt tanks, crates
  b.box(-21, -10, 0, 1.3, 14.5, 21, cream, 'paving');
  b.ramp(-10, -6.8, 0, 1.3, 16.5, 19, '-x', cream);
  b.box(-18.5, -15, 1.3, 4.2, 17, 20, silt, 'metal');
  b.box(-13.6, -12.4, 1.3, 2.4, 14.6, 15.8, moss, 'crate');
  b.box(-15, -10.5, 0, 2.7, 8.2, 10.4, silt, 'metal');
  b.box(-10.5, -9.2, 0, 1.2, 8.8, 10.1, rust, 'crate');
  b.box(-5, -3.6, 0, 1.2, 12, 13.4, rust, 'crate');
  b.box(-3.6, -2.2, 0, 2.4, 12, 13.4, moss, 'crate');
  b.box(0.6, 3.4, 0, 1.15, 8, 8.8, cream);
  b.box(-20.5, -19, 0, 1.2, 6, 9, cream);
  b.box(3, 5, 0, 2.8, 16, 21, brick, 'brick');
  // Screens in front of the spawns
  b.box(23, 23.8, 0, 2.6, 5.6, 9.6, brick, 'brick');
  b.box(-23.8, -23, 0, 2.6, 9, 14, brick, 'brick');
  b.box(24.6, 25.6, 0, 1.1, -1.5, 1.5, moss, 'crate');
  // Outer walls
  b.box(-31, 31, -3, 5, 21, 22, brick, 'brick');
  b.box(30, 31, -3, 5, -21, 21, brick, 'brick');
  b.centre(() => {
    b.box(-23, 23, -3, -2.4, -4, 4, silt, 'cobble');
    b.box(-2.2, 2.2, 0, 0.35, -4, 4, steel, 'metal');
    b.box(-0.9, 0.9, 0.35, 4.2, -0.9, 0.9, rust, 'metal');
    b.box(-1.6, 1.6, 4.2, 4.6, -1.6, 1.6, dark, 'metal');
  });
  return { id: 'floodgate', signs: [4, 5, 9, 10], name: 'Floodgate', blurb: 'A drained canal between two pump houses. Slide the ramps, fight over the lock gate.', size: '2v2 – 4v4',
    sky: [0x6fb3d9, 0xf6d9ae], sun: [18, 34, 14], sunColor: 0xffe2b8, solids: b.solids(30, 21, 30), bounds: [30, 21], openings: b.openings(),
    spawns: spawns([[-27, 0, -6, -1.57], [-27, 0, 6, -1.57], [-26.5, 0, -11, -1.57], [-26.5, 0, 11, -1.57], [-28, 0, 0, -1.57], [-28, 0, -15, -1.57], [-28, 0, 16, -1.57], [-25, 0, -18, -1.57]]) };
}

// ---- Terrarium: a rooftop garden around a raised glasshouse frame.
function terrarium() {
  const b = builder();
  const deck = 0xb9a88e, white = 0xe8ece6, soil = 0x6b4a36, leaf = 0x5fa463, teal = 0x3f8f8c, slate = 0x59636e, coral = 0xe07a5f;
  // Raised rim along the east edge with ramps at both ends
  b.box(17, 22, 0, 2.2, -7, 7, slate, 'metal');
  b.ramp(17.5, 21.5, 0, 2.2, 7, 12.5, '-z', slate, 'metal');
  b.ramp(17.5, 21.5, 0, 2.2, -12.5, -7, '+z', slate, 'metal');
  b.box(17, 17.2, 2.2, 3, -4.5, 4.5, teal, 'metal');
  b.box(19, 20.4, 2.2, 3.4, -1, 1, coral, 'crate');
  // Bridge from the rim into the glasshouse
  b.box(6, 17, 1.95, 2.2, -1.2, 1.2, teal, 'metal');
  // Glasshouse frame: corner posts, planters inside
  b.box(5.7, 6, 0, 5.4, 5.7, 6, white, 'metal'); b.box(5.7, 6, 0, 5.4, -6, -5.7, white, 'metal');
  b.box(5.7, 6, 0, 5.4, 1.4, 1.7, white, 'metal'); b.box(5.7, 6, 0, 5.4, -1.7, -1.4, white, 'metal');
  b.box(5.7, 6, 5.1, 5.4, -6, 6, white, 'metal'); b.box(-6, 6, 5.1, 5.4, 5.7, 6, white, 'metal');
  b.box(-1, -0.7, 0, 5.4, 5.7, 6, white, 'metal');
  b.box(2.5, 5.7, 0, 1.1, 5.2, 6, soil, 'wood'); b.box(2.6, 5.6, 1.1, 2, 5.3, 5.9, leaf, 'leaf');
  b.box(3.6, 6, 1.95, 2.2, -5.7, 5.7, white, 'metal');       // inner balcony
  b.ramp(-1.5, 3.6, 0, 2.2, 3.4, 5, '+x', white, 'metal');
  // Planter beds and hedges in the open garden
  b.box(9, 14.5, 0, 1, 5, 7, soil, 'wood'); b.box(9.2, 14.3, 1, 2.3, 5.4, 6.6, leaf, 'leaf');
  b.box(9, 14.5, 0, 1, -7, -5, soil, 'wood');
  b.box(-1, 1.5, 0, 2.6, 10, 13, slate, 'metal');
  b.box(1.5, 2.8, 0, 1.2, 10.4, 11.7, coral, 'crate');
  b.box(-9, -6, 0, 1.1, 10, 10.9, white); b.box(-9, -8.1, 0, 1.1, 10.9, 14, white);
  b.box(6.5, 11, 0, 2.4, 12.5, 14, teal, 'metal'); b.box(11, 12.4, 0, 1.2, 12.6, 14, coral, 'crate');
  b.box(-15.5, -12.5, 0, 2.8, 12, 13, teal, 'metal');
  b.box(-22.5, 22.5, 0, 3.2, 18, 18.6, white, 'brick'); b.box(22, 22.6, 0, 5, -18, 18, white, 'brick');
  b.centre(() => {
    b.box(-23, 23, -1, 0, -19, 19, deck, 'paving');
    b.box(-1.3, 1.3, 0, 1.1, -1.3, 1.3, soil, 'wood'); b.box(-0.9, 0.9, 1.1, 3.4, -0.9, 0.9, leaf, 'leaf');
  });
  return { id: 'terrarium', signs: [6, 14, 8], roof: true, name: 'Terrarium', blurb: 'Rooftop garden with a two-level glasshouse in the middle and long flanks outside.', size: '1v1 – 3v3',
    sky: [0x4c86c6, 0xd9ecf2], sun: [-20, 36, 16], sunColor: 0xfff1d6, solids: b.solids(22, 18, 30), bounds: [22, 18], openings: b.openings(),
    spawns: spawns([[-20, 0, 15, -1.2], [-20, 0, -15, -1.9], [-15, 0, 16, -0.9], [-15, 0, -16, -2.2], [-20, 2.2, 3, -1.57], [-20, 2.2, -3, -1.57], [-11, 0, 16, -0.6], [-17, 0, -13.5, -1.57]]) };
}

// ---- Kiln: a very small indoor map for duels.
function kiln() {
  const b = builder();
  const clay = 0xb86b4b, floor = 0x8f7f70, iron = 0x454b54, sand = 0xd8c39a, glaze = 0x3f7f9c, ember = 0xff8a3c;
  b.box(8, 15, 0, 2.3, 6, 11, clay, 'brick');                 // corner gallery
  b.ramp(2.5, 8, 0, 2.3, 8.8, 11, '+x', iron, 'metal');
  b.box(8, 8.2, 2.3, 3.1, 6, 8.6, iron, 'metal');
  b.box(12, 13.2, 2.3, 3.4, 7.4, 8.6, sand, 'crate');
  b.box(3.4, 6, 0, 1.1, 3.6, 4.6, glaze, 'crate');
  b.box(-8.4, -7.2, 0, 3, 3, 7, clay, 'brick');
  b.box(-4, -2.6, 0, 1.2, 7.4, 8.8, sand, 'crate'); b.box(-4, -2.6, 1.2, 2.3, 7.9, 8.8, glaze, 'crate');
  b.box(9.6, 10.6, 0, 2.6, -1.4, 1.4, clay, 'brick');
  b.box(-15.5, 15.5, 0, 6, 11, 11.5, clay, 'brick'); b.box(15, 15.5, 0, 6, -11, 11, clay, 'brick');
  b.box(-15.5, 15.5, 5.6, 6, 5, 5.5, iron, 'metal');
  b.centre(() => {
    b.box(-15.5, 15.5, -1, 0, -11.5, 11.5, floor, 'paving');
    b.box(-2.4, 2.4, 0, 2.4, -2.4, 2.4, clay, 'brick');       // the kiln; you can get on top
    b.box(-0.9, 0.9, 2.4, 6, -0.9, 0.9, iron, 'metal');
    b.box(-2.45, 2.45, 0.5, 1.1, -0.8, 0.8, ember, 'glow');
  });
  return { id: 'kiln', signs: [7, 13], indoor: true, name: 'Kiln', blurb: 'Tiny pottery works. Nowhere to hide, no time to breathe.', size: '1v1 – 2v2',
    sky: [0x33384a, 0xe08e5a], sun: [10, 30, -12], sunColor: 0xffc58f, solids: b.solids(15, 11, 20), bounds: [15, 11], openings: b.openings(),
    spawns: spawns([[-13, 0, 9, -1.2], [-13, 0, 0, -1.57], [-13, 0, 5, -1.57], [-11, 0, 8, -1.2], [-11, 0, 2.5, -1.57], [-13, 0, -3, -1.57], [-10, 0, 10, -1.4], [-13, 2.3, -9, -1.57]]) };
}

// ---- Saltmarket: a harbour town square, the big one. Clock tower in the middle, a market hall and a customs house on each side.
function saltmarket() {
  const b = builder();
  const stone = 0xc2b190, sand = 0xe2cda0, rose = 0xcf8a72, sea = 0x3f8f99, navy = 0x3a5068, rust = 0xc4743c, cream = 0xefe3c8, timber = 0x9a6a44, moss = 0x6f8f5a, leaf = 0x5f9a55, dark = 0x39434c, sun = 0xe7b04a, brick = 0xb8694c;
  // Market hall: two floors, a gallery over the square, stairs inside and out
  b.wallX(12.5, 8, 24, 0, 6.8, rose, [[9.4, 11.4, 0, 2.6], [11.9, 14.1, 3.4, 5.8], [14.8, 17.2, 1, 2.4], [17.9, 20.1, 3.4, 5.8], [20.6, 22.6, 0, 2.6]], 'plaster');
  b.wallX(25.5, 8, 24, 0, 6.8, rose, [[10, 12.2, 0, 2.6], [14, 16.5, 4.3, 5.7], [18, 20.4, 1, 2.4], [21, 23, 4.3, 5.7]], 'plaster');
  b.wallZ(8, 12.65, 25.35, 0, 6.8, rose, [[15, 17.4, 0, 2.6], [19.5, 22, 4.3, 5.7]], 'plaster');
  b.wallZ(24, 12.65, 25.35, 0, 6.8, rose, [[14.5, 16.7, 4.3, 5.7], [18.5, 21, 0, 2.6]], 'plaster');
  b.box(8.15, 23.85, 3.15, 3.4, 12.65, 17, timber, 'wood'); b.box(17, 23.85, 3.15, 3.4, 17, 25.35, timber, 'wood');
  b.ramp(10, 17, 0, 3.4, 21.2, 23.3, '+x', timber, 'wood');
  b.box(7.7, 24.3, 6.8, 7.05, 12.1, 19, brick, 'roof');
  b.box(10.5, 23.2, 3.15, 3.4, 10.9, 12.35, dark, 'metal'); b.box(10.5, 23.2, 3.4, 4.2, 10.9, 11.05, dark, 'metal'); b.ramp(23.2, 30.2, 0, 3.4, 10.9, 12.35, '-x', dark, 'metal');
  for (const x of [10.6, 15.85, 22.9]) b.box(x, x + 0.3, 0, 3.15, 11, 11.3, dark, 'metal');
  b.box(12, 15, 0, 1.1, 18.6, 19.8, timber, 'wood'); b.box(19.6, 21, 0, 1.3, 15, 16.4, sun, 'crate'); b.box(19.8, 21.2, 3.4, 4.6, 19.6, 21, sea, 'crate'); b.box(16.8, 17.2, 0, 3.15, 20.8, 21.2, cream, 'concrete');
  // Customs house: one big room and a roof you can hold
  b.wallX(14, -26, -13, 0, 3.2, sand, [[-24, -21.8, 0, 2.5], [-19.5, -16.4, 1, 2.3]], 'plaster');
  b.wallX(25, -26, -13, 0, 3.2, sand, [[-17, -14.8, 0, 2.5]], 'plaster');
  b.wallZ(-26, 14.15, 24.85, 0, 3.2, sand, [[15.2, 17, 1, 2.3], [18, 20.2, 0, 2.5]], 'plaster');
  b.wallZ(-13, 14.15, 24.85, 0, 3.2, sand, [[16.4, 18.6, 0, 2.5], [21, 23, 1, 2.3]], 'plaster');
  b.box(-26.3, -12.7, 3.2, 3.45, 13.7, 25.3, stone, 'paving'); b.box(-26.3, -12.7, 3.45, 4.2, 13.7, 13.9, sand, 'plaster'); b.box(-26.3, -26.1, 3.45, 4.2, 13.9, 22, sand, 'plaster');
  b.ramp(-26, -19, 0, 3.45, 25.3, 27.2, '+x', stone, 'concrete');
  b.box(-20.6, -19.2, 3.45, 4.65, 17.8, 19.2, rust, 'crate'); b.box(-21, -18, 0, 1.15, 19, 20.2, timber, 'wood'); b.box(-16, -14.6, 0, 1.3, 21, 22.4, sea, 'crate');
  // Court between the two: stalls under awnings
  const stall = (x, z, c) => { b.box(x, x + 3, 0, 1.05, z, z + 1.1, timber, 'wood'); b.box(x - 0.2, x + 3.2, 2.55, 2.65, z - 0.7, z + 1.7, c, 'fabric'); for (const X of [x - 0.1, x + 3]) b.box(X, X + 0.1, 0, 2.55, z + 1.5, z + 1.6, dark, 'metal'); };
  stall(-9.6, 19.4, sun); stall(-3.4, 24.4, sea); stall(2.4, 17.6, rust);
  b.box(-6.4, -3.8, 0, 2.6, 13.4, 16.2, navy, 'container'); b.box(-3.8, -2.4, 0, 1.25, 13.8, 15.2, sun, 'crate'); b.box(3, 6.5, 0, 1.1, 22.8, 23.5, stone, 'concrete'); b.box(-11.4, -10, 0, 1.25, 27, 28.4, rust, 'crate'); b.box(12, 14.8, 0, 2.5, 27.6, 30, sea, 'container');
  // Tram, planters and kiosk along the main street
  b.box(12, 21, 0, 3, 3.8, 6.4, sea, 'plate'); b.box(21, 21.5, 0, 1.05, 4.1, 6.1, dark, 'metal'); b.box(15.5, 19.5, 0, 0.95, -1.7, -0.5, timber, 'wood'); b.box(15.7, 19.3, 0.95, 1.7, -1.5, -0.7, leaf, 'leaf');
  b.box(25.4, 28.2, 0, 2.8, -1.6, 1.4, sun, 'wood'); b.box(24.9, 28.7, 2.8, 2.95, -2.1, 1.9, brick, 'roof');
  b.box(5.2, 8.4, 0, 0.95, -9.6, -8.4, timber, 'wood'); b.box(5.4, 8.2, 0.95, 1.9, -9.4, -8.6, leaf, 'leaf'); b.box(7.2, 8.6, 0, 1.25, 7.4, 8.8, rust, 'crate'); b.box(9.4, 10, 0, 1.1, -5.4, -2.4, stone, 'concrete');
  // Quayside by the spawns
  b.box(28, 30.6, 0, 2.6, -13.5, -7.5, rust, 'container'); b.box(26.5, 28, 0, 1.3, -9.6, -8.1, moss, 'crate'); b.box(27.5, 32, 0, 1.4, 19, 26, stone, 'paving'); b.ramp(27.5, 32, 0, 1.4, 15, 19, '+z', stone, 'concrete'); b.box(28.4, 29.8, 1.4, 2.6, 23.6, 25, navy, 'crate');
  b.box(28, 29.4, 0, 1.25, 5, 6.4, moss, 'crate'); b.box(29, 31.5, 0, 2.6, -28, -22.5, navy, 'container');
  for (const [a, d] of [[-9, -3.4], [3.6, 10], [15.5, 21], [-22, -16.5]]) b.box(33.4, 34, 0, 3, a, d, brick, 'brick');
  b.box(-45, 45, 0, 6, 30, 31, cream, 'plaster'); b.box(44, 45, 0, 6, -30, 30, brick, 'brick');
  b.box(-45, 45, -1, 0, 12, 31, stone, 'paving'); b.box(12, 45, -1, 0, -12, 12, stone, 'paving');
  b.box(1.6, 2.8, 0.3, 4.4, 1.6, 2.8, cream, 'concrete'); b.box(1.6, 2.8, 0.3, 4.4, -2.8, -1.6, cream, 'concrete');
  b.centre(() => {
    b.box(-12, 12, -1, 0, -12, 12, 0xa99a86, 'cobble');
    b.box(-3.4, 3.4, 0, 0.3, -3.4, 3.4, stone, 'paving'); b.box(-3, 3, 4.4, 5, -3, 3, cream, 'concrete'); b.box(-2.5, 2.5, 5, 11.4, -2.5, 2.5, sand, 'plaster'); b.box(-2.8, 2.8, 11.4, 11.9, -2.8, 2.8, cream, 'concrete');
    b.box(-0.8, 0.8, 0.3, 1.25, -0.8, 0.8, sea, 'concrete');
  });
  return { id: 'saltmarket', name: 'Saltmarket', blurb: 'The big one. A harbour square with a clock tower, two market halls, rooftops and long flanks.', size: '3v3 – 4v4', signs: [0, 1, 2, 3, 11, 15, 8, 10],
    sky: [0x5aa3d6, 0xf4dfbd], sun: [-22, 34, 18], sunColor: 0xffe6bf, solids: b.solids(44, 30, 30), bounds: [44, 30], openings: b.openings(),
    spawns: spawns([[-40, 0, -12, -1.57], [-41, 0, -4, -1.57], [-41, 0, 5, -1.57], [-40, 0, 13, -1.57], [-38, 0, 0, -1.57], [-39, 0, -19, -1.57], [-39, 0, 20, -1.57], [-39, 0, -26, -1.57]]) };
}

// ---- Switchyard: only for search and destroy, and almost five times the size of Saltmarket. Attackers come from the west.
// From north to south: station street, market quarter, the tracks, dock quarter, warehouse street.
// Site A is the goods yard in the north-east, site B the container yard in the south-east. They are far apart on purpose:
// changing sites costs a defender about twenty seconds. The outer parts are written around z = +-12..55 and moved out by FAR.
// It is a hill town: the station street and site A lie 5 m above the tracks, the market 2 m above, the warehouses and site B 3 m below.
function switchyard() {
  const b = builder(true), FAR = 34, HILL = 5, MARKET = 2, SUNK = -3, north = () => b.move(-FAR, HILL), market = () => b.move(0, MARKET), south = () => b.move(FAR, SUNK), centre = () => b.move(0);
  const stone = 0xbfae92, sand = 0xe0c69a, rose = 0xc98a70, sea = 0x3f8790, navy = 0x35506b, rust = 0xb9683a, cream = 0xece0c6, timber = 0x94663f, moss = 0x6d8c5b, leaf = 0x5f9a55, dark = 0x39434c, sun = 0xe2aa45, brick = 0xb0634a, slate = 0x7e8c94;
  const ground = (x0, x1, z0, z1, c, tex) => b.box(x0, x1, -1, 0, z0, z1, c, tex), mass = (x0, x1, z0, z1, h, c, tex = 'plaster') => b.box(x0, x1, 0, h, z0, z1, c, tex);
  const crate = (x, z, s, c, y = 0) => b.box(x, x + s, y, y + s, z, z + s, c, 'crate'), low = (x0, x1, z0, z1) => b.box(x0, x1, 0, 1.1, z0, z1, stone, 'concrete');
  const boxcar = (x0, x1, z, c) => b.box(x0, x1, 0, 3, z, z + 2.4, c, 'plate'), can = (x0, x1, z0, z1, c, y = 0) => b.box(x0, x1, y, y + 2.6, z0, z1, c, 'container');
  const hedge = (x0, x1, z0, z1) => { b.box(x0, x1, 0, .95, z0, z1, timber, 'wood'); b.box(x0 + .2, x1 - .2, .95, 1.8, z0 + .2, z1 - .2, leaf, 'leaf'); };
  const stall = (x, z, c) => { b.box(x, x + 3, 0, 1.05, z, z + 1.1, timber, 'wood'); b.box(x - .2, x + 3.2, 2.55, 2.65, z - .7, z + 1.7, c, 'fabric'); for (const X of [x - .1, x + 3]) b.box(X, X + .1, 0, 2.55, z + 1.5, z + 1.6, dark, 'metal'); };
  // A truck: load bed, cab, bonnet
  const truck = (x, z, c) => { b.box(x, x + 5, .5, 2.7, z, z + 2.3, c, 'container'); b.box(x + 5.1, x + 6.9, .35, 2.3, z + .1, z + 2.2, cream, 'plate'); b.box(x + 6.9, x + 7.7, .35, 1.3, z + .15, z + 2.15, cream, 'plate'); for (const X of [x + .4, x + 3.6, x + 5.6]) b.box(X, X + 1, 0, .5, z + .1, z + 2.2, 0x22272b, 'plate'); };

  /** A building with `n` floors, stairs and windows. Stairs climb back and forth in two lanes along the side `back` (-1 north, 1 south).
      The stairs stand clear of that wall, so they never block a door or window in it; 1.55 m also lines them up with the grid bots walk on.
      doors: middles of the ground floor doors, by side · blind: sides without windows */
  const tower = (x0, x1, z0, z1, n, c, tex, back, doors, blind = '') => {
    const F = 3.2, T = .25, xs = Math.ceil(x0 + .8) + .5, xe = xs + 6, W = 1.7, off = 1.55, lane = i => back < 0 ? [z0 + off + i * W, z0 + off + (i + 1) * W] : [z1 - off - (i + 1) * W, z1 - off - i * W];
    for (let k = 0; k < n; k++) {
      const y0 = k * F, y1 = y0 + F - T; if (k) { const [a, d] = lane((k - 1) % 2); for (const q of [[x0, x1, z0, a], [x0, x1, d, z1], [x0, xs, a, d], [xe, x1, a, d]]) if (q[3] - q[2] > .01) b.box(q[0], q[1], y0 - T, y0, q[2], q[3], timber, 'wood'); for (const edge of [a, d]) b.box(xs, xe, y0, y0 + .9, edge - .04, edge + .04, dark, 'metal'); }
      const holes = (side, a0, a1) => { const out = k ? [] : (doors[side] ?? []).map(m => [m - 1.2, m + 1.2, 0, 2.5]); if (!blind.includes(side)) { const m = Math.max(1, Math.floor((a1 - a0 - 1) / 3)); for (let i = 0; i < m; i++) { const at = a0 + (a1 - a0) * (i + .5) / m; if (!out.some(o => at + 1.2 > o[0] && at - 1.2 < o[1])) out.push([at - .95, at + .95, y0 + .95, y0 + 2.35]); } } return out.map(o => o[2] ? o : [o[0], o[1], y0, y0 + 2.5]); };
      b.wallX(z0 + .15, x0, x1, y0, y1, c, holes('n', x0, x1), tex); b.wallX(z1 - .15, x0, x1, y0, y1, c, holes('s', x0, x1), tex); b.wallZ(x0 + .15, z0 + .3, z1 - .3, y0, y1, c, holes('w', z0 + .3, z1 - .3), tex); b.wallZ(x1 - .15, z0 + .3, z1 - .3, y0, y1, c, holes('e', z0 + .3, z1 - .3), tex);
      if (k < n - 1) { const [a, d] = lane(k % 2); b.ramp(xs, xe, y0, y0 + F, a, d, k % 2 ? '-x' : '+x', timber, 'wood'); }
      const f = back < 0 ? z1 - 1.7 : z0 + .5; crate(k % 2 ? x0 + .5 : x1 - 1.8, f, 1.2, [rust, sea, sun][k % 3], y0); if (x1 - x0 > 12) b.box((x0 + x1) / 2 - 1.5, (x0 + x1) / 2 + 1.5, y0, y0 + 1, f + .2, f + 1.1, timber, 'wood');
    }
    b.box(x0 - .1, x1 + .1, n * F - T, n * F, z0 - .1, z1 + .1, brick, 'roof');
  };

  // The ground, level by level. The hill and the quay are thick slabs whose edges are retaining walls.
  const slab = (x0, x1, z0, z1, top, c, tex) => b.box(x0, x1, top - 6, top, z0, z1, c, tex);
  centre(); ground(-62, 54, -12, 12, 0xa39683, 'cobble'); slab(-62, 54, -41, -12, MARKET, 0xb9a98a, 'paving'); slab(-62, 24, -68, -41, HILL, 0xb5a78d, 'concrete'); slab(-62, 24, -89, -68, HILL, stone, 'paving'); slab(24, 54, -89, -41, HILL, 0xad9f88, 'cobble');
  const cuts = [[-35.9, -32.5], [-8, -4.6], [20.7, 24], [51.3, 53.7]]; slab(-62, 54, 12, 32, 0, 0xa79c8b, 'concrete'); { let x = -62; for (const [a, d] of [...cuts, [54, 54]]) { b.box(x, a, -4, 0, 32, 41, 0xa79c8b, 'concrete'); b.box(x, a, SUNK, -.02, 41, 41.15, brick, 'brick'); b.box(x, a, -.02, .1, 40.8, 41.2, stone, 'concrete'); x = d; } }
  for (const [a, d] of cuts) b.ramp(a, d, SUNK, 0, 32, 41, '-z', stone, 'concrete');
  slab(-62, 24, 41, 68, SUNK, 0xb5a78d, 'concrete'); slab(-62, 24, 68, 89, SUNK, 0xa99a86, 'cobble'); slab(24, 54, 41, 89, SUNK, 0xb3a890, 'concrete');
  for (const [x0, x1] of [[-32.6, -29.6], [-12.4, -8.9], [19.2, 22.8], [50.9, 53.6]]) b.ramp(x0, x1, MARKET, HILL, -41, -32, '-z', stone, 'concrete');
  b.box(-62, 54, MARKET, HILL - .02, -41, -40.85, brick, 'brick'); b.box(-62, 54, 0, MARKET - .02, -12, -11.9, brick, 'brick');
  // Both yards climb with the town
  for (const [x0, x1] of [[-79, -62], [54, 79]]) { slab(x0, x1, -89, -50, HILL, stone, 'paving'); b.ramp(x0, x1, MARKET, HILL, -50, -40, '-z', stone, 'cobble'); slab(x0, x1, -40, -21, MARKET, stone, 'paving'); b.ramp(x0, x1, 0, MARKET, -21, -13, '-z', stone, 'cobble'); slab(x0, x1, -13, 41, 0, stone, 'paving'); b.ramp(x0, x1, SUNK, 0, 41, 51, '-z', stone, 'cobble'); slab(x0, x1, 51, 89, SUNK, stone, 'paving'); }

  // The edges of the map, a row of house fronts of different heights
  for (const [x0, x1, h, c] of [[-79, -58, 6.4, sand], [-58, -36, 7.4, rose], [-36, -14, 6.2, cream], [-14, 6, 7.6, sand], [6, 24, 6.6, brick]]) { north(); mass(x0, x1, -55, -44, h, c); south(); mass(-x1 - 55, -x0 - 55, 44, 55, h + .5, c, c === brick ? 'brick' : 'plaster'); }
  north(); mass(24, 79, -55, -46, 6.8, brick, 'brick'); south(); mass(24, 79, 46, 55, 6.2, slate, 'plaster'); centre(); for (const [z0, z1, top] of [[-80, -41, 10.6], [-41, -13, 7.6], [-13, 41, 5.6], [41, 80, 4]]) for (const x of [-79, 78]) b.box(x, x + 1, SUNK, top, z0, z1, brick, 'brick');

  // Attackers' yard
  can(-66, -63.4, -10, -4, rust); can(-66, -63.4, 5, 11, navy); crate(-68, -4, 1.3, sun); crate(-66.6, 12.4, 1.3, moss);
  mass(-75, -68, 22, 35, 6.6, rose); can(-66, -63.4, 26, 32, sun); crate(-65, 38, 1.4, moss); hedge(-70, -65, 16.6, 18);
  market(); mass(-75, -68, -35, -22, 6.2, cream); can(-66, -63.4, -30, -24, sea); crate(-65, -38, 1.4, rust);
  north(); hedge(-70, -65, -26, -24.6); low(-66, -65.4, -40, -36); truck(-74, -34, sea); can(-66.4, -63.8, -23, -17, rust); south(); hedge(-70, -65, 24.6, 26); low(-66, -65.4, 36, 40); truck(-74, 32, rust); can(-66.4, -63.8, 18, 24, navy);

  // ---- North half, by the station
  north();
  // Goods office: one floor, a corridor straight through, a flat roof you can climb to
  b.wallX(-34, -62, -42, 0, 3.2, sand, [[-59, -56.6, 0, 2.5], [-52.5, -50, 1, 2.3], [-47, -44.6, 0, 2.5]], 'plaster'); b.wallX(-12, -62, -42, 0, 3.2, sand, [[-58, -55.5, 1, 2.3], [-53, -50.4, 0, 2.5], [-47, -44.5, 1, 2.3]], 'plaster');
  b.wallZ(-62, -33.85, -12.15, 0, 3.2, sand, [[-29, -26.6, 0, 2.5], [-20, -17.6, 1, 2.3]], 'plaster'); b.wallZ(-42, -33.85, -12.15, 0, 3.2, sand, [[-23, -20.5, 0, 2.5], [-18, -15.5, 1, 2.3]], 'plaster');
  b.wallX(-23, -61.85, -42.15, 0, 3.2, cream, [[-57, -54.4, 0, 2.5], [-49, -46.4, 0, 2.5]], 'plaster');
  b.box(-62.3, -41.7, 3.2, 3.45, -34.3, -11.7, stone, 'paving'); b.box(-62.3, -41.7, 3.45, 4.2, -11.9, -11.7, sand, 'plaster'); b.box(-62.3, -62.1, 3.45, 4.2, -34.3, -11.9, sand, 'plaster'); b.box(-60, -41.7, 3.45, 4.2, -34.3, -34.1, sand, 'plaster');
  b.ramp(-41.7, -40.2, 0, 3.45, -33, -26, '-z', stone); b.box(-41.7, -40.2, 0, 3.45, -34.3, -33, stone, 'concrete'); crate(-52, -20, 1.3, rust, 3.45); crate(-50, -28, 1.2, sea, 3.45);
  b.box(-56, -52, 0, 1.1, -18.4, -17.4, timber, 'wood'); b.box(-60, -58.8, 0, 2.1, -32, -27, timber, 'wood'); crate(-46, -17, 1.3, sun); crate(-49, -30, 1.2, moss);

  // Station hall: two floors, a gallery over the platform, stairs inside
  b.wallX(-34, -37, -12, 0, 6.8, rose, [[-34, -31, 0, 2.8], [-28.5, -26, 1, 2.4], [-24, -21.5, 4.3, 5.7], [-18, -15, 0, 2.8]], 'plaster'); b.wallX(-12, -37, -12, 0, 6.8, rose, [[-35, -32.4, 0, 2.6], [-31, -28.6, 4.3, 5.7], [-26.4, -22.4, 0, 2.8], [-20.6, -18, 4.3, 5.7], [-17, -14.4, 0, 2.6]], 'plaster');
  b.wallZ(-37, -33.85, -12.15, 0, 6.8, rose, [[-26, -23, 0, 2.6], [-17, -14.6, 4.3, 5.7]], 'plaster'); b.wallZ(-12, -33.85, -12.15, 0, 6.8, rose, [[-25, -22, 0, 2.6], [-17, -14.6, 4.3, 5.7]], 'plaster');
  b.box(-36.85, -12.15, 3.15, 3.4, -18, -12.15, timber, 'wood'); b.ramp(-33, -26, 0, 3.4, -20, -18, '+x', timber, 'wood'); b.box(-26, -23, 3.15, 3.4, -20, -18, timber, 'wood'); b.box(-23, -12.15, 3.4, 4.2, -18.1, -17.95, dark, 'metal'); b.box(-36.85, -33, 3.4, 4.2, -18.1, -17.95, dark, 'metal');
  b.box(-37.4, -11.6, 6.8, 7.05, -34.4, -11.6, brick, 'roof'); for (const x of [-30.4, -18.6]) for (const z of [-28, -18.3]) b.box(x, x + .5, 0, z < -20 ? 6.8 : 3.15, z, z + .5, cream, 'concrete');
  b.box(-26.5, -22.5, 0, 2.7, -29, -26, timber, 'wood'); b.box(-26.8, -22.2, 2.7, 2.85, -29.3, -25.7, sea, 'wood'); for (const x of [-34.5, -20, -16]) b.box(x, x + 2.6, 0, .55, -23.6, -22.8, timber, 'wood'); crate(-15, -30, 1.3, navy); crate(-20, -15.2, 1.2, sun, 3.4); crate(-35.8, -21, 1.2, rust);

  // Signal house, solid, and the canteen next to it with a roof over site A
  mass(-6, 5.7, -34, -12, 7.2, cream); b.box(-4.5, 4.2, 7.2, 7.5, -32, -14, brick, 'roof');
  b.wallX(-34, 6, 18, 0, 3.2, sand, [[8, 10.6, 0, 2.5], [13, 15.6, 1, 2.3]], 'plaster'); b.wallX(-14, 6, 18, 0, 3.2, sand, [[14.9, 17.5, 0, 2.5]], 'plaster'); b.wallZ(18, -33.85, -14.15, 0, 3.2, sand, [[-30.5, -28, 1, 2.3], [-25, -22.4, 0, 2.5], [-19, -16.6, 1, 2.3]], 'plaster'); b.box(5.7, 6, 0, 3.2, -34, -14, sand, 'plaster');
  b.box(5.7, 18.3, 3.2, 3.45, -34.3, -13.7, stone, 'paving'); b.box(18.1, 18.3, 3.45, 4.2, -34.3, -13.7, sand, 'plaster'); b.box(9.5, 18.1, 3.45, 4.2, -34.3, -34.1, sand, 'plaster');
  b.ramp(7.3, 14.3, 0, 3.45, -13.7, -12.1, '-x', stone); b.box(5.7, 7.3, 0, 3.45, -13.7, -12.1, stone, 'concrete'); b.box(8, 14, 0, 1.05, -27.4, -26.4, timber, 'wood'); crate(12, -21, 1.25, sea); crate(12, -24, 1.3, rust, 3.45);

  // ---- South half, by the warehouses
  south();
  // Walled garden across from the goods office
  b.wallX(12, -62, -40, 0, 2.7, stone, [[-59, -56, 0, 2.5], [-49, -46, 0, 2.5]], 'brick'); b.wallX(34, -62, -40, 0, 2.7, stone, [[-56, -53, 0, 2.5], [-46, -43, 0, 2.5]], 'brick'); b.wallZ(-62, 12.15, 33.85, 0, 2.7, stone, [[21, 25, 0, 2.5]], 'brick'); b.wallZ(-40, 12.15, 33.85, 0, 2.7, stone, [[17, 20, 0, 2.5], [27, 30, 0, 2.5]], 'brick');
  hedge(-58, -52, 17, 18.4); hedge(-50, -44, 27.6, 29); hedge(-58, -52, 27.6, 29); hedge(-50, -44, 17, 18.4); b.box(-52.6, -49.4, 0, .55, 21.4, 24.6, cream, 'concrete'); b.box(-51.6, -50.4, .55, 2.2, 22.4, 23.6, sea, 'concrete'); b.box(-46, -43.4, 0, .5, 22.6, 23.4, timber, 'wood'); b.box(-59, -56.4, 0, .5, 22.6, 23.4, timber, 'wood');

  // Warehouse: tall doors, shelves of crates, a steel gallery facing the tracks
  b.wallX(12, -35, -8, 0, 6.8, brick, [[-32, -28.4, 0, 3], [-26, -23.4, 4.3, 5.7], [-20, -17.4, 4.3, 5.7], [-15, -11.6, 0, 3]]); b.wallX(34, -35, -8, 0, 6.8, brick, [[-31, -27.6, 0, 3], [-24, -21, 1, 2.4], [-15.4, -11.8, 0, 3]]); b.wallZ(-35, 12.15, 33.85, 0, 6.8, brick, [[20, 23.4, 0, 2.8], [27, 29.6, 1, 2.4]]); b.wallZ(-8, 12.15, 33.85, 0, 6.8, brick, [[15, 17, 4.3, 5.7], [24, 27.4, 0, 2.8]]);
  b.box(-34.85, -8.15, 3.15, 3.4, 12.15, 16.4, dark, 'metal'); b.ramp(-20, -13, 0, 3.4, 16.4, 18.2, '-x', dark, 'metal'); b.box(-23, -20, 3.15, 3.4, 16.4, 18.2, dark, 'metal'); b.box(-34.85, -23, 3.4, 4.25, 16.3, 16.4, dark, 'metal'); b.box(-13, -8.15, 3.4, 4.25, 16.3, 16.4, dark, 'metal');
  for (const x of [-33, -22.6, -10]) b.box(x, x + .3, 0, 3.15, 16, 16.3, dark, 'metal'); b.box(-35.4, -7.6, 6.8, 7.05, 11.6, 34.4, slate, 'roof');
  for (const [x0, x1] of [[-32, -26], [-22, -17]]) { for (const y of [1.5, 3]) b.box(x0, x1, y - .1, y, 22, 23.4, dark, 'metal'); for (const x of [x0, x1 - .12]) for (const z of [22, 23.28]) b.box(x, x + .12, 0, 3.6, z, z + .12, dark, 'metal'); for (let x = x0 + .3, i = 0; x < x1 - 1.3; x += 1.5, i++) { crate(x, 22.1, 1.15, [sun, sea, rust, moss][i % 4]); if (i % 3 !== 1) crate(x + .1, 22.15, 1, [navy, sun, moss][i % 3], 1.5); } }
  can(-15, -12.4, 20.5, 26, sea); crate(-24, 29, 1.4, rust); crate(-22.6, 29.3, 1.1, sun); crate(-33, 30, 1.3, moss); crate(-30, 13.4, 1.2, navy, 3.4);

  // Workshop by site B: workbenches inside, a roof over the yard
  b.wallX(14, -2, 18, 0, 3.2, slate, [[2, 4.6, 0, 2.5], [9, 11.6, 1, 2.3]], 'plaster'); b.wallX(34, -2, 18, 0, 3.2, slate, [[9.8, 11.9, 1, 2.3], [12.6, 15.4, 0, 2.5]], 'plaster'); b.wallZ(-2, 14.15, 33.85, 0, 3.2, slate, [[18, 20.6, 0, 2.5], [27, 29.6, 1, 2.3]], 'plaster'); b.wallZ(18, 14.15, 33.85, 0, 3.2, slate, [[17, 19.4, 1, 2.3], [22, 24.8, 0, 2.5], [28, 30.4, 1, 2.3]], 'plaster');
  b.box(-2.3, 18.3, 3.2, 3.45, 13.7, 34.3, stone, 'paving'); b.box(18.1, 18.3, 3.45, 4.2, 13.7, 34.3, slate, 'plaster'); b.box(-2.3, 18.1, 3.45, 4.2, 13.7, 13.9, slate, 'plaster'); b.ramp(0, 7, 0, 3.45, 34.3, 36, '+x', stone); b.box(7, 9.4, 0, 3.45, 34.3, 36, stone, 'concrete');
  b.box(3, 8, 0, 1, 23, 24.2, timber, 'wood'); b.box(10, 15, 0, 1, 27, 28.2, timber, 'wood'); crate(13, 18, 1.3, sun); crate(0, 31, 1.2, rust); crate(11, 22, 1.3, navy, 3.45);

  // ---- The tracks: boxcars, a platform, a footbridge over the middle, loading clutter
  centre(); b.box(-38, -11, 0, .4, -12, -9.2, stone, 'paving'); b.box(-31, -28, .4, .95, -11.4, -10.7, timber, 'wood'); b.box(-20, -17, .4, .95, -11.4, -10.7, timber, 'wood'); b.box(-34, -15, 3.1, 3.25, -12, -9.4, brick, 'roof'); for (const x of [-33, -25, -16.3]) b.box(x, x + .25, .4, 3.1, -11.9, -11.65, dark, 'metal');
  boxcar(-56, -44, -7, sea); boxcar(-30, -18, 4.6, rust); boxcar(7, 18, -7, navy); boxcar(27, 38, 4.6, sea); boxcar(-9, -1.4, -7, moss);
  b.box(-1, 2.2, 3.15, 3.4, -12, 12, dark, 'metal'); b.box(-1, -.9, 3.4, 4.2, -12, 12, dark, 'metal'); b.box(2.1, 2.2, 3.4, 4.2, -12, 10, dark, 'metal'); b.ramp(-6, -1, MARKET, 3.4, -13.9, -12, '+x', dark, 'metal'); b.box(-1, 2.2, MARKET, 3.4, -13.9, -12, dark, 'metal'); b.ramp(2.2, 9.2, 0, 3.4, 10.2, 12, '-x', dark, 'metal'); for (const z of [-3.6, 3.2]) for (const x of [-.9, 1.8]) b.box(x, x + .3, 0, 3.15, z, z + .3, dark, 'metal');
  crate(-14, 1.6, 1.3, sun); crate(-12.6, 1.9, 1.1, rust); low(-24, -20, -1, -.4); low(12, 16, 6, 6.6); can(20, 22.6, -2.6, 1.6, sea); can(-60, -57.4, 0, 5, sun); can(38, 44, -8, -5.4, sun); 

  // Nobody watches the tracks from end to end: two rail offices to walk through, arches under the footbridge, and store houses set so each hides the gap beside the last
  const office = (x0, x1, z0, z1, c, west, east) => { b.wallZ(x0, z0, z1, 0, 5.4, c, [[west, west + 2.5, 0, 2.6]], 'plaster'); b.wallZ(x1, z0, z1, 0, 5.4, c, [[east, east + 2.5, 0, 2.6]], 'plaster'); b.wallX(z0 + .15, x0 + .15, x1 - .15, 0, 5.4, c, [[x0 + 2.6, x0 + 5, 1, 2.3]], 'plaster'); b.wallX(z1 - .15, x0 + .15, x1 - .15, 0, 5.4, c, [[x0 + 2.6, x0 + 5, 1, 2.3]], 'plaster'); b.box(x0 - .4, x1 + .4, 5.4, 5.65, z0 - .4, z1 + .4, slate, 'roof'); };
  office(-53, -45, -4.5, 4.5, sand, 1, -3.8); b.box(-50, -47.6, 0, 1.05, 2.6, 3.6, timber, 'wood'); crate(-52, -3.9, 1.2, sea); office(30, 38, -4.5, 4.5, rose, 1, -3.8); b.box(33, 35.4, 0, 1.05, 2.6, 3.6, timber, 'wood'); crate(31, -3.9, 1.2, navy);
  b.wallZ(.6, -9.7, 12, 0, 3.15, brick, [[-9.5, -7.2, 0, 2.6], [-1.6, 1.4, 0, 2.7], [7, 9.6, 0, 2.6]], 'brick', .5);
  mass(-41, -35.4, 2, 8.6, 5.6, brick, 'brick'); mass(-29, -23, -6.6, .4, 5.6, cream); mass(10, 16, -4.6, 1.6, 5.6, sand); mass(20, 25, 3, 9, 5.6, slate); mass(45, 50, -3.4, 3.6, 5.4, cream);
  can(-56, -53.4, 6.4, 12, moss); can(-14.6, -12, -9, -3.4, navy); can(-8.4, -5.8, 2, 8, sea); can(24.6, 27.2, -12, -6.4, moss); can(45, 51, 6.4, 9, rust); mass(12, 16.6, 8.4, 12, 5.4, rose); can(33, 39, 9.4, 12, sun); can(-41, -35, 10.8, 13.4, navy); crate(-34, -2.4, 1.3, sun); crate(6.6, -2, 1.3, moss); crate(41, 1.4, 1.4, sun);

  // Steps from the tracks up to the market
  for (const [x0, x1, dir, a, d] of [[-60, -54, '-x', -62, -60], [-9, -3.5, '-x', -11, -9], [5, 11, '+x', 11, 14], [38, 44, '-x', 35, 38]]) { b.ramp(x0, x1, 0, MARKET, -12, -9.7, dir, stone, 'concrete'); b.box(a, d, 0, MARKET, -12, -9.7, stone, 'concrete'); }

  // Market quarter, between the station and the tracks, one terrace up.
  market();
  // Engine shed: two wagons on the pits and a catwalk between them
  b.wallZ(-58, -39.85, -20.15, 0, 6.8, brick, [[-37, -33, 0, 4], [-27, -23, 0, 4]]); b.wallZ(-36, -39.85, -20.15, 0, 6.8, brick, [[-37, -33, 0, 4], [-31, -29.4, 4.3, 5.7], [-27, -23, 0, 4]]); b.wallX(-40, -58, -36, 0, 6.8, brick, [[-55, -52.6, 4.3, 5.7], [-49, -46.6, 4.3, 5.7], [-42, -39.6, 4.3, 5.7]]); b.wallX(-20, -58, -36, 0, 6.8, brick, [[-55, -52, 0, 2.8], [-48, -45.6, 4.3, 5.7], [-42, -39.6, 1, 2.4]]);
  b.box(-58.4, -35.6, 6.8, 7.05, -40.4, -19.6, slate, 'roof'); boxcar(-54, -42, -36.2, moss); boxcar(-51, -39, -26.2, rust);
  b.ramp(-57.6, -50.6, 0, 3.4, -31.2, -29.2, '+x', dark, 'metal'); b.box(-50.6, -36.15, 3.15, 3.4, -31.2, -29.2, dark, 'metal'); for (const x of [-49.6, -43.4, -37.2]) b.box(x, x + .3, 0, 3.15, -30.4, -30.1, dark, 'metal'); crate(-45.6, -31, 1.1, sun, 3.4); crate(-40, -39.4, 1.3, navy); crate(-56.6, -22, 1.2, sea); b.box(-47, -43, 0, 1, -21.4, -20.4, timber, 'wood');
  // Water tower square
  for (const x of [-24.4, -19.8]) for (const z of [-32.2, -27.6]) b.box(x, x + .45, 0, 5, z, z + .45, dark, 'metal'); b.box(-25, -18.8, 5, 8.6, -32.8, -26.5, sea, 'plate'); b.box(-23, -20.8, 0, 2.2, -30.6, -28.4, stone, 'concrete'); hedge(-29.4, -24.4, -38, -36.6); hedge(-18, -13, -24, -22.6); hedge(-30.4, -29, -27, -21.4); low(-18, -13, -36, -35.4); crate(-27, -33, 1.3, sun); crate(-15, -30, 1.4, rust); b.box(-26, -23.4, 0, .5, -23.4, -22.6, timber, 'wood');
  // Market hall: a roof on columns over rows of stalls
  b.box(-8.4, 18.4, 4.6, 4.9, -40.4, -18.6, brick, 'roof'); for (const x of [-8, -1.6, 4.8, 11.2, 17.5]) for (const z of [-40, -19.5]) b.box(x, x + .5, 0, 4.6, z, z + .5, cream, 'concrete'); mass(1, 9, -32, -27, 3, cream); b.box(.8, 9.2, 3, 3.15, -32.2, -26.8, sea, 'wood'); mass(-6, -3, -31.4, -28.4, 2.7, sand); b.box(12, 16, 0, 1.05, -30, -29, timber, 'wood');
  for (const [x, z, c] of [[-5.4, -37.4, sun], [1.6, -37.4, rust], [9.6, -37.4, sea], [-5.2, -23.4, moss], [3.4, -23.4, sun], [11.4, -23.4, rust]]) stall(x, z, c); crate(15.6, -34, 1.2, sun); crate(-1.4, -26, 1.2, navy); truck(-7, -16.4, sea); crate(20.4, -27, 1.4, moss); can(20, 22.6, -21, -15, rust);
  // Houses and a garage before site A
  tower(24, 34, -40.8, -31, 3, sand, 'plaster', -1, { s: [31.4], e: [-33] }, 'n'); mass(24, 30, -27, -16, 6.4, rose); mass(39, 50, -40.8, -35, 6.6, cream); hedge(35, 38, -40, -38.6); crate(31.6, -28.4, 1.4, sun);
  b.wallX(-30, 36, 51, 0, 3.2, slate, [[39, 41.6, 0, 2.5], [46, 48.4, 1, 2.3]], 'plaster'); b.wallX(-16, 36, 51, 0, 3.2, slate, [[38, 40.4, 1, 2.3], [45, 47.6, 0, 2.5]], 'plaster'); b.wallZ(36, -29.85, -16.15, 0, 3.2, slate, [[-25, -22.4, 0, 2.5]], 'plaster'); b.wallZ(51, -29.85, -16.15, 0, 3.2, slate, [[-21, -18.4, 0, 2.5]], 'plaster'); b.box(35.7, 51.3, 3.2, 3.45, -30.3, -15.7, stone, 'paving'); b.box(41, 46, 0, 1, -24, -22.8, timber, 'wood'); crate(48.6, -29, 1.3, rust); crate(37, -18.4, 1.2, navy);

  // Dock quarter, between the tracks and the warehouses. Its south edge is a quay wall above the warehouse street.
  centre();
  // Workers' houses round a crooked courtyard
  tower(-60, -50, 18, 30, 2, rose, 'plaster', -1, { e: [26.5], s: [-55] }); mass(-60, -50, 34, 41, 6.2, cream); tower(-46, -36, 22, 40.8, 3, sand, 'plaster', -1, { w: [30], e: [28] }); can(-49.3, -46.7, 32, 37, navy); hedge(-46, -40, 18, 19.4); low(-50, -47.4, 25, 25.6); crate(-59, 31, 1.4, sun); crate(-35, 28, 1.3, rust);
  // Stacked containers, with a way up
  can(-31, -25, 19, 21.6, rust); can(-31, -25, 19, 21.6, sun, 2.6); can(-22, -16, 19, 21.6, sea); can(-13, -10.4, 19, 25, navy); can(-13, -10.4, 19, 25, moss, 2.6); can(-30, -27.4, 25, 31, moss); can(-23, -17, 25.5, 28.1, rust); b.ramp(-17, -11.4, 0, 2.6, 25.5, 28.1, '-x', timber, 'wood'); can(-24, -18, 32, 34.6, sun); can(-24, -18, 32, 34.6, navy, 2.6); can(-14, -11.4, 30, 36, rust); can(-31, -25, 36.6, 39.2, sea); can(-21, -15, 38.4, 41, moss); can(-21, -15, 38.4, 41, rust, 2.6); crate(-26, 28.6, 1.3, sun); crate(-9.4, 29, 1.4, navy); crate(-33.4, 23, 1.4, sea);
  // Cold store: two floors
  b.wallX(19, -2, 20, 0, 6.8, slate, [[1, 3.8, 0, 2.8], [6, 8.6, 4.3, 5.7], [13, 15.8, 0, 2.8]], 'plaster'); b.wallX(40, -2, 20, 0, 6.8, slate, [[4, 6.8, 0, 2.8], [15, 17.6, 1, 2.4]], 'plaster'); b.wallZ(-2, 19.15, 39.85, 0, 6.8, slate, [[21, 23.4, 4.3, 5.7], [29, 32, 0, 2.8]], 'plaster'); b.wallZ(20, 19.15, 39.85, 0, 6.8, slate, [[21, 23.4, 4.3, 5.7], [33, 36, 0, 2.8]], 'plaster'); b.box(-2.4, 20.4, 6.8, 7.05, 18.6, 40.4, sea, 'roof');
  b.box(-1.85, 19.85, 3.15, 3.4, 19.15, 24, timber, 'wood'); b.ramp(6, 13, 0, 3.4, 24, 26, '-x', timber, 'wood'); b.box(3, 6, 3.15, 3.4, 24, 26, timber, 'wood'); b.box(-1.85, 3, 3.4, 4.2, 23.9, 24, dark, 'metal'); b.box(6, 19.85, 3.4, 4.2, 23.9, 24, dark, 'metal'); for (const x of [-.6, 9.4, 18]) b.box(x, x + .4, 0, 3.15, 23.4, 23.8, cream, 'concrete');
  can(12.6, 15.2, 29, 35, rust); mass(4, 8, 30, 34, 2.7, cream); crate(0, 36, 1.3, sun); crate(10, 37.6, 1.3, moss); crate(17.6, 28, 1.3, navy); crate(15, 20.6, 1.2, rust, 3.4); crate(-1, 26, 1.2, sea);
  // Silos before site B
  mass(26, 34, 18, 26, 8.2, cream, 'concrete'); mass(26, 34, 30, 40, 8.2, stone, 'concrete'); mass(41, 51, 17, 24, 6.6, brick, 'brick'); tower(42, 51, 30, 40.8, 3, rose, 'plaster', -1, { n: [46.5], w: [38] }); can(36.4, 39, 27, 33, sea); crate(39, 19, 1.4, sun); low(36, 40, 38, 38.6); truck(43, 25.6, moss); can(21.2, 23.8, 24.4, 30.4, navy); crate(22, 20, 1.4, rust); can(-7, -4.4, 20, 26, sun);

  // Corner houses and kiosks that stop anyone from watching a whole street
  for (const [x0, x1, z0, z1, h, c] of [[-64.4, -60, 13.4, 17, 5.8, sand], [-14.4, -9, 13.4, 17, 5.8, rose], [-37, -34, 13.2, 16.6, 5.4, sand], [18.6, 23, 12.8, 16.4, 5.6, cream], [49.6, 53.7, 12.4, 16, 5.8, sand]]) mass(x0, x1, z0, z1, h, c);
  market(); b.box(-64.4, -60, -2, 5.6, -17, -13.4, cream, 'plaster'); mass(-34, -30.4, -18.6, -14.4, 5.4, sea);
  north(); mass(-31.6, -28.2, -11, -7.6, 5.8, rose); mass(1, 4.6, -11.2, -8, 5.8, sand);
  south(); mass(-55, -51, 8.4, 12, 5.8, brick, 'brick'); mass(-1.6, 1.8, 7.8, 11, 5.8, cream); mass(14, 17.4, 8.4, 11.6, 5.8, slate); centre();
  can(-26, -20, 9, 11.6, moss); can(-45, -39, -11.8, -9.2, sun); can(9.6, 12.2, 1.6, 6, rust);

  // Station street and warehouse street: cover that breaks the long view
  north(); can(-60, -57.4, -42, -37.6, rust); can(9, 11.6, -43, -38.6, navy);
  mass(-22, -17, -44, -40.6, 6.2, cream); mass(2, 6, -37.6, -34, 6, rose); stall(-54, -42.4, sun); stall(-33, -42.6, rust); stall(-8, -42.4, sea); hedge(-44, -39, -38.6, -37.2); truck(-31, -38.4, moss); hedge(-12, -7, -38, -36.6); low(12, 12.6, -43.6, -40); crate(16, -37, 1.4, rust); crate(17.5, -36.6, 1.1, sun);
  crate(-40.6, -20, 1.3, rust); crate(-9.8, -28, 1.3, sun); crate(-9.2, -17, 1.4, sea); crate(20, -29, 1.4, moss);
  south(); mass(-26, -21, 40.4, 44, 6.4, rose); can(-52, -46, 40.6, 43.2, navy); truck(-42, 36.2, sun); can(-14, -8, 40.8, 43.4, rust); crate(-7.6, 41.6, 1.3, moss); low(-17, -16.4, 34.8, 38); can(12.4, 15, 38, 44, sea); crate(11, 38.4, 1.3, sun); hedge(-2, 3, 41, 42.4);
  crate(-38.6, 22, 1.3, sun); crate(-5.8, 29, 1.4, rust); crate(-6, 19, 1.2, moss); crate(20.4, 27, 1.4, navy);

  // Around site A: two houses with a gate between them, upstairs windows over the site, a wall to the west, a loading dock in the corner
  north();
  tower(24, 33, -20, -12, 3, brick, 'brick', 1, { n: [31.2], s: [26] }); tower(37.6, 53.7, -20, -12, 2, sand, 'plaster', 1, { n: [48], s: [41] }); b.wallZ(24, -34, -20, 0, 4.6, brick, [[-28, -24, 0, 3]], 'brick', .25); b.wallX(-16, 33, 37.6, 3, 6.4, brick, [], 'brick', 4);
  b.box(42, 52, 0, 1.2, -46, -38, stone, 'concrete'); b.ramp(37, 42, 0, 1.2, -44, -41, '+x', stone); b.box(46, 48.6, 1.2, 3.8, -45.6, -40, rust, 'container'); crate(43, -39.6, 1.3, sun, 1.2);
  can(27, 33, -43, -40.4, sea); can(39.6, 42.2, -33, -27, navy); crate(38, -28, 1.4, rust); crate(30, -35, 1.4, sun); crate(31.5, -34.6, 1.1, moss); crate(30.2, -34.8, 1.1, navy, 1.4); truck(27, -24.6, rust); low(33, 37, -28.6, -28); crate(47, -26, 1.4, sea); b.box(44, 47, 0, 1.15, -34, -33.2, timber, 'wood'); hedge(47, 51, -31, -29.6);

  // Around site B: the same idea, but tighter, with stacked containers
  south();
  tower(24, 33, 12, 20, 3, slate, 'plaster', -1, { s: [31.2], n: [26] }); tower(37.6, 53.7, 12, 20, 2, brick, 'brick', -1, { s: [48], n: [41] }); b.wallZ(24, 20, 34, 0, 4.6, slate, [[24.6, 28.4, 0, 3]], 'plaster', .25); b.wallX(16, 33, 37.6, 3, 6.4, slate, [], 'plaster', 4);
  can(27, 29.6, 21, 27, rust); can(27, 29.6, 36, 42, sea); can(27, 29.6, 36, 42, sun, 2.6); can(33, 39, 42.6, 45.2, navy); can(41, 43.6, 24, 30, moss); can(41, 47, 36.6, 39.2, rust); can(41, 47, 36.6, 39.2, sea, 2.6); crate(33, 27, 1.4, sun); crate(34.5, 27.4, 1.1, rust); crate(37, 35, 1.4, moss); crate(30.2, 32, 1.3, navy); low(34, 38, 23, 23.6); crate(44.2, 27, 1.3, sun); crate(48, 32, 1.4, rust); crate(48.2, 33.5, 1.1, sea); b.box(47, 51, 0, 1.15, 42, 43, timber, 'wood');

  // The wall between the city and the defenders, with seven gates
  centre(); b.move(0, HILL); b.wallZ(54, -80, -50, 0, 4.2, brick, [[-71, -67, 0, 3.2], [-60.4, -56.4, 0, 3]], 'brick', .3); b.wallZ(54, -50, -41, 0, 5.6, brick, [], 'brick', .3); b.box(53.7, 54.3, -3, 0, -50, -41, brick, 'brick'); market(); b.wallZ(54, -41, -12, 0, 5.6, brick, [[-31.6, -28.2, 0, 3]], 'brick', .3); b.box(53.7, 54.3, -2, 0, -21, -12, brick, 'brick');
  centre(); b.wallZ(54, -12, 41, 0, 5.6, brick, [[-5, 5, 0, 3.6], [26, 29.6, 0, 3]], 'brick', .3); b.move(0, SUNK); b.wallZ(54, 41, 52, 0, 6.4, brick, [], 'brick', .3); b.wallZ(54, 52, 80, 0, 4.2, brick, [[56.4, 60.4, 0, 3], [70, 74, 0, 3.2]], 'brick', .3);
  // The defenders' yard is no racetrack either: two cross walls and blocks to walk round
  market(); b.wallX(-38, 54.3, 78, 0, 4.6, brick, [[56.4, 60.2, 0, 3]]); mass(62, 70, -35, -23, 6.2, sand); crate(73, -30, 1.4, rust); can(56, 58.6, -28, -22, rust);
  centre(); b.wallX(38.5, 54.3, 78, 0, 4.6, brick, [[71.6, 75.4, 0, 3]]); mass(62, 70, 22, 35, 6.4, sea); crate(73, 29, 1.4, moss); can(56, 58.6, 31, 37, sun);
  can(59, 61.6, -4, 2, navy); crate(59.6, 3, 1.3, sun); low(64, 64.6, -12, -7); low(64, 64.6, 7, 12); hedge(58, 63, -11.6, -10.2); hedge(58, 63, 12.6, 14);
  // Two tall houses that look over the wall into the sites
  north(); tower(60, 69.2, -34, -18, 3, rose, 'plaster', 1, { w: [-28], e: [-24] }); truck(66, -42, sea); crate(72, -24, 1.4, rust); south(); tower(60, 69.2, 18, 34, 3, cream, 'plaster', -1, { w: [28], e: [24] }); truck(66, 39, sun); crate(72, 23, 1.4, moss); centre();
  const lift = z => z < -41 ? HILL : z < -12 ? MARKET : z < 41 ? 0 : SUNK;
  return { id: 'switchyard', name: 'Switchyard', blurb: 'Search and destroy only. A rail town on a hillside: one bomb site on top, one down by the warehouses, and tall houses with windows over both.', size: '3v3 – 4v4', signs: [1, 9, 15, 11, 12, 2, 8, 5],
    sky: [0x5f9fcf, 0xf2dcc0], sun: [-26, 46, 22], sunColor: 0xffe8c8, solids: b.solids(78, 80, 30), bounds: [78, 80], low: SUNK, top: 13, ground: lift, openings: b.openings(),
    sites: [{ id: 'A', x0: 31, x1: 43, z0: -39 - FAR, z1: -28.7 - FAR, y0: HILL, y1: HILL + 3 }, { id: 'B', x0: 30.2, x1: 40.6, z0: 24 + FAR, z1: 35 + FAR, y0: SUNK, y1: SUNK + 3 }],
    spans: [[-78, 5.4, -30, -62, 4.6, -36], [-58, 5.8, -44, -42, 5.4, -34.2], [-36, 5.8, -44, -30, 6, -34.2], [-12, 5.8, -34, 2, 5.6, -44], [6, 6, -44, 18, 5.6, -36], [24, 6, -46, 38, 5.8, -20], [40, 6.2, -20, 54, 5.4, -40], [24, 6, 20, 40, 5.8, 46], [40, 6.2, 20, 54, 5.4, 40], [-58, 6, 44, -44, 5.6, 34], [-34, 6.4, 34, -28, 6, 44], [-8, 6.4, 34, 6, 6, 44], [54, 5.4, -12, 78, 5.2, -18], [54, 5.4, 12, 78, 5.2, 18]].map(([x0, y0, z0, x1, y1, z1]) => { const out = z => Math.abs(z) < 20 ? z : z + Math.sign(z) * FAR; return [x0, y0, out(z0), x1, y1, out(z1)]; })
      .concat([[-36, 6, -38, -8, 4.7, -40], [-36, 6, -22, -8, 4.7, -20], [18, 4.7, -30, 24, 6, -36], [34, 6, -34, 40, 6, -36], [-50, 6, 20, -46, 6, 24], [-50, 5.8, 38, -46, 6, 36], [-36, 6, 36, -2, 6.4, 38], [20, 6.2, 30, 26, 6.4, 34], [34, 6.2, 36, 42, 6.2, 34], [-78, 5.4, -14, -58, 6, -22], [-78, 5.4, 14, -60, 6, 20]]).map(([x0, y0, z0, x1, y1, z1]) => [x0, y0 + lift(z0), z0, x1, y1 + lift(z1), z1]),
    spawns: [[[-74, 0, -9, -1.57], [-74, 0, -3, -1.57], [-74, 0, 3, -1.57], [-74, 0, 9, -1.57], [-71.5, 0, -6, -1.57], [-71.5, 0, 6, -1.57]], [[74, 0, -9, 1.57], [74, 0, -3, 1.57], [74, 0, 3, 1.57], [74, 0, 9, 1.57], [71.5, 0, -6, 1.57], [71.5, 0, 6, 1.57]]] };
}

export const MAPS = Object.fromEntries([floodgate(), terrarium(), kiln(), saltmarket(), switchyard()].map(m => {
  for (const s of m.solids) if (s.tex === 'metal') s.tex = !s.dir && s.y1 - s.y0 > 2 && s.x1 - s.x0 > 1.5 && s.z1 - s.z0 > 1.5 ? 'container' : 'plate';
  return [m.id, m];
}));
