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
import { handle, tickAll } from './session.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT ?? 3000);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.wav': 'audio/wav', '.webp': 'image/webp', '.woff2': 'font/woff2' };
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

wss.on('connection', (ws, req) => {
  req.socket.setNoDelay(true);
  const conn = {
    lobby: null, member: null,
    send(o) { if (ws.readyState === 1) ws.send(JSON.stringify(o)); },
    // A snapshot is worthless once a newer one exists, so skip them for a connection that is backed up.
    snap(b) { if (ws.readyState === 1 && ws.bufferedAmount < 16384) ws.send(b); },
  };
  let budget = 400, missed = 0;
  const beat = setInterval(() => { budget = 400; }, 1000);
  const pinger = setInterval(() => { if (++missed > 5) return ws.terminate(); ws.ping(); }, 5000);   // patient, because a slow computer cannot answer while it loads a big map
  ws.on('pong', () => { missed = 0; });
  ws.on('message', (data, binary) => {
    missed = 0;
    if (--budget < 0) return ws.close(1008, 'Too many messages');
    if (binary) {
      const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
      if (v.byteLength < 10 || v.getUint8(0) !== MSG_INPUT) return;
      const cmds = decodeInput(v);
      if (cmds) conn.lobby?.match?.input(conn.member.id, cmds);
      return;
    }
    let m; try { m = JSON.parse(data); } catch { return; }
    handle(conn, m);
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
    tickAll(now);
    next = Math.max(next + STEP, now - STEP * 3);
  }
  const wait = next - performance.now();
  if (wait > 2) setTimeout(loop, wait - 1.5); else setImmediate(loop);
})();

http.listen(PORT, () => {
  console.log(`friendslop is running\n  this computer:  http://localhost:${PORT}`);
  for (const list of Object.values(networkInterfaces())) for (const n of list) if (n.family === 'IPv4' && !n.internal) console.log(`  same network:   http://${n.address}:${PORT}`);
});
