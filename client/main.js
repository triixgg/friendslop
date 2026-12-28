import * as THREE from 'three';
import { Net } from './net.js';
import { Game } from './game.js';
import { Hud, $ } from './hud.js';
import { input, lock, unlock, startFree, edgeTurn, goFullscreen } from './input.js';
import { onSettings, save, settings } from './settings.js';
import { closeSettings, drawLoadout, openSettings } from './menus.js';
import { LobbyUI } from './lobby.js';
import { pairMap } from '../shared/rules.js';
import { Stage } from './stage.js';
import { sfx, wake } from './audio.js';
import { loadRunner, setTeamColors } from './character.js';
import { loadGunModels } from './gunmodels.js';
import { skinBits } from './skin.js';
import { surfacesReady } from './surfaces.js';

surfacesReady();
const canvas = $('view'), net = new Net(), hud = new Hud();
let renderer = null, stage = null, game = null, me = null, lobby = null, screen = 'lobby', visiting = null, retry = 0;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: settings.antialias, powerPreference: 'high-performance', stencil: false });
  renderer.shadowMap.type = THREE.PCFShadowMap; stage = new Stage(renderer); stage.resize();
} catch { say('This browser could not start WebGL. Turn on hardware acceleration in its settings and reload.', true); }
if (net.solo) document.body.classList.add('solo');
const ui = new LobbyUI({ send: o => { if (o.t === 'rule') keepRule(o.key, o.value); net.send(o); }, stage: stage ?? { above: () => [0, 0] }, solo: !!net.solo, loadout: () => sendLoadout(), leave: () => leave(),
  join: code => { visiting = code; net.send({ t: 'join', code, name: settings.name }); },
  copy: async () => { const url = `${location.origin}/#${lobby.code}`; try { await navigator.clipboard.writeText(url); say('Invite link copied.'); } catch { say('Copy this link: ' + url, true); } } });
const models = Promise.all([loadGunModels(), loadRunner()]).then(() => { if (lobby) line(); });

/** Remembers the match settings and team colors you pick, for the next time you host. */
function keepRule(key, value) { const r = pairMap({ ...lobby.rules, [key]: value }, key); settings.rules = { ...settings.rules, [key]: value, ...(key === 'map' || key === 'mode' ? { map: r.map, mode: r.mode } : {}) }; save(); }
function say(text, stay) { const t = $('toast'); t.textContent = text; t.hidden = false; clearTimeout(say.t); if (!stay) say.t = setTimeout(() => { t.hidden = true; }, 4500); }
function show(s) { screen = s; $('lobby').hidden = s !== 'lobby'; $('hud').hidden = s !== 'game'; $('pause').hidden = true; if (s !== 'game') { hud.reset(); if (input.active) unlock(); stage?.resize(); ui.draw(); } }
function pause(on) { $('pause').hidden = !on; if (on) { $('pause-host').hidden = lobby?.host !== me; drawLoadout($('pause-loadout'), sendLoadout); } }
const sendLoadout = () => net.send({ t: 'loadout', a: settings.primary, b: settings.secondary, s: camo = skinBits() });
let camo = null;
let held = null;                                               // messages that came in while the match was still loading
const toGame = k => (...a) => { if (held) held.push([k, a]); else game?.[k](...a); };
function endGame() { held = null; game?.dispose(); game = null; }
/** Puts everyone in the lobby on the stage, you in front. */
async function line() { await models; if (!lobby || !stage) return; setTeamColors(lobby.rules.color0, lobby.rules.color1); const list = ui.lineup(); if (list.length) stage.set(list, list[0].team); }

