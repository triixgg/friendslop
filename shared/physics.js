// Collision and ray queries against a map's solids.
export const RADIUS = 0.35;
export const STEP = 0.5;
const EPS = 0.001;

/** Height of a solid's top under a point. Only ramps vary. */
export function topAt(s, x, z) {
  if (!s.dir) return s.y1;
  let f;
  switch (s.dir) {
    case '+x': f = (x - s.x0) / (s.x1 - s.x0); break;
    case '-x': f = (s.x1 - x) / (s.x1 - s.x0); break;
    case '+z': f = (z - s.z0) / (s.z1 - s.z0); break;
    default: f = (s.z1 - z) / (s.z1 - s.z0);
  }
  return s.y0 + (s.y1 - s.y0) * Math.min(1, Math.max(0, f));
}

// Big maps are looked up by square, so cost depends on what is nearby and not on how big the map is.
const grids = new WeakMap(), CELL = 4, PAD = 1.5, NONE = [];
const cellOf = (x, z) => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
function gridOf(solids) {
  let g = grids.get(solids); if (g) return g; grids.set(solids, g = new Map());
  for (const s of solids) for (let i = Math.floor((s.x0 - PAD) / CELL); i <= Math.floor((s.x1 + PAD) / CELL); i++) for (let k = Math.floor((s.z0 - PAD) / CELL); k <= Math.floor((s.z1 + PAD) / CELL); k++) { const c = i * 4096 + k; if (!g.has(c)) g.set(c, []); g.get(c).push(s); }
  return g;
}
/** Every solid within PAD of a point, in map order. */
export const nearby = (solids, x, z) => solids.length < 40 ? solids : gridOf(solids).get(cellOf(x, z)) ?? NONE;

export function overlaps(s, x, y, z, h, r = RADIUS) {
  return x + r > s.x0 && x - r < s.x1 && z + r > s.z0 && z - r < s.z1 && y + h > s.y0 && y < topAt(s, x, z) - EPS;
}
export function blocked(solids, x, y, z, h, r = RADIUS) {
  for (const s of nearby(solids, x, z)) if (overlaps(s, x, y, z, h, r)) return true;
  return false;
}

/** Moves state `p` {x,y,z,vx,vy,vz,h,ground} by its velocity. Returns the solid stood on, or null. */
export function move(solids, p, dt) {
  for (const axis of ['x', 'z']) {
    const v = axis === 'x' ? 'vx' : 'vz', d = p[v] * dt;
    if (!d) continue;
    p[axis] += d;
    let top = -Infinity, limit = d > 0 ? Infinity : -Infinity, hit = false;
    for (const s of nearby(solids, p.x, p.z)) {
      if (!overlaps(s, p.x, p.y, p.z, p.h)) continue;
      hit = true;
      top = Math.max(top, topAt(s, p.x, p.z));
      limit = d > 0 ? Math.min(limit, s[axis + '0'] - RADIUS - EPS) : Math.max(limit, s[axis + '1'] + RADIUS + EPS);
    }
    if (!hit) continue;
    if (top - p.y <= STEP && !blocked(solids, p.x, top, p.z, p.h)) { p.y = top; continue; }
    // Never let a corner case throw the player further than the step they just took.
    const back = p[axis] - d;
    p[axis] = Math.abs(limit - back) <= Math.abs(d) + 0.01 ? limit : back;
    p[v] = 0;
  }
  const wasGround = p.ground, rising = p.vy > 0;
  p.y += p.vy * dt;
  p.ground = 0;
  let floor = null, best = -Infinity, ceil = Infinity;
  const reach = wasGround && !rising ? STEP : 0;              // stick to stairs and slopes on the way down
  for (const s of nearby(solids, p.x, p.z)) {
    if (p.x + RADIUS <= s.x0 || p.x - RADIUS >= s.x1 || p.z + RADIUS <= s.z0 || p.z - RADIUS >= s.z1) continue;
    const t = topAt(s, p.x, p.z);
    if (rising) {
      if (p.y + p.h > s.y0 && p.y < t - EPS) ceil = Math.min(ceil, s.y0);
    } else if (t >= p.y - reach - EPS && p.y + p.h > s.y0 && t > best && t <= p.y - p.vy * dt + STEP) { best = t; floor = s; }
  }
  if (rising) {
    if (ceil < Infinity) { p.y = Math.max(ceil - p.h - EPS, p.y - p.vy * dt); p.vy = 0; }
  } else if (floor) { p.y = best; p.vy = 0; p.ground = 1; }
  return floor;
}

