// What a player's messages do. Shared by the real server and the in-page solo build.
import { Lobby, lobbies } from './lobby.js';

const cleanName = n => (typeof n === 'string' ? n.replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, 16) : '') || 'Player';

/** conn: { lobby, member, send(obj), snap(bytes) } */
export function handle(conn, m) {
  if (!m || typeof m !== 'object') return;
  const { lobby, member } = conn;
  switch (m.t) {
    case 'ping': conn.send({ t: 'pong', c: m.c }); if (lobby?.match && Number.isFinite(m.rtt)) { const p = lobby.match.players.get(member.id); if (p) p.ping = Math.min(999, Math.max(0, Math.round(m.rtt))); } break;
    case 'create': if (!lobby) new Lobby(m.rules).join(conn, cleanName(m.name)); break;
    case 'join': {
      // Only leave the lobby you are in once the other one is sure to take you.
      const l = lobbies.get(String(m.code ?? '').toUpperCase().trim()), err = !l ? 'No lobby with that code. It may have closed.' : l === lobby ? 'You are already in that lobby.' : l.full ? 'That lobby is full.' : null;
      if (err) { conn.send({ t: 'error', text: err, join: true }); break; }
      const loadout = member?.loadout; lobby?.leave(conn); l.join(conn, cleanName(m.name), loadout);
      break;
    }
    case 'leave': lobby?.leave(conn); break;
    case 'team': lobby?.setTeam(member, m.team); break;
    case 'move': lobby?.move(member, m.id, m.team, m.other); break;
    case 'name': lobby?.rename(member, cleanName(m.name)); break;
    case 'newcode': lobby?.newCode(member); break;
    case 'rule': lobby?.setRule(member, m.key, m.value); break;
    case 'loadout': lobby?.setLoadout(member, m.a, m.b, m.s); break;
    case 'kick': lobby?.kick(member, m.id); break;
    case 'start': lobby?.start(member); break;
    case 'stop': lobby?.stop(member); break;
  }
}
export function tickAll(now) {
  for (const l of lobbies.values()) {
    try { l.match?.tick(now); } catch (e) { console.error(`match ${l.code} failed`, e); l.stop(); }
  }
}