/** You are always in a lobby: your own, until you join someone else's. */
async function connect(code) {
  visiting = code ?? null; clearTimeout(retry);
  try { await net.connect(); net.send(code ? { t: 'join', code, name: settings.name } : { t: 'create', name: settings.name, rules: settings.rules }); }
  catch { say('Could not reach the game server. Trying again…', true); retry = setTimeout(() => connect(code), 3000); }
}
$('name').value = settings.name; $('name').oninput = () => { settings.name = $('name').value.trim(); save(); }; $('name').onchange = () => { settings.name = $('name').value.trim(); save(); net.send({ t: 'name', name: settings.name }); };
$('name').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
$('start').onclick = () => { wake(); net.send({ t: 'start' }); };
function leave() { endGame(); net.send({ t: 'leave' }); lobby = null; history.replaceState(null, '', location.pathname); show('lobby'); connect(); }
$('pause-leave').onclick = leave;
$('credits-open').onclick = () => { $('credits').hidden = false; }; $('credits-close').onclick = () => { $('credits').hidden = true; };
for (const b of document.querySelectorAll('.open-settings')) b.onclick = openSettings;
for (const b of document.querySelectorAll('.fullscreen')) b.onclick = goFullscreen;
for (const k of ['pointerdown', 'keydown']) addEventListener(k, wake, { capture: true, once: true }); // browsers only allow sound after a click or key
$("pause-host").onclick = () => net.send({ t: 'stop' });
let refused = 0;
async function resume() {
  wake(); if (input.free === false && await lock(canvas)) { refused = 0; pause(false); return; }
  if (++refused < 2) return say('The browser needs a second after Esc. Click again.');
  startFree(); pause(false); say('This window can\'t capture the mouse. Move to look, and hold it at an edge to keep turning. Esc pauses.');
}
$('resume').onclick = resume; canvas.onclick = () => { if (game && !input.active) resume(); };
input.onUnlock = () => { if (game) pause(true); };
input.onAction = (id, down) => { if (id === 'scores') { hud.show = down; hud.shown = null; } if (id === 'loadout' && down) unlock(); };

Object.assign(net.on, {
  joined: m => {
    me = m.id; $('toast').hidden = true; if (net.solo && settings.rules.fillBots === undefined) net.send({ t: 'rule', key: 'fillBots', value: true }); if (visiting) { history.replaceState(null, '', '#' + m.code); ui.typed = ''; ui.asking = false; } else if (location.hash) history.replaceState(null, '', location.pathname);
    visiting = null; sendLoadout(); if (!game) show('lobby');
  },
  lobby: m => { lobby = m; if (location.hash.length > 1) history.replaceState(null, '', '#' + m.code); ui.update(m, me); if (!game) line(); },
  start: async m => {
    if (!renderer) return; endGame(); closeSettings(); ui.show(null); show('game'); hud.reset(); const queue = held = [], waiting = setTimeout(() => say('Loading the map…', true), 400);
    await Promise.race([surfacesReady(), new Promise(r => setTimeout(r, 15000))]); clearTimeout(waiting); $('toast').hidden = true; if (held !== queue) return;
    game = new Game(renderer, net, hud, me, m.rules); held = null; for (const [k, a] of queue) game[k](...a);
    if (!(await lock(canvas))) pause(true);
  },
  over: () => { endGame(); show('lobby'); line(); },
  left: m => { endGame(); lobby = null; history.replaceState(null, '', location.pathname); show('lobby'); connect().then(() => setTimeout(() => say(m.text), 300)); },
  error: m => { say(m.text); if (m.join) { visiting = null; if (!lobby) connect().then(() => setTimeout(() => say(m.text), 300)); } },
  spawn: toGame('spawn'), snap: toGame('snap'), state: toGame('setState'), ev: m => toGame('events')(m.l), hit: toGame('hit'), hurt: toGame('hurt'),
  close: () => { const code = lobby && lobby.host !== me ? lobby.code : null; endGame(); lobby = null; ui.update(null, null); show('lobby'); say('Lost connection to the server. Trying again…', true); retry = setTimeout(() => connect(code), 2000); },
});
let rs = settings.renderScale + '|' + settings.shadows;
onSettings(s => { if (camo !== null && camo !== skinBits()) sendLoadout(); const k = s.renderScale + '|' + s.shadows; if (k !== rs) { rs = k; if (game) game.resize(); else stage?.resize(); } });
addEventListener('resize', () => { if (game) game.resize(); else { stage?.resize(); ui.place(); } });
addEventListener('beforeunload', e => { if (game) e.preventDefault(); });
let count = 0;
(function loop(at) {
  requestAnimationFrame(loop); const now = at ?? performance.now(), dt = Math.max(0, (now - (loop.t ?? now)) / 1000); loop.t = now; // the screen's own clock: steadier than asking for the time
  if (!game) { if (stage && screen === 'lobby' && !document.hidden) { stage.frame(dt); ui.place(); } return; }
  edgeTurn(Math.min(.05, dt)); game.ease(dt); game.frame(now);
  const st = game.state; if (st?.phase === 'countdown') { const n = Math.ceil((st.left - (performance.now() - game.stateAt)) / 1000); if (n !== count && n > 0 && n <= 3) sfx.beep(false); count = n; }
})();
connect(location.hash.length > 1 ? decodeURIComponent(location.hash.slice(1)).toUpperCase().slice(0, 5) : null);
window.__game = () => game; window.__net = net; window.__ui = ui;  // handy from the console, and used by the browser test