/** Nearest solid along a ray, as { t, nx, ny, nz } or null. Clip solids are ignored. */
export function raycast(solids, ox, oy, oz, dx, dy, dz, max) {
  if (solids.length < 40) return scan(solids, ox, oy, oz, dx, dy, dz, max, null);
  // Walk the squares the ray crosses and stop once the nearest hit is behind us.
  const g = gridOf(solids); let i = Math.floor(ox / CELL), k = Math.floor(oz / CELL), t = 0, best = null, bestT = max;
  const si = dx > 0 ? 1 : -1, sk = dz > 0 ? 1 : -1, di = dx ? CELL / Math.abs(dx) : Infinity, dk = dz ? CELL / Math.abs(dz) : Infinity;
  let ti = dx ? ((i + (dx > 0)) * CELL - ox) / dx : Infinity, tk = dz ? ((k + (dz > 0)) * CELL - oz) / dz : Infinity;
  while (t <= bestT) {
    const l = g.get(i * 4096 + k); if (l) { best = scan(l, ox, oy, oz, dx, dy, dz, bestT, best); if (best) bestT = best.t; }
    if (ti < tk) { t = ti; ti += di; i += si; } else { t = tk; tk += dk; k += sk; }
  }
  return best;
}
function scan(solids, ox, oy, oz, dx, dy, dz, max, best) {
  let bestT = max;
  for (const s of solids) {
    if (s.clip) continue;
    let t0 = 0, t1 = bestT, nx = 0, ny = 0, nz = 0, miss = false;
    const plane = (a, b, c, d) => {                           // keep the part where a*x+b*y+c*z <= d
      const den = a * dx + b * dy + c * dz, num = d - (a * ox + b * oy + c * oz);
      if (Math.abs(den) < 1e-9) { if (num < 0) miss = true; return; }
      const t = num / den;
      if (den < 0) { if (t > t0) { t0 = t; nx = a; ny = b; nz = c; } } else if (t < t1) t1 = t;
      if (t0 > t1) miss = true;
    };
    plane(-1, 0, 0, -s.x0); if (miss) continue;
    plane(1, 0, 0, s.x1); if (miss) continue;
    plane(0, 0, -1, -s.z0); if (miss) continue;
    plane(0, 0, 1, s.z1); if (miss) continue;
    plane(0, -1, 0, -s.y0); if (miss) continue;
    plane(0, 1, 0, s.y1); if (miss) continue;
    if (s.dir) {
      const alongX = s.dir[1] === 'x', up = s.dir[0] === '+' ? 1 : -1;
      const g = up * (s.y1 - s.y0) / (alongX ? s.x1 - s.x0 : s.z1 - s.z0), l = Math.hypot(g, 1);
      const px = up > 0 ? s.x0 : s.x1, pz = up > 0 ? s.z0 : s.z1;
      const a = alongX ? -g / l : 0, c = alongX ? 0 : -g / l, bb = 1 / l;
      plane(a, bb, c, a * px + bb * s.y0 + c * pz); if (miss) continue;
    }
    if (t0 < bestT && (nx || ny || nz)) { bestT = t0; best = { t: t0, nx, ny, nz }; }
  }
  return best;
}

/** Ray against a standing player: 'head', 'body', or nothing. Returns { t, head } or null. */
export function rayPlayer(ox, oy, oz, dx, dy, dz, px, py, pz, h, max) {
  let best = null;
  const sphere = (cy, r, head) => {
    const lx = px - ox, ly = cy - oy, lz = pz - oz, b = lx * dx + ly * dy + lz * dz;
    const q = lx * lx + ly * ly + lz * lz - b * b;
    if (q > r * r) return;
    const t = b - Math.sqrt(r * r - q);
    if (t >= 0 && t < max && (!best || t < best.t)) best = { t, head };
  };
  sphere(py + h - 0.17, 0.19, true);
  const lo = py + 0.33, hi = py + h - 0.62;
  sphere(lo, 0.33, false); sphere(hi, 0.33, false);
  const lx = ox - px, lz = oz - pz, a = dx * dx + dz * dz;
  if (a > 1e-9) {
    const b = lx * dx + lz * dz, c = lx * lx + lz * lz - 0.33 * 0.33, disc = b * b - a * c;
    if (disc >= 0) {
      const t = (-b - Math.sqrt(disc)) / a, y = oy + dy * t;
      if (t >= 0 && t < max && y >= lo && y <= hi && (!best || t < best.t)) best = { t, head: false };
    }
  }
  return best;
}
