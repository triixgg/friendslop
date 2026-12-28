// All sound is synthesised, so there is nothing to download.
import { settings } from './settings.js';
let ac = null, noise = null, master = null;
export function wake() {
  if (!ac) {
    ac = new AudioContext({ latencyHint: 'interactive' });
    master = ac.createDynamicsCompressor(); master.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume();
}
const ear = { x: 0, y: 0, z: 0, yaw: 0 };
export const setEar = (x, y, z, yaw) => { ear.x = x; ear.y = y; ear.z = z; ear.yaw = yaw; };

function out(vol, at) {
  const g = ac.createGain(); let v = vol * settings.volume;
  if (at) {
    const dx = at[0] - ear.x, dy = at[1] - ear.y, dz = at[2] - ear.z, d = Math.hypot(dx, dy, dz);
    v *= 1 / (1 + (d / 9) ** 1.5);
    const pan = ac.createStereoPanner(); pan.pan.value = d > 0.5 ? (dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw)) / d * 0.8 : 0;
    g.connect(pan).connect(master);
  } else g.connect(master);
  g.gain.value = v;
  return v > 0.002 ? g : null;
}
function env(peak, len, t) { const g = ac.createGain(); g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); return g; }
function hiss(to, freq, q, len, vol, type = 'bandpass', delay = 0) {
  const t = ac.currentTime + delay, s = ac.createBufferSource(), f = ac.createBiquadFilter();
  s.buffer = noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
  s.connect(f).connect(env(vol, len, t)).connect(to); s.start(t, Math.random() * 0.5, len + 0.02);
}
function tone(to, from, dest, len, vol, type = 'sine', delay = 0) {
  const t = ac.currentTime + delay, o = ac.createOscillator();
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(dest, t + len);
  o.connect(env(vol, len, t)).connect(to); o.start(t); o.stop(t + len + 0.02);
}
const GUN = [[1500, 0.13, 150], [2300, 0.09, 210], [900, 0.42, 80], [700, 0.3, 90], [1150, 0.16, 115], [2000, 0.1, 230], [1000, 0.28, 105]];
const play = (vol, at, fn) => { if (!ac) return; const g = out(vol, at); if (g) fn(g); };

export const sfx = {
  shot: (w, at) => play(at ? 0.75 : 0.5, at, g => { const [f, l, b] = GUN[w]; hiss(g, f, 0.6, l, 0.9); hiss(g, 5200, 0.4, 0.03, 0.5); tone(g, b * 2, b * 0.5, l * 0.8, 0.9, 'triangle'); }),
  step: at => play(at ? 0.5 : 0.1, at, g => { hiss(g, 420 + Math.random() * 160, 1.2, 0.07, 0.9); }),
  jump: at => play(0.12, at, g => hiss(g, 700, 0.8, 0.1, 0.7)),
  land: at => play(0.25, at, g => { tone(g, 130, 55, 0.11, 0.8); hiss(g, 500, 0.8, 0.08, 0.5); }),
  slide: at => play(0.25, at, g => hiss(g, 1100, 0.6, 0.45, 0.6)),
  mantle: () => play(0.25, null, g => { hiss(g, 600, 1, 0.12, 0.7); hiss(g, 900, 1, 0.1, 0.5, 'bandpass', 0.12); }),
  reload: at => play(0.3, at, g => { hiss(g, 2600, 3, 0.05, 1); hiss(g, 1700, 3, 0.06, 1, 'bandpass', 0.35); }),
  ready: () => play(0.3, null, g => { hiss(g, 3000, 3, 0.05, 1); tone(g, 500, 300, 0.05, 0.3, 'square'); }),
  dry: () => play(0.3, null, g => hiss(g, 3500, 5, 0.03, 1)),
  swap: () => play(0.2, null, g => hiss(g, 1900, 2, 0.08, 0.8)),
  melee: at => play(0.4, at, g => hiss(g, 1300, 0.7, 0.16, 0.7)),
  bounce: at => play(0.3, at, g => tone(g, 900, 500, 0.06, 0.6, 'triangle')),
  boom: at => play(1.4, at, g => { hiss(g, 320, 0.4, 0.9, 1, 'lowpass'); tone(g, 120, 28, 0.7, 1); hiss(g, 2500, 0.5, 0.12, 0.5); }),
  hit: head => play(settings.hitVolume * 0.6, null, g => tone(g, head ? 1750 : 1050, head ? 1500 : 850, 0.06, 0.6, 'triangle')),
  kill: () => play(settings.hitVolume * 0.7, null, g => { tone(g, 700, 690, 0.09, 0.5, 'triangle'); tone(g, 1050, 1040, 0.18, 0.6, 'triangle', 0.07); }),
  hurt: () => play(0.4, null, g => tone(g, 210, 90, 0.13, 0.8, 'triangle')),
  beep: hi => play(0.3, null, g => tone(g, hi ? 880 : 520, hi ? 870 : 515, hi ? 0.35 : 0.12, 0.5, 'triangle')),
};
