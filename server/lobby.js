import { cleanRule, defaultRules, pairMap } from '../shared/rules.js';
import { PRIMARIES, SECONDARIES } from '../shared/weapons.js';
import { Match } from './match.js';

const randomInt = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';           // no look-alikes
const BOT_NAMES = ['Biscuit', 'Tugboat', 'Marmot', 'Pickle', 'Gasket', 'Turnip', 'Waffles', 'Sprocket'];
export const lobbies = new Map();

export class Lobby {
  /** wanted: rules the host used last time. Anything unknown or out of range is left at its default. */
  constructor(wanted) {
    this.recode();
    this.members = new Map();                                 // id -> { id, name, team, loadout, conn }
    this.rules = defaultRules();
    for (const key in this.rules) { const v = cleanRule(key, wanted?.[key]); if (v !== undefined) this.rules[key] = v; }
    pairMap(this.rules, 'mode');
    this.host = null;
    this.match = null;
  }
  /** A fresh code. The old one stops working; everyone already here stays. */
  recode() {
    const old = this.code;
    do this.code = Array.from({ length: 5 }, () => ALPHABET[randomInt(ALPHABET.length)]).join(''); while (lobbies.has(this.code));
    lobbies.set(this.code, this); if (old) lobbies.delete(old);
  }
  newCode(m) { if (m.id !== this.host) return; this.recode(); this.sync(); }
  freeId() { for (let i = 1; i < 250; i++) if (!this.members.has(i) && !this.match?.players.has(i)) return i; }
  count(team) { return [...this.members.values()].filter(m => m.team === team).length; }

  get full() { return this.members.size >= this.rules.size * 2; }
  join(conn, name, loadout = [PRIMARIES[0], SECONDARIES[0]]) {
    if (this.full) return 'That lobby is full.';
    const m = { id: this.freeId(), name, team: this.count(0) <= this.count(1) ? 0 : 1, loadout, conn };
    this.members.set(m.id, m);
    this.host ??= m.id;
    conn.lobby = this; conn.member = m;
    conn.send({ t: 'joined', id: m.id, code: this.code });
    this.sync();
    if (this.match) this.enter(m);
    return null;
  }
  leave(conn) {
    const m = conn.member;
    conn.lobby = conn.member = null;
    if (!m || !this.members.delete(m.id)) return;
    this.match?.remove(m.id);
    if (!this.members.size) { lobbies.delete(this.code); this.match = null; return; }
    if (this.host === m.id) this.host = this.members.keys().next().value;
    this.fillBots();
    this.sync();
  }
  sync() {
    const msg = { t: 'lobby', code: this.code, host: this.host, rules: this.rules, playing: !!this.match, members: [...this.members.values()].map(({ id, name, team, loadout }) => ({ id, name, team, gun: loadout[0], skin: loadout[2] ?? 0 })) };
    for (const m of this.members.values()) m.conn.send(msg);
  }

  setTeam(m, team) {
    if ((team !== 0 && team !== 1) || team === m.team || this.match) return;
    if (this.count(team) >= this.rules.size) return m.conn.send({ t: 'error', text: 'That team is full.' });
    m.team = team; this.sync();
  }
  /** The host puts someone on a team. If that team is full, the two swap places: with `other` if given, else whoever joined last. */
  move(m, id, team, other) {
    const target = this.members.get(id);
    if (m.id !== this.host || !target || (team !== 0 && team !== 1) || team === target.team || this.match) return;
    if (this.count(team) >= this.rules.size) {
      const there = [...this.members.values()].filter(x => x.team === team);
      (there.find(x => x.id === other) ?? there.at(-1)).team = target.team;
    }
    target.team = team; this.sync();
  }
  rename(m, name) { if (this.match || m.name === name) return; m.name = name; this.sync(); }
  setRule(m, key, value) {
    if (m.id !== this.host || this.match) return;
    const v = cleanRule(key, value);
    if (v === undefined) return;
    if (key === 'size') {
      if (this.members.size > v * 2) return m.conn.send({ t: 'error', text: 'Too many players here for that size.' });
      this.rules.size = v;
      for (const t of [0, 1]) for (const x of [...this.members.values()].reverse()) if (x.team === t && this.count(t) > v) x.team = 1 - t;
    } else { this.rules[key] = v; pairMap(this.rules, key); }
    this.sync();
  }
  /** skins: the camo on every gun, two bits each. Looks only. */
  setLoadout(m, a, b, skins) {
    if (!PRIMARIES.includes(a) || !SECONDARIES.includes(b)) return;
    skins = Number.isInteger(skins) ? skins & 0xffff : 0;
    if (m.loadout[0] === a && m.loadout[1] === b && m.loadout[2] === skins) return;
    m.loadout = [a, b, skins];
    const p = this.match?.players.get(m.id);
    if (p) { p.loadout = m.loadout; this.match.dirty = true; } else this.sync();
  }
  kick(m, id) {
    const target = this.members.get(id);
    if (m.id !== this.host || !target || target === m) return;
    target.conn.send({ t: 'left', text: 'The host removed you from the lobby.' });
    this.leave(target.conn);
  }

  start(m) {
    if (m.id !== this.host || this.match) return;
    this.match = new Match(this.rules, {
      send: (id, obj) => this.members.get(id)?.conn.send(obj),
      snap: (id, bytes) => this.members.get(id)?.conn.snap(bytes),
      end: () => this.stop(),
    });
    for (const x of this.members.values()) this.enter(x);
    this.fillBots();
    this.sync();
  }
  enter(m) {
    m.conn.send(this.match.startInfo());
    this.fillBots(m.team);
    this.match.add(m);
  }
  stop(m) {
    if (!this.match || (m && m.id !== this.host)) return;
    this.match = null;
    for (const x of this.members.values()) x.conn.send({ t: 'over' });
    this.sync();
  }
  /** Keep teams topped up with bots, leaving a seat for `joining` if someone is about to take it. */
  fillBots(joining = null) {
    const M = this.match;
    if (!M || !this.rules.fillBots) return;
    for (const team of [0, 1]) {
      const want = this.rules.size - (team === joining ? 1 : 0), on = [...M.players.values()].filter(p => p.team === team), bots = on.filter(p => p.bot);
      for (let n = on.length; n > want && bots.length; n--) M.remove(bots.pop().id);
      for (let n = on.length; n < want && joining === null; n++) {
        const used = new Set([...M.players.values()].map(p => p.name));
        M.add({ id: this.freeId(), name: BOT_NAMES.find(x => !used.has(x)) ?? 'Bot', team, bot: true, loadout: [PRIMARIES[randomInt(PRIMARIES.length)], SECONDARIES[randomInt(SECONDARIES.length)], [0, 0x5555, 0xaaaa, 0xffff][randomInt(4)]] });
      }
    }
  }
}
