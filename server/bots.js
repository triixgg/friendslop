// Practice bots. They play through the same command stream as people, so they obey the same rules.
import { B, STAND, eyeY, weaponOf } from '../shared/sim.js';
import { blocked, raycast, topAt } from '../shared/physics.js';

const graphs = new Map();
const CELL = 1;

/** Walkable points sampled from the map, linked where a player can walk, hop up or drop down. */
export function navGraph(map) {
  if (graphs.has(map.id)) return graphs.get(map.id);
  const nodes = [], cells = new Map(), key = (i, k) => i + ',' + k;
  const [X, Z] = map.bounds.map(v => Math.ceil(v / CELL) + 1); for (let i = -X; i <= X; i++) for (let k = -Z; k <= Z; k++) {
    const x = i * CELL, z = k * CELL, tops = new Set();
    for (const s of map.solids) if (!s.clip && x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1) tops.add(topAt(s, x, z));
    for (const y of tops) {
      if (y > 4.7 || blocked(map.solids, x, y + 0.02, z, STAND, 0.36)) continue;
      const n = { id: nodes.length, x, y, z, i, k, out: [] };
      nodes.push(n);
      if (!cells.has(key(i, k))) cells.set(key(i, k), []);
      cells.get(key(i, k)).push(n);
    }
  }
  for (const a of nodes) for (let di = -1; di <= 1; di++) for (let dk = -1; dk <= 1; dk++) {
    if (!di && !dk) continue;
    for (const b of cells.get(key(a.i + di, a.k + dk)) ?? []) {
      const up = b.y - a.y;
      if (up > 1.3 || up < -3.5) continue;
      const y = Math.max(a.y, b.y) + 0.52;                    // the gap between must be open at the higher level
      if (blocked(map.solids, (a.x + b.x) / 2, y, (a.z + b.z) / 2, STAND - 0.55, 0.36)) continue;
      a.out.push([b, Math.hypot(di, dk) + (up > 0.6 ? 2.5 : 0) + (up < -0.6 ? 0.5 : 0)]);
    }
  }
  const g = { nodes, near(x, y, z) {
    let best = null, bd = Infinity;
    for (const n of nodes) { const d = (n.x - x) ** 2 + (n.z - z) ** 2 + 6 * (n.y - y) ** 2; if (d < bd) { bd = d; best = n; } }
    return best;
  } };
  graphs.set(map.id, g);
  return g;
}

export function findPath(from, to) {
  const cost = new Map([[from, 0]]), prev = new Map(), buckets = [[from]], done = new Set();
  const h = n => Math.hypot(n.x - to.x, n.z - to.z);
  const put = (n, f) => { (buckets[Math.floor(f * 2)] ??= []).push(n); };
  buckets.length = 0; put(from, h(from));
  for (let f = 0; f < buckets.length; f++) for (let q = buckets[f]; q?.length;) {
    const n = q.pop();
    if (done.has(n)) continue;
    done.add(n);
    if (n === to) { const path = [n]; for (let p = n; (p = prev.get(p));) path.push(p); return path.reverse(); }
    for (const [m, c] of n.out) {
      const g = cost.get(n) + c;
      if (g < (cost.get(m) ?? Infinity)) { cost.set(m, g); prev.set(m, n); put(m, Math.max(f / 2, g + h(m))); }
    }
  }
  return null;
}

const SKILL = [
  { react: 0.55, turn: 5, error: 0.085, burst: 0.35, head: 0 },
  { react: 0.32, turn: 9, error: 0.045, burst: 0.6, head: 0.1 },
  { react: 0.18, turn: 15, error: 0.02, burst: 0.9, head: 0.3 },
];
const turnTo = (a, b, max) => { let d = b - a; d -= Math.PI * 2 * Math.round(d / (Math.PI * 2)); return a + Math.max(-max, Math.min(max, d)); };

