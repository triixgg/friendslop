// Mouse and keyboard to command bits and view angles.
import { B } from '../shared/sim.js';
import { ACTIONS, BASE, onSettings, settings } from './settings.js';

const held = new Set();                                       // physical inputs currently down
let map = new Map();                                          // input code -> action ids
let latched = 0;                                              // presses since the last command, so quick taps count
const toggles = { ads: false, crouch: false, sprint: false };
const byId = Object.fromEntries(ACTIONS.map(a => [a.id, a]));

export const input = { active: false, yaw: 0, pitch: 0, recoil: 0, recoilYaw: 0, zoomScale: 1, free: false, lock: false, eyes: false, edge: [0, 0], onAction: null, onUnlock: null };
const RAD = Math.PI / 180, LIMIT = 1.55;

onSettings(s => {
  map = new Map();
  for (const a of ACTIONS) for (const c of s.binds[a.id]) if (c) map.set(c, a.id);
  if (s.adsMode === 'hold') toggles.ads = false;
  if (s.crouchMode === 'hold') toggles.crouch = false;
});
const isHeld = id => settings.binds[id].some(c => c && held.has(c));

function press(code) {
  const id = map.get(code);
  if (!id) return false;
  if (id in toggles && settings[id + 'Mode'] === 'toggle') toggles[id] = !toggles[id];
  else latched |= byId[id].bit;
  input.onAction?.(id, true);
  return true;
}
function release(code) { held.delete(code); const id = map.get(code); if (id) input.onAction?.(id, false); }

addEventListener('keydown', e => {
  if (!input.active) return;
  if (e.code === 'Escape' && input.free) return stopFree();
  if (e.code !== 'Escape' && !/^F\d+$/.test(e.code)) e.preventDefault();
  if (e.repeat) return;
  held.add(e.code); press(e.code);
});
addEventListener('keyup', e => release(e.code));
addEventListener('mousedown', e => { if (!input.active) return; e.preventDefault(); held.add('Mouse' + e.button); press('Mouse' + e.button); });
addEventListener('mouseup', e => { if (input.active) e.preventDefault(); release('Mouse' + e.button); });
addEventListener('wheel', e => { if (!input.active) return; e.preventDefault(); const c = e.deltaY > 0 ? 'WheelDown' : 'WheelUp'; press(c); release(c); }, { passive: false });
addEventListener('contextmenu', e => { if (input.active || e.target.tagName === 'CANVAS') e.preventDefault(); });
addEventListener('blur', () => held.clear());
addEventListener('mousemove', e => {
  if (!input.active) return;
  const k = BASE * RAD * input.zoomScale;
  if (input.free) input.edge = [e.clientX, e.clientY].map((v, i) => { const f = v / (i ? innerHeight : innerWidth); return f < .08 ? f / .08 - 1 : f > .92 ? (f - .92) / .08 : 0; });
  input.yaw -= e.movementX * settings.sensX * k;
  const dy = -e.movementY * (settings.linkSens ? settings.sensX : settings.sensY) * k * (settings.invertY ? -1 : 1);
  // Pulling down against recoil uses up the kick first, so the view doesn't sink when recovery starts.
  if (dy < 0 && input.recoil > 0) { const eat = Math.min(input.recoil, -dy); input.recoil -= eat; input.pitch += dy + eat; }
  else input.pitch += dy;
  input.pitch = Math.max(-LIMIT, Math.min(LIMIT, input.pitch));
});

export function buttons() {
  let b = latched; latched = 0;
  if (!input.active) return 0;
  for (const a of ACTIONS) if (a.bit && !(a.id in toggles && settings[a.id + 'Mode'] !== 'hold') && isHeld(a.id)) b |= a.bit;
  if (toggles.ads) b |= B.ADS;
  if (toggles.crouch) b |= B.CROUCH;
  if (settings.sprintMode === 'auto' ? !isHeld('sprint') : toggles.sprint) b |= B.SPRINT; // on auto, the key walks
  if (settings.sprintMode === 'auto' && isHeld('sprint')) b &= ~B.SPRINT;
  if (toggles.crouch && b & B.JUMP) { toggles.crouch = false; b &= ~B.CROUCH; }
  return b;
}
export function view() {
  return { yaw: Math.fround(input.yaw + input.recoilYaw), pitch: Math.fround(Math.max(-LIMIT, Math.min(LIMIT, input.pitch + input.recoil))) };
}
export function setView(yaw) { input.yaw = yaw; input.pitch = 0; input.recoil = input.recoilYaw = 0; }

/** For frames that refuse to capture the mouse: look with plain mouse movement, and keep turning at the edges. */
export function startFree() { input.free = input.active = true; input.edge = [0, 0]; document.body.classList.add('free'); }
function stopFree() { input.free = input.active = false; input.edge = [0, 0]; held.clear(); toggles.ads = toggles.crouch = false; document.body.classList.remove('free'); input.onUnlock?.(); }
export function unlock() { if (input.free) stopFree(); else document.exitPointerLock?.(); }
export function edgeTurn(dt) { if (!input.free || !input.active) return; input.yaw -= input.edge[0] * 3.2 * dt * input.zoomScale; input.pitch = Math.max(-LIMIT, Math.min(LIMIT, input.pitch - input.edge[1] * 1.4 * dt * input.zoomScale)); }

export async function lock(canvas) {
  try {
    if (settings.rawInput) {
      try { await canvas.requestPointerLock({ unadjustedMovement: true }); return true; }
      catch (e) { if (e.name !== 'NotSupportedError') throw e; }
    }
    await canvas.requestPointerLock();
    return true;
  } catch { return false; }                                   // browsers refuse for about a second after Esc
}
export function goFullscreen() {
  if (document.fullscreenElement) return document.exitFullscreen();
  // While fullscreen, Chrome lets us have Ctrl+W and friends, so Ctrl is safe to slide with.
  return document.documentElement.requestFullscreen().then(() => navigator.keyboard?.lock?.()).catch(() => {});
}
document.addEventListener('pointerlockchange', () => {
  if (input.free) return;
  const on = !!document.pointerLockElement;
  if (input.active && !on) { input.active = false; held.clear(); toggles.ads = toggles.crouch = false; input.onUnlock?.(); }
  else input.active = on;
});
