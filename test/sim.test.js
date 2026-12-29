import test from 'node:test';
import assert from 'node:assert/strict';
import { MAPS } from '../shared/maps.js';
import { B, DT, FIELDS, newState, spawnState, step, shotDirs, lookDir, MOVE, spreadOf } from '../shared/sim.js';
import { blocked, raycast, rayPlayer, topAt } from '../shared/physics.js';
import { NADE, WEAPONS, blast, falloff } from '../shared/weapons.js';
import { decodeInput, decodeSnap, encodeBody, encodeInput, encodeSnap, F } from '../shared/protocol.js';
import { navGraph, findPath } from '../server/bots.js';
import { Match } from '../server/match.js';
import { defaultRules, cleanRule, pairMap } from '../shared/rules.js';

const flat = [{ x0: -500, x1: 500, y0: -1, y1: 0, z0: -500, z1: 500 }];
const ctx = (solids = flat) => ({ solids, speed: 1 });
function make(x = 0, y = 0, z = 0) { const s = newState(); spawnState(s, [x, y, z], 0, 5); return s; }
let seq = 1;
function run(s, btn, secs, c = ctx(), on = null, yaw = 0, pitch = 0) { for (let i = 0; i < secs / DT; i++) step(s, { seq: seq++, btn, yaw, pitch }, c, on); }
const speed = s => Math.hypot(s.vx, s.vz);

