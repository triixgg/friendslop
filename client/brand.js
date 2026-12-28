// The game's logo, the crown on its own, and its colours. The logo and paint pictures live in assets/brand.
import { brandPicture } from './modelfiles.js';

export const PURPLE = '#9c1dfb', INK = '#0d0a16', WHITE = '#f6f3fb', GREY = '#cfcfcf';
/** The brush crown, drawn in a 700 x 680 box. The same shape is in icon.svg and style.css. */
export const CROWN = 'M439 61c-11 4-21 20-43 73l-58 143c-24 62-28 69-36 69s-42-24-79-55l-28-23c-11-10-53-49-86-82-33-32-43-37-55-31-17 9-14 24 18 112l17 40c5 8 9 16 15 34l10 23c6 12 6 12 6 19 0 9 0 11 20 67l14 39c16 55 21 62 39 50q6-5 14-8c24-13 24-20-2-88l-29-76c-14-40-13-41 29-13 35 23 93 56 106 61 34 10 52-3 69-49l43-114c18-48 20-48 33-6a2008 2008 0 0 0 48 139c7 21 7 22 25 22 12 1 12 1 18-6 15-16 15-23 5-55l-25-78-19-66-24-94c-7-31-7-31-17-37l-10-8q-8-5-18-2m170 335-23 6c-29 8-33 9-39 9q-6-1-11 3-10 7-37 16a2771 2771 0 0 0-241 102c-24 11-89 44-93 47-11 8-10 34 1 44 12 10 22 8 66-10a3744 3744 0 0 1 382-137c16-5 16-6 23-22l10-23c7-16 6-19-4-31q-9-10-34-4';
let shape = null;
/** Draws the crown centred on x, y, s tall. */
export function crown(g, x, y, s, color) { shape ??= new Path2D(CROWN); g.save(); g.translate(x, y); g.scale(s / 580, s / 580); g.translate(-347, -344); g.fillStyle = color; g.fill(shape); g.restore(); }
/** The crosshair from behind the logo, r from the middle to the ring. */
export function scope(g, x, y, r, color) {
  g.save(); g.translate(x, y); g.rotate(-.13); g.strokeStyle = g.fillStyle = color; g.lineWidth = r * .15; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke();
  for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.fillRect(r * .72, -r * .075, r * .56, r * .15); g.fillRect(r * .1, -r * .03, r * .24, r * .06); } g.beginPath(); g.arc(0, 0, r * .07, 0, 7); g.fill(); g.restore();
}
let logo = null;
/** Resolves once the logo can be drawn. A missing file only means plain lettering on the arena's screens. */
export const logoReady = async () => { if (logo) return; const i = new Image(); i.src = brandPicture('logo.webp'); try { await i.decode(); logo = i; } catch { /* stays plain */ } };
/** Draws the logo centred on x, y, h tall. */
export function drawLogo(g, x, y, h) {
  if (logo) { const w = h * logo.naturalWidth / logo.naturalHeight; g.drawImage(logo, x - w / 2, y - h / 2, w, h); return; }
  g.save(); g.font = `800 ${h * .5}px Saira, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = WHITE; g.fillText('friendslop', x, y); g.restore();
}
