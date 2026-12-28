import { RULES } from '../shared/rules.js';
import { WEAPONS, PRIMARIES, SECONDARIES } from '../shared/weapons.js';
import { SIGHTS } from './models.js';
import { MAPS } from '../shared/maps.js';
import { ACTIONS, SCALES, BASE, bind, cm360, keyName, resetAll, resetBinds, save, settings } from './settings.js';
import { $, el } from './hud.js';

// ---- Settings
const S = (key, label, min, max, step, unit = '') => ({ key, label, min, max, step, unit });
const T = (key, label) => ({ key, label, bool: true });
const P = (key, label, options) => ({ key, label, options });
const HT = [['hold', 'Hold'], ['toggle', 'Toggle']];
const TABS = {
  Mouse: [
    S('sensX', 'Sensitivity', .01, 10, .001), T('linkSens', 'Same sensitivity up and down'), { ...S('sensY', 'Vertical sensitivity', .01, 10, .001), when: s => !s.linkSens },
    S('adsSens', 'Aiming multiplier', .05, 3, .01, '×'), S('scopeSens', 'Sniper scope multiplier', .05, 3, .01, '×'),
    P('adsScale', 'Aiming scales with', [['fov', 'Zoom level'], ['flat', 'Nothing (multiplier only)']]), T('invertY', 'Invert vertical look'), T('rawInput', 'Raw input (no mouse acceleration)'),
    S('dpi', 'Mouse DPI (only for cm/360)', 100, 6400, 50), { custom: sensTools },
  ],
  Keybinds: [P('sprintMode', 'Sprint', [['auto', 'Automatic (key walks)'], ...HT]), P('crouchMode', 'Crouch and slide', HT), P('adsMode', 'Aim down sights', HT), { custom: bindTable }],
  Crosshair: [{ custom: crossPreview }, { key: 'crossColor', label: 'Colour', color: true }, { key: 'reticle', label: 'Aiming reticle colour', color: true }, S('crossSize', 'Length', 0, 30, 1), S('crossGap', 'Gap', 0, 30, 1), S('crossWidth', 'Thickness', 1, 8, 1), T('crossDot', 'Centre dot'), T('crossOutline', 'Outline'), T('crossSpread', 'Open up with weapon spread')],
  Video: [S('fov', 'Field of view', 70, 125, 1, '°'), T('adsFov', 'Zoom in when aiming'), S('renderScale', 'Render scale', .4, 1.5, .05, '×'), T('shadows', 'Shadows'), T('antialias', 'Antialiasing (after reload)'), S('bob', 'Weapon bob', 0, 1, .05), S('sway', 'Weapon sway when turning (hip only)', 0, 1.5, .05), T('dmgNumbers', 'Enemy health and damage'), T('showFps', 'Show FPS and ping')],
  Sound: [S('volume', 'Volume', 0, 1, .01), S('hitVolume', 'Hit sounds', 0, 1, .01)],
};
let tab = 'Mouse', capture = null;

