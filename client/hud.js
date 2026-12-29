import { TEAMS } from '../shared/rules.js';
import { keyName, settings, onSettings } from './settings.js';
import { WEAPONS } from '../shared/weapons.js';
export const $ = id => document.getElementById(id);
export function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
const set = (e, v) => { if (e.textContent !== v) e.textContent = v; };
const clock = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// Small silhouettes, 48 x 24, muzzle to the left
const ICON = {
  0: 'M2 9h9V7h4v2h13l2-2h3v2h13v2l-9 1-1 5h-4l-1-4h-3l2 7h-5l-2-7h-8l-1-1H2z', 1: 'M4 9h8V7h2v2h15V7h3v2h4v5h9v2h-9l-3-1-1 5h-4l1-5h-4l-3 7h-4l2-7h-6l-2-1H4z', 2: 'M1 10h17V8h-2V5h15v3h-3v2h7l11 1v6l-10-2h-4l-2 4h-3l1-4h-8l-1-2H1z', 3: 'M2 9h27l3 1 14 3v5l-13-3-2 3h-3l1-3h-7l-1-1H9v-2H2z',
  4: 'M1 9h10V7h20v2h4l11 1v5h-9l-1 4h-4l1-4h-3v6h-9v-6H9v-2H1zM8 13l-3 8H3l3-8z', 5: 'M11 7h25v5h-2l2 9h-7l-2-7h-4l-1 2h-3l1-3h-9z', 6: 'M7 8h16l2-2h9l3 4 3 10h-6l-3-6h-6l-1 2h-3l1-3H7z',
  7: 'M2 9h11V7h3v2h11l2-2h3v2h14v7h-3v-3h-7l-2 1-1 5h-4l-1-5h-2l2 8h-4l-1-3 1 4h-4l-3-9H9l-1-2H2z',
  melee: 'M9 19 26 6l9-2-4 8-18 11zM8 17l5 6-3 1-4-5z', frag: 'M20 7V4h9v2h5l2 5h-2l-1-3h-2a9 9 0 1 1-11 0z',
};
export const icon = d => { const n = 'http://www.w3.org/2000/svg', s = document.createElementNS(n, 'svg'), p = document.createElementNS(n, 'path'); s.setAttribute('viewBox', '0 0 48 24'); p.setAttribute('d', d); s.append(p); return s; };
/** A health bar cut into blocks of 25. */
function segments(e, hp, max) { const n = Math.max(4, Math.min(16, Math.round(max / 25))); if (e.children.length !== n) e.replaceChildren(...Array.from({ length: n }, () => { const b = el('i'); b.append(el('b')); return b; })); const k = Math.max(0, hp / max) * n; for (let i = 0; i < n; i++) { const w = Math.max(0, Math.min(1, k - i)).toFixed(2); if (e.children[i].v !== w) { e.children[i].v = w; e.children[i].firstChild.style.transform = `scaleX(${w})`; } } }

