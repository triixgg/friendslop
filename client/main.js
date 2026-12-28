import * as THREE from 'three';
import { Net } from './net.js';
import { Game } from './game.js';
import { Hud, $ } from './hud.js';
import { input, lock, goFullscreen } from './input.js';
import { onSettings, save, settings } from './settings.js';
import { closeSettings, drawLoadout, drawLobby, openSettings } from './menus.js';
import { sfx, wake } from './audio.js';
import { loadGunModels } from './gunmodels.js';

loadGunModels();
const canvas = $('view'), net = new Net(), hud = new Hud();
let renderer = null, game = null, me = null, lobby = null, screen = 'home', leaving = false;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: settings.antialias, powerPreference: 'high-performance', stencil: false });
  renderer.shadowMap.type = THREE.PCFShadowMap;
} catch { say('This browser could not start WebGL. Turn on hardware acceleration in its settings and reload.', true); }

function say(text, stay) { const t = $('toast'); t.textContent = text; t.hidden = false; clearTimeout(say.t); if (!stay) say.t = setTimeout(() => { t.hidden = true; }, 4500); }
function show(s) { screen = s; $('home').hidden = s !== 'home'; $('lobby').hidden = s !== 'lobby'; $('hud').hidden = s !== 'game'; $('pause').hidden = true; canvas.hidden = s !== 'game'; if (s !== 'game') { hud.reset(); document.exitPointerLock?.(); } }
function pause(on) { $('pause').hidden = !on; if (on) { $('pause-host').hidden = lobby?.host !== me; drawLoadout($('pause-loadout'), sendLoadout); } }
const sendLoadout = () => net.send({ t: 'loadout', a: settings.primary, b: settings.secondary });
function endGame() { game?.dispose(); game = null; }

async function enter(msg) {
  wake(); settings.name = $('name').value.trim(); save(); leaving = false;
  try { await net.connect(); net.send({ ...msg, name: settings.name }); } catch { say('Could not reach the game server. Check that it is running, then try again.'); }
}
$('name').value = settings.name;
$('create').onclick = () => enter({ t: 'create' });
$('join-form').onsubmit = e => { e.preventDefault(); const code = $('join-code').value.trim().toUpperCase(); if (code) enter({ t: 'join', code }); };
if (location.hash.length > 1) { $('join-code').value = decodeURIComponent(location.hash.slice(1)).toUpperCase().slice(0, 5); $('invited').hidden = false; }
$('copy').onclick = async () => { const url = `${location.origin}/#${lobby.code}`; try { await navigator.clipboard.writeText(url); say('Invite link copied.'); } catch { prompt('Copy this invite link:', url); } };
$('start').onclick = () => net.send({ t: 'start' });
function leave() { leaving = true; net.send({ t: 'leave' }); endGame(); lobby = null; history.replaceState(null, '', location.pathname); show('home'); }
$('leave').onclick = $('pause-leave').onclick = leave;
for (const b of document.querySelectorAll('.open-settings')) b.onclick = openSettings;
for (const b of document.querySelectorAll('.fullscreen')) b.onclick = goFullscreen;
$("pause-host").onclick = () => net.send({ t: 'stop' });
async function resume() { wake(); if (await lock(canvas)) pause(false); else say('The browser needs a second after Esc. Click again.'); }
$('resume').onclick = resume; canvas.onclick = () => { if (game && !input.active) resume(); };
input.onUnlock = () => { if (game) pause(true); };
input.onAction = (id, down) => { if (id === 'scores') { hud.show = down; hud.shown = null; } if (id === 'loadout' && down) document.exitPointerLock(); };

Object.assign(net.on, {
  joined: m => { me = m.id; history.replaceState(null, '', '#' + m.code); sendLoadout(); show('lobby'); drawLoadout($('loadout'), sendLoadout); },
  lobby: m => { lobby = m; if (screen === 'lobby') drawLobby(m, me, o => net.send(o)); },
  start: async m => {
    if (!renderer) return; endGame(); closeSettings(); show('game'); hud.reset(); game = new Game(renderer, net, hud, me, m.rules);
    if (!(await lock(canvas))) pause(true);
  },
  over: () => { endGame(); show('lobby'); drawLoadout($('loadout'), sendLoadout); if (lobby) drawLobby(lobby, me, o => net.send(o)); },
  left: m => { endGame(); lobby = null; history.replaceState(null, '', location.pathname); show('home'); say(m.text); },
  error: m => say(m.text),
  spawn: m => game?.spawn(m), snap: s => game?.snap(s), state: m => game?.setState(m), ev: m => game?.events(m.l), hit: m => game?.hit(m), hurt: m => game?.hurt(m),
  close: () => { if (!lobby) return; endGame(); const code = lobby.code; lobby = null; show('home'); $('join-code').value = code; if (!leaving) say('Lost connection to the server. Your code is still filled in if you want to rejoin.'); },
});
let rs = settings.renderScale + '|' + settings.shadows;
onSettings(s => { const k = s.renderScale + '|' + s.shadows; if (k !== rs) { rs = k; game?.resize(); } });
addEventListener('resize', () => game?.resize());
addEventListener('beforeunload', e => { if (game) e.preventDefault(); });
let count = 0;
(function loop() {
  requestAnimationFrame(loop); if (!game) return;
  game.frame(performance.now());
  const st = game.state; if (st?.phase === 'countdown') { const n = Math.ceil((st.left - (performance.now() - game.stateAt)) / 1000); if (n !== count && n > 0 && n <= 3) sfx.beep(false); count = n; }
})();
window.__game = () => game;                                   // handy from the console, and used by the browser test
