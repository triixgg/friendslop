// Most sounds are made in code. The hit markers, the pistol shot and the steps on metal are small files in client/assets.
import { settings } from './settings.js';
import { modelFile } from './modelfiles.js';
import { WEAPONS } from '../shared/weapons.js';
import { SURFACES, footstep, gunshot, handling } from './synth.js';
let ac = null, noise = null, master = null;
export function wake() {
  if (!ac) {
    ac = new AudioContext({ latencyHint: 'interactive' });
    master = ac.createDynamicsCompressor(); Object.assign(master.threshold, { value: -12 }); master.ratio.value = 5; master.attack.value = .002; master.release.value = .14; master.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    prepare(); loadHits(); loadShots(); loadSteps();
  }
  if (ac.state === 'suspended') ac.resume();
}
// Every sound gets a few takes, made in small batches so the page never stalls.
const takes = {};
function prepare() {
  const jobs = [], add = (key, n, make) => { for (let i = 1; i <= n; i++) jobs.push(() => { const d = make(i), b = ac.createBuffer(1, d.length, ac.sampleRate); b.copyToChannel(d, 0); (takes[key] ??= []).push(b); }); };
  for (const k of SURFACES) add('step-' + k, 5, i => footstep(k, ac.sampleRate, i));
  for (let w = 0; w < WEAPONS.length; w++) add('gun-' + w, 3, i => gunshot(w, ac.sampleRate, i));
  for (const k of ['out', 'in', 'bolt', 'land', 'boom']) add(k, k === 'boom' ? 2 : 3, i => handling(k, ac.sampleRate, i));
  const next = () => { const t = performance.now(); while (jobs.length && performance.now() - t < 6) jobs.shift()(); if (jobs.length) setTimeout(next, 0); }; next();
}
/** The hit marker sounds to choose from, as [setting, name, file]. 'classic' is made below. */
export const HITS = [['rx', 'rxSound8', 'hit-rxsound8.wav'], ['tok', 'Tok4', 'hit-tok4.wav'], ['pew', 'Pew', 'hit-pew.wav'], ['perc', 'Perc', 'hit-perc.wav'], ['classic', 'Classic']];
const hits = {}; let ready = null;
const loadHits = () => ready ??= Promise.all(HITS.map(async ([id, , file]) => { if (file) try { hits[id] = await ac.decodeAudioData(await modelFile(file)); } catch (e) { console.warn(`Could not load ${file}`, e); } }));
// Guns that use a recording instead of the made-up sound. Without the file, the made-up one plays.
const SHOTS = { 5: 'licensed/pistol-shot.wav' };
const loadShots = () => { for (const [w, file] of Object.entries(SHOTS)) modelFile(file).then(b => ac.decodeAudioData(b)).then(b => { takes['shot-' + w] = [b]; }).catch(() => {}); };
// Running on metal is a recording: a row of steps, STRIDE seconds each. Until it loads, or if it can't, the made-up steps play.
const STRIDE = .32;
const loadSteps = async () => { try { const b = await ac.decodeAudioData(await modelFile('steps-metal.wav')), n = Math.round(STRIDE * b.sampleRate), d = b.getChannelData(0), list = []; for (let i = 0; i + n <= d.length + 8; i += n) { const c = ac.createBuffer(1, n, b.sampleRate); c.copyToChannel(d.subarray(i, i + n), 0); list.push(c); } if (list.length) takes['rec-metal'] = list; } catch (e) { console.warn('Could not load the metal footsteps', e); } };
/** Goes straight to the speakers: through the shared compressor, your own gunfire would squash it. Headshots sound higher. */
function marker(head) {
  const level = settings.hitVolume * settings.volume; if (!ac || level < .002) return; const g = ac.createGain(); g.connect(ac.destination); g.gain.value = level * 1.2;
  const b = hits[settings.hitSound]; if (!b) return tone(g, head ? 1750 : 1050, head ? 1500 : 850, .06, .3, 'triangle');
  const s = ac.createBufferSource(); s.buffer = b; s.playbackRate.value = head ? 1.3 : 1; s.connect(g); s.start();
}
let last = null;
/** Far sounds lose their top end, the way real ones do. */
function take(to, key, at, { delay = 0, drift = .03, gain = 1 } = {}) {
  const list = takes[key]; if (!list?.length) return; let b = list[Math.floor(Math.random() * list.length)]; if (b === last && list.length > 1) b = list[(list.indexOf(b) + 1) % list.length]; last = b;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), d = at ? Math.hypot(at[0] - ear.x, at[1] - ear.y, at[2] - ear.z) : 0; s.buffer = b; s.playbackRate.value = 1 + (Math.random() * 2 - 1) * drift; f.type = 'lowpass'; f.frequency.value = Math.max(900, 20000 / (1 + (d / 14) ** 1.4)); g.gain.value = gain;
  s.connect(f).connect(g).connect(to); s.start(ac.currentTime + delay);
}
const ear = { x: 0, y: 0, z: 0, yaw: 0 };
export const setEar = (x, y, z, yaw) => { ear.x = x; ear.y = y; ear.z = z; ear.yaw = yaw; };

