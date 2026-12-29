import { B } from '../shared/sim.js';

// One mouse count turns the view by sens * BASE degrees: the same scale CS2 and Apex use.
export const BASE = 0.022;
export const SCALES = { 'CS2 / Apex': 0.022, 'Valorant': 0.07, 'Overwatch 2': 0.0066 };

export const ACTIONS = [
  ['forward', 'Move forward', B.FWD, ['KeyW']], ['back', 'Move back', B.BACK, ['KeyS']], ['left', 'Move left', B.LEFT, ['KeyA']], ['right', 'Move right', B.RIGHT, ['KeyD']],
  ['jump', 'Jump / mantle', B.JUMP, ['Space', 'WheelDown']], ['crouch', 'Crouch / slide', B.CROUCH, ['KeyC']], ['sprint', 'Sprint', B.SPRINT, ['ShiftLeft']], ['quiet', 'Silent walk (hold)', B.QUIET, ['ControlLeft']],
  ['fire', 'Fire', B.FIRE, ['Mouse0']], ['ads', 'Aim down sights', B.ADS, ['Mouse2']], ['reload', 'Reload', B.RELOAD, ['KeyR']],
  ['melee', 'Melee', B.MELEE, ['KeyV', 'Mouse3']], ['nade', 'Take out grenade', B.NADE, ['KeyG', 'Mouse4']],
  ['slot1', 'Primary weapon', B.SLOT1, ['Digit1']], ['slot2', 'Secondary weapon', B.SLOT2, ['Digit2']], ['swap', 'Swap weapon', B.SWAP, ['KeyQ']],
  ['use', 'Plant / defuse bomb', B.USE, ['KeyF']],
  ['scores', 'Scoreboard', 0, ['Tab']], ['loadout', 'Change loadout', 0, ['KeyB']],
].map(([id, label, bit, def]) => ({ id, label, bit, def }));

export const DEFAULTS = {
  name: '', rules: {}, // rules: what you last picked as host, used for your next lobby
  sensX: 1.5, sensY: 1.5, linkSens: true, adsSens: 1, scopeSens: 1, adsScale: 'fov', invertY: false, rawInput: true, dpi: 800,
  adsMode: 'hold', crouchMode: 'hold', sprintMode: 'auto',
  fov: 103, adsFov: true, renderScale: 1, autoScale: true, shadows: true, detail: 'high', antialias: true, bob: 0.6, camo: true, showFps: true, dmgNumbers: true, mapShow: true, mapZoom: 5, mapCenter: true, mapTurn: false,
  uiColor: '#9c1dfb', hudMatch: true, // hudMatch: the HUD takes the menu colour
  hudColor: '#9c1dfb', hudText: '#ffffff', hudPanel: '#140e2a', hudScale: 1, hudOpacity: 1, foeOpacity: 1, mateOpacity: 1,
  crossColor: '#ffffff', crossSize: 6, crossGap: 4, crossWidth: 2, crossDot: false, crossOutline: true, crossSpread: true,
  volume: 0.6, gunsMine: 1, gunsFar: 1, stepsMine: 1, stepsFar: 1, blasts: 1, moves: 1, alerts: 1, hurtVolume: 1, killVolume: 0.8, menuVolume: 0.6, hitVolume: 0.8, hitSound: 'tok',
  primary: 1, secondary: 5, reticle: '#ff4a3d', reticleSize: 1,
  sights: { 0: 'holo', 1: 'dot', 3: 'iron', 4: 'holo', 5: 'iron', 6: 'iron', 7: 'dot' },
  skins: { 0: 'crown', 1: 'crown', 2: 'crown', 3: 'crown', 4: 'crown', 5: 'crown', 6: 'crown', 7: 'crown' },
  optics: { 0: 'none', 1: 'none', 3: 'none', 4: 'none', 5: 'none', 6: 'none', 7: 'none' },               // the camo on the holo or red dot itself
};
const KEY = 'friendslop.settings.v1';
const defBinds = () => Object.fromEntries(ACTIONS.map(a => [a.id, [a.def[0] ?? null, a.def[1] ?? null]]));

export const settings = { ...DEFAULTS, sights: { ...DEFAULTS.sights }, skins: { ...DEFAULTS.skins }, optics: { ...DEFAULTS.optics }, binds: defBinds() };
try {
  const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
  for (const k of Object.keys(DEFAULTS)) if (typeof saved[k] === typeof DEFAULTS[k]) settings[k] = ['sights', 'skins', 'optics'].includes(k) ? { ...DEFAULTS[k], ...saved[k] } : saved[k];
  for (const a of ACTIONS) if (Array.isArray(saved.binds?.[a.id])) settings.binds[a.id] = saved.binds[a.id].slice(0, 2);
  // Settings from before silent walk: it takes left Ctrl over from crouch's old spare key, but never from a key someone picked themselves.
  if (saved.binds && !saved.binds.quiet) { const c = settings.binds.crouch; if (c[0] === 'KeyC' && c[1] === 'ControlLeft') c[1] = null; if (Object.entries(settings.binds).some(([id, l]) => id !== 'quiet' && l.includes('ControlLeft'))) settings.binds.quiet = [null, null]; }
} catch { /* unreadable settings fall back to defaults */ }

const listeners = new Set();
export const onSettings = fn => { listeners.add(fn); fn(settings); };
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private mode */ }
  for (const fn of listeners) fn(settings);
}
export function resetBinds() { settings.binds = defBinds(); save(); }
export function resetAll() { const { name, rules } = settings; Object.assign(settings, DEFAULTS, { name, rules, sights: { ...DEFAULTS.sights }, skins: { ...DEFAULTS.skins }, optics: { ...DEFAULTS.optics } }); resetBinds(); }

/** Bind an input to an action slot, taking it off whatever used it before. Returns that action's label. */
export function bind(id, slot, code) {
  let lost = null;
  if (code) for (const a of ACTIONS) settings.binds[a.id] = settings.binds[a.id].map((c, i) => {
    if (c !== code || (a.id === id && i === slot)) return c;
    if (a.id !== id) lost = a.label;
    return null;
  });
  settings.binds[id][slot] = code;
  save();
  return lost;
}
export function keyName(code) {
  if (!code) return '—';
  const m = { Mouse0: 'Left click', Mouse1: 'Middle click', Mouse2: 'Right click', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5', WheelUp: 'Wheel up', WheelDown: 'Wheel down', Space: 'Space', ShiftLeft: 'L Shift', ShiftRight: 'R Shift', ControlLeft: 'L Ctrl', ControlRight: 'R Ctrl', AltLeft: 'L Alt', AltRight: 'R Alt' };
  return m[code] ?? code.replace(/^Key|^Digit/, '').replace(/^Arrow/, '').replace(/^Numpad/, 'Num ');
}
export const cm360 = sens => 360 / (sens * BASE) / settings.dpi * 2.54;
