// The screens around the stage: lobby code, teams, match rules and loadout.
import { MAPS } from '../shared/maps.js';
import { RULES, TEAMS } from '../shared/rules.js';
import { WEAPONS } from '../shared/weapons.js';
import { $, el } from './hud.js';
import { settings } from './settings.js';
import { colourRows, drawLoadout } from './menus.js';
import { mapPicture } from './modelfiles.js';

const SWATCHES = ['#8420f0', '#d9dde2', '#2fb8a6', '#f0923e', '#e23a48', '#3d7bf0', '#e65aa8', '#58b23c', '#e8c22e', '#4a525e'];
const MODES = { tdm: 'First team to the kill goal. You come back after a few seconds.', rounds: 'One life each round. Last team standing takes it.', snd: 'Attackers plant a bomb, defenders stop them. Has its own big map.' };
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), alike = (a, b) => { const p = rgb(a), q = rgb(b); return Math.hypot(...p.map((v, i) => v - q[i])) < 90; };
/** Everything on the page that stands for a team follows the lobby's colours, with dark or light lettering, whichever reads better. */
export function paintTeams(rules, mine) {
  const s = document.documentElement.style; for (const t of [0, 1]) { const [r, g, b] = rgb(rules['color' + t]); s.setProperty('--t' + t, rules['color' + t]); s.setProperty('--on' + t, r * .3 + g * .59 + b * .11 > 120 ? '#0d0a16' : '#ffffff'); }
  s.setProperty('--mine', `var(--t${mine})`);
}
const button = (cls, text, on, off = false) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = on; b.disabled = off; return b; };

export class LobbyUI {
  /** io: { send, stage, copy, join, leave, loadout, solo } */
  constructor(io) {
    Object.assign(this, io); this.open = null; this.l = null; this.me = null; this.drag = null; this.asking = false;
    for (const b of document.querySelectorAll('button[data-panel]')) b.onclick = () => this.show(this.open === b.dataset.panel ? null : b.dataset.panel);
    $('panel-close').onclick = () => this.show(null);
    addEventListener('keydown', e => { if (e.code === 'Escape' && !$('lobby').hidden && $('settings').hidden && this.open) this.show(null); });
    addEventListener('pointermove', e => this.dragging(e)); addEventListener('pointerup', e => this.drop(e)); addEventListener('pointercancel', () => this.drop(null));
  }
  show(panel) { this.open = panel; this.asking = false; this.draw(); if (panel) $('panel-body').scrollTop = 0; }
  update(l, me) { this.l = l; this.me = me; if (!this.drag) this.draw(); }
  get host() { return this.l?.host === this.me; }
  get can() { return this.host && !this.l.playing; }
  mine() { return this.l?.members.find(m => m.id === this.me); }

