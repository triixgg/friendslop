// Solo build only: the server's lobby and match code runs in this page instead of across a network.
import { Net as Remote } from './net.js';
import { handle, tickAll } from '../server/session.js';
import { decodeInput, SNAP_HZ } from '../shared/protocol.js';

export class Net extends Remote {
  solo = true;
  connect() {
    if (this.conn) return Promise.resolve();
    this.conn = { lobby: null, member: null,
      send: o => { const s = JSON.stringify(o); queueMicrotask(() => this.receive(s)); },
      snap: b => queueMicrotask(() => this.receive(b.buffer)) };
    const step = 1000 / SNAP_HZ; let next = performance.now();
    setInterval(() => { const now = performance.now(); next = Math.max(next, now - 250); while (next <= now) { tickAll(next); next += step; } }, 4);
    setInterval(() => this.ping(), 1000);
    return Promise.resolve();
  }
  send(o) { if (this.conn) handle(this.conn, JSON.parse(JSON.stringify(o))); }
  sendRaw(b) { const c = decodeInput(new DataView(b)); if (c) this.conn.lobby?.match?.input(this.conn.member.id, c); }
}