test('sprint, slide and slide-hop speeds', () => {
  const s = make(); run(s, B.FWD | B.SPRINT, 1);
  assert.ok(Math.abs(speed(s) - MOVE.sprint) < 0.2, `sprint ${speed(s)}`);
  run(s, B.FWD | B.CROUCH, 0.05);
  assert.ok(speed(s) > 9.3 && s.slide, `slide ${speed(s)}`);
  run(s, B.FWD | B.JUMP, 0.05);
  assert.ok(!s.ground && speed(s) > 9.2, 'jumping out of a slide keeps momentum');
  run(s, B.FWD | B.CROUCH, 4); assert.equal(s.slide, 0);
});
test('no bunny hopping: held jump hops once, landing sheds extra speed, turning in the air never adds any', () => {
  const s = make(); let jumps = 0; run(s, B.FWD | B.SPRINT, 1); run(s, B.FWD | B.SPRINT | B.JUMP, 3, ctx(), { jump: () => jumps++ }); assert.equal(jumps, 1);
  const a = make(); run(a, B.FWD | B.SPRINT, 1); run(a, B.FWD | B.CROUCH, 0.05); run(a, B.JUMP, DT); const v = speed(a);
  let yaw = 0; while (!a.ground) { yaw += 0.02; step(a, { seq: seq++, btn: B.LEFT | B.FWD, yaw, pitch: 0 }, ctx()); assert.ok(speed(a) <= v + 1e-6); }
  assert.ok(speed(a) < v - 0.5 && speed(a) > MOVE.sprint, `landed at ${speed(a)} from ${v}`);
  const b = make(); jumps = 0; run(b, B.JUMP, DT); while (b.vy > -6.05) run(b, 0, DT); run(b, B.JUMP, 0.3, ctx(), { jump: () => jumps++ }); assert.equal(jumps, 1, 'a press just before landing still jumps');
});
test('slides carry a long way on flat ground', () => {
  const s = make(); run(s, B.FWD | B.SPRINT, 1); const z = s.z; run(s, B.FWD | B.CROUCH, 0.05); let t = 0; while (s.slide && t < 5) { run(s, B.FWD | B.CROUCH, DT); t += DT; }
  assert.ok(t > 2 && t < 2.8, `time ${t}`); assert.ok(z - s.z > 15 && z - s.z < 21, `distance ${z - s.z}`);
});
test('the sniper is loose from the hip, exact when scoped, and never kills from full health', () => {
  const w = WEAPONS[2], s = make(); s.w0 = 2; s.a0 = 9; let hip = 0, ads = 1;
  run(s, B.FIRE, 0.1, ctx(), { fire: f => { hip = f.spread; } }); run(s, B.ADS, 2); run(s, B.ADS | B.FIRE, 0.1, ctx(), { fire: f => { ads = f.spread; } });
  assert.ok(hip > 0.05, `hip ${hip}`); assert.equal(ads, 0); assert.ok(w.dmg * w.head < 250);
});
test('grabs an edge just over head height, nothing taller', () => {
  const wall = h => [...flat, { x0: -5, x1: 5, y0: 0, y1: h, z0: -10, z1: -2 }];
  const up = h => { const a = make(0, 0, 1); run(a, B.FWD, 0.3, ctx(wall(h))); run(a, B.FWD | B.JUMP, 1.5, ctx(wall(h))); return a.y > h - .1; };
  assert.deepEqual([1.2, 1.8, 2.1, 2.3, 2.6, 4].map(up), [true, true, true, false, false, false]);
});
test('ramps work both ways', () => {
  const c = ctx([...flat, { x0: -2, x1: 2, y0: 0, y1: 2.4, z0: -10, z1: -4, dir: '-z' }, { x0: -2, x1: 2, y0: 0, y1: 2.4, z0: -20, z1: -10 }]);
  const s = make(); run(s, B.FWD, 2, c); assert.ok(Math.abs(s.y - 2.4) < 0.01 && s.ground);
  run(s, B.BACK, 2, c); assert.ok(Math.abs(s.y) < 0.01);
  const h = raycast(c.solids, 0, 5, -7, 0, -1, 0, 20); assert.ok(Math.abs(5 - h.t - topAt(c.solids[1], 0, -7)) < 1e-6);
});
test('fire rate and magazine', () => {
  const s = make(); let n = 0; run(s, B.FIRE, 1, ctx(), { fire: () => n++ });
  assert.ok(Math.abs(n - WEAPONS[0].rpm / 60) <= 1, `${n} shots`);
  run(s, B.FIRE, 2.2, ctx(), { fire: () => n++ }); assert.equal(n, 30); assert.ok(s.reload > 0);
});
test('shots go where the crosshair points, evenly around it', () => {
  for (const [yaw, pitch] of [[0, 0], [1.2, 0.7], [-2.5, -1.1]]) {
    const f = lookDir(yaw, pitch), w = { pellets: 400 }, mean = [0, 0, 0];
    for (const d of shotDirs(w, 0.05, yaw, pitch, 9)) { assert.ok(d[0] * f[0] + d[1] * f[1] + d[2] * f[2] > Math.cos(0.0505)); d.forEach((v, i) => { mean[i] += v / 400; }); }
    assert.ok(Math.hypot(mean[0] - f[0], mean[1] - f[1], mean[2] - f[2]) < 0.006);
  }
});
test('head and body hitboxes', () => {
  assert.equal(rayPlayer(0, 1.58, 5, 0, 0, -1, 0, 0, 0, 1.75, 50).head, true);
  assert.equal(rayPlayer(0, 0.9, 5, 0, 0, -1, 0, 0, 0, 1.75, 50).head, false);
  assert.equal(rayPlayer(0.6, 0.9, 5, 0, 0, -1, 0, 0, 0, 1.75, 50), null);
});
test('replaying the same commands gives the same state', () => {
  const m = MAPS.floodgate, c = ctx(m.solids), cmds = [];
  for (let i = 0; i < 4000; i++) cmds.push({ seq: i + 1, btn: (i * 7919 >> 5) & 0x7fff & ~B.BACK, yaw: Math.sin(i / 90) * 3, pitch: 0 });
  const go = () => { const s = make(...m.spawns[0][0]); for (const x of cmds) step(s, x, c); return s; };
  assert.deepEqual(go(), go());
});
test('protocol round trip', () => {
  const cmds = [{ seq: 7, btn: 0xffff, yaw: 1.5, pitch: -0.5 }];
  const back = decodeInput(new DataView(encodeInput(cmds, 1234.5)));
  assert.deepEqual(back, [{ ...cmds[0], viewTime: 1234.5 }]);
  const s = make(1, 2, 3), u = encodeSnap(encodeBody(99, [{ id: 3, flags: 1, x: -27.5, y: 1, z: 4, yaw: 3, pitch: 0.2, h: 1.75, weapon: 2, hp: 300 }]), 55, s);
  const d = decodeSnap(new DataView(u.buffer));
  assert.equal(d.ack, 55); assert.equal(d.ents[0].hp, 300); assert.equal(d.ents[0].x, -27.5);
  for (const f of FIELDS) assert.ok(Math.abs(d.self[f] - s[f]) < 1e-5, f);
});
test('rules are clamped and unknown ones refused', () => {
  assert.equal(cleanRule('health', 9999), 400); assert.equal(cleanRule('map', 'nope'), undefined); assert.equal(cleanRule('__proto__', 1), undefined); assert.equal(cleanRule('speed', NaN), undefined);
});
for (const m of Object.values(MAPS)) test(`${m.name}: spawns are clear, connected, and nobody escapes`, () => {
  const g = navGraph(m), all = m.spawns.flat();
  for (const [x, y, z] of all) {
    assert.ok(!blocked(m.solids, x, y + 0.02, z, 1.75), `spawn ${x},${y},${z} is inside something`);
    const s = make(x, y, z); run(s, 0, 0.5, ctx(m.solids)); assert.ok(Math.abs(s.y - y) < 0.1, `spawn ${x},${y},${z} settles at ${s.y}`);
    assert.ok(findPath(g.near(x, y, z), g.near(...all.at(-1).slice(0, 3))), `no way out of spawn ${x},${z}`);
  }
  let r = 12345; const rnd = () => (r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let n = 0; n < 24; n++) {
    const s = make(...all[n % all.length]); let yaw = rnd() * 6;
    for (let i = 0; i < 40; i++) {
      yaw += rnd() * 2 - 1; run(s, B.FWD | B.SPRINT | (rnd() < 0.6 ? B.JUMP : 0) | (rnd() < 0.3 ? B.CROUCH : 0), 0.4, ctx(m.solids), null, yaw);
      assert.ok(s.y > -3.01 && s.y < 12 && Math.abs(s.x) < m.bounds[0] + 1 && Math.abs(s.z) < m.bounds[1] + 1, `escaped to ${s.x},${s.y},${s.z}`);
    }
  }
});
test('bots can play matches in every mode to a finish', () => {
  for (const mode of ['tdm', 'rounds', 'snd']) for (const map of Object.keys(MAPS).filter(k => !!MAPS[k].sites === (mode === 'snd'))) {
    let over = false; const sent = {};
    const m = new Match({ ...defaultRules(), mode, map, killGoal: 10, roundGoal: 2, botSkill: 2 }, { send() {}, snap() {}, end() { over = true; } });
    for (let i = 1; i <= 4; i++) m.add({ id: i, name: 'b' + i, team: i % 2, bot: true, loadout: [i % 5, 5] });
    let t = 1000, i = 0;
    for (; !over && i < 60 * 60 * (mode === 'snd' ? 16 : 11); i++) m.tick(t += 1000 / 60);
    assert.ok(over, `${mode} on ${map} never ended`);
    console.log(mode, map, m.score, (i / 60).toFixed() + 's', 'deaths by falling:', [...m.players.values()].reduce((n, p) => n + p.deaths, 0) - [...m.players.values()].reduce((n, p) => n + p.kills, 0));
  }
});
test('lag compensation judges the shot against what the shooter saw', () => {
  const m = new Match({ ...defaultRules(), map: 'kiln' }, { send() {}, snap() {}, end() {} });
  const a = m.add({ id: 1, name: 'a', team: 0, loadout: [2, 5] }), b = m.add({ id: 2, name: 'b', team: 1, loadout: [0, 5] });
  let t = 1000; const tick = () => m.tick(t += 1000 / 60);
  while (m.phase !== 'live') tick();
  Object.assign(a.s, { x: -5, y: 0, z: -6.5, ads: 1, sw: 0 }); let seen;
  for (let i = 0; i < 12; i++) { Object.assign(b.s, { x: 5, y: 0, z: -6.5 + i * 0.12, ground: 1, vx: 0, vz: 0, h: 1.75 }); tick(); if (i === 5) seen = [t, b.s.z]; }
  b.shieldUntil = 0;
  const yaw = Math.atan2(-10, -(seen[1] + 6.5)), hp = b.hp;
  m.run(a, { seq: 1, btn: B.ADS | B.FIRE, yaw, pitch: -0.05, viewTime: seen[0] });
  assert.ok(b.hp < hp, 'aiming at the past position hits');
});

