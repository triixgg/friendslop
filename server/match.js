// One running match: the authoritative world for a lobby.
import { MAPS } from '../shared/maps.js';
import { MELEE, blast, falloff } from '../shared/weapons.js';
import { B, DT, newState, spawnState, step, weaponOf, eyeY, lookDir, shotDirs, throwNade, stepNade } from '../shared/sim.js';
import { raycast, rayPlayer } from '../shared/physics.js';
import { encodeBody, encodeSnap, F } from '../shared/protocol.js';
import { Bot } from './bots.js';

export const PLANT_S = 3.5, DEFUSE_S = 5;                      // how long the use key is held
const SPOT_M = 10;                                             // how close a defender must be to notice the planted bomb
const REWIND_MS = 300;                                        // furthest back a shot may be judged
const r2 = n => Math.round(n * 100) / 100;

export class Match {
  /** io: { send(id, obj), snap(id, bytes), end() } */
  constructor(rules, io) {
    this.rules = { ...rules };
    this.map = MAPS[rules.map];
    this.io = io;
    this.ctx = { solids: this.map.solids, speed: rules.speed / 100 };
    this.players = new Map();
    this.events = [];
    this.nades = [];
    this.nadeId = 0;
    this.score = [0, 0];
    this.round = 1;
    this.phase = 'countdown';
    this.now = 0;
    this.phaseEnd = null;
    this.dirty = true;
    this.lastState = 0;
    this.bomb = null;                                         // search and destroy: { st: 'carried'|'dropped'|'planted'|'defused'|'blown', by, p, site, act, spotted: ids of defenders who have seen it planted }
  }

  add(info) {
    const p = { id: info.id, name: info.name, team: info.team, bot: null, loadout: info.loadout, s: newState(), hp: 0, yaw: 0, pitch: 0, ack: 0, viewTime: 0,
      queue: [], credit: 0, hist: [], respawnAt: 0, hurtAt: -1e9, shieldUntil: 0, kills: 0, deaths: 0, dmg: 0, ping: 0, by: new Map() };
    if (info.bot) p.bot = new Bot(p, this);
    this.players.set(p.id, p);
    if (this.phase !== 'ended' && (this.rules.mode === 'tdm' || this.phase === 'countdown')) this.spawn(p);
    this.dirty = true;
    return p;
  }
  remove(id) { const p = this.players.get(id); if (p && this.bomb?.by === id) this.dropBomb(p); this.players.delete(id); this.dirty = true; }

  input(id, cmds) {
    const p = this.players.get(id);
    if (!p) return;
    for (const c of cmds) if (c.seq > (p.queue.at(-1)?.seq ?? p.ack)) p.queue.push(c);
    if (p.queue.length > 90) p.queue.splice(0, p.queue.length - 90);
  }

  spawn(p) {
    const foes = [...this.players.values()].filter(o => o.team !== p.team && o.s.alive);
    const mates = [...this.players.values()].filter(o => o !== p && o.team === p.team && o.s.alive);
    // Rounds and match start use your own side. Mid-match respawns take whichever point is safest.
    const side = this.sideOf(p.team), sides = this.phase === 'live' && this.rules.mode === 'tdm' ? [0, 1] : [side];
    let best = null, bs = -Infinity;
    for (const s of sides) for (const pt of this.map.spawns[s]) {
      let v = Math.random() * 4 + (s === side ? 10 : 0);
      for (const o of foes) {
        const dx = o.s.x - pt[0], dy = eyeY(o.s) - pt[1] - 1.5, dz = o.s.z - pt[2], d = Math.hypot(dx, dy, dz) || 1;
        if (d < 18) v -= (18 - d) * 2;
        if (!raycast(this.map.solids, pt[0], pt[1] + 1.5, pt[2], dx / d, dy / d, dz / d, d)) v -= 25;
      }
      for (const o of mates) if (Math.hypot(o.s.x - pt[0], o.s.z - pt[2]) < 1.5) v -= 100;
      if (v > bs) { bs = v; best = pt; }
    }
    const locked = this.rules.weapons;
    p.s.frozen = this.phase === 'countdown' ? 1 : 0;
    spawnState(p.s, best, locked === 'all' ? p.loadout[0] : locked, p.loadout[1]);
    p.hp = this.rules.health; p.yaw = best[3]; p.pitch = 0;
    p.hist.length = 0; p.by.clear();
    p.shieldUntil = this.phase === 'live' ? this.now + 1200 : 0;
    this.io.send(p.id, { t: 'spawn', yaw: p.yaw });
  }

