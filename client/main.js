import * as THREE from 'three';
import { Net } from './net.js';
import { Game } from './game.js';
import { Hud, $ } from './hud.js';
import { input, lock, unlock, startFree, edgeTurn, goFullscreen } from './input.js';
import { onSettings, save, settings } from './settings.js';
import { closeSettings, drawLoadout, drawLobby, openSettings } from './menus.js';
import { sfx, wake } from './audio.js';
import { loadRunner } from './character.js';
import { loadGunModels } from './gunmodels.js';
import { surfacesReady } from './surfaces.js';

loadGunModels(); loadRunner(); surfacesReady();
const canvas = $('view'), net = new Net(), hud = new Hud();
let renderer = null, game = null, me = null, lobby = null, screen = 'home', leaving = false;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: settings.antialias, powerPreference: 'high-performance', stencil: false });
  renderer.shadowMap.type = THREE.PCFShadowMap;
} catch { say('This browser could not start WebGL. Turn on hardware acceleration in its settings and reload.', true); }

function say(text, stay) { const t = $('toast'); t.textContent = text; t.hidden = false; clearTimeout(say.t); if (!stay) say.t = setTimeout(() => { t.hidden = true; }, 4500); }
function show(s) { screen = s; $('home').hidden = s !== 'home'; $('lobby').hidden = s !== 'lobby'; $('hud').hidden = s !== 'game'; $('pause').hidden = true; canvas.hidden = s !== 'game'; if (s !== 'game') { hud.reset(); if (input.active) unlock(); } }
function pause(on) { $('pause').hidden = !on; if (on) { $('pause-host').hidden = lobby?.host !== me; drawLoadout($('pause-loadout'), sendLoadout); } }
const sendLoadout = () => net.send({ t: 'loadout', a: settings.primary, b: settings.secondary });
let held = null;                                               // messages that came in while the match was still loading
const toGame = k => (...a) => { if (held) held.push([k, a]); else game?.[k](...a); };
function endGame() { held = null; game?.dispose(); game = null; }

async function enter(msg) {
  wake(); settings.name = $('name').value.trim(); save(); leaving = false;
  try { await net.connect(); net.send({ ...msg, name: settings.name }); } catch { say('Could not reach the game server. Check that it is running, then try again.'); }
}
$('name').value = settings.name;
if (net.solo) { $('create').textContent = 'Play against bots'; $('solo-note').hidden = false; }
$('create').onclick = () => enter({ t: 'create' });
$('join-form').onsubmit = e => { e.preventDefault(); const code = $('join-code').value.trim().toUpperCase(); if (code) enter({ t: 'join', code }); };
if (location.hash.length > 1) { $('join-code').value = decodeURIComponent(location.hash.slice(1)).toUpperCase().slice(0, 5); $('invited').hidden = false; }
$('copy').onclick = async () => { const url = `${location.origin}/#${lobby.code}`; try { await navigator.clipboard.writeText(url); say('Invite link copied.'); } catch { say('Copy this link: ' + url, true); } };
$('start').onclick = () => net.send({ t: 'start' });
function leave() { leaving = true; net.send({ t: 'leave' }); endGame(); lobby = null; history.replaceState(null, '', location.pathname); show('home'); }
$('leave').onclick = $('pause-leave').onclick = leave;
for (const b of document.querySelectorAll('.open-settings')) b.onclick = openSettings;
for (const b of document.querySelectorAll('.fullscreen')) b.onclick = goFullscreen;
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
  joined: m => { me = m.id; if (net.solo) net.send({ t: 'rule', key: 'fillBots', value: true }); else history.replaceState(null, '', '#' + m.code); sendLoadout(); show('lobby'); drawLoadout($('loadout'), sendLoadout); },
  lobby: m => { lobby = m; if (screen === 'lobby') drawLobby(m, me, o => net.send(o)); },
  start: async m => {
    if (!renderer) return; endGame(); closeSettings(); show('game'); hud.reset(); const queue = held = [], waiting = setTimeout(() => say('Loading the map…', true), 400);
    await Promise.race([surfacesReady(), new Promise(r => setTimeout(r, 15000))]); clearTimeout(waiting); $('toast').hidden = true; if (held !== queue) return;
    game = new Game(renderer, net, hud, me, m.rules); held = null; for (const [k, a] of queue) game[k](...a);
    if (!(await lock(canvas))) pause(true);
  },
  over: () => { endGame(); show('lobby'); drawLoadout($('loadout'), sendLoadout); if (lobby) drawLobby(lobby, me, o => net.send(o)); },
  left: m => { endGame(); lobby = null; history.replaceState(null, '', location.pathname); show('home'); say(m.text); },
  error: m => say(m.text),
  spawn: toGame('spawn'), snap: toGame('snap'), state: toGame('setState'), ev: m => toGame('events')(m.l), hit: toGame('hit'), hurt: toGame('hurt'),
  close: () => { if (!lobby) return; endGame(); const code = lobby.code; lobby = null; show('home'); $('join-code').value = code; if (!leaving) say('Lost connection to the server. Your code is still filled in if you want to rejoin.'); },
});
let rs = settings.renderScale + '|' + settings.shadows;
onSettings(s => { const k = s.renderScale + '|' + s.shadows; if (k !== rs) { rs = k; game?.resize(); } });
addEventListener('resize', () => game?.resize());
addEventListener('beforeunload', e => { if (game) e.preventDefault(); });
let count = 0;
(function loop() {
  requestAnimationFrame(loop); if (!game) return;
  const now = performance.now(); edgeTurn(Math.min(.05, (now - (loop.t ?? now)) / 1000)); game.ease((now - (loop.t ?? now)) / 1000); loop.t = now; game.frame(now);
  const st = game.state; if (st?.phase === 'countdown') { const n = Math.ceil((st.left - (performance.now() - game.stateAt)) / 1000); if (n !== count && n > 0 && n <= 3) sfx.beep(false); count = n; }
})();
window.__game = () => game;                                   // handy from the console, and used by the browser test