function row(o, redraw) {
  const r = el('label', 'row'); r.append(el('span', '', o.label));
  if (o.bool) { const i = el('input'); i.type = 'checkbox'; i.checked = settings[o.key]; i.onchange = () => { settings[o.key] = i.checked; save(); redraw(); }; r.append(i); }
  else if (o.color) { const i = el('input'); i.type = 'color'; i.value = settings[o.key]; i.oninput = () => { settings[o.key] = i.value; save(); }; r.append(i); }
  else if (o.options) { const i = el('select'); for (const [v, t] of o.options) i.append(new Option(t, v, false, settings[o.key] === v)); i.onchange = () => { settings[o.key] = i.value; save(); redraw(); }; r.append(i); }
  else {
    const a = el('input'), b = el('input'), box = el('div', 'pair'); a.type = 'range'; b.type = 'number'; for (const i of [a, b]) { i.min = o.min; i.max = o.max; i.step = o.step; i.value = settings[o.key]; } b.step = 'any'; a.setAttribute('aria-label', o.label);
    const put = (v, from) => { v = Math.min(o.max, Math.max(o.min, v)); if (!Number.isFinite(v)) return; settings[o.key] = v; if (from !== a) a.value = v; if (from !== b) b.value = v; save(); document.dispatchEvent(new Event('sens')); };
    a.oninput = () => put(+a.value, a); b.oninput = () => { if (b.value !== '' && +b.value >= o.min) put(+b.value, b); }; b.onchange = () => { put(b.value === '' ? settings[o.key] : +b.value); }; box.append(a, b, el('small', '', o.unit)); r.append(box);
  }
  return r;
}
function sensTools() {
  const box = el('div', 'tools'), out = el('p'), line = el('div', 'inline'), pick = el('select'), val = el('input'), go = el('button', '', 'Convert');
  const show = () => { out.textContent = `A full turn takes ${cm360(settings.sensX).toFixed(1)} cm of mouse movement at ${settings.dpi} DPI.`; }; show(); document.addEventListener('sens', show);
  for (const [n, v] of Object.entries(SCALES)) pick.append(new Option(n, v)); val.type = 'number'; val.step = 'any'; val.placeholder = 'Your sensitivity there'; val.setAttribute('aria-label', 'Sensitivity in the other game');
  go.onclick = () => { if (+val.value > 0) { settings.sensX = settings.sensY = Math.min(10, +(+val.value * +pick.value / BASE).toFixed(4)); save(); drawSettings(); } };
  line.append(el('span', '', 'Copy from'), pick, val, go); box.append(out, line); return box;
}
function bindTable() {
  const box = el('div', 'binds'), note = el('p', 'note', 'Click a slot, then press any key, mouse button or wheel direction. Esc cancels, Backspace clears.');
  for (const a of ACTIONS) { const r = el('div', 'row'); r.append(el('span', '', a.label)); const p = el('div', 'pair'); for (const i of [0, 1]) { const b = el('button', 'key', keyName(settings.binds[a.id][i])); b.setAttribute('aria-label', `${a.label}, slot ${i + 1}: ${b.textContent}`); b.onclick = () => { if (capture) return; b.textContent = 'Press…'; b.classList.add('on'); setTimeout(() => { capture = { id: a.id, i, note }; }, 0); }; p.append(b); } r.append(p); box.append(r); }
  const rs = el('button', '', 'Reset keybinds'); rs.onclick = () => { resetBinds(); drawSettings(); }; box.append(note, rs); return box;
}
function crossPreview() { const b = el('div', 'preview'), c = $('cross').cloneNode(true); c.removeAttribute('id'); c.hidden = false; c.style.opacity = 1; const sync = () => { if (!c.isConnected) return; c.style.cssText = $('cross').style.cssText; c.style.opacity = 1; c.className = $('cross').className; c.style.setProperty('--g', settings.crossGap + 'px'); requestAnimationFrame(sync); }; requestAnimationFrame(sync); b.append(c); return b; }
function finish(code) {
  const { id, i } = capture; capture = null; const lost = code === undefined ? null : bind(id, i, code); drawSettings(); if (lost) $('settings-body').querySelector('.note').textContent = `That was already used for "${lost}", so it has been moved here.`;
}
addEventListener('keydown', e => { if (!capture) return; e.preventDefault(); e.stopImmediatePropagation(); finish(e.code === 'Escape' ? undefined : e.code === 'Backspace' ? null : e.code); }, true);
addEventListener('mousedown', e => { if (!capture) return; e.preventDefault(); e.stopImmediatePropagation(); finish('Mouse' + e.button); }, true);
addEventListener('wheel', e => { if (!capture) return; e.preventDefault(); finish(e.deltaY > 0 ? 'WheelDown' : 'WheelUp'); }, { capture: true, passive: false });
addEventListener('contextmenu', e => { if (!$('settings').hidden) e.preventDefault(); });
function drawSettings() {
  const top = $('settings-body').scrollTop;
  $('tabs').replaceChildren(...Object.keys(TABS).map(t => { const b = el('button', t === tab ? 'on' : '', t); b.onclick = () => { tab = t; drawSettings(); $('settings-body').scrollTop = 0; }; return b; }));
  $('settings-body').replaceChildren(...TABS[tab].filter(o => !o.when || o.when(settings)).map(o => o.custom ? o.custom() : row(o, drawSettings))); $('settings-body').scrollTop = top;
}
export function openSettings() { $('settings').hidden = false; drawSettings(); }
export function closeSettings() { capture = null; $('settings').hidden = true; }
$('settings-close').onclick = closeSettings;
let sure = 0;
$('settings-reset').onclick = e => {                          // click twice: embedded pages can't show confirm()
  if (Date.now() - sure > 3000) { sure = Date.now(); e.target.textContent = 'Click again to reset everything'; setTimeout(() => { e.target.textContent = 'Reset everything'; }, 3000); return; }
  sure = 0; e.target.textContent = 'Reset everything'; resetAll(); drawSettings();
};

