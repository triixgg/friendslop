// Maps are lists of axis-aligned solids. A solid may be a ramp (its top slopes up towards `dir`).
// Every map is built from one half and rotated 180 degrees, so neither team has the better side.
//   solid: { x0,y0,z0,x1,y1,z1, c: colour, tex, dir?: '+x'|'-x'|'+z'|'-z', clip?: players only }

const flip = { '+x': '-x', '-x': '+x', '+z': '-z', '-z': '+z' };
const rot = s => ({ ...s, x0: -s.x1, x1: -s.x0, z0: -s.z1, z1: -s.z0, ...(s.dir ? { dir: flip[s.dir] } : {}) });

function builder() {
  const half = [], mid = [];
  let out = half;
  const b = {
    // Corner to corner: x0..x1, y0..y1, z0..z1
    box(x0, x1, y0, y1, z0, z1, c, tex = 'concrete') { out.push({ x0, x1, y0, y1, z0, z1, c, tex }); },
    ramp(x0, x1, y0, y1, z0, z1, dir, c, tex = 'concrete') { out.push({ x0, x1, y0, y1, z0, z1, dir, c, tex }); },
    // Wall along x (thin in z) with openings [from, to, bottom, top]
    wallX(z, x0, x1, y0, y1, c, holes = [], tex = 'brick', t = 0.15) { wall((a, d, lo, hi) => b.box(a, d, lo, hi, z - t, z + t, c, tex), x0, x1, y0, y1, holes); },
    wallZ(x, z0, z1, y0, y1, c, holes = [], tex = 'brick', t = 0.15) { wall((a, d, lo, hi) => b.box(x - t, x + t, lo, hi, a, d, c, tex), z0, z1, y0, y1, holes); },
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
  let a = a0;
  for (const [h0, h1, lo, hi] of [...holes].sort((p, q) => p[0] - q[0])) {
    if (h0 > a) put(a, h0, y0, y1);
    if (lo > y0) put(h0, h1, y0, lo);
    if (hi < y1) put(h0, h1, hi, y1);
    a = h1;
  }
  if (a < a1) put(a, a1, y0, y1);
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
  b.wallX(9, 8, 20, 0, 6.4, brick, [[9.6, 11.6, 0, 2.5], [13, 15.5, 1, 2.3], [17, 18.6, 1, 2.3], [11, 13, 3.25, 5.6], [15.5, 18, 4.15, 5.5]]);
  b.wallX(19, 8, 20, 0, 6.4, brick, [[11, 14, 4.3, 5.4]]);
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
    b.box(-23, 23, -3, -2.4, -4, 4, silt);
    b.box(-2.2, 2.2, 0, 0.35, -4, 4, steel, 'metal');
    b.box(-0.9, 0.9, 0.35, 4.2, -0.9, 0.9, rust, 'metal');
    b.box(-1.6, 1.6, 4.2, 4.6, -1.6, 1.6, dark, 'metal');
  });
  return { id: 'floodgate', name: 'Floodgate', blurb: 'A drained canal between two pump houses. Slide the ramps, fight over the lock gate.', size: '2v2 – 4v4',
    sky: [0x6fb3d9, 0xf6d9ae], sun: [18, 34, 14], sunColor: 0xffe2b8, solids: b.solids(30, 21, 30),
    spawns: spawns([[-27, 0, -6, -1.57], [-27, 0, 6, -1.57], [-26.5, 0, -11, -1.57], [-26.5, 0, 11, -1.57], [-28, 0, 0, -1.57], [-28, 0, -15, -1.57], [-28, 0, 16, -1.57], [-25, 0, -18, -1.57]]) };
}

// ---- Terrarium: a rooftop garden around a raised glasshouse frame.
function terrarium() {
  const b = builder();
  const deck = 0xc9b79c, white = 0xe8ece6, soil = 0x6b4a36, leaf = 0x5fa463, teal = 0x3f8f8c, slate = 0x59636e, coral = 0xe07a5f;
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
  b.box(2.5, 5.7, 0, 1.1, 5.2, 6, soil, 'wood'); b.box(2.6, 5.6, 1.1, 2, 5.3, 5.9, leaf, 'plain');
  b.box(3.6, 6, 1.95, 2.2, -5.7, 5.7, white, 'metal');       // inner balcony
  b.ramp(-1.5, 3.6, 0, 2.2, 3.4, 5, '+x', white, 'metal');
  // Planter beds and hedges in the open garden
  b.box(9, 14.5, 0, 1, 5, 7, soil, 'wood'); b.box(9.2, 14.3, 1, 2.3, 5.4, 6.6, leaf, 'plain');
  b.box(9, 14.5, 0, 1, -7, -5, soil, 'wood');
  b.box(-1, 1.5, 0, 2.6, 10, 13, slate, 'metal');
  b.box(1.5, 2.8, 0, 1.2, 10.4, 11.7, coral, 'crate');
  b.box(-9, -6, 0, 1.1, 10, 10.9, white); b.box(-9, -8.1, 0, 1.1, 10.9, 14, white);
  b.box(6.5, 11, 0, 2.4, 12.5, 14, teal, 'metal'); b.box(11, 12.4, 0, 1.2, 12.6, 14, coral, 'crate');
  b.box(-15.5, -12.5, 0, 2.8, 12, 13, teal, 'metal');
  b.box(-22.5, 22.5, 0, 3.2, 18, 18.6, white, 'brick'); b.box(22, 22.6, 0, 5, -18, 18, white, 'brick');
  b.centre(() => {
    b.box(-23, 23, -1, 0, -19, 19, deck, 'paving');
    b.box(-1.3, 1.3, 0, 1.1, -1.3, 1.3, soil, 'wood'); b.box(-0.9, 0.9, 1.1, 3.4, -0.9, 0.9, leaf, 'plain');
  });
  return { id: 'terrarium', name: 'Terrarium', blurb: 'Rooftop garden with a two-level glasshouse in the middle and long flanks outside.', size: '1v1 – 3v3',
    sky: [0x4c86c6, 0xd9ecf2], sun: [-20, 36, 16], sunColor: 0xfff1d6, solids: b.solids(22, 18, 30),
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
  return { id: 'kiln', name: 'Kiln', blurb: 'Tiny pottery works. Nowhere to hide, no time to breathe.', size: '1v1 – 2v2',
    sky: [0x33384a, 0xe08e5a], sun: [10, 30, -12], sunColor: 0xffc58f, solids: b.solids(15, 11, 20),
    spawns: spawns([[-13, 0, 9, -1.2], [-13, 0, 0, -1.57], [-13, 0, 5, -1.57], [-11, 0, 8, -1.2], [-11, 0, 2.5, -1.57], [-13, 0, -3, -1.57], [-10, 0, 10, -1.4], [-13, 2.3, -9, -1.57]]) };
}

export const MAPS = Object.fromEntries([floodgate(), terrarium(), kiln()].map(m => [m.id, m]));
