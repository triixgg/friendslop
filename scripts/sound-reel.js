// Writes every gun and footstep into one WAV so they can be heard outside the game: node scripts/sound-reel.js out.wav
import { writeFileSync } from 'node:fs';
import { WEAPONS } from '../shared/weapons.js';
import { SURFACES, footstep, gunshot, handling } from '../client/synth.js';
const sr = 48000, parts = []; let at = 0.3; const put = (d, gain, gap) => { parts.push([at, d, gain]); at += gap; };
for (const w of WEAPONS) { console.log(`${at.toFixed(1)}s ${w.name}`); const n = w.auto ? 9 : 3, gap = Math.max(w.auto ? 0 : .45, 60 / w.rpm); for (let i = 0; i < n; i++) put(gunshot(w.id, sr, i % 3 + 1), .6, gap); at += 1.1; }
console.log(`${at.toFixed(1)}s reload`); put(handling('out', sr), .5, .62); put(handling('in', sr), .5, .5); put(handling('bolt', sr), .5, 1); 
for (const k of SURFACES) { console.log(`${at.toFixed(1)}s footsteps on ${k}`); for (let i = 0; i < 7; i++) put(footstep(k, sr, i % 5 + 1), .7, .36); at += .5; }
console.log(`${at.toFixed(1)}s explosion`); put(handling('boom', sr), .8, 2.6);
const out = new Float32Array(Math.ceil(at * sr)); for (const [t, d, g] of parts) { const o = Math.floor(t * sr); for (let i = 0; i < d.length && o + i < out.length; i++) out[o + i] += d[i] * g; }
const b = Buffer.alloc(44 + out.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + out.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(out.length * 2, 40);
out.forEach((v, i) => b.writeInt16LE(Math.max(-1, Math.min(1, v)) * 32000 | 0, 44 + i * 2)); writeFileSync(process.argv[2] ?? 'sounds.wav', b);
