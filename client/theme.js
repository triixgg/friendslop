// The colour of the menus. style.css is written in the game's own purple: every tinted colour in it is a variable named after
// its original (--u-171126), and picking another colour moves them all to that hue. The logo and paint splashes are recoloured too.
import { brandPicture } from './modelfiles.js';
import { DEFAULTS, onSettings } from './settings.js';

const HOME = DEFAULTS.uiColor, ends = new Set(), base = [156, 29, 251];
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), hex = c => '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
/** Hue 0..6, saturation and lightness 0..1. */
function hsl([r, g, b]) { const hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo, l = (hi + lo) / 510; return [!d ? 0 : hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4, d ? d / (255 * (1 - Math.abs(2 * l - 1))) : 0, l]; }
function back([h, s, l]) { const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(h % 2 - 1)), m = l - c / 2; return [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(h) % 6].map(v => (v + m) * 255); }
export const readable = c => { const [r, g, b] = rgb(c); return r * .3 + g * .59 + b * .11 > 140 ? '#0d0a16' : '#ffffff'; };
let now = HOME;
/** One of the game's purples, moved to the chosen colour. Just as dark or light as it was. */
export function shade(color) { if (now === HOME) return color; const [h0, s0] = hsl(rgb(HOME)), [h1, s1] = hsl(rgb(now)), [h, s, l] = hsl(rgb(color)); return hex(back([(h - h0 + h1 + 6) % 6, Math.min(1, s * s1 / s0), l])); }
/** fn runs now and after every change of colour. */
export const onTheme = fn => { ends.add(fn); fn(); };

const names = []; for (const sheet of document.styleSheets) try { for (const r of sheet.cssRules) if (r.selectorText === ':root') for (const p of r.style) if (p.startsWith('--u-')) names.push(p); } catch { /* not ours */ }
const ART = { 'logo.webp': null, 'paint-l.webp': '--paint-l', 'paint-r.webp': '--paint-r' }, art = new Map(); let wait = 0;
/** Every pixel of the art is grey plus some amount of purple, so the purple part can be swapped for another colour. */
async function repaint() {
  const color = now, to = rgb(color), logo = document.querySelector('.brand img'), css = document.documentElement.style;
  for (const [name, slot] of Object.entries(ART)) {
    let url = brandPicture(name);
    if (color !== HOME) try {
      if (!art.has(name)) { const i = new Image(); i.src = url; await i.decode(); art.set(name, i); }
      const i = art.get(name), c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
      for (let q = 0; q < p.length; q += 4) { if (!p[q + 3]) continue; const lo = Math.min(p[q], p[q + 1], p[q + 2]), k = (Math.max(p[q], p[q + 1], p[q + 2]) - lo) / (base[2] - base[1]); if (k < .02) continue; const w = lo - k * base[1]; for (let j = 0; j < 3; j++) p[q + j] = w + k * to[j]; }
      g.putImageData(d, 0, 0); url = c.toDataURL('image/webp', .92);
    } catch { /* keeps its own purple */ }
    if (color !== now) return; // changed again while this was being painted
    if (!slot) { if (logo.src !== url) logo.src = url; } else if (color === HOME) css.removeProperty(slot); else css.setProperty(slot, `url("${url}")`);
  }
}
let first = true;
onSettings(s => {
  if (s.uiColor === now && !first) return; const same = s.uiColor === HOME && first; first = false; now = s.uiColor; if (same) return;
  const css = document.documentElement.style; css.setProperty('--acc', now); css.setProperty('--on-acc', readable(now)); for (const n of names) css.setProperty(n, rgb(shade('#' + n.slice(4))).join(' '));
  clearTimeout(wait); wait = setTimeout(repaint, art.size ? 90 : 0); for (const fn of ends) fn();
});
/** What the HUD is drawn in: the menu colour, unless it has colours of its own. */
export const hudColors = s => s.hudMatch ? [s.uiColor, shade(DEFAULTS.hudPanel)] : [s.hudColor, s.hudPanel];