  startPhase(phase, ms) {
    this.phase = phase; this.phaseEnd = ms == null ? null : this.now + ms; this.dirty = true;
    for (const p of this.players.values()) p.s.frozen = phase === 'countdown' ? 1 : 0;
  }

  tick(now) {
    if (!this.now) { this.now = now; this.startPhase('countdown', 4000); }
    this.now = now;
    this.phases();
    if (this.rules.mode === 'snd') this.objective();
    for (const p of this.players.values()) {
      if (p.bot) for (let i = 0; i < 2; i++) this.run(p, p.bot.command(DT, now));
      else {
        // Everyone earns two commands a tick with some saved up, so lag bursts catch up but speed hacks don't.
        p.credit = Math.min(p.credit + 2.05, 30);
        while (p.queue.length && p.credit >= 1) { p.credit--; this.run(p, p.queue.shift()); }
      }
    }
    for (const p of this.players.values()) {
      const s = p.s;
      if (s.alive) {
        if (s.y < -9) this.damage(p, null, 9999, 'fell');
      } else if (this.phase === 'live' && this.rules.mode === 'tdm' && now >= p.respawnAt) this.spawn(p);
      p.hist.push({ t: now, x: s.x, y: s.y, z: s.z, h: s.h, alive: s.alive, life: s.life });
      while (p.hist.length > 2 && p.hist[1].t < now - REWIND_MS - 50) p.hist.shift();
    }
    for (const g of this.nades) for (let i = 0; i < 2; i++) stepNade(g, this.map.solids);
    for (const g of this.nades.filter(g => g.t <= 0)) this.explode(g);
    this.nades = this.nades.filter(g => g.t > 0);
    this.broadcast();
  }

  phases() {
    const left = this.phaseEnd == null ? Infinity : this.phaseEnd - this.now, R = this.rules;
    if (this.phase === 'countdown' && left <= 0) this.startPhase('live', R.mode === 'tdm' ? R.minutes * 60000 : (R.mode === 'snd' ? R.plantTime : R.roundTime) * 1000);
    else if (this.phase === 'live') {
      if (R.mode === 'tdm') {
        if (left <= 0 || Math.max(...this.score) >= R.killGoal) this.finish();
      } else if (R.mode === 'snd') this.siege(left);
      else {
        const alive = [0, 1].map(t => [...this.players.values()].filter(p => p.team === t && p.s.alive));
        const present = [0, 1].map(t => [...this.players.values()].some(p => p.team === t));
        let win = null;
        if (!alive[0].length || !alive[1].length) { if (present[0] && present[1] || !alive[0].length && !alive[1].length) win = alive[0].length ? 0 : alive[1].length ? 1 : -1; }
        else if (left <= 0) {                                 // time up: more bodies, then more health
          const v = alive.map(a => a.length * 1e4 + a.reduce((n, p) => n + p.hp, 0));
          win = v[0] === v[1] ? -1 : v[0] > v[1] ? 0 : 1;
        }
        if (win !== null) this.endRound(win);
      }
    } else if (this.phase === 'roundEnd' && left <= 0) {
      this.round++;
      this.nades = []; this.bomb = null;
      this.startPhase('countdown', this.rules.mode === 'snd' ? 4000 : 3000);
      for (const p of this.players.values()) this.spawn(p);
    } else if (this.phase === 'ended' && left <= 0) this.io.end();
  }
  endRound(win, why = '') {
    if (win >= 0) this.score[win]++;
    this.roundWinner = win; this.why = why;
    if (Math.max(...this.score) >= this.rules.roundGoal) this.finish(); else this.startPhase('roundEnd', why ? 4500 : 3000);
  }

