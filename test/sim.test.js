import test from 'node:test';
import assert from 'node:assert/strict';
import { MAPS } from '../shared/maps.js';
import { B, DT, FIELDS, newState, spawnState, step, shotDirs, lookDir, MOVE } from '../shared/sim.js';
import { blocked, raycast, rayPlayer, topAt } from '../shared/physics.js';
import { WEAPONS } from '../shared/weapons.js';
import { decodeInput, decodeSnap, encodeBody, encodeInput, encodeSnap } from '../shared/protocol.js';
import { navGraph, findPath } from '../server/bots.js';
import { Match } from '../server/match.js';
import { defaultRules, cleanRule } from '../shared/rules.js';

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
test('mantles a ledge too tall to jump, not a full wall', () => {
  const wall = h => [...flat, { x0: -5, x1: 5, y0: 0, y1: h, z0: -10, z1: -2 }];
  const a = make(0, 0, 1); run(a, B.FWD, 0.3, ctx(wall(2.4))); run(a, B.FWD | B.JUMP, 1.5, ctx(wall(2.4))); assert.ok(a.y > 2.3 , `y ${a.y}`);
  const b = make(); run(b, B.FWD | B.JUMP, 3, ctx(wall(4))); assert.ok(b.y < 2 && b.z > -2);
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
  const cmds = [{ seq: 7, btn: 0x7fff, yaw: 1.5, pitch: -0.5 }];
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
      assert.ok(s.y > -3 && s.y < 12 && Math.abs(s.x) < m.bounds[0] + 1 && Math.abs(s.z) < m.bounds[1] + 1, `escaped to ${s.x},${s.y},${s.z}`);
    }
  }
});
test('bots can play matches in both modes to a finish', () => {
  for (const mode of ['tdm', 'rounds']) for (const map of Object.keys(MAPS)) {
    let over = false; const sent = {};
    const m = new Match({ ...defaultRules(), mode, map, killGoal: 10, roundGoal: 2, botSkill: 2 }, { send() {}, snap() {}, end() { over = true; } });
    for (let i = 1; i <= 4; i++) m.add({ id: i, name: 'b' + i, team: i % 2, bot: true, loadout: [i % 5, 5] });
    let t = 1000, i = 0;
    for (; !over && i < 60 * 60 * 11; i++) m.tick(t += 1000 / 60);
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
test('duels heal on kill, team games regenerate after five seconds', () => {
  const one = duel({ size: 1 }); one.a.hp = 50; one.wait(8); assert.equal(one.a.hp, 50);
  one.m.damage(one.b, one.a, 999, 'x'); assert.equal(one.a.hp, 150);
  const two = duel({ size: 2 }); two.m.damage(two.a, two.b, 200, 'x'); two.wait(4.8); assert.equal(two.a.hp, 50);
  two.wait(4); assert.equal(two.a.hp, 250);
  two.a.hp = 50; two.a.hurtAt = two.m.now; two.m.damage(two.b, two.a, 999, 'x'); assert.equal(two.a.hp, 50);
});
test('being hit changes health and nothing else', () => {
  const { m, a, b } = duel(), before = { ...a.s };
  m.damage(a, b, 20, 'x'); m.explode({ id: 1, owner: b.id, x: a.s.x + 2.5, y: a.s.y + 0.5, z: a.s.z });
  assert.ok(a.hp < 230 && a.s.alive, `hp ${a.hp}`); assert.deepEqual(a.s, before);
});
test('automatic primaries take about a second to kill', () => {
  for (const w of WEAPONS.filter(w => w.auto)) { const t = (Math.ceil(250 / w.dmg) - 1) * 60 / w.rpm; assert.ok(t > 0.9 && t < 1.2, `${w.name} ${t}`); }
});
test('hip fire is accurate while sprinting, jumping and spraying, except the sniper', () => {
  for (const w of WEAPONS.filter(w => w.pellets === 1 && !w.scope)) {
    const s = make(); s.w0 = s.w1 = w.id; s.a0 = s.a1 = 99; let worst = 0;
    run(s, B.FWD | B.SPRINT | B.JUMP | B.FIRE, 1, ctx(), { fire: f => { worst = Math.max(worst, f.spread); } });
    assert.ok(worst > 0 && worst <= 0.006, `${w.name} ${worst}`);
  }
});