export class Bot {
  constructor(player, match) {
    Object.assign(this, { p: player, m: match, seq: 0, yaw: 0, pitch: 0, path: null, think: 0, target: null, seen: 0, ex: 0, ey: 0, stuck: 0, strafe: 1, strafeT: 0, life: -1, lx: 0, lz: 0, trig: 0, trick: 0 });
  }
  see(o) {
    const s = this.p.s, q = o.s, dx = q.x - s.x, dy = q.y + q.h * 0.75 - eyeY(s), dz = q.z - s.z, d = Math.hypot(dx, dy, dz);
    return d < 55 && !raycast(this.m.map.solids, s.x, eyeY(s), s.z, dx / d, dy / d, dz / d, d) ? d : 0;
  }
  command(dt, now) {
    const s = this.p.s, k = SKILL[this.m.rules.botSkill], w = weaponOf(s);
    let btn = 0;
    if (s.life !== this.life) { this.life = s.life; this.yaw = this.p.yaw; this.path = this.target = null; }
    this.think -= dt;
    if (this.think <= 0) {
      this.think = 0.12 + Math.random() * 0.06;
      let best = null, bd = Infinity;
      for (const o of this.m.players.values()) if (o.team !== this.p.team && o.s.alive) { const d = this.see(o); if (d && d < bd) { bd = d; best = o; } }
      if (best !== this.target) { this.target = best; this.seen = 0; }
      this.ex = (Math.random() - 0.5) * 2 * k.error; this.ey = (Math.random() - 0.5) * 1.4 * k.error;
      this.aimHead = Math.random() < k.head;
      const moved = Math.hypot(s.x - this.lx, s.z - this.lz); this.lx = s.x; this.lz = s.z;
      this.stuck = moved < 0.12 ? this.stuck + 1 : 0;
      if (this.stuck > 8) { this.path = null; this.stuck = 0; }
    }
    if (!this.path?.length && s.ground) {
      const g = navGraph(this.m.map), foes = [...this.m.players.values()].filter(o => o.team !== this.p.team && o.s.alive);
      const foe = Math.random() < 0.65 && foes[Math.floor(Math.random() * foes.length)];
      const goal = foe ? g.near(foe.s.x, foe.s.y, foe.s.z) : g.nodes[Math.floor(Math.random() * g.nodes.length)];
      this.path = findPath(g.near(s.x, s.y, s.z), goal)?.slice(1) ?? null;
    }
    let mx = 0, mz = 0;
    while (this.path?.length && Math.hypot(this.path[0].x - s.x, this.path[0].z - s.z) < 0.55 && Math.abs(this.path[0].y - s.y) < 1) this.path.shift();
    if (this.path?.length) {
      const n = this.path[0]; mx = n.x - s.x; mz = n.z - s.z;
      if (Math.hypot(mx, mz) > 3.5) this.path = null;
      if (n.y - s.y > 0.55 || this.stuck > 3) btn |= B.JUMP;
    }
    const t = this.target?.s.alive ? this.target : null;
    let wantYaw = mx || mz ? Math.atan2(-mx, -mz) : this.yaw, wantPitch = 0;
    if (t) {
      this.seen += dt;
      const dx = t.s.x - s.x, dz = t.s.z - s.z, d = Math.hypot(dx, dz), dy = t.s.y + t.s.h * (this.aimHead ? 0.9 : 0.62) - eyeY(s);
      wantYaw = Math.atan2(-dx, -dz) + this.ex; wantPitch = Math.atan2(dy, d) + this.ey;
      if (d > 9) btn |= B.ADS;
      let off = wantYaw - this.yaw; off -= Math.PI * 2 * Math.round(off / (Math.PI * 2));
      this.trig -= dt;
      if (this.seen > k.react && Math.abs(off) < 0.12) {
        if (this.trig <= -0.25) this.trig = k.burst * (0.6 + Math.random());
        if (this.trig > 0 && (w.auto || Math.floor(now / 90) % 2)) btn |= B.FIRE;
      }
      this.strafeT -= dt;
      if (this.strafeT <= 0) { this.strafeT = 0.3 + Math.random() * 0.6; this.strafe = Math.random() < 0.5 ? -1 : 1; const r = Math.random(); this.trick = r < 0.16 ? B.JUMP : r < 0.3 ? B.CROUCH : 0; }
      btn |= this.trick;
      if (d < 14) { mx = -dz / d * this.strafe + (d > 5 ? dx / d * 0.6 : 0); mz = dx / d * this.strafe + (d > 5 ? dz / d * 0.6 : 0); }
    } else if (s[s.slot ? 'a1' : 'a0'] < w.mag * 0.5 && !s.reload) btn |= Math.floor(now / 200) % 2 ? B.RELOAD : 0;
    this.yaw = turnTo(this.yaw, wantYaw, k.turn * dt); this.pitch += Math.max(-4 * dt, Math.min(4 * dt, wantPitch - this.pitch));
    if (mx || mz) {                                           // turn a world direction into keys
      const l = Math.hypot(mx, mz), sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
      const f = (-sin * mx - cos * mz) / l, r = (cos * mx - sin * mz) / l;
      if (f > 0.38) btn |= B.FWD; if (f < -0.38) btn |= B.BACK; if (r > 0.38) btn |= B.RIGHT; if (r < -0.38) btn |= B.LEFT;
      if (!t) btn |= B.SPRINT;
    }
    if (s.ground && s.prev & B.JUMP) btn &= ~B.JUMP;          // each jump needs a new press
    return { seq: ++this.seq, btn, yaw: Math.fround(this.yaw), pitch: Math.fround(Math.max(-1.5, Math.min(1.5, this.pitch))), viewTime: now };
  }
}
