import { RULES, TEAMS } from '../shared/rules.js';
import { WEAPONS, PRIMARIES, SECONDARIES } from '../shared/weapons.js';
import { HITS, sfx } from './audio.js';
import { SIGHTS } from './models.js';
import { MAPS } from '../shared/maps.js';
import { ACTIONS, SCALES, BASE, bind, cm360, keyName, resetAll, resetBinds, save, settings } from './settings.js';
import { $, el } from './hud.js';

// ---- Settings: a full-screen page with a tab per topic, stepper rows, and a panel explaining the row you're on
const S = (key, label, min, max, step, unit, about) => ({ key, label, min, max, step, unit, about });
/** A volume slider that plays an example when you let go. */
const V = (key, label, about, preview) => ({ ...S(key, label, 0, 1, .01, '', about + ' Let go of the slider to hear it.'), preview });
const near = (d = 4) => sfx.ahead(d);
const T = (key, label, about) => ({ key, label, about, options: [[true, 'On'], [false, 'Off']] });
const P = (key, label, options, about) => ({ key, label, options, about });
const H = title => ({ title });
const HT = [['hold', 'Hold'], ['toggle', 'Toggle']];
const TABS = {
  Video: ['M3 5h18v11H3zM8 20h8M12 16v4', [
    H('Display'), S('fov', 'Field of view', 70, 125, 1, '°', 'How wide you see. Higher shows more to the sides and makes everything look smaller and faster.'), T('adsFov', 'Zoom in when aiming', 'Narrows the view when you aim down sights. The sniper scope always zooms.'),
    H('Graphics'), S('renderScale', 'Render scale', .4, 1.5, .05, '×', 'Resolution the game draws at. Lower this first if the game feels slow.'), T('autoScale', 'Automatic resolution', 'Draws a little smaller when the game can’t keep up 55 frames a second, so it stays smooth. Turn it off to always use the full render scale.'), P('detail', 'Graphics quality', [['high', 'High'], ['medium', 'Medium'], ['low', 'Low']], 'High has everything: soft contact shadows, glow, reflections and realistic materials. Medium leaves out the contact shadows. Low keeps the same walls and cover but draws much less. Applies from the next match.'), T('shadows', 'Shadows', 'Shadows cast by the map.'), T('antialias', 'Antialiasing', 'Smooths jagged edges. Takes effect after reloading the page.'),
    H('Camera and gun'), S('bob', 'Weapon bob', 0, 1, .05, '', 'How much the gun moves with your steps.')]],
  HUD: ['M4 5h16v14H4zM4 9h16M8 13h4', [H('On screen'), T('dmgNumbers', 'Enemy health and damage', 'Shows a health bar and running damage beside anyone you hit.'), T('showFps', 'FPS and ping', 'Frame rate and connection delay in the top left corner.')]],
  Sensitivity: ['M12 3a6 6 0 0 1 6 6v6a6 6 0 0 1-12 0V9a6 6 0 0 1 6-6zM12 3v6', [
    H('Mouse'), S('sensX', 'Sensitivity', .01, 10, .001, '', 'How far you turn for a given mouse movement. Type a number for an exact value.'), T('linkSens', 'Same up and down', 'Turn off to set vertical sensitivity on its own.'), { ...S('sensY', 'Vertical sensitivity', .01, 10, .001, '', 'How far you look up and down for a given mouse movement.'), when: s => !s.linkSens },
    H('Aiming'), S('adsSens', 'Aiming multiplier', .05, 3, .01, '×', 'Sensitivity while aiming down sights, compared with the hip.'), S('scopeSens', 'Sniper scope multiplier', .05, 3, .01, '×', 'Sensitivity while looking through the sniper scope.'), P('adsScale', 'Scale with zoom', [['fov', 'On'], ['flat', 'Off']], 'On keeps on-screen speed the same when the view zooms in. Off uses only the multipliers above.'),
    H('Input'), T('invertY', 'Invert vertical look', 'Push the mouse forward to look down.'), T('rawInput', 'Raw input', 'Ignores your system’s mouse acceleration.'), S('dpi', 'Mouse DPI', 100, 6400, 50, '', 'Only used to work out centimetres per turn. It never changes your aim.'), { custom: sensTools }]],
  Keybinds: ['M3 7h18v10H3zM7 11h.01M11 11h.01M15 11h.01M8 14h8', [H('How keys behave'), P('sprintMode', 'Sprint', [['auto', 'Automatic'], ...HT], 'Automatic always sprints, and the sprint key makes you walk instead.'), P('crouchMode', 'Crouch and slide', HT, 'Hold keeps you low while the key is down. Toggle switches with each press.'), P('adsMode', 'Aim down sights', HT, 'Hold aims while the button is down. Toggle switches with each press.'), H('Keys'), { custom: bindTable }]],
  Crosshair: ['M12 3v6M12 15v6M3 12h6M15 12h6', [{ custom: crossPreview }, H('Colour'), { key: 'crossColor', label: 'Crosshair', color: true, about: 'Colour of the hip-fire crosshair.' }, { key: 'reticle', label: 'Sight reticle', color: true, about: 'Colour of the glowing mark inside the holo and red dot.' },
    H('Shape'), S('crossSize', 'Length', 0, 30, 1, 'px', 'Length of each line.'), S('crossGap', 'Gap', 0, 30, 1, 'px', 'Space between the lines and the centre.'), S('crossWidth', 'Thickness', 1, 8, 1, 'px', 'Thickness of each line.'), T('crossDot', 'Centre dot', 'Adds a dot in the exact centre.'), T('crossOutline', 'Outline', 'A dark edge that keeps the crosshair visible on bright walls.'), T('crossSpread', 'Open with spread', 'The gap widens to show how far shots can stray.')]],
  Audio: ['M4 10v4h4l5 4V6L8 10zM17 9a4 4 0 0 1 0 6', [
    H('Game volume'), V('volume', 'All game sounds', 'Turns everything in a match up or down together. Menu clicks are not affected.', () => sfx.try('shot', 1)),
    H('Guns and explosions'), V('gunsMine', 'Your gun', 'Your own shots.', () => sfx.try('shot', 1)), V('gunsFar', 'Other players’ guns', 'Shots from teammates and enemies. They still get quieter with distance.', () => sfx.try('shot', 0, near())), V('blasts', 'Explosions', 'Grenades and the bomb going off.', () => sfx.try('boom', near(9))),
    H('Footsteps and movement'), V('stepsMine', 'Your footsteps', 'Your own steps. Turn these down to hear others more easily.', () => sfx.try('step', null, 'metal')), V('stepsFar', 'Other players’ footsteps', 'Steps from teammates and enemies.', () => sfx.try('step', near(), 'metal')), V('moves', 'Reloads and movement', 'Reloading, switching weapons, jumping, landing, climbing and melee.', () => sfx.try('reload')),
    H('Hits and alerts'), { ...P('hitSound', 'Hit marker sound', HITS.map(([v, n]) => [v, n]), 'What you hear when you land a shot. Headshots play it higher. Changing it plays a preview.'), preview: sfx.tryHit }, V('hitVolume', 'Hit marker', 'How loud the hit marker is. Gunfire never drowns it out.', sfx.tryHit), V('killVolume', 'Kill chime', 'The two notes when you get a kill.', () => sfx.try('kill')), V('hurtVolume', 'Getting hit', 'The thud when someone hits you.', () => sfx.try('hurt')), V('alerts', 'Countdown and bomb', 'Round countdown, planting, defusing and the ticking bomb.', () => sfx.try('planted')),
    H('Menus'), V('menuVolume', 'Menu clicks', 'Clicks in the menus. This has its own volume and is separate from everything in a match.', () => sfx.menu())]]
};
let tab = 'Video', capture = null;