// ---- Loadout picker, used in the lobby and mid-match
export function drawLoadout(box, onPick) {
  const col = (ids, key, title) => { const d = el('div', 'guns'); d.append(el('h3', '', title)); for (const id of ids) { const w = WEAPONS[id], b = el('button', settings[key] === id ? 'gun on' : 'gun'); b.append(el('b', '', w.name), el('small', '', `${w.kind} · ${w.pellets > 1 ? w.pellets + '×' : ''}${w.dmg} dmg · ${w.rpm} rpm · ${w.mag} rounds`)); b.setAttribute('aria-pressed', settings[key] === id); b.onclick = () => { settings[key] = id; save(); onPick(); drawLoadout(box, onPick); }; d.append(b); }
    const id = settings[key];
    if (!WEAPONS[id].scope) { const r = el('div', 'inline sights'); r.append(el('span', '', `${WEAPONS[id].name} sight`)); for (const [k, t] of SIGHTS) { const b = el('button', settings.sights[id] === k ? 'on' : '', t); b.setAttribute('aria-pressed', settings.sights[id] === k); b.onclick = () => { settings.sights[id] = k; save(); drawLoadout(box, onPick); }; r.append(b); } d.append(r); }
    return d;
  };
  box.replaceChildren(col(PRIMARIES, 'primary', 'Primary'), col(SECONDARIES, 'secondary', 'Secondary'));
}

// ---- Lobby
export function drawLobby(l, me, send) {
  const host = l.host === me, can = host && !l.playing; $('code').textContent = l.code;
  $('teams').replaceChildren(...[0, 1].map(t => {
    const d = el('div', 'team'), on = l.members.filter(m => m.team === t); d.dataset.team = t; d.append(el('h3', '', t ? 'Coral team' : 'Teal team'));
    for (let i = 0; i < l.rules.size; i++) { const m = on[i], r = el('div', m ? 'seat' : 'seat empty'); if (m) { r.append(el('span', '', m.name + (m.id === me ? ' (you)' : ''))); if (m.id === l.host) r.append(el('small', '', 'Host')); else if (host) { const k = el('button', 'link', 'Remove'); k.onclick = () => send({ t: 'kick', id: m.id }); r.append(k); } } else if (!l.playing && l.members.find(x => x.id === me)?.team !== t) { const j = el('button', 'link', 'Switch to this team'); j.onclick = () => send({ t: 'team', team: t }); r.append(j); } else r.append(el('span', '', l.rules.fillBots ? 'Bot' : 'Open seat')); d.append(r); }
    return d;
  }));
  const active = document.activeElement?.dataset?.rule;
  $('rules').replaceChildren(...Object.entries(RULES).filter(([k, r]) => (!r.only || r.only === l.rules.mode) && (k !== 'botSkill' || l.rules.fillBots)).map(([k, r]) => {
    const row = el('label', 'row'); row.append(el('span', '', r.label)); let i; const v = l.rules[k], put = value => send({ t: 'rule', key: k, value });
    if (r.type === 'bool') { i = el('input'); i.type = 'checkbox'; i.checked = v; i.onchange = () => put(i.checked); }
    else if (r.type === 'pick') { i = el('select'); r.options.forEach(([ov, t], n) => i.append(new Option(t, n, false, ov === v))); i.onchange = () => put(r.options[+i.value][0]); }
    else { i = el('input'); i.type = 'number'; i.min = r.min; i.max = r.max; i.step = r.step; i.value = v; i.onchange = () => { put(+i.value); }; }
    i.disabled = !can; i.dataset.rule = k; row.append(i); return row;
  }));
  if (active) $('rules').querySelector(`[data-rule="${active}"]`)?.focus();
  const m = MAPS[l.rules.map]; $('map-blurb').textContent = `${m.blurb} Best for ${m.size}.`; drawMap($('map-plan'), m);
  $('start').hidden = !host; $('start').disabled = l.playing; $('wait').hidden = host; $('wait').textContent = 'Waiting for the host to start the match.';
}
function drawMap(c, m) {
  const g = c.getContext('2d'), k = c.width / 66; g.fillStyle = '#10212b'; g.fillRect(0, 0, c.width, c.height);
  for (const s of m.solids.filter(s => !s.clip && s.y0 < 4).sort((a, b) => a.y1 - b.y1)) { const v = Math.max(0, Math.min(1, (s.y1 + 3) / 9)); g.fillStyle = `hsl(196 24% ${16 + v * 52}%)`; g.fillRect(c.width / 2 + s.x0 * k, c.height / 2 + s.z0 * k, (s.x1 - s.x0) * k, (s.z1 - s.z0) * k); }
  m.spawns.forEach((l, t) => { g.fillStyle = t ? '#f2785c' : '#2fb8a6'; for (const [x, , z] of l) { g.beginPath(); g.arc(c.width / 2 + x * k, c.height / 2 + z * k, 3.5, 0, 7); g.fill(); } });
}