  // ---- Search and destroy
  /** Which team attacks. Sides swap halfway, and again for a deciding round. */
  attackers() { return Math.floor((this.round - 1) / Math.max(1, this.rules.roundGoal - 1)) % 2; }
  /** Attackers use the map's first set of spawns. */
  sideOf(team) { return this.rules.mode === 'snd' ? (team === this.attackers() ? 0 : 1) : team; }
  siteAt(s) { return this.map.sites.find(q => s.x > q.x0 && s.x < q.x1 && s.z > q.z0 && s.z < q.z1 && s.y > q.y0 - .3 && s.y < q.y1); }
  /** What the use key would do for this player right now. */
  canUse(p) {
    const b = this.bomb, s = p.s; if (!b || this.phase !== 'live' || !s.alive || !s.ground) return null;
    if (b.st === 'carried' && b.by === p.id) return this.siteAt(s) ? 'plant' : null;
    if (b.st === 'planted' && p.team !== this.attackers()) return Math.hypot(s.x - b.p[0], s.z - b.p[2]) < 2 && Math.abs(s.y - b.p[1]) < 1.4 ? 'defuse' : null;
    return null;
  }
  /** Where the bomb goes when this player plants it: at arm's length in front of them if that is clear, level ground on the site, else at their feet. */
  plantSpot(p) {
    const s = p.s, solids = this.map.solids, dx = -Math.sin(p.yaw), dz = -Math.cos(p.yaw);
    for (const d of [.75, .5]) {
      const x = s.x + dx * d, z = s.z + dz * d, y = s.y;
      if (!this.siteAt({ x, y, z }) || raycast(solids, s.x, y + .3, s.z, dx, 0, dz, d + .25)) continue;
      const down = raycast(solids, x, y + .4, z, 0, -1, 0, 1); if (down && Math.abs(down.t - .4) < .2) return [r2(x), r2(y + .4 - down.t), r2(z)];
    }
    return [r2(s.x), r2(s.y), r2(s.z)];
  }
  /** Defenders only learn where the bomb is by seeing it from close by. */
  spot() {
    const b = this.bomb, att = this.attackers();
    for (const p of this.players.values()) {
      const s = p.s; if (p.team === att || !s.alive || b.spotted.has(p.id)) continue;
      const ex = s.x, ey = eyeY(s), ez = s.z, dx = b.p[0] - ex, dy = b.p[1] + .16 - ey, dz = b.p[2] - ez, d = Math.hypot(dx, dy, dz) || .01;
      if (d > SPOT_M) continue; const [fx, fy, fz] = lookDir(p.yaw, p.pitch); if ((dx * fx + dy * fy + dz * fz) / d < .5) continue;
      if (raycast(this.map.solids, ex, ey, ez, dx / d, dy / d, dz / d, d - .1)) continue;
      b.spotted.add(p.id); this.dirty = true;
    }
  }
  dropBomb(p) {
    const b = this.bomb, s = p.s; if (b?.st !== 'carried') return;
    const y = s.y + .4 - (raycast(this.map.solids, s.x, s.y + .4, s.z, 0, -1, 0, 30)?.t ?? .4);
    Object.assign(b, { st: 'dropped', by: null, act: null, p: [r2(s.x), r2(y), r2(s.z)] }); this.bombEvent('drop'); 
  }
  bombEvent(k, by = null) { this.dirty = true; this.events.push({ e: 'bomb', k, by, p: this.bomb.p, site: this.bomb.site }); }
  objective() {
    const list = [...this.players.values()], att = this.attackers();
    if (this.phase === 'countdown') {                         // one attacker, picked at random, starts with it
      if (this.players.has(this.bomb?.by)) return; const able = list.filter(p => p.team === att && p.s.alive), p = able[Math.floor(Math.random() * able.length)];
      this.bomb = p ? { st: 'carried', by: p.id, p: [0, 0, 0], site: null, act: null } : null; this.dirty = true; return;
    }
    const b = this.bomb; if (this.phase !== 'live') return;
    if (b?.st === 'planted') this.spot();
    if (!b) { const p = list.find(p => p.team === att && p.s.alive); if (p) { this.bomb = { st: 'carried', by: p.id, p: [0, 0, 0], site: null, act: null }; this.dirty = true; } return; }
    if (b.st === 'carried' && !this.players.get(b.by)?.s.alive) return;
    if (b.st === 'dropped') {
      const p = list.find(p => p.team === att && p.s.alive && Math.hypot(p.s.x - b.p[0], p.s.z - b.p[2]) < 1.3 && Math.abs(p.s.y - b.p[1]) < 1.6);
      if (p) { b.st = 'carried'; b.by = p.id; this.bombEvent('pick', p.id); } return;
    }
    // Hold the key and stay put. Letting go, walking off or shooting starts it over.
    let act = b.act; const p = act && this.players.get(act.by), ok = q => q.btn & B.USE && !(q.btn & B.FIRE) && this.canUse(q);
    if (act && (!p || ok(p) !== act.kind || Math.hypot(p.s.x - act.x, p.s.z - act.z) > .7)) { act = b.act = null; this.dirty = true; }
    if (!act) { const q = list.find(ok); if (!q) return; const kind = this.canUse(q); b.act = { by: q.id, kind, x: q.s.x, z: q.s.z, from: this.now, need: (kind === 'plant' ? PLANT_S : DEFUSE_S) * 1000, p: kind === 'plant' ? this.plantSpot(q) : b.p, yaw: kind === 'plant' ? r2(q.yaw) : b.yaw }; this.bombEvent(kind + 'ing', q.id); return; }
    if (this.now - act.from < act.need) return;
    b.act = null;
    if (act.kind === 'plant') { b.st = 'planted'; b.by = null; b.site = this.siteAt(p.s).id; b.p = act.p; b.yaw = act.yaw; b.spotted = new Set(); this.phaseEnd = this.now + this.rules.fuse * 1000; this.bombEvent('planted', p.id); }
    else { b.st = 'defused'; this.bombEvent('defused', p.id); this.endRound(1 - att, 'defused'); }
  }
  /** Who has won the round, if anyone. */
  siege(left) {
    const att = this.attackers(), b = this.bomb, team = t => [...this.players.values()].filter(p => p.team === t), out = t => team(t).length > 0 && !team(t).some(p => p.s.alive);
    if (b?.st === 'planted') {
      if (left <= 0) {
        b.st = 'blown'; this.bombEvent('blast');
        for (const o of this.players.values()) { const d = Math.hypot(o.s.x - b.p[0], o.s.y - b.p[1], o.s.z - b.p[2]); if (d < 16) this.damage(o, null, Math.round(900 * (1 - d / 16)), 'Bomb'); }
        this.endRound(att, 'blast');
      } else if (out(1 - att)) this.endRound(att, 'wiped');
    } else if (out(att)) this.endRound(1 - att, 'wiped');      // nobody left to plant it
    else if (out(1 - att)) this.endRound(att, 'wiped');
    else if (left <= 0) this.endRound(1 - att, 'time');
  }
  finish() {
    this.winner = this.score[0] === this.score[1] ? -1 : this.score[0] > this.score[1] ? 0 : 1;
    this.startPhase('ended', 9000);
  }

