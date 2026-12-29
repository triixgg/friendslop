// Hot-path messages are binary; everything else is JSON.
import { FIELDS } from './sim.js';

export const MSG_INPUT = 1, MSG_SNAP = 2;
export const SNAP_HZ = 60;
export const F = { ALIVE: 1, GROUND: 2, SLIDE: 4, ADS: 8, RELOAD: 16, SHIELD: 32, FRAG: 64, CLIMB: 128, QUIET: 256 };

/** client -> server. viewTime is the server time at which the client is drawing everyone else. */
export function encodeInput(cmds, viewTime) {
  const v = new DataView(new ArrayBuffer(10 + cmds.length * 16));
  v.setUint8(0, MSG_INPUT); v.setUint8(1, cmds.length); v.setFloat64(2, viewTime);
  let o = 10;
  for (const c of cmds) { v.setUint32(o, c.seq); v.setUint32(o + 4, c.btn); v.setFloat32(o + 8, c.yaw); v.setFloat32(o + 12, c.pitch); o += 16; }
  return v.buffer;
}
export function decodeInput(v) {
  const n = v.getUint8(1);
  if (v.byteLength !== 10 + n * 16) return null;
  const viewTime = v.getFloat64(2), cmds = [];
  for (let i = 0, o = 10; i < n; i++, o += 16) {
    const c = { seq: v.getUint32(o), btn: v.getUint32(o + 4), yaw: v.getFloat32(o + 8), pitch: v.getFloat32(o + 12), viewTime };
    if (!Number.isFinite(c.yaw) || !Number.isFinite(c.pitch) || Math.abs(c.pitch) > 1.58) return null;
    cmds.push(c);
  }
  return Number.isFinite(viewTime) ? cmds : null;
}

const POS = 256, ANG = 32767 / Math.PI, ENT = 17;
const wrap = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

/** Shared body first, then `ack` and the receiver's own exact state. */
export function encodeBody(time, ents) {
  const v = new DataView(new ArrayBuffer(10 + ents.length * ENT));
  v.setUint8(0, MSG_SNAP); v.setFloat64(1, time); v.setUint8(9, ents.length);
  let o = 10;
  for (const e of ents) {
    v.setUint8(o, e.id); v.setUint8(o + 1, e.flags); v.setUint8(o + 16, e.flags >> 8);
    v.setInt16(o + 2, Math.round(e.x * POS)); v.setInt16(o + 4, Math.round(e.y * POS)); v.setInt16(o + 6, Math.round(e.z * POS));
    v.setInt16(o + 8, Math.round(wrap(e.yaw) * ANG)); v.setInt16(o + 10, Math.round(e.pitch * ANG));
    v.setUint8(o + 12, Math.round(e.h * 100)); v.setUint8(o + 13, e.weapon); v.setUint16(o + 14, Math.max(0, Math.ceil(e.hp)));
    o += ENT;
  }
  return new Uint8Array(v.buffer);
}
export function encodeSnap(body, ack, state) {
  const out = new Uint8Array(body.length + 4 + FIELDS.length * 4);
  out.set(body);
  const v = new DataView(out.buffer, body.length);
  v.setUint32(0, ack);
  FIELDS.forEach((f, i) => v.setFloat32(4 + i * 4, state[f]));
  return out;
}
export function decodeSnap(v) {
  const time = v.getFloat64(1), n = v.getUint8(9), ents = [];
  let o = 10;
  for (let i = 0; i < n; i++, o += ENT) {
    ents.push({ id: v.getUint8(o), flags: v.getUint8(o + 1) | v.getUint8(o + 16) << 8, x: v.getInt16(o + 2) / POS, y: v.getInt16(o + 4) / POS, z: v.getInt16(o + 6) / POS,
      yaw: v.getInt16(o + 8) / ANG, pitch: v.getInt16(o + 10) / ANG, h: v.getUint8(o + 12) / 100, weapon: v.getUint8(o + 13), hp: v.getUint16(o + 14) });
  }
  const ack = v.getUint32(o), self = {};
  FIELDS.forEach((f, i) => { self[f] = v.getFloat32(o + 4 + i * 4); });
  return { time, ents, ack, self };
}
