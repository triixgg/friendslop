import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { gzip } from 'node:zlib';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { WebSocketServer } from 'ws';
import { decodeInput, MSG_INPUT, SNAP_HZ } from '../shared/protocol.js';
import { Lobby, lobbies } from './lobby.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT ?? 3000);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary' };
const MOUNTS = { '/shared/': 'shared', '/vendor/': 'node_modules/three/build', '/addons/': 'node_modules/three/examples/jsm', '/': 'client' };

const zipped = new Map();                                    // file -> { mtime, data }
async function load(file) {
  const { mtimeMs } = await stat(file), hit = zipped.get(file);
  if (hit?.mtime === mtimeMs) return hit.data;
  const data = await promisify(gzip)(await readFile(file));
  zipped.set(file, { mtime: mtimeMs, data });
  return data;
}

const http = createServer(async (req, res) => {
  try {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (url === '/healthz') return res.end('ok');
    const mount = Object.keys(MOUNTS).find(m => url.startsWith(m)), dir = path.join(ROOT, MOUNTS[mount]);
    const file = path.join(dir, url === '/' ? 'index.html' : url.slice(mount.length));
    if (!file.startsWith(dir + path.sep) || !TYPES[path.extname(file)]) throw 0;
    const data = await load(file);
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)], 'content-encoding': 'gzip', 'cache-control': mount === '/vendor/' || mount === '/addons/' ? 'public, max-age=86400' : 'no-cache', 'x-content-type-options': 'nosniff' });
    res.end(data);
  } catch { res.writeHead(404).end('Not found'); }
});

const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 4096, perMessageDeflate: false });
const cleanName = n => (typeof n === 'string' ? n.replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, 16) : '') || 'Player';

wss.on('connection', (ws, req) => {
  req.socket.setNoDelay(true);
  const conn = {
    lobby: null, member: null,
    send(o) { if (ws.readyState === 1) ws.send(JSON.stringify(o)); },
    // A snapshot is worthless once a newer one exists, so skip them for a connection that is backed up.
    snap(b) { if (ws.readyState === 1 && ws.bufferedAmount < 16384) ws.send(b); },
  };
  let budget = 400, alive = true;
  const beat = setInterval(() => { budget = 400; }, 1000);
  const pinger = setInterval(() => { if (!alive) return ws.terminate(); alive = false; ws.ping(); }, 5000);
  ws.on('pong', () => { alive = true; });
  ws.on('message', (data, binary) => {
    alive = true;
    if (--budget < 0) return ws.close(1008, 'Too many messages');
    if (binary) {
      const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
      if (v.byteLength < 10 || v.getUint8(0) !== MSG_INPUT) return;
      const cmds = decodeInput(v);
      if (cmds) conn.lobby?.match?.input(conn.member.id, cmds);
      return;
    }
    let m; try { m = JSON.parse(data); } catch { return; }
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
  });
  ws.on('error', () => {});
  ws.on('close', () => { clearInterval(beat); clearInterval(pinger); conn.lobby?.leave(conn); });
});

// Fixed-rate loop that corrects for timer drift.
const STEP = 1000 / SNAP_HZ;
let next = performance.now();
(function loop() {
  const now = performance.now();
  if (now >= next) {
    for (const l of lobbies.values()) {
      try { l.match?.tick(now); } catch (e) { console.error(`match ${l.code} failed`, e); l.stop(); }
    }
    next = Math.max(next + STEP, now - STEP * 3);
  }
  const wait = next - performance.now();
  if (wait > 2) setTimeout(loop, wait - 1.5); else setImmediate(loop);
})();

http.listen(PORT, () => {
  console.log(`friendslop is running\n  this computer:  http://localhost:${PORT}`);
  for (const list of Object.values(networkInterfaces())) for (const n of list) if (n.family === 'IPv4' && !n.internal) console.log(`  same network:   http://${n.address}:${PORT}`);
});
