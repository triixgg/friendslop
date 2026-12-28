import { decodeSnap, MSG_SNAP } from '../shared/protocol.js';

/** Socket plus a running estimate of the server clock. */
export class Net {
  constructor() { this.on = {}; this.rtt = 0; this.offset = null; this.jitter = 4; this.ws = null; }
  connect() {
    if (this.ready) return this.ready;
    this.ready = new Promise((ok, fail) => {
      const ws = this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
      ws.binaryType = 'arraybuffer';
      ws.onopen = () => { this.timer = setInterval(() => this.ping(), 1000); this.ping(); ok(); };
      ws.onclose = () => { clearInterval(this.timer); this.ready = null; this.offset = null; fail(new Error('closed')); this.on.close?.(); };
      ws.onmessage = e => this.receive(e.data);
    });
    return this.ready;
  }
  ping() { this.send({ t: 'ping', c: performance.now(), rtt: this.rtt }); }
  send(o) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(o)); }
  sendRaw(b) { if (this.ws?.readyState === 1) this.ws.send(b); }
  receive(data) {
    if (typeof data === 'string') {
      const m = JSON.parse(data);
      if (m.t === 'pong') { const r = performance.now() - m.c; this.rtt = this.rtt ? this.rtt * 0.8 + r * 0.2 : r; } else this.on[m.t]?.(m);
      return;
    }
    const v = new DataView(data);
    if (v.getUint8(0) !== MSG_SNAP) return;
    const s = decodeSnap(v), d = s.time - performance.now();
    if (this.offset === null || Math.abs(d - this.offset) > 1000) this.offset = d;
    this.jitter += (Math.min(80, Math.abs(d - this.offset)) - this.jitter) * 0.04;
    this.offset += (d - this.offset) * 0.04;
    this.on.snap?.(s);
  }
  /** Server time to draw other players at: just far enough back to always have two snapshots. */
  viewTime(now = performance.now()) { return now + (this.offset ?? 0) - Math.min(130, 24 + this.jitter * 2.5); }
}