function out(vol, at, group) {
  const g = ac.createGain(); let v = vol * settings.volume * (settings[group] ?? 1);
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
/** group: which volume setting it follows, on top of the game volume. */
const play = (group, vol, at, fn) => { if (!ac) return; const g = out(vol, at, group); if (g) fn(g); };
/** Menu sounds skip the game volume and the game's compressor, so matches and menus never affect each other. */
function menu(up = 1) {
  wake(); if (settings.menuVolume < .002) return; const g = ac.createGain(); g.gain.value = settings.menuVolume * .5; g.connect(ac.destination);
  hiss(g, 3400 * up, 1.4, .012, .9); tone(g, 1250 * up, 720 * up, .035, .55, 'triangle'); tone(g, 330 * up, 210 * up, .05, .5);
}

export const sfx = {
  shot: (w, at) => play(at ? 'gunsFar' : 'gunsMine', at ? 0.5 : 0.27, at, g => takes['shot-' + w] ? take(g, 'shot-' + w, at, { gain: .65 }) : take(g, 'gun-' + w, at)),
  step: (at, floor = 'stone', effort = 1) => play(at ? 'stepsFar' : 'stepsMine', (at ? 0.85 : 0.2) * effort, at, g => take(g, takes['rec-' + floor] ? 'rec-' + floor : 'step-' + floor, at, { drift: .07, gain: takes['rec-' + floor] ? 1.25 : 1 })),
  jump: at => play('moves', 0.12, at, g => hiss(g, 700, 0.8, 0.1, 0.7)),
  land: (at, hard = 1) => play('moves', 0.4 * hard, at, g => take(g, 'land', at, { drift: .06 })),
  mantle: at => play('moves', at ? 0.5 : 0.25, at, g => { hiss(g, 600, 1, 0.12, 0.7); hiss(g, 900, 1, 0.1, 0.5, 'bandpass', 0.12); }),
  reload: (at, quick) => play('moves', at ? 0.5 : 0.32, at, g => { take(g, 'out', at); take(g, 'in', at, { delay: quick ? .24 : .62 }); }),
  ready: () => play('moves', 0.34, null, g => take(g, 'bolt')),
  dry: () => play('moves', 0.3, null, g => hiss(g, 3500, 5, 0.03, 1)),
  swap: () => play('moves', 0.2, null, g => hiss(g, 1900, 2, 0.08, 0.8)),
  melee: at => play('moves', 0.4, at, g => hiss(g, 1300, 0.7, 0.16, 0.7)),
  pin: () => play('blasts', .5, null, g => { hiss(g, 5200, 3, .03, .8); tone(g, 2600, 1900, .09, .3, 'triangle', .02); }),
  cook: k => play('blasts', .35, null, g => tone(g, 900 + k * 900, 850 + k * 900, .035, .6, 'triangle')),
  bounce: at => play('blasts', 0.3, at, g => tone(g, 900, 500, 0.06, 0.6, 'triangle')),
  boom: at => play('blasts', 1.5, at, g => take(g, 'boom', at)),
  tick: at => play('alerts', 0.5, at, g => tone(g, 1480, 1470, 0.06, 0.7, 'square')),
  arming: at => play('alerts', 0.35, at, g => { for (let i = 0; i < 4; i++) tone(g, 900 + i % 2 * 260, 890 + i % 2 * 260, 0.05, 0.5, 'square', i * .12); }),
  key: at => play('alerts', 0.22, at, g => tone(g, 1250, 1240, 0.045, 0.5, 'square')),
  planted: () => play('alerts', 0.4, null, g => { tone(g, 392, 390, 0.22, 0.6, 'triangle'); tone(g, 311, 309, 0.5, 0.7, 'triangle', 0.2); }),
  defused: () => play('alerts', 0.4, null, g => { tone(g, 523, 521, 0.16, 0.6, 'triangle'); tone(g, 784, 782, 0.42, 0.7, 'triangle', 0.15); }),
  blast: at => { play('blasts', 3, at, g => { take(g, 'boom', at, { drift: 0 }); take(g, 'boom', at, { delay: .09, drift: .2 }); }); play('blasts', 0.5, null, g => tone(g, 70, 28, 1.3, 1)); },
  menu, hit: marker,
  tryHit: async () => { wake(); await loadHits(); marker(false); },   // these are for the settings page
  ahead: d => [ear.x - Math.sin(ear.yaw) * d, ear.y, ear.z - Math.cos(ear.yaw) * d],
  try: (name, ...a) => { wake(); setTimeout(() => sfx[name](...a), ac.state === 'running' && takes['gun-1'] ? 0 : 250); },
  kill: () => play('killVolume', 0.56, null, g => { tone(g, 700, 690, 0.09, 0.5, 'triangle'); tone(g, 1050, 1040, 0.18, 0.6, 'triangle', 0.07); }),
  hurt: () => play('hurtVolume', 0.4, null, g => tone(g, 210, 90, 0.13, 0.8, 'triangle')),
  beep: hi => play('alerts', 0.3, null, g => tone(g, hi ? 880 : 520, hi ? 870 : 515, hi ? 0.35 : 0.12, 0.5, 'triangle')),
};