const light = c => { const n = parseInt(c.slice(1), 16); return (n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11 > 140; };
onSettings(s => { const c = document.documentElement.style; for (const [k, v] of [['--hud', s.hudColor], ['--on-hud', light(s.hudColor) ? '#0d0a16' : '#fff'], ['--hud-text', s.hudText], ['--hud-panel', s.hudPanel], ['--hud-size', s.hudScale], ['--hud-solid', s.hudOpacity], ['--foe-solid', s.foeOpacity], ['--mate-solid', s.mateOpacity]]) c.setProperty(k, v); });
/** What the HUD settings look like, for the settings page. */
export function hudSample() {
  const box = el('div', 'hud-sample'), own = el('div', 'own'), mate = el('div', 'mate'), w = el('div'), life = el('div', 'life'), foe = el('div', 'foe'), kit = el('div', 'kit'), segs = hp => { const e = el('div', 'segs'); segments(e, hp, 250); return e; };
  w.append(segs(190), el('span', '', 'Teammate')); mate.append(el('i', 'crest'), w); life.append(el('b', '', '175'), segs(175)); own.append(mate, life);
  const bar = el('div'), fill = el('i'); fill.style.transform = 'scaleX(.6)'; bar.append(fill); foe.append(el('span', '', 'Enemy'), el('b', '', '100'), bar);
  for (const [n, on] of [[0, 1], [5, 0]]) { const d = el('div', on ? 'on' : ''); d.append(icon(ICON[n])); kit.append(d); } box.append(own, foe, kit); return box;
}
export class Hud {
  constructor() {
    this.fpsN = 0; this.fpsT = 0; this.fps = 0; this.tracked = new Map();
    onSettings(s => { const c = $('cross').style; c.setProperty('--c', s.crossColor); $('dot').style.background = s.reticle; $('dot').style.setProperty('--r', s.reticle); $('dot').style.scale = s.reticleSize; c.setProperty('--l', s.crossSize + 'px'); c.setProperty('--w', s.crossWidth + 'px'); c.setProperty('--o', s.crossOutline ? '0 0 0 1px rgba(0,0,0,.65)' : 'none'); $('cross').classList.toggle('dot', s.crossDot); });
  }
  /** Teammates over your own health, refreshed a few times a second. */
  mates(v, t) {
    const list = (v.state?.players ?? []).filter(p => p.team === t && p.id !== v.meId), box = $('mates'), key = list.map(p => p.id + p.name).join();
    if (box.key !== key) { box.key = key; box.replaceChildren(...(list.length ? [el('h4', '', TEAMS[t])] : []), ...list.map(p => { const r = el('div', 'mate'), i = el('i', 'crest'), w = el('div'); w.append(el('div', 'segs'), el('span', '', p.name)); r.append(i, w); return r; })); $('mates').dataset.team = t; }
    list.forEach((p, i) => { const r = box.querySelectorAll('.mate')[i], e = v.seen?.get(p.id), hp = p.alive ? e?.hp ?? v.max : 0; r.classList.toggle('dead', !p.alive); segments(r.querySelector('.segs'), hp, v.max); });
  }
  kit(s) {
    const box = $('kit'), key = [s.w0, s.w1, JSON.stringify(settings.binds)].join(); if (box.key !== key) { box.key = key; const k = (...ids) => ids.map(a => settings.binds[a]?.find(Boolean)).find(Boolean); box.replaceChildren(...[[ICON.melee, k('melee')], [ICON[s.w0], k('primary', 'slot1', 'weapon1')], [ICON[s.w1], k('secondary', 'slot2', 'weapon2')], [ICON.frag, k('nade', 'grenade', 'frag')]].map(([d, c]) => { const i = el('div'); i.append(icon(d), el('small', '', c ? keyName(c) : '')); return i; })); }
    [...box.children].forEach((e, i) => { e.className = i === (s.hold ? 3 : s.slot + 1) ? 'on' : i === 3 && !s.nades ? 'out' : ''; });
  }
  reset() { this.tracked.clear(); for (const id of ['feed', 'nums', 'hurts']) $(id).replaceChildren(); $('death').hidden = true; $('board').hidden = true; }
  frame(v) {
    const { s, w, state } = v;
    this.fpsN++; this.fpsT += v.dt; if (this.fpsT > .5) { this.fps = Math.round(this.fpsN / this.fpsT); this.fpsN = this.fpsT = 0; }
    $('net').hidden = !settings.showFps; set($('net'), `${this.fps} fps · ${Math.round(v.rtt)} ms`);
    $('vitals').hidden = $('ammo').hidden = !v.alive; if (!$('rose').children.length) for (let d = -360; d <= 720; d += 15) { const m = el('span', d % 45 ? '' : 'big', d % 45 ? String((d + 360) % 360) : ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][((d + 360) % 360) / 45]); m.style.left = d * 3.2 + 'px'; $('rose').append(m); } $('rose').style.transform = `translateX(${-(((-v.yaw * 180 / Math.PI) % 360 + 360) % 360) * 3.2}px)`; $('scope').hidden = !v.scoped; $('sway').style.setProperty('--r', (v.scoped && v.spreadPx > 4 ? v.spreadPx : 0) + 'px'); $('sway').hidden = v.spreadPx <= 4;
    set($('hp'), String(v.hp)); set($('hpmax'), '/ ' + v.max); segments($('hpbar'), v.hp, v.max); set($('self'), v.me?.name ?? ''); $('vitals').classList.toggle('low', v.hp < v.max * .35);
    const ammo = s.hold ? s.nades : s.slot ? s.a1 : s.a0; set($('mag'), String(ammo)); set($('cap'), s.hold ? '' : String(w.twin && !s.slot ? s.spare : w.mag)); set($('gun'), s.hold ? 'Frag' : s.reload ? 'Reloading' : w.name); $('ammo').classList.toggle('low', !s.hold && ammo <= w.mag * .25); this.kit(s);
    const c = $('cross'); c.hidden = !v.alive || v.busy; $('dot').className = settings.sights[w.id] ?? 'iron'; $('dot').style.opacity = v.alive && !w.scope && s.ads > .6 ? (s.ads - .6) / .4 : 0; c.style.opacity = w.scope ? (v.scoped ? 0 : .5) : 1 - s.ads; c.style.setProperty('--g', settings.crossGap + (settings.crossSpread ? Math.min(90, v.spreadPx) : 0) + 'px');
    if (!state) return;
    const t = v.me?.team ?? 0; set($('s0'), String(state.score[t])); set($('s1'), String(state.score[1 - t])); $('mine').dataset.team = t; $('theirs').dataset.team = 1 - t; const goal = v.rules.mode === 'tdm' ? v.rules.killGoal : v.rules.roundGoal; set($('to'), 'First to ' + goal); for (const i of [0, 1]) { $(i ? 'theirs' : 'mine').classList.toggle('lead', state.score[i ? 1 - t : t] > state.score[i ? t : 1 - t]); $('p' + i).style.transform = `scaleX(${Math.min(1, state.score[i ? 1 - t : t] / goal)})`; } if (!this.mateT || performance.now() - this.mateT > 120) { this.mateT = performance.now(); this.mates(v, t); } set($('time'), v.left != null ? clock(v.left) : '');
    set($('goal'), v.rules.mode === 'tdm' ? 'TDM' : v.rules.mode === 'snd' ? (state.bomb?.st === 'planted' ? `Bomb at ${state.bomb.site}` : t === state.att ? 'Attack' : 'Defend') : `Round ${state.round}`); $('time').className = state.bomb?.st === 'planted' ? 'hot' : ''; const up = q => v.rules.mode === 'tdm' ? '' : state.players.filter(p => p.team === q && p.alive).length + ' alive'; set($('n0'), up(t)); set($('n1'), up(1 - t));
    let big = '', sub = '';
    if (state.phase === 'countdown') { big = String(Math.max(1, Math.ceil(v.left / 1000))); sub = v.rules.mode !== 'snd' ? 'Get ready' : t === state.att ? (state.bomb?.by === v.meId ? 'You have the bomb. Plant it at A or B.' : 'Attack: get the bomb planted at A or B.') : 'Defend: stop them planting at A or B.'; }
    else if (state.phase === 'roundEnd') { big = state.roundWinner < 0 ? 'Round drawn' : state.roundWinner === t ? 'Round won' : 'Round lost'; sub = { blast: 'The bomb went off', defused: 'The bomb was defused', time: 'The bomb was never planted', wiped: `${state.roundWinner === t ? 'Enemy' : 'Your'} team eliminated` }[state.why] ?? ''; }
    else if (state.phase === 'ended') { big = state.winner < 0 ? 'Draw' : state.winner === t ? 'Victory' : 'Defeat'; sub = 'Back to the lobby in a moment'; }
    set($('big'), big); set($('sub'), sub);
    $('death').hidden = v.alive || state.phase !== 'live'; if (!v.alive) { const n = v.rules.respawn - (performance.now() - v.diedAt) / 1000; set($('respawn'), v.rules.mode !== 'tdm' ? 'Out until next round' : n > 0 ? `Respawning in ${n.toFixed(1)}` : 'Respawning'); }
    if (state.phase === 'ended' || this.show) { $('board').hidden = false; if (this.shown !== state) { this.shown = state; this.board(state, t); } } else $('board').hidden = true;
  }
  board(state, mine) {
    $('board').replaceChildren(...[mine, 1 - mine].map(team => {
      const tb = el('table'), head = el('tr'); tb.dataset.team = team; for (const h of [`${team === mine ? 'Your team' : 'Enemy team'}  ${state.score[team]}`, 'Kills', 'Deaths', 'Damage', 'Ping']) head.append(el('th', '', h)); tb.append(head);
      for (const p of state.players.filter(p => p.team === team).sort((a, b) => b.k - a.k || a.d - b.d)) { const r = el('tr', p.alive ? '' : 'dead'); for (const c of [p.name, p.k, p.d, p.dmg, p.bot ? 'bot' : p.ping]) r.append(el('td', '', c)); tb.append(r); }
      return tb;
    }));
  }
  feed(e, info) {
    const row = el('div'), who = id => { const p = info.get(id), x = el('b', '', p?.name ?? '?'); x.dataset.team = p?.team ?? 0; return x; };
    if (e.by != null) row.append(who(e.by)); row.append(el('span', '', ` ${e.how}${e.head ? ' · head' : ''} `), who(e.id)); $('feed').prepend(row); setTimeout(() => row.remove(), 5000); while ($('feed').children.length > 6) $('feed').lastChild.remove();
  }
  died(e, info) { const p = info.get(e.by); set($('killer'), p ? `${p.name} got you with ${e.how}${e.hp ? ` (${e.hp} health left)` : ''}` : e.how === 'Bomb' ? 'The bomb got you' : 'You took yourself out'); }
  hit(m) { const h = $('hitmark'); h.className = m.dead ? 'kill' : m.head ? 'head' : ''; h.getAnimations().forEach(a => a.cancel()); h.animate([{ opacity: 1, transform: `translate(-50%,-50%) scale(${m.dead ? 1.5 : 1.2})` }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)', offset: .4 }, { opacity: 0, transform: 'translate(-50%,-50%) scale(1)' }], m.dead ? 420 : 220); }
  /** A health bar and running damage total over whoever you're hitting. */
  damage(m, who) {
    let t = this.tracked.get(m.id);
    if (!t) { const e = el('div', 'foe'), n = el('span', '', who?.name ?? ''), num = el('b'), bar = el('div'), chip = el('i', 'chip'), fill = el('i'); bar.append(chip, fill); e.append(n, num, bar); $('nums').append(e); this.tracked.set(m.id, t = { e, num, chip, fill, total: 0 }); }
    t.total += m.dmg; t.at = performance.now(); t.dead = m.dead; t.p = m.p; t.num.textContent = t.total; t.num.className = m.head ? 'head' : '';
    t.num.animate([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], 110);
  }
  /** Closing rings. mine: how much fuse the grenade in your hand has left, 0..1, or null. list: [[id, { x, y, z }, left]] */
  fuses(mine, cooking, list, cam) {
    const box = $('fuse'), ring = (e, k, big, small) => { e.style.setProperty('--d', small + (big - small) * k + 'px'); e.classList.toggle('hot', k < .34); };
    box.hidden = mine == null; if (mine != null) { ring(box, mine, 170, 26); box.classList.toggle('live', cooking); const name = keyName(settings.binds.fire.find(Boolean)); set($('fuse-tip'), cooking ? 'Let go to throw' : `Hold ${name[0].toLowerCase() + name.slice(1)} to cook, let go to throw`); }
    const all = this.rings ??= new Map(), here = new Set(list.map(([id]) => id)); for (const [id, e] of all) if (!here.has(id)) { e.remove(); all.delete(id); }
    for (const [id, n, k] of list) {
      let e = all.get(id); if (!e?.isConnected) { e = el('div', 'fuse live'); $('nums').append(e); all.set(id, e); }
      const v = cam.position.clone().set(n.x, n.y, n.z).project(cam); e.style.visibility = v.z > 1 ? 'hidden' : ''; if (v.z > 1) continue;
      ring(e, k, 84, 14); e.style.transform = `translate(${(v.x * .5 + .5) * innerWidth}px, ${(-v.y * .5 + .5) * innerHeight}px)`;
    }
  }
  /** Name, health and distance under each enemy, wherever they are. list: [[id, entity]] */
  eyes(list, info, cam) {
    const all = this.eyeTags ??= new Map(), here = new Set(list.map(([id]) => id)); for (const [id, t] of all) if (!here.has(id)) { t.remove(); all.delete(id); }
    for (const [id, e] of list) {
      let t = all.get(id); if (!t?.isConnected) { t = el('div', 'eye'); $('nums').append(t); all.set(id, t); }
      const v = cam.position.clone().set(e.x, e.y - .08, e.z).project(cam); t.style.visibility = v.z > 1 ? 'hidden' : ''; if (v.z > 1) continue;
      const text = `${info.get(id).name} · ${Math.ceil(e.hp)} hp · ${Math.round(Math.hypot(e.x - cam.position.x, e.y - cam.position.y, e.z - cam.position.z))} m`; if (t.textContent !== text) t.textContent = text;
      t.style.transform = `translate(${(v.x * .5 + .5) * innerWidth}px, ${(-v.y * .5 + .5) * innerHeight}px) translate(-50%, 0)`;
    }
  }
  bars(seen, cam, max, canSee) {
    const now = performance.now();
    for (const [id, t] of this.tracked) {
      const e = seen?.get(id), age = now - t.at;
      if (!e || age > (t.dead ? 900 : 2500)) { t.e.remove(); this.tracked.delete(id); continue; }
      const p = t.dead ? t.p : [e.x, e.y + e.h, e.z], v = cam.position.clone().set(p[0], p[1] + .28, p[2]).project(cam);
      const hide = v.z > 1 || !canSee(p[0], p[1] - .2, p[2]); t.e.style.visibility = hide ? 'hidden' : ''; if (hide) continue;
      t.e.style.transform = `translate(${(v.x * .5 + .5) * innerWidth}px, ${(-v.y * .5 + .5) * innerHeight}px) translate(-50%, -100%) scale(${settings.hudScale})`;
      const k = t.dead ? 0 : e.hp / max; t.fill.style.transform = t.chip.style.transform = `scaleX(${k})`;
    }
  }
  hurt(m, ang) { if (ang == null) return; const a = el('i'); a.style.transform = `rotate(${-ang}rad)`; $('hurts').append(a); a.animate([{ opacity: 1 }, { opacity: 0 }], 900).onfinish = () => a.remove(); }
}
