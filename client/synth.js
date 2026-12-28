// Makes the gun, footstep and handling sounds from scratch as sample arrays. No browser needed, so scripts can use it too.
const TAU = Math.PI * 2;
const randomiser = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647 * 2 - 1;

/** Two-pole filter whose cutoff can move while it runs. mode: 'lp' | 'hp' | 'bp' */
function filter(sr, mode, q = .7) {
  let lo = 0, band = 0;
  return (x, f) => { const g = Math.tan(Math.PI * Math.min(f, sr * .45) / sr), k = 1 / q, v = (x - lo - band * (g + k)) / (1 + g * (g + k)), hi = v; const bp = g * hi + band, lp = g * bp + lo; band = g * hi + bp; lo = g * bp + lp; return mode === 'lp' ? lp : mode === 'hp' ? hi : bp; };
}
const add = (out, sr, at, len, fn) => { const from = Math.floor(at * sr), n = Math.min(out.length - from, Math.floor(len * sr)); for (let i = 0; i < n; i++) out[from + i] += fn(i / sr, i); };

/** Small metal parts knocking together. */
function clack(out, sr, r, at, vol, pitch = 1, tau = .007) {
  const f = [1830, 2960, 4210, 6130].map(v => v * pitch * (1 + r() * .05)), h = filter(sr, 'bp', 1.2);
  add(out, sr, at, .07, t => vol * (f.reduce((s, v, i) => s + Math.sin(TAU * v * t) * Math.exp(-t / (tau / (1 + i * .35))), 0) * .22 + h(r(), 3400 * pitch) * Math.exp(-t / .004) * 1.1));
}
function thud(out, sr, at, vol, from, to, tau) { let ph = 0; add(out, sr, at, tau * 7, t => { ph += TAU * (to + (from - to) * Math.exp(-t / (tau * .5))) / sr; return vol * Math.sin(ph) * Math.exp(-t / tau) * Math.min(1, t * 1500); }); }
function finish(out, sr, drive, peak) {
  let max = 0, dc = 0; for (let i = 0; i < out.length; i++) { const x = Math.tanh(out[i] * drive); dc += (x - dc) * .0008; out[i] = x - dc; max = Math.max(max, Math.abs(out[i])); }
  const fade = Math.floor(sr * .03); for (let i = 0; i < out.length; i++) out[i] *= peak / (max || 1) * Math.min(1, (out.length - i) / fade); return out;
}

// crack: supersonic snap · blast: [volume, start Hz, end Hz, seconds] · body: [volume, from Hz, to Hz, seconds] · bolt: [seconds after the shot, volume, pitch] · tail: [volume, seconds, Hz]
const SHOTS = [
  { crack: .9, blast: [1.15, 7600, 620, .052], body: [1.15, 185, 58, .05], bolt: [[.034, .34, 1], [.066, .26, .82]], tail: [.3, .34, 1050], drive: 2.3 },              // VK-47
  { crack: .55, blast: [.95, 8800, 900, .034], body: [.85, 235, 88, .034], bolt: [[.024, .42, 1.25], [.047, .32, 1.05]], tail: [.17, .2, 1500], drive: 2 },               // MP5K
  { crack: 1.5, blast: [1.5, 6800, 330, .12], body: [1.6, 135, 36, .11], bolt: [], tail: [.62, .85, 640], drive: 3.1 },                                                 // M-98 Phantom
  { crack: .5, blast: [1.6, 4700, 300, .115], body: [1.7, 125, 38, .1], bolt: [], tail: [.46, .55, 520], drive: 3 },                                                    // M-12 Riot
  { crack: .85, blast: [1.3, 6200, 480, .066], body: [1.45, 155, 47, .066], bolt: [[.04, .4, .78], [.082, .32, .66]], tail: [.36, .42, 820], drive: 2.7 },              // M60 Titan
  { crack: .75, blast: [.85, 9200, 1050, .032], body: [.75, 265, 98, .03], bolt: [[.028, .4, 1.35], [.054, .3, 1.15]], tail: [.18, .24, 1500], drive: 1.9 },            // P-19
  { crack: 1.25, blast: [1.4, 7000, 420, .084], body: [1.45, 160, 44, .08], bolt: [[.012, .18, 1.1]], tail: [.46, .6, 760], drive: 2.8 },                               // .44 Revenant
  { crack: .8, blast: [1.02, 8300, 760, .042], body: [.98, 212, 70, .042], bolt: [[.027, .4, 1.14], [.054, .3, .95]], tail: [.24, .28, 1250], drive: 2.15 },             // ARX-250
];
export function gunshot(id, sr, seed = 1) {
  const s = SHOTS[id], r = randomiser(seed * 7919 + id * 131 + 1), len = .12 + s.tail[1] * 2.6, out = new Float32Array(Math.floor(len * sr));
  const snap = filter(sr, 'hp'), wide = filter(sr, 'lp', .8), air = filter(sr, 'bp', .5), rumble = filter(sr, 'lp', .7), [bv, b0, b1, bt] = s.blast, [tv, tt, tf] = s.tail, wob = 1 + r() * .06;
  add(out, sr, 0, .02, t => snap(r(), 3200) * s.crack * Math.exp(-t / .0022) * 1.6);
  add(out, sr, .0006, bt * 8, t => wide(r(), (b1 + (b0 - b1) * Math.exp(-t / (bt * .45))) * wob) * bv * Math.exp(-t / bt) * 1.7);
  thud(out, sr, .001, s.body[0], s.body[1] * wob, s.body[2], s.body[3]);
  for (const [at, vol, pitch] of s.bolt) clack(out, sr, r, at + r() * .0015, vol, pitch * wob);
  if (id === 3) { clack(out, sr, r, .3, .5, .62, .012); clack(out, sr, r, .43, .6, .74, .012); }        // pump
  if (id === 2) { clack(out, sr, r, .42, .34, .9, .01); clack(out, sr, r, .56, .3, .7, .012); clack(out, sr, r, .74, .4, .85, .01); } // bolt
  // The street answering back: a wash that darkens as it fades, plus a few hard reflections
  add(out, sr, .012, len, t => (air(r(), tf * (1 + 1.6 * Math.exp(-t / (tt * .3)))) * 1.5 + rumble(r(), 190) * 1.4) * tv * Math.min(1, t / .02) * Math.exp(-t / tt));
  const dry = out.slice(0, Math.floor(sr * .06)); for (const [d, v] of [[.057, .13], [.101, .09], [.163, .06]]) { let lp = 0; const at = Math.floor((d * (1 + tt * .4) + r() * .003) * sr); for (let i = 0; i < dry.length && at + i < out.length; i++) { lp += (dry[i] - lp) * .22; out[at + i] += lp * v * tt * 3; } }
  return finish(out, sr, s.drive, .92);
}