const duel = (rules = {}) => {
  const m = new Match({ ...defaultRules(), map: 'kiln', ...rules }, { send() {}, snap() {}, end() {} });
  const a = m.add({ id: 1, name: 'a', team: 0, loadout: [0, 5] }), b = m.add({ id: 2, name: 'b', team: 1, loadout: [0, 5] });
  let t = 1000; const wait = secs => { for (let i = 0; i < secs * 60; i++) m.tick(t += 1000 / 60); };
  wait(4.2); a.shieldUntil = b.shieldUntil = 0;
  return { m, a, b, wait };
};
test('a kill refills health in every mode, and nothing else heals', () => {
  for (const size of [1, 2, 3, 4]) for (const mode of ['tdm', 'rounds']) {
    const { m, a, b, wait } = duel({ size, mode }); a.hp = 50; wait(8); assert.equal(a.hp, 50);
    m.damage(b, a, 100, 'x'); assert.equal(a.hp, 50); m.damage(b, a, 999, 'x'); assert.equal(a.hp, 250);
  }
});
test('being hit changes health and nothing else', () => {
  const { m, a, b } = duel(), before = { ...a.s };
  m.damage(a, b, 20, 'x'); m.explode({ id: 1, owner: b.id, x: a.s.x + 2.5, y: a.s.y + 0.5, z: a.s.z });
  assert.ok(a.hp < 230 && a.s.alive, `hp ${a.hp}`); assert.deepEqual(a.s, before);
});
const siege = (rules = {}) => {
  const m = new Match({ ...defaultRules(), mode: 'snd', map: 'switchyard', ...rules }, { send() {}, snap() {}, end() {} }), p = [1, 2, 3, 4].map(id => m.add({ id, name: 'p' + id, team: (id - 1) % 2, loadout: [0, 5] }));
  let t = 1000; const wait = secs => { for (let i = 0; i < secs * 60; i++) { for (const q of p) if (q.keep) q.btn = B.USE; m.tick(t += 1000 / 60); } };
  wait(4.2); const c = m.players.get(m.bomb.by), foe = p.find(q => q.team !== c.team), put = (q, x, z, y = 0) => Object.assign(q.s, { x, y, z, vx: 0, vz: 0, ground: 1 });
  return { m, p, c, foe, put, wait, plant() { put(c, 37, -65.5, 5); c.keep = true; wait(3.7); c.keep = false; c.btn = 0; } };
};
test('search and destroy: one attacker starts with the bomb and has to stand in a site to plant it', () => {
  const { m, c, put, wait } = siege(); assert.equal(m.phase, 'live'); assert.equal(c.team, m.attackers()); assert.equal(Math.round(m.phaseEnd - m.now) > 118000, true);
  assert.equal(m.state(1 - c.team).bomb.by, null, 'defenders are not told who has it'); assert.equal(m.state(c.team).bomb.by, c.id);
  c.keep = true; wait(4); assert.equal(m.bomb.st, 'carried', 'not at spawn'); put(c, 37, -65.5, 5); wait(2); c.keep = false; c.btn = 0; wait(0.2); c.keep = true; wait(2.5); assert.equal(m.bomb.st, 'carried', 'letting go starts over'); wait(1.3);
  assert.equal(m.bomb.st, 'planted'); assert.equal(m.bomb.site, 'A'); const left = m.phaseEnd - m.now; assert.ok(left > 38000 && left <= 40000, `${left}`);
});
test('the search and destroy map: far apart sites, real height, and houses with upstairs views', () => {
  const m = MAPS.switchyard, g = navGraph(m), mid = s => [(s.x0 + s.x1) / 2, s.y0, (s.z0 + s.z1) / 2], [A, B] = m.sites.map(s => g.near(...mid(s))), walk = (p, q) => findPath(p, q).reduce((n, v, i, l) => i ? n + Math.hypot(v.x - l[i - 1].x, v.z - l[i - 1].z) : 0, 0);
  assert.ok(walk(A, B) > 130 && walk(B, A) > 130, 'changing sites takes a while'); assert.ok(m.sites[0].y0 - m.sites[1].y0 >= 8, 'one site is high up, the other low');
  const home = g.near(74, 0, 0); for (const [x, y, z, site] of [[28, 11.4, -52, 0], [45, 8.2, -52, 0], [62, 11.4, -60, 0], [28, 3.4, 52, 1], [45, .2, 52, 1], [62, 3.4, 60, 1]]) {
    const n = g.near(x, y, z); assert.ok(Math.abs(n.y - y) < .1, `a floor at ${x},${y},${z}`); assert.ok(findPath(home, n), 'stairs lead there'); const s = m.sites[site]; let seen = false;
    for (const p of g.nodes) if (!seen && Math.abs(p.y - y) < .1 && Math.hypot(p.x - x, p.z - z) < 8) for (let i = 1; i < 6 && !seen; i++) { const q = [s.x0 + (s.x1 - s.x0) * i / 6, s.y0 + 1, s.z0 + (s.z1 - s.z0) * i / 6], d = [q[0] - p.x, q[1] - p.y - 1.6, q[2] - p.z], l = Math.hypot(...d); seen = !raycast(m.solids, p.x, p.y + 1.6, p.z, d[0] / l, d[1] / l, d[2] / l, l); }
    assert.ok(seen, `the house at ${x},${z} looks over site ${s.id}`);
  }
});
test('time of day is day or night', () => { assert.equal(defaultRules().time, 'day'); assert.equal(cleanRule('time', 'night'), 'night'); assert.equal(cleanRule('time', 'noon'), undefined); });
test('team colors are plain hex values', () => { assert.equal(cleanRule('color0', '#FF00aa'), '#ff00aa'); for (const v of ['red', '#fff', 5, '#ff00aa;', null]) assert.equal(cleanRule('color1', v), undefined); });
test('search and destroy: every way a round can end', () => {
  { const { m, c, wait } = siege(); wait(120.1); assert.equal(m.roundWinner, 1 - c.team); assert.equal(m.why, 'time'); }
  { const { m, c, plant, wait } = siege(); plant(); wait(40.1); assert.equal(m.roundWinner, c.team); assert.equal(m.why, 'blast'); assert.ok(!c.s.alive, 'the blast is deadly up close'); }
  { const { m, c, foe, put, plant, wait } = siege(); plant(); put(foe, 37.6, -65, 5); foe.keep = true; wait(4.5); assert.equal(m.phase, 'live'); wait(0.7); assert.equal(m.roundWinner, foe.team); assert.equal(m.why, 'defused'); }
  { const { m, p, c, foe, plant, wait } = siege(); plant(); for (const q of p) if (q.team === c.team) { q.shieldUntil = 0; m.damage(q, foe, 999, 'x'); } wait(1); assert.equal(m.phase, 'live', 'a planted bomb still has to be defused'); wait(39); assert.equal(m.roundWinner, c.team); }
  { const { m, p, c, foe, wait } = siege(); for (const q of p) if (q.team === c.team) m.damage(q, foe, 999, 'x'); wait(0.1); assert.equal(m.roundWinner, foe.team); }
  { const { m, p, c, foe, wait } = siege(); for (const q of p) if (q.team === foe.team) m.damage(q, c, 999, 'x'); wait(0.1); assert.equal(m.roundWinner, c.team); }
});
test('search and destroy: a dead carrier drops the bomb, a teammate can take it, and sides swap', () => {
  const { m, p, c, foe, put, wait } = siege({ roundGoal: 2 }), mate = p.find(q => q.team === c.team && q !== c); put(c, 0, 0); m.damage(c, foe, 999, 'x'); assert.equal(m.bomb.st, 'dropped'); assert.ok(Math.abs(m.bomb.p[1]) < 0.01);
  put(foe, 0.5, 0); wait(0.1); assert.equal(m.bomb.st, 'dropped', 'defenders cannot take it'); put(mate, 0.5, 0); wait(0.1); assert.equal(m.bomb.by, mate.id);
  const first = m.attackers(); m.damage(mate, foe, 999, 'x'); wait(4.8); assert.equal(m.round, 2); assert.equal(m.attackers(), 1 - first); wait(0.1); assert.equal(m.players.get(m.bomb.by).team, 1 - first); assert.ok(m.players.get(m.bomb.by).s.x < -60, 'attackers start in the west');
});
test('search and destroy and its map only come together', () => {
  assert.deepEqual([pairMap({ mode: 'snd', map: 'kiln' }, 'mode').map, pairMap({ mode: 'tdm', map: 'switchyard' }, 'map').mode, pairMap({ mode: 'snd', map: 'kiln' }, 'map').mode, pairMap({ mode: 'rounds', map: 'switchyard' }, 'mode').map, pairMap({ mode: 'rounds', map: 'kiln' }, 'map').mode], ['switchyard', 'snd', 'tdm', 'floodgate', 'rounds']);
});
test('the shotgun and sniper stay in their lanes', () => {
  const g = WEAPONS[3], at = d => g.dmg * g.pellets * falloff(g, d); assert.equal(g.head, 1, 'no extra for the head'); assert.equal(Math.ceil(250 / at(3)), 5, 'five shots up close'); assert.ok(at(13) < 15, `${at(13)} at 13 m`);
});
test('automatic primaries take about a second to kill', () => {
  for (const w of WEAPONS.filter(w => w.auto)) { const t = (Math.ceil(250 / w.dmg) - 1) * 60 / w.rpm; assert.ok(t > 0.9 && t < 1.2, `${w.name} ${t}`); }
});
test('the sniper only shoots straight when scoped in and standing still', () => {
  const w = WEAPONS.find(w => w.scope), shot = (before, btn) => { const s = make(); s.w0 = s.w1 = w.id; s.a0 = s.a1 = 9; let f = null; run(s, before, 1); run(s, btn | B.FIRE, .1, ctx(), { fire: e => { f = e.spread; } }); return f; };
  assert.ok(shot(B.ADS, B.ADS) < .001, 'still and scoped'); assert.ok(shot(0, 0) > .03, 'from the hip'); assert.ok(shot(B.ADS | B.FWD, B.ADS | B.FWD) > .03, 'scoped but walking'); assert.ok(shot(B.ADS | B.RIGHT, B.ADS | B.RIGHT) > .03, 'scoped but strafing');
  { const s = make(); s.w0 = s.w1 = w.id; s.a0 = s.a1 = 9; run(s, B.ADS, 1); run(s, B.ADS | B.JUMP, .15); let f = 0; run(s, B.ADS | B.FIRE, .1, ctx(), { fire: e => { f = e.spread; } }); assert.ok(f > .03, 'scoped in mid air'); }
  { const s = make(); s.w0 = s.w1 = w.id; s.a0 = s.a1 = 9; run(s, B.ADS | B.FWD, 1); run(s, B.ADS, .35); let f = 1; run(s, B.ADS | B.FIRE, .1, ctx(), { fire: e => { f = e.spread; } }); assert.ok(f < .001, 'true again soon after stopping'); }
  for (const o of WEAPONS.filter(o => !o.scope)) { const s = make(); s.vx = 8; assert.equal(spreadOf(s, o), o.hip, `${o.name} does not care about moving`); }
});
test('hip fire is accurate while sprinting, jumping and spraying, except the sniper', () => {
  for (const w of WEAPONS.filter(w => w.pellets === 1 && !w.scope)) {
    const s = make(); s.w0 = s.w1 = w.id; s.a0 = s.a1 = 99; let worst = 0;
    run(s, B.FWD | B.SPRINT | B.JUMP | B.FIRE, 1, ctx(), { fire: f => { worst = Math.max(worst, f.spread); } });
    assert.ok(worst > 0 && worst <= 0.006, `${w.name} ${worst}`);
  }
});

