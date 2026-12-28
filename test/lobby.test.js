import test from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../server/session.js';
import { lobbies } from '../server/lobby.js';

const person = name => { const c = { lobby: null, member: null, got: [], send(m) { this.got.push(m); }, snap() {}, say(m) { this.got = []; handle(this, m); return this; }, last(t) { return this.got.filter(m => m.t === t).at(-1); } }; return c.say({ t: 'create', name }); };
const group = (...names) => { const all = names.map(person), code = all[0].lobby.code; for (const c of all.slice(1)) c.say({ t: 'join', code, name: c.member.name }); return all; };
const teams = c => [...c.lobby.members.values()].map(m => m.name + m.team).join(' ');

test('everyone starts in a lobby of their own and can move to a friend\'s with the code', () => {
  const a = person('Ann'), b = person('Bo'), old = b.lobby.code; b.say({ t: 'join', code: a.lobby.code.toLowerCase(), name: 'Bo' }); assert.equal(b.lobby, a.lobby); assert.ok(!lobbies.has(old), 'an empty lobby is gone'); assert.equal(a.lobby.members.size, 2);
});
test('a code that does not work leaves you where you are', () => {
  const [a, b] = group('Ann', 'Bo'), here = b.lobby; b.say({ t: 'join', code: 'NOPE1', name: 'Bo' }); assert.equal(b.lobby, here); assert.match(b.last('error').text, /No lobby/); assert.equal(b.last('error').join, true);
  const [x] = group('X', 'Y', 'Z', 'W'); a.say({ t: 'join', code: x.lobby.code, name: 'Ann' }); assert.equal(a.lobby, here); assert.match(a.last('error').text, /full/);
});
test('only the host can put players on another team, and a full team swaps', () => {
  const [a, b, c, d] = group('Ann', 'Bo', 'Cy', 'Di'); assert.equal(teams(a), 'Ann0 Bo1 Cy0 Di1');
  b.say({ t: 'move', id: c.member.id, team: 1 }); assert.equal(teams(a), 'Ann0 Bo1 Cy0 Di1', 'guests cannot');
  a.say({ t: 'move', id: c.member.id, team: 1, other: b.member.id }); assert.equal(teams(a), 'Ann0 Bo0 Cy1 Di1'); a.say({ t: 'move', id: a.member.id, team: 5 }); a.say({ t: 'move', id: 99, team: 1 }); assert.equal(teams(a), 'Ann0 Bo0 Cy1 Di1');
  d.say({ t: 'leave' }); a.say({ t: 'move', id: b.member.id, team: 1 }); assert.equal(teams(a), 'Ann0 Bo1 Cy1'); a.say({ t: 'start' }); a.say({ t: 'move', id: b.member.id, team: 0 }); assert.equal(teams(a), 'Ann0 Bo1 Cy1', 'not during a match');
});
test('a new code replaces the old one without losing anybody', () => {
  const [a, b] = group('Ann', 'Bo'), old = a.lobby.code; b.say({ t: 'newcode' }); assert.equal(a.lobby.code, old, 'host only'); a.say({ t: 'newcode' }); assert.notEqual(a.lobby.code, old); assert.ok(!lobbies.has(old)); assert.equal(lobbies.get(a.lobby.code), b.lobby); assert.equal(b.got.at(-1)?.code ?? b.lobby.code, a.lobby.code);
});
test('names can be changed in the lobby, and are cleaned', () => { const [a, b] = group('Ann', 'Bo'); b.say({ t: 'name', name: '<b>Zed</b>' }); assert.equal(b.member.name, 'bZedb'); assert.ok(a.lobby.members.size === 2); });

test('a new lobby starts with the rules its host used last time, and ignores nonsense', () => {
  const open = rules => { const c = { lobby: null, member: null, send() {}, snap() {} }; handle(c, { t: 'create', name: 'Ann', rules }); return c.lobby.rules; };
  const r = open({ map: 'switchyard', mode: 'snd', size: 4, time: 'night', health: 9999, color0: '#112233', fillBots: true, speed: 'fast', bogus: 1 });
  assert.deepEqual([r.map, r.mode, r.size, r.time, r.health, r.color0, r.fillBots, r.speed, r.bogus], ['switchyard', 'snd', 4, 'night', 400, '#112233', true, 100, undefined]);
  assert.equal(open({ map: 'switchyard', mode: 'tdm' }).map, 'floodgate', 'a map and mode that do not go together'); for (const bad of [null, 5, 'x', [], undefined]) assert.equal(open(bad).size, 2);
});
test('everyone sees which camo each player picked, and junk is ignored', () => {
  const [a, b] = group('Ann', 'Bo'), seen = () => b.last('lobby').members.find(m => m.name === 'Ann').skin; b.got = [];
  a.say({ t: 'loadout', a: 1, b: 5, s: 0b111001 }); assert.equal(seen(), 0b111001); a.say({ t: 'loadout', a: 1, b: 5, s: 'x' }); assert.equal(seen(), 0); a.say({ t: 'loadout', a: 1, b: 5, s: 2 ** 20 + 1 }); assert.equal(seen(), 1, 'only seven guns');
});
