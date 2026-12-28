// What a player's messages do. Shared by the real server and the in-page solo build.
import { Lobby, lobbies } from './lobby.js';

const cleanName = n => (typeof n === 'string' ? n.replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, 16) : '') || 'Player';

/** conn: { lobby, member, send(obj), snap(bytes) } */
export function handle(conn, m) {
  if (!m || typeof m !== 'object') return;
  const { lobby, member } = conn;
  switch (m.t) {
    case 'ping': conn.send({ t: 'pong', c: m.c }); if (lobby?.match && Number.isFinite(m.rtt)) { const p = lobby.match.players.get(member.id); if (p) p.ping = Math.min(999, Math.max(0, Math.round(m.rtt))); } break;
    case 'create': if (!lobby) new Lobby().join(conn, cleanName(m.name)); break;
    case 'join': {
      if (lobby) break;
      const l = lobbies.get(String(m.code ?? '').toUpperCase().trim()), err = l ? l.join(conn, cleanName(m.name)) : 'No lobby with that code. It may have closed.';
      if (err) conn.send({ t: 'error', text: err });
      break;
    }
    case 'leave': lobby?.leave(conn); break;
    case 'team': lobby?.setTeam(member, m.team); break;
    case 'rule': lobby?.setRule(member, m.key, m.value); break;
    case 'loadout': lobby?.setLoadout(member, m.a, m.b); break;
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