test('defenders learn where the bomb is only by seeing it from within ten metres', () => {
  const { m, c, foe, put, wait, plant } = siege(); plant(); const at = m.bomb.p, info = () => m.bombFor(foe.team, foe.id), face = (x, z) => { put(foe, x, z, 5); foe.yaw = Math.atan2(-(at[0] - x), -(at[2] - z)); foe.pitch = -.15; wait(.1); };
  assert.equal(m.bomb.st, 'planted'); assert.equal(m.bombFor(c.team, c.id).spot, true, 'attackers always know'); assert.equal(info().spot, false);
  const clear = d => { for (let a = 0; a < 6.28; a += .1) { const x = at[0] + Math.cos(a) * d, z = at[2] + Math.sin(a) * d, dx = at[0] - x, dy = at[1] + .16 - 6.6, dz = at[2] - z, l = Math.hypot(dx, dy, dz); if (!blocked(m.map.solids, x, 5.01, z, 1.75) && !raycast(m.map.solids, x, 6.6, z, dx / l, dy / l, dz / l, l - .1)) return [x, z]; } };
  assert.ok(clear(13) && clear(7)); face(...clear(13)); assert.equal(info().spot, false, 'too far');
  put(foe, ...clear(7), 5); foe.yaw = Math.atan2(at[0] - foe.s.x, at[2] - foe.s.z); wait(.1); assert.equal(info().spot, false, 'looking away');
  face(...clear(7)); assert.equal(info().spot, true); face(...clear(13)); assert.equal(info().spot, true, 'and they remember');
});
test('running turns bend your path instead of stopping you, and landing into a slide keeps the pace', () => {
  const s = make(); run(s, B.FWD | B.SPRINT, 1); const v = speed(s); let low = 9; for (let i = 0; i < 60; i++) { step(s, { seq: seq++, btn: B.FWD | B.SPRINT, yaw: Math.PI / 2 * Math.min(1, i / 30), pitch: 0 }, ctx()); low = Math.min(low, speed(s)); } assert.ok(low > v * .85, `slowest ${low} of ${v}`); assert.ok(s.vx < -v * .9, 'and you end up going the new way');
  const land = btn => { const q = make(); run(q, B.FWD | B.SPRINT, 1); run(q, B.FWD | B.CROUCH, .05); run(q, B.JUMP, DT); while (!q.ground) step(q, { seq: seq++, btn, yaw: 0, pitch: 0 }, ctx()); return speed(q); }; assert.ok(land(B.FWD | B.CROUCH) > land(B.FWD | B.SPRINT) + .3);
});