function row(o, redraw) {
  if (o.title) return el('h3', 'group', o.title);
  const r = el('div', 'row set'), tell = () => { $('about-name').textContent = o.label; $('about-text').textContent = o.about ?? ''; for (const x of r.parentElement?.children ?? []) x.classList.toggle('at', x === r); }; r.addEventListener('pointerenter', tell); r.addEventListener('focusin', tell); r.append(el('span', '', o.label));
  const box = el('div', 'control'), set = v => { settings[o.key] = v; save(); }; r.append(box);
  if (o.color) { const i = el('input'); i.type = 'color'; i.value = settings[o.key]; i.setAttribute('aria-label', o.label); i.oninput = () => set(i.value); box.append(i); }
  else if (o.options) {
    const n = o.options.findIndex(([v]) => v === settings[o.key]), go = d => { set(o.options[(n + d + o.options.length) % o.options.length][0]); redraw(o.key, d); o.preview?.(); }, bt = (t, d, name) => { const b = el('button', 'step', t); b.dataset.focus = o.key + d; b.setAttribute('aria-label', `${o.label}: ${name}`); b.onclick = () => go(d); return b; };
    const mid = el('button', 'value', o.options[Math.max(0, n)][1]); mid.dataset.focus = o.key + 0; mid.setAttribute('aria-label', `${o.label}: ${mid.textContent}. Press to change`); mid.onclick = () => go(1); const pips = el('i', 'pips'); o.options.forEach((_, i) => pips.append(el('b', i === n ? 'on' : ''))); mid.append(pips); box.append(bt('‹', -1, 'previous'), mid, bt('›', 1, 'next'));
  } else {
    const a = el('input'), b = el('input'); a.type = 'range'; b.type = 'number'; for (const i of [a, b]) { i.min = o.min; i.max = o.max; i.step = o.step; i.value = settings[o.key]; i.setAttribute('aria-label', o.label); } b.step = 'any';
    const fill = () => a.style.setProperty('--f', (settings[o.key] - o.min) / (o.max - o.min) * 100 + '%'); fill();
    const put = (v, from) => { v = Math.min(o.max, Math.max(o.min, v)); if (!Number.isFinite(v)) return; settings[o.key] = v; if (from !== a) a.value = v; if (from !== b) b.value = v; fill(); save(); document.dispatchEvent(new Event('sens')); };
    a.oninput = () => put(+a.value, a); b.oninput = () => { if (b.value !== '' && +b.value >= o.min) put(+b.value, b); }; a.onchange = () => o.preview?.(); b.onchange = () => { put(b.value === '' ? settings[o.key] : +b.value); o.preview?.(); }; box.append(a, b, el('small', '', o.unit));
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
  for (const a of ACTIONS) { const r = el('div', 'row set'); r.append(el('span', '', a.label)); const p = el('div', 'control'); for (const i of [0, 1]) { const b = el('button', 'key', keyName(settings.binds[a.id][i])); b.setAttribute('aria-label', `${a.label}, slot ${i + 1}: ${b.textContent}`); b.onclick = () => { if (capture) return; b.textContent = 'Press…'; b.classList.add('on'); setTimeout(() => { capture = { id: a.id, i, note }; }, 0); }; p.append(b); } r.append(p); box.append(r); }
  const rs = el('button', '', 'Reset keybinds'); rs.onclick = () => { resetBinds(); drawSettings(); }; box.append(note, rs); return box;
}
function crossPreview() { const b = el('div', 'preview'), c = $('cross').cloneNode(true); c.removeAttribute('id'); c.hidden = false; c.style.opacity = 1; const sync = () => { if (!c.isConnected) return; c.style.cssText = $('cross').style.cssText; c.style.opacity = 1; c.className = $('cross').className; c.style.setProperty('--g', settings.crossGap + 'px'); requestAnimationFrame(sync); }; requestAnimationFrame(sync); b.append(c); return b; }
function finish(code) {
  const { id, i } = capture; capture = null; const lost = code === undefined ? null : bind(id, i, code); drawSettings(); if (lost) $('settings-body').querySelector('.note').textContent = `That was already used for "${lost}", so it has been moved here.`;
}
addEventListener('keydown', e => { if (!capture) return; e.preventDefault(); e.stopImmediatePropagation(); finish(e.code === 'Escape' ? undefined : e.code === 'Backspace' ? null : e.code); }, true);
addEventListener('mousedown', e => { if (!capture) return; e.preventDefault(); e.stopImmediatePropagation(); finish('Mouse' + e.button); }, true);
addEventListener('wheel', e => { if (!capture) return; e.preventDefault(); finish(e.deltaY > 0 ? 'WheelDown' : 'WheelUp'); }, { capture: true, passive: false });
// Every button, picker and checkbox clicks, with the mouse or the keyboard. Capture, because many of them redraw themselves.
addEventListener('click', e => { const t = e.target.closest?.('button, select, summary, input[type=checkbox], input[type=radio], input[type=color], label'); if (t && !t.disabled && !(t.tagName === 'LABEL' && t.control)) sfx.menu(t.classList.contains('primary') ? 1.25 : 1); }, true);
addEventListener('contextmenu', e => { if (!$('settings').hidden) e.preventDefault(); });
function drawSettings(focus, dir = 0) {
  const top = $('settings-body').scrollTop, names = Object.keys(TABS);
  $('tabs').replaceChildren(...names.map(t => { const b = el('button', t === tab ? 'on' : ''); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', t === tab); const i = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); i.setAttribute('viewBox', '0 0 24 24'); i.setAttribute('aria-hidden', 'true'); p.setAttribute('d', TABS[t][0]); i.append(p); b.append(i, el('span', '', t)); b.onclick = () => showTab(t); return b; }));
  $('settings-body').replaceChildren(...TABS[tab][1].filter(o => !o.when || o.when(settings)).map(o => o.custom ? o.custom() : row(o, drawSettings))); $('settings-body').scrollTop = top;
  if (typeof focus === 'string') $('settings-body').querySelector(`[data-focus="${focus}${dir}"]`)?.focus();
}
function showTab(t) { tab = t; drawSettings(); $('settings-body').scrollTop = 0; $('about-name').textContent = t; $('about-text').textContent = 'Point at a setting to see what it does. Changes apply straight away.'; }
$('tab-prev').onclick = () => turnTab(-1); $('tab-next').onclick = () => turnTab(1);
function turnTab(d) { const n = Object.keys(TABS); showTab(n[(n.indexOf(tab) + d + n.length) % n.length]); }
addEventListener('keydown', e => { if ($('settings').hidden || capture) return; if (e.code === 'Escape') { e.preventDefault(); return closeSettings(); } if (/INPUT|SELECT/.test(document.activeElement?.tagName) && document.activeElement.type === 'number') return; if (e.code === 'KeyQ' || e.code === 'KeyE') { e.preventDefault(); turnTab(e.code === 'KeyQ' ? -1 : 1); } });
export function openSettings() { $('settings').hidden = false; showTab(tab); }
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
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), alike = (a, b) => { const p = rgb(a), q = rgb(b); return Math.hypot(...p.map((v, i) => v - q[i])) < 90; };
/** Everything on the page that stands for a team follows the lobby's colours, with dark or light lettering, whichever reads better. */
function paintTeams(rules) { for (const t of [0, 1]) { const c = rules['color' + t], [r, g, b] = rgb(c), s = document.documentElement.style; s.setProperty('--t' + t, c); s.setProperty('--on' + t, r * .3 + g * .59 + b * .11 > 120 ? '#10242b' : '#ffffff'); } }
export function drawLobby(l, me, send) {
  const host = l.host === me, can = host && !l.playing; $('code').textContent = l.code;
  $('teams').replaceChildren(...[0, 1].map(t => {
    const d = el('div', 'team'), on = l.members.filter(m => m.team === t); d.dataset.team = t; const h = el('h3', '', TEAMS[t]); d.append(h);
    { const c = el('input'); c.type = 'color'; c.value = l.rules['color' + t]; c.disabled = !can; c.title = can ? `Pick a color for ${TEAMS[t]}` : `${TEAMS[t]}'s color. The host can change it.`; c.setAttribute('aria-label', `${TEAMS[t]} color`); c.onchange = () => send({ t: 'rule', key: 'color' + t, value: c.value }); h.append(c); }
    for (let i = 0; i < l.rules.size; i++) { const m = on[i], r = el('div', m ? 'seat' : 'seat empty'); if (m) { r.append(el('span', '', m.name + (m.id === me ? ' (you)' : ''))); if (m.id === l.host) r.append(el('small', '', 'Host')); else if (host) { const k = el('button', 'link', 'Remove'); k.onclick = () => send({ t: 'kick', id: m.id }); r.append(k); } } else if (!l.playing && l.members.find(x => x.id === me)?.team !== t) { const j = el('button', 'link', 'Switch to this team'); j.onclick = () => send({ t: 'team', team: t }); r.append(j); } else r.append(el('span', '', l.rules.fillBots ? 'Bot' : 'Open seat')); d.append(r); }
    return d;
  }));
  paintTeams(l.rules); $('alike').hidden = !alike(l.rules.color0, l.rules.color1);
  const active = document.activeElement?.dataset?.rule;
  $('rules').replaceChildren(...Object.entries(RULES).filter(([k, r]) => r.type !== 'color' && (!r.only || r.only.split(' ').includes(l.rules.mode)) && (k !== 'botSkill' || l.rules.fillBots)).map(([k, r]) => {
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
  const g = c.getContext('2d'), k = Math.min(c.width / (m.bounds[0] * 2 + 3), c.height / (m.bounds[1] * 2 + 3)); g.fillStyle = '#10212b'; g.fillRect(0, 0, c.width, c.height);
  for (const s of m.solids.filter(s => !s.clip && s.y0 < 4).sort((a, b) => a.y1 - b.y1)) { const v = Math.max(0, Math.min(1, (s.y1 + 3) / 9)); g.fillStyle = `hsl(196 24% ${16 + v * 52}%)`; g.fillRect(c.width / 2 + s.x0 * k, c.height / 2 + s.z0 * k, (s.x1 - s.x0) * k, (s.z1 - s.z0) * k); }
  for (const s of m.sites ?? []) { g.fillStyle = 'rgba(246,189,75,.45)'; g.fillRect(c.width / 2 + s.x0 * k, c.height / 2 + s.z0 * k, (s.x1 - s.x0) * k, (s.z1 - s.z0) * k); g.fillStyle = '#fff'; g.font = '900 22px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s.id, c.width / 2 + (s.x0 + s.x1) / 2 * k, c.height / 2 + (s.z0 + s.z1) / 2 * k); }
  m.spawns.forEach((l, t) => { g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--t' + t); for (const [x, , z] of l) { g.beginPath(); g.arc(c.width / 2 + x * k, c.height / 2 + z * k, 3.5, 0, 7); g.fill(); } });
}