  draw() {
    const l = this.l, box = $('lobby'); box.dataset.panel = this.open ?? ''; $('panel').hidden = !this.open;
    for (const b of document.querySelectorAll('#menu [data-panel]')) b.classList.toggle('on', b.dataset.panel === this.open);
    if (!l) { $('start').disabled = true; $('tags').replaceChildren(); return; }
    const me = this.mine(); paintTeams(l.rules, me?.team ?? 0); $('count').textContent = `${l.members.length}/${l.rules.size * 2}`;
    const start = $('start'); start.disabled = !this.can; start.children[1].textContent = this.host ? 'Start match' : 'Waiting'; start.lastElementChild.textContent = this.host ? '' : `for ${l.members.find(m => m.id === l.host)?.name ?? 'the host'} to start`;
    this.cards(l); this.tags(l);
    if (!this.open) return; const titles = { lobby: 'Lobby', teams: 'Team settings', match: 'Match settings', loadout: 'Customize', colours: 'Colours' }; $('panel-title').textContent = titles[this.open];
    const body = $('panel-body'), top = body.scrollTop, held = document.activeElement?.dataset?.keep, node = this[this.open + 'Panel'](l); if (node) body.replaceChildren(node); body.scrollTop = top; if (held) body.querySelector(`[data-keep="${held}"]`)?.focus();
  }
  cards(l) {
    const m = MAPS[l.rules.map], mode = RULES.mode.options.find(([v]) => v === l.rules.mode)[1]; $('next-pic').style.backgroundImage = `url("${mapPicture(m.id)}")`; $('next-map').textContent = m.name;
    const goal = l.rules.mode === 'tdm' ? `${l.rules.killGoal} kills` : `First to ${l.rules.roundGoal}`; $('next-list').replaceChildren(...[['Mode', mode], ['Teams', `${l.rules.size}v${l.rules.size}`], ['Goal', goal], ['Time of day', l.rules.time === 'night' ? 'Night' : 'Day'], ['Bots', l.rules.fillBots ? RULES.botSkill.options[l.rules.botSkill][1] : 'Off']].map(([a, b]) => { const r = el('div'); r.append(el('span', '', a), el('b', '', b)); return r; }));
  }
  /** Names over heads, and a plus sign where someone could still stand. */
  tags(l) {
    const list = this.lineup(l), box = $('tags'), free = Math.max(0, Math.min(2, l.rules.size * 2 - list.length)), out = [];
    list.forEach((m, i) => { const t = el('div', 'tag'); t.dataset.team = m.team; t.dataset.spot = i; t.append(el('b', '', m.name), el('small', '', TEAMS[m.team] + (m.id === l.host ? ' · Host' : ''))); out.push(t); });
    if (!this.solo) for (let i = list.length; i < list.length + free && i < 8; i++) { const t = el('div', 'tag invite'); t.dataset.spot = i; t.append(el('small', '', 'Invite a friend'), button('plus', '+', () => this.show('lobby'))); t.lastChild.setAttribute('aria-label', 'Invite a friend'); out.push(t); }
    box.replaceChildren(...out); this.place();
  }
  place() { const by = this.open === 'lobby' || this.open === 'loadout'; this.stage.shift = by ? 1 : 0; const wall = by ? $('panel').getBoundingClientRect().right + 40 : $('cards').getBoundingClientRect().right + 30; for (const t of $('tags').children) { const [x, y] = this.stage.above(+t.dataset.spot, t.classList.contains('invite') ? 1.15 : 1.94); t.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`; t.style.visibility = x < wall ? 'hidden' : ''; } }
  lineup(l = this.l) { const me = this.mine(); return [me, ...l.members.filter(m => m !== me && m.team === me?.team), ...l.members.filter(m => m !== me && m.team !== me?.team)].filter(Boolean); }

  // ---- Lobby: the code, who is here, and joining someone else
  lobbyPanel(l) {
    const d = el('div', 'stack');
    if (this.solo) { d.append(el('p', '', 'This is the test version, so it is just you and bots and there is nobody to share a code with. The full game shows a code here that friends type in to join you.')); return d; }
    d.append(el('small', 'cap', 'Lobby code')); const code = el('div', 'code'); code.id = 'code'; code.textContent = l.code; d.append(code);
    const row = el('div', 'inline'); const copy = button('main', 'Copy invite link', this.copy); copy.id = 'copy'; row.append(copy, Object.assign(button('', 'Generate code', () => this.send({ t: 'newcode' }), !this.host), { id: 'newcode', title: this.host ? 'The old code stops working' : 'Only the host can do this' })); d.append(row);
    d.append(el('small', 'cap', `Players ${l.members.length}/${l.rules.size * 2}`)); const list = el('div', 'people');
    for (const m of l.members) { const r = el('div', 'person'); r.dataset.team = m.team; r.append(el('i'), el('span', '', m.name + (m.id === this.me ? ' (you)' : ''))); if (m.id === l.host) r.append(el('small', '', 'Host')); else if (this.host) r.append(button('link', 'Remove', () => this.send({ t: 'kick', id: m.id }))); list.append(r); } d.append(list);
    if (!this.asking) d.append(Object.assign(button('wide', 'Join another player’s lobby', () => { this.asking = true; this.draw(); $('join-code').focus(); }), { id: 'join-open' }));
    else { const f = el('form', 'join'); f.id = 'join-form'; const i = el('input'); Object.assign(i, { id: 'join-code', maxLength: 5, autocomplete: 'off', spellcheck: false, placeholder: 'ABCDE', value: this.typed ?? '' }); i.dataset.keep = 'code'; i.oninput = () => { this.typed = i.value; }; i.setAttribute('aria-label', 'Lobby code to join'); const b = el('button', 'main', 'Join'); f.append(i, b); f.onsubmit = e => { e.preventDefault(); const c = i.value.trim().toUpperCase(); if (c) this.join(c); }; d.append(el('small', 'cap', 'Type their lobby code'), f); }
    if (!this.host) d.append(button('wide', 'Leave this lobby', this.leave)); return d;
  }

  // ---- Teams: names, colours, and who plays where
  teamsPanel(l) {
    const d = el('div', 'stack'), cols = el('div', 'sides'); d.append(cols);
    for (const t of [0, 1]) {
      const c = el('section', 'side-card'), on = l.members.filter(m => m.team === t), key = 'color' + t; c.dataset.team = t; const h = el('h3', '', TEAMS[t]); h.append(el('small', '', `${on.length}/${l.rules.size}`)); c.append(h);
      const paint = el('div', 'swatches'); for (const v of SWATCHES) { const b = button(l.rules[key] === v ? 'on' : '', '', () => this.send({ t: 'rule', key, value: v }), !this.can); b.style.background = v; b.setAttribute('aria-label', `${TEAMS[t]} color ${v}`); paint.append(b); }
      const any = el('input'); any.type = 'color'; any.value = l.rules[key]; any.disabled = !this.can; any.title = 'Any color'; any.setAttribute('aria-label', `${TEAMS[t]}, any color`); any.onchange = () => this.send({ t: 'rule', key, value: any.value }); paint.append(any); c.append(paint);
      for (let i = 0; i < l.rules.size; i++) c.append(on[i] ? this.playerCard(on[i], t) : this.emptySeat(l, t)); cols.append(c);
    }
    if (alike(l.rules.color0, l.rules.color1)) d.append(el('p', 'warn', 'These two colors look alike. Pick ones that are easy to tell apart.'));
    d.append(el('p', 'hint', l.playing ? 'Teams are locked while a match is running.' : this.host ? 'Drag a player to the other team. Drop them on someone to swap the two.' : 'The host can move players and change the colors. You can switch yourself.')); return d;
  }
  playerCard(m, t) {
    const c = el('div', 'seat'), free = this.can || m.id === this.me && !this.l.playing; c.dataset.id = m.id; c.append(el('i', 'grip'), el('b', '', m.name + (m.id === this.me ? ' (you)' : ''))); if (m.id === this.l.host) c.append(el('small', '', 'Host'));
    if (free) { c.classList.add('free'); const b = button('swap', t ? '‹' : '›', () => this.put(m.id, 1 - t)); b.dataset.keep = 'swap' + m.id; b.setAttribute('aria-label', `Move ${m.name} to ${TEAMS[1 - t]}`); b.title = `Move to ${TEAMS[1 - t]}`; c.append(b); }
    if (free) c.onpointerdown = e => { if (e.button || e.target.closest('button')) return; e.preventDefault(); this.drag = { id: m.id, from: t, card: c, x: e.clientX, y: e.clientY, ghost: null }; };
    return c;
  }
  emptySeat(l, t) { const c = el('div', 'seat empty', l.rules.fillBots ? 'Bot' : 'Open'); return c; }
  put(id, team, other) { this.send(this.host ? { t: 'move', id, team, other } : { t: 'team', team }); }
  dragging(e) {
    const d = this.drag; if (!d) return; if (!d.ghost) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return; const r = d.card.getBoundingClientRect(); d.ghost = d.card.cloneNode(true); d.ghost.className = 'seat ghost'; d.ghost.style.width = r.width + 'px'; d.ghost.style.setProperty('--t', getComputedStyle(d.card).getPropertyValue('--t')); d.off = [e.clientX - r.left, e.clientY - r.top]; $('lobby').append(d.ghost); d.card.classList.add('lifted'); }
    d.ghost.style.transform = `translate(${e.clientX - d.off[0]}px, ${e.clientY - d.off[1]}px) rotate(-1.5deg)`; const over = document.elementFromPoint(e.clientX, e.clientY); for (const c of document.querySelectorAll('.side-card')) c.classList.toggle('target', c.contains(over) && +c.dataset.team !== d.from);
  }
  drop(e) {
    const d = this.drag; if (!d) return; this.drag = null; d.ghost?.remove(); d.card.classList.remove('lifted'); if (!d.ghost) return;
    const over = e && document.elementFromPoint(e.clientX, e.clientY), side = over?.closest('.side-card'), seat = over?.closest('.seat[data-id]'); if (side && +side.dataset.team !== d.from) this.put(d.id, +side.dataset.team, seat ? +seat.dataset.id : undefined); this.draw();
  }

  // ---- Match: map, mode, and every rule
  matchPanel(l) {
    const d = el('div', 'stack'), put = (key, value) => this.send({ t: 'rule', key, value }), off = !this.can; if (off) d.append(el('p', 'hint', l.playing ? 'Settings are locked while a match is running.' : 'Only the host can change these.'));
    d.append(el('small', 'cap', 'Map')); const maps = el('div', 'maps'); for (const m of Object.values(MAPS)) { const b = button(l.rules.map === m.id ? 'map on' : 'map', '', () => put('map', m.id), off); b.dataset.keep = 'map' + m.id; b.dataset.map = m.id; b.setAttribute('aria-pressed', l.rules.map === m.id); b.style.backgroundImage = `linear-gradient(transparent 40%, rgba(8, 9, 12, .85)), url("${mapPicture(m.id)}")`; b.append(el('b', '', m.name), el('small', '', m.size)); maps.append(b); } d.append(maps, el('p', 'hint', MAPS[l.rules.map].blurb));
    d.append(el('small', 'cap', 'Mode')); const modes = el('div', 'modes'); for (const [v, n] of RULES.mode.options) { const b = button(l.rules.mode === v ? 'mode on' : 'mode', '', () => put('mode', v), off); b.dataset.keep = 'mode' + v; b.dataset.mode = v; b.setAttribute('aria-pressed', l.rules.mode === v); b.append(el('b', '', n), el('small', '', MODES[v])); modes.append(b); } d.append(modes);
    const group = (title, keys) => { const show = keys.filter(k => { const r = RULES[k]; return (!r.only || r.only.split(' ').includes(l.rules.mode)) && (k !== 'botSkill' || l.rules.fillBots); }); if (!show.length) return; d.append(el('small', 'cap', title)); const g = el('div', 'grid'); for (const k of show) g.append(this.rule(k, l.rules[k], put, off)); d.append(g); };
    group('Setup', ['time', 'size', 'fillBots', 'botSkill']); group('Rules', ['killGoal', 'minutes', 'respawn', 'roundGoal', 'plantTime', 'fuse', 'roundTime']); group('Players', ['health', 'speed', 'weapons', 'headOnly', 'friendlyFire']); return d;
  }
  rule(k, v, put, off) {
    const r = RULES[k], row = el('div', 'row set'), box = el('div', 'control'); row.dataset.rule = k; row.append(el('span', '', r.label), box);
    if (r.type === 'num') { const a = el('input'), b = el('input'); a.type = 'range'; b.type = 'number'; for (const i of [a, b]) { Object.assign(i, { min: r.min, max: r.max, step: r.step, value: v, disabled: off }); i.setAttribute('aria-label', r.label); i.onchange = () => put(k, +i.value); } a.dataset.keep = k + 'a'; b.dataset.keep = k + 'b'; const fill = () => a.style.setProperty('--f', (a.value - r.min) / (r.max - r.min) * 100 + '%'); fill(); a.oninput = () => { b.value = a.value; fill(); }; box.append(a, b); }
    else { const list = r.type === 'bool' ? [[false, 'Off'], [true, 'On']] : r.options, n = Math.max(0, list.findIndex(([o]) => o === v)), go = s => put(k, list[(n + s + list.length) % list.length][0]), st = (t, s, name) => { const b = button('step', t, () => go(s), off); b.dataset.keep = k + s; b.setAttribute('aria-label', `${r.label}: ${name}`); return b; }, mid = button('value', list[n][1], () => go(1), off), pips = el('i', 'pips'); mid.dataset.keep = k + 0; mid.setAttribute('aria-label', `${r.label}: ${list[n][1]}. Press to change`); list.forEach((_, i) => pips.append(el('b', i === n ? 'on' : ''))); mid.append(pips); box.append(st('‹', -1, 'previous'), mid, st('›', 1, 'next')); }
    return row;
  }

  // ---- Menu and HUD colours. Yours alone, so nothing is sent; other people coming and going leaves the panel as it is.
  coloursPanel() { return $('panel-body').querySelector('.hud-sample') ? null : colourRows(); }

  // ---- Loadout
  loadoutPanel(l) { const d = el('div', 'stack'), box = el('div', 'loadout'); box.id = 'loadout'; if (l.rules.weapons !== 'all') d.append(el('p', 'hint', `This match is ${WEAPONS[l.rules.weapons].name} only, so everyone gets that as their primary.`)); d.append(box); drawLoadout(box, this.loadout); return d; }
}