test('the tracks on Switchyard: no view from one spawn to the other, and still a way through', () => {
  const m = MAPS.switchyard, g = navGraph(m), lane = g.nodes.filter(n => Math.abs(n.z) <= 12 && n.y < 4), west = lane.filter(n => n.x < -62), east = lane.filter(n => n.x > 54); let open = 0;
  for (const a of west) for (const b of east) { const d = [b.x - a.x, b.y - a.y, b.z - a.z], l = Math.hypot(...d); if (!raycast(m.solids, a.x, a.y + 1.6, a.z, d[0] / l, d[1] / l, d[2] / l, l)) open++; }
  assert.equal(open, 0); assert.ok(findPath(g.near(-74, 0, 0), g.near(74, 0, 0)).length);
});

test('others see a grenade in your hands, but not that you are cooking it', () => {
  const sent = [], m = new Match({ ...defaultRules(), map: 'kiln', size: 1 }, { send() {}, snap: (id, b) => { if (id === 2) sent.push(decodeSnap(new DataView(b.buffer, b.byteOffset, b.byteLength))); }, end() {} }); for (const id of [1, 2]) m.add({ id, name: 'p' + id, team: id - 1, loadout: [0, 5] });
  let t = 1000, seq = 0, cooked = false; const flags = new Set(); for (let i = 0; i < 60 * 8 && !cooked; i++) { const s = m.players.get(1).s, btn = m.phase !== 'live' ? 0 : s.hold ? B.FIRE : i % 2 ? B.NADE : 0; m.input(1, [0, 1].map(() => ({ seq: ++seq, btn, yaw: 0, pitch: 0, viewTime: t }))); m.tick(t += 1000 / 60); cooked = s.cook > 1; if (s.hold) { const e = sent.at(-1).ents.find(e => e.id === 1); flags.add(e.flags & ~32); } }
  assert.ok(cooked); assert.deepEqual([...flags], [3 | 64], 'alive, on the ground, grenade out: the same before and during the cooking');
});
test('grenades: take out, cook while fire is held, throw on release with the fuse that is left', () => {
  const ctx = { solids: MAPS.kiln.solids, speed: 1 }, fresh = () => { const s = newState(); spawnState(s, [...MAPS.kiln.spawns[0][0].slice(0, 3)], 0, 5); return s; };
  const run = (s, plan) => { const out = []; let seq = 0; for (const [btn, sec] of plan) for (let i = 0; i < Math.round(sec * 120); i++) step(s, { seq: ++seq, btn, yaw: 0, pitch: 0 }, ctx, { nade: (c, left) => out.push(left), fire: () => out.push('shot'), melee: () => out.push('melee') }); return out; };
  let s = fresh(); assert.deepEqual(run(s, [[B.NADE, .1], [0, .5]]), [], 'the key alone throws nothing'); assert.equal(s.hold, 1); assert.equal(s.nades, 1);
  let out = run(s, [[B.FIRE, 1], [0, .1]]); assert.equal(out.length, 1); assert.ok(Math.abs(out[0] - (NADE.fuse - 1)) < .03, 'one second cooked'); assert.deepEqual([s.hold, s.cook, s.nades], [0, 0, 0]);
  s = fresh(); out = run(s, [[B.NADE, .1], [0, .3], [B.FIRE, .02], [0, .1]]); assert.ok(out[0] > NADE.fuse - .05, 'a click throws it with nearly the whole fuse');
  s = fresh(); out = run(s, [[B.NADE, .1], [0, .3], [B.FIRE, NADE.fuse + .02]]); assert.equal(out[0], 0, 'held too long, it goes off in the hand');
  s = fresh(); assert.deepEqual(run(s, [[B.NADE, .1], [0, .3], [B.NADE, .1], [0, .5]]), []); assert.deepEqual([s.hold, s.nades, s.slot], [0, 1, 0], 'the same key puts it away');
  s = fresh(); run(s, [[B.NADE, .1], [0, .3], [B.SWAP, .1]]); assert.deepEqual([s.hold, s.slot], [0, 0]); s = fresh(); run(s, [[B.NADE, .1], [0, .3], [B.SLOT2, .1]]); assert.deepEqual([s.hold, s.slot], [0, 1]);
  s = fresh(); run(s, [[B.NADE, .1], [0, .3], [B.FIRE, .5], [B.FIRE | B.SLOT2, .1]]); assert.ok(s.cook > .5, 'no putting it back once the pin is out'); s.frozen = 1; assert.deepEqual(run(s, [[B.FIRE, .1], [0, .1]]), [], 'a new round takes it back');
});
test('the ARX-250 flips to its second magazine quickly, then has to replace both', () => {
  const w = WEAPONS.find(w => w.twin), s = make(); spawnState(s, [s.x, s.y, s.z], w.id, 5); let swaps = []; const on = { reload: (_, quick) => swaps.push(quick) };
  assert.deepEqual([s.a0, s.spare], [30, 30]); run(s, B.FIRE, 30 * 60 / w.rpm + .1, ctx(), on); assert.deepEqual([s.a0, swaps], [0, [true]]);
  run(s, 0, w.twin); assert.deepEqual([s.a0, s.spare], [30, 0]);
  run(s, B.FIRE, 30 * 60 / w.rpm + .1, ctx(), on); assert.deepEqual(swaps, [true, false]); run(s, 0, w.twin); assert.equal(s.a0, 0, 'the full reload takes longer'); run(s, 0, w.reload); assert.deepEqual([s.a0, s.spare], [30, 30]);
  s.a0 = 12; run(s, B.RELOAD, .1); run(s, 0, w.twin); assert.deepEqual([s.a0, s.spare], [30, 12], 'the rounds you left stay in the other magazine');
  s.slot = 1; s.a1 = 3; run(s, B.RELOAD, .1); run(s, 0, 2); assert.deepEqual([s.a1, s.spare], [WEAPONS[5].mag, 12], 'the pistol leaves them alone');
});
test('a grenade hits hard up close and stops at six metres', () => {
  assert.deepEqual([0, .5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 6.01].map(blast), [200, 200, 200, 175, 150, 150, 150, 113, 75, 75, 0]);
});
test('no staircase stands in front of a door or window', () => {
  for (const m of Object.values(MAPS)) for (const o of m.openings) for (const s of m.solids) if (s.dir) for (let a = o.a0 + .1; a < o.a1; a += .1) for (let d = -1.3; d <= 1.3; d += .1) {
    const x = o.axis === 'x' ? a : o.at + d, z = o.axis === 'x' ? o.at + d : a; if (x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 && s.y0 < o.lo + 1.8) assert.ok(topAt(s, x, z) <= o.lo + .45, `${m.id}: stairs at ${s.x0},${s.z0} block the ${o.door ? 'door' : 'window'} at ${o.axis} ${o.at}, ${o.a0}`); }
});
test('bots can walk up every staircase', () => {
  for (const m of Object.values(MAPS)) { const g = navGraph(m), [x, y, z] = m.spawns[0][0], home = g.near(x, y, z); for (const s of m.solids) if (s.dir) {
    const f = s.dir[0] === '+' ? 1 : 0, X = s.dir[1] === 'x', px = X ? s.x0 + (s.x1 - s.x0) * f : (s.x0 + s.x1) / 2, pz = X ? (s.z0 + s.z1) / 2 : s.z0 + (s.z1 - s.z0) * f, n = g.near(px, s.y1, pz); assert.ok(Math.abs(n.y - s.y1) < .9 && findPath(home, n), `${m.id}: the stairs at ${s.x0},${s.z0}`); } }
});
test('an exploding grenade hurts by how far it is from the body', () => {
  const m = new Match({ ...defaultRules(), map: 'switchyard', size: 1 }, { send() {}, snap() {}, end() {} }), [a, b] = [1, 2].map(id => m.add({ id, name: 'p' + id, team: id - 1, loadout: [0, 5] })); m.map = { ...m.map, solids: [] }; m.phase = 'live'; m.now = 1e6;
  const took = (who, d) => { for (const p of [a, b]) { p.hp = 250; p.shieldUntil = 0; Object.assign(p.s, { alive: 1, x: p === who ? d : 90, y: 0, z: 0, h: 1.75 }); } m.explode({ id: 1, owner: 1, x: 0, y: .1, z: 0 }); return 250 - who.hp; };
  assert.deepEqual([.5, 1, 2, 3, 5, 6, 6.2].map(d => took(b, d)), [200, 200, 150, 150, 75, 75, 0]); assert.equal(took(a, .5), 80, 'your own does less to you');
});
test('climbs in through ground floor windows, never up to the floor above', () => {
  const sill = (lo, hi) => ({ x0: -2, x1: 2, y0: lo, y1: hi, z0: -2.3, z1: -2 }), at = (pitch, solids, wait) => { const s = make(0, 0, 0); let top = 0, inside = false; for (let i = 0; i < 480; i++) { step(s, { seq: seq++, btn: B.FWD | (i > wait ? B.JUMP : 0), yaw: 0, pitch }, ctx(solids)); top = Math.max(top, s.y); inside ||= s.z < -2.7; } return [top < 2.2, inside]; };
  for (const wait of [0, 12, 40]) for (const pitch of [0, .9]) { assert.deepEqual(at(pitch, [...flat, sill(0, 1), sill(2.35, 4.15), sill(5.55, 8)], wait), [true, true]); assert.deepEqual(at(pitch, [...flat, sill(0, 4.15), sill(5.55, 8)], wait), [true, false]); }
});

test('silent walk is walking pace, and everyone is told', () => {
  const s = make(); run(s, B.FWD | B.SPRINT | B.QUIET, 1); assert.ok(Math.abs(speed(s) - MOVE.walk) < .05, `${speed(s)}`);
  assert.equal(decodeInput(new DataView(encodeInput([{ seq: 1, btn: B.QUIET | B.FWD, yaw: 0, pitch: 0 }], 5)))[0].btn, B.QUIET | B.FWD);
  const e = { id: 1, flags: F.QUIET | F.CLIMB | F.ALIVE, x: 1, y: 2, z: 3, yaw: 1, pitch: 0, h: 1.75, weapon: 7, hp: 250 }, snap = decodeSnap(new DataView(encodeSnap(encodeBody(9, [e, { ...e, id: 2, flags: 1 }]), 4, s).buffer));
  assert.deepEqual(snap.ents.map(q => [q.id, q.flags, q.hp, q.weapon]), [[1, e.flags, 250, 7], [2, 1, 250, 7]]);
});