  run(p, cmd) {
    p.ack = cmd.seq; p.btn = cmd.btn;
    p.yaw = cmd.yaw; p.pitch = cmd.pitch; p.viewTime = cmd.viewTime;
    step(p.s, cmd, this.ctx, {
      fire: shot => this.fire(p, shot),
      melee: c => this.melee(p, c),
      nade: (c, left) => {
        const g = throwNade(p.s, c.yaw, c.pitch, left); g.id = ++this.nadeId; g.owner = p.id;
        this.nades.push(g);
        this.events.push({ e: 'nade', by: p.id, id: g.id, g: [g.x, g.y, g.z, g.vx, g.vy, g.vz, g.t] });
      },
      reload: (w, quick) => this.events.push({ e: 'reload', by: p.id, q: quick ? 1 : 0 }),
    });
  }

  /** Where `o` was on the shooter's screen when they fired. */
  rewind(o, viewTime) {
    const t = Math.max(this.now - REWIND_MS, Math.min(this.now, viewTime)), h = o.hist;
    for (let i = h.length - 1; i > 0; i--) if (h[i - 1].t <= t) {
      const a = h[i - 1], b = h[i];
      if (a.life !== b.life || b.t <= a.t) return b;
      const k = Math.min(1, (t - a.t) / (b.t - a.t));
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, h: a.h + (b.h - a.h) * k };
    }
    return h[0] ?? o.s;
  }
  targets(p) { return [...this.players.values()].filter(o => o !== p && o.s.alive && (this.rules.friendlyFire || o.team !== p.team)); }

  fire(p, shot) {
    if (this.phase !== 'live') return;
    p.shieldUntil = 0;
    const { w } = shot, s = p.s, ox = s.x, oy = eyeY(s), oz = s.z, ends = [], tally = new Map();
    const targets = this.targets(p).map(o => [o, this.rewind(o, p.viewTime)]);
    for (const [dx, dy, dz] of shotDirs(w, shot.spread, shot.yaw, shot.pitch, shot.seq)) {
      let t = raycast(this.map.solids, ox, oy, oz, dx, dy, dz, 150)?.t ?? 150, hit = null;
      for (const [o, q] of targets) {
        const h = rayPlayer(ox, oy, oz, dx, dy, dz, q.x, q.y, q.z, q.h, t);
        if (h) { t = h.t; hit = { o, head: h.head }; }
      }
      ends.push(r2(ox + dx * t), r2(oy + dy * t), r2(oz + dz * t));
      if (hit && (hit.head || !this.rules.headOnly)) {
        const e = tally.get(hit.o) ?? { dmg: 0, head: false };
        e.dmg += w.dmg * falloff(w, t) * (hit.head ? w.head : 1); e.head ||= hit.head;
        tally.set(hit.o, e);
      }
    }
    this.events.push({ e: 'shot', by: p.id, w: w.id, o: [r2(ox), r2(oy), r2(oz)], p: ends });
    for (const [o, e] of tally) this.damage(o, p, Math.round(e.dmg), w.name, e.head);
  }

  melee(p, c) {
    this.events.push({ e: 'melee', by: p.id });
    if (this.phase !== 'live') return;
    p.shieldUntil = 0;
    const [dx, dy, dz] = lookDir(c.yaw, c.pitch), s = p.s, oy = eyeY(s);
    const wall = raycast(this.map.solids, s.x, oy, s.z, dx, dy, dz, MELEE.range)?.t ?? MELEE.range;
    let best = null, bd = wall + 0.4;
    for (const o of this.targets(p)) {
      const q = this.rewind(o, p.viewTime), x = q.x - s.x, y = q.y + q.h * 0.6 - oy, z = q.z - s.z, d = Math.hypot(x, y, z);
      if (d < bd && (x * dx + y * dy + z * dz) / (d || 1) > 0.72) { bd = d; best = o; }
    }
    if (best) this.damage(best, p, MELEE.dmg, 'Melee');
  }

  explode(g) {
    this.events.push({ e: 'boom', id: g.id, p: [r2(g.x), r2(g.y), r2(g.z)] });
    if (this.phase !== 'live') return;
    const owner = this.players.get(g.owner);
    for (const o of this.players.values()) {
      if (!o.s.alive || (owner && o !== owner && o.team === owner.team && !this.rules.friendlyFire)) continue;
      const dx = o.s.x - g.x, dy = o.s.y + o.s.h / 2 - g.y, dz = o.s.z - g.z, d = Math.hypot(dx, dy, dz) || 0.01;
      const near = Math.hypot(dx, Math.max(0, o.s.y - g.y, g.y - o.s.y - o.s.h), dz), dmg = blast(near); // measured to the closest part of the body
      if (!dmg || raycast(this.map.solids, g.x, g.y + 0.05, g.z, dx / d, dy / d, dz / d, d)) continue;
      if (!this.rules.headOnly) this.damage(o, owner, Math.round(dmg * (o === owner ? 0.4 : 1)), 'Frag');
    }
  }

  /** Being hit only ever changes health. Never touch the victim's movement, aim or weapon here. */
  damage(o, by, dmg, how, head = false) {
    if (!o.s.alive || dmg <= 0 || this.phase !== 'live' || this.now < o.shieldUntil) return;
    dmg = Math.min(dmg, Math.ceil(o.hp));
    o.hp -= dmg; o.hurtAt = this.now;
    const foe = by && by !== o;
    if (foe) { by.dmg += dmg; o.by.set(by.id, this.now); }
    const dead = o.hp <= 0;
    if (foe) this.io.send(by.id, { t: 'hit', id: o.id, dmg, head, dead, p: [r2(o.s.x), r2(o.s.y + o.s.h), r2(o.s.z)] });
    this.io.send(o.id, { t: 'hurt', dmg, from: foe ? [r2(by.s.x), r2(by.s.z)] : null });
    if (!dead) return;
    o.hp = 0; o.s.alive = 0; o.deaths++; o.respawnAt = this.now + this.rules.respawn * 1000;
    if (foe && by.team !== o.team) {
      by.kills++;
      if (by.s.alive) by.hp = this.rules.health;                // siphon: every kill fills your health
      if (this.rules.mode === 'tdm') this.score[by.team]++; }
    if (this.bomb?.by === o.id) this.dropBomb(o);
    this.events.push({ e: 'kill', id: o.id, by: foe ? by.id : null, how, head, hp: foe ? Math.ceil(by.hp) : 0 });
    this.dirty = true;
  }

  /** Defenders are not told who carries the bomb. */
  bombFor(team, id) { const b = this.bomb; if (!b) return null; const a = b.act; return { spot: team === this.attackers() || !!b.spotted?.has(id), st: b.st, site: b.site, p: b.p, yaw: b.yaw, by: team === this.attackers() ? b.by : null, act: a && { by: a.by, kind: a.kind, t: this.now - a.from, need: a.need, p: a.p, yaw: a.yaw } }; }
  state(team = 0) {
    return { ...(this.rules.mode === 'snd' ? { att: this.attackers(), why: this.why, bomb: this.bombFor(team) } : {}), t: 'state', phase: this.phase, left: this.phaseEnd == null ? null : Math.max(0, this.phaseEnd - this.now), score: this.score, round: this.round,
      winner: this.winner, roundWinner: this.roundWinner,
      players: [...this.players.values()].map(p => ({ id: p.id, name: p.name, team: p.team, bot: !!p.bot, skin: p.loadout[2] ?? 0, k: p.kills, d: p.deaths, dmg: p.dmg, ping: p.ping, alive: !!p.s.alive })) };
  }
  startInfo() { return { t: 'start', rules: this.rules }; }

  broadcast() {
    const people = [...this.players.values()].filter(p => !p.bot);
    if (this.dirty || this.now - this.lastState > 1000) { const m = [this.state(0), this.state(1)]; for (const p of people) this.io.send(p.id, m[p.team].bomb ? { ...m[p.team], bomb: this.bombFor(p.team, p.id) } : m[p.team]); this.dirty = false; this.lastState = this.now; }
    if (this.events.length) { const m = { t: 'ev', l: this.events }; for (const p of people) this.io.send(p.id, m); this.events = []; }
    const body = encodeBody(this.now, [...this.players.values()].map(p => ({
      id: p.id, x: p.s.x, y: p.s.y, z: p.s.z, yaw: p.yaw, pitch: p.pitch, h: p.s.h, hp: p.hp, weapon: weaponOf(p.s).id,
      flags: (p.s.alive ? F.ALIVE : 0) | (p.s.ground ? F.GROUND : 0) | (p.s.slide ? F.SLIDE : 0) | (p.s.ads > 0.5 ? F.ADS : 0) | (p.s.reload ? F.RELOAD : 0) | (this.now < p.shieldUntil ? F.SHIELD : 0) | (p.s.hold ? F.FRAG : 0) | (p.s.mantle ? F.CLIMB : 0) | (p.btn & B.QUIET ? F.QUIET : 0),
    })));
    for (const p of people) this.io.snap(p.id, encodeSnap(body, p.ack, p.s));
  }
}