// heel: [volume, Hz, Hz, seconds] · slap: [volume, Hz, seconds] · grit: volume of loose bits · ring: resonances
const FLOORS = {
  stone: { heel: [.9, 150, 72, .016], slap: [.75, 1750, .011], grit: .2, ring: [] },
  wood: { heel: [1.1, 190, 98, .03], slap: [.45, 950, .013], grit: .06, ring: [[176, .5, .05], [318, .3, .035], [540, .14, .02]] },
  metal: { heel: [.7, 170, 90, .02], slap: [.6, 2600, .01], grit: .05, ring: [[287, .3, .13], [534, .24, .1], [911, .18, .075], [1630, .1, .05]] },
  soft: { heel: [.75, 110, 58, .03], slap: [.55, 620, .028], grit: .42, ring: [] },
};
export function footstep(kind, sr, seed = 1) {
  const f = FLOORS[kind], r = randomiser(seed * 4231 + kind.length * 977 + 3), out = new Float32Array(Math.floor(sr * .34)), wob = 1 + r() * .1, toe = .058 + r() * .012;
  for (const [at, v, p] of [[.002, 1, 1], [toe, .55, 1.28]]) {                                          // heel, then toe
    const slap = filter(sr, 'bp', .8); thud(out, sr, at, f.heel[0] * v, f.heel[1] * wob * p, f.heel[2] * p, f.heel[3]);
    add(out, sr, at, .12, t => slap(r(), f.slap[1] * wob * p) * f.slap[0] * v * 1.8 * Math.exp(-t / f.slap[2]) * Math.min(1, t * 2500));
    for (const [hz, vol, tau] of f.ring) add(out, sr, at, .33, t => Math.sin(TAU * hz * wob * t) * vol * v * Math.exp(-t / tau));
  }
  const g = filter(sr, 'bp', .7); let grain = 0; add(out, sr, .004, .16, t => { if (r() > .985) grain = .6 + Math.abs(r()); grain *= .992; return g(r() * grain, kind === 'soft' ? 2300 : 4200) * f.grit * 2.4 * Math.exp(-t / .055); });
  const c = filter(sr, 'bp', .6); add(out, sr, 0, .2, t => c(r(), 1300) * .05 * Math.sin(Math.PI * Math.min(1, t / .2)));  // clothes and straps
  return finish(out, sr, 1.3, .8);
}
/** part: 'out' magazine out, 'in' magazine in, 'bolt' charging handle, 'land', 'boom' */
export function handling(part, sr, seed = 1) {
  const r = randomiser(seed * 613 + part.length * 89 + 5), out = new Float32Array(Math.floor(sr * (part === 'boom' ? 2.4 : .42))), n = filter(sr, 'bp', .8);
  if (part === 'out') { clack(out, sr, r, 0, .5, 1.05); add(out, sr, .02, .12, t => n(r(), 2100 - t * 6000) * .5 * Math.sin(Math.PI * t / .12)); clack(out, sr, r, .13, .28, .7); }
  if (part === 'in') { add(out, sr, 0, .07, t => n(r(), 1500 + t * 9000) * .35 * t / .07); clack(out, sr, r, .07, .8, .62, .012); thud(out, sr, .07, .7, 240, 120, .016); clack(out, sr, r, .1, .3, 1.1); }
  if (part === 'bolt') { clack(out, sr, r, 0, .5, .9); add(out, sr, .01, .08, t => n(r(), 2600) * .35 * Math.exp(-t / .04)); clack(out, sr, r, .11, .95, .8, .012); thud(out, sr, .11, .5, 300, 150, .012); }
  if (part === 'land') { const l = filter(sr, 'bp', .8); thud(out, sr, 0, 1.2, 120, 48, .045); add(out, sr, 0, .2, t => l(r(), 900) * 1.2 * Math.exp(-t / .025)); clack(out, sr, r, .035, .14, .8); }
  if (part === 'boom') { const a = filter(sr, 'lp', .8), b = filter(sr, 'lp', .7), h = filter(sr, 'hp'); add(out, sr, 0, .03, t => h(r(), 2500) * 1.6 * Math.exp(-t / .004)); add(out, sr, 0, 1.4, t => a(r(), 240 + 4200 * Math.exp(-t / .07)) * 2.4 * Math.exp(-t / .2)); thud(out, sr, 0, 2, 105, 26, .24); add(out, sr, .03, 2.3, t => b(r(), 420) * 1.5 * Math.exp(-t / .55)); return finish(out, sr, 2.8, .95); }
  return finish(out, sr, 1.4, .8);
}
export const SURFACES = Object.keys(FLOORS);
