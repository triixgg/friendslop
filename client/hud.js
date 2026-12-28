import { settings, onSettings } from './settings.js';
export const $ = id => document.getElementById(id);
export function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
const set = (e, v) => { if (e.textContent !== v) e.textContent = v; };
const clock = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export class Hud {
  constructor() {
    this.fpsN = 0; this.fpsT = 0; this.fps = 0; this.tracked = new Map();
    onSettings(s => { const c = $('cross').style; c.setProperty('--c', s.crossColor); $('dot').style.background = s.reticle; $('dot').style.setProperty('--r', s.reticle); c.setProperty('--l', s.crossSize + 'px'); c.setProperty('--w', s.crossWidth + 'px'); c.setProperty('--o', s.crossOutline ? '0 0 0 1px rgba(0,0,0,.65)' : 'none'); $('cross').classList.toggle('dot', s.crossDot); });
  }
  reset() { this.tracked.clear(); for (const id of ['feed', 'nums', 'hurts']) $(id).replaceChildren(); $('death').hidden = true; $('board').hidden = true; }
  frame(v) {
    const { s, w, state } = v;
    this.fpsN++; this.fpsT += v.dt; if (this.fpsT > .5) { this.fps = Math.round(this.fpsN / this.fpsT); this.fpsN = this.fpsT = 0; }
    $('net').hidden = !settings.showFps; set($('net'), `${this.fps} fps · ${Math.round(v.rtt)} ms`);
    $('vitals').hidden = $('ammo').hidden = !v.alive; $('scope').hidden = !v.scoped;
    set($('hp'), String(v.hp)); $('hpbar').style.transform = `scaleX(${Math.max(0, v.hp / v.max)})`; $('vitals').classList.toggle('low', v.hp < v.max * .35);
    const ammo = s.slot ? s.a1 : s.a0; set($('mag'), String(ammo)); set($('cap'), '/ ' + w.mag); set($('gun'), s.reload ? 'Reloading' : w.name); $('ammo').classList.toggle('low', ammo <= w.mag * .25); $('frag').style.opacity = s.nades ? 1 : .25;
    const c = $('cross'); c.hidden = !v.alive; $('dot').className = settings.sights[w.id] ?? 'iron'; $('dot').style.opacity = v.alive && !w.scope && s.ads > .6 ? (s.ads - .6) / .4 : 0; c.style.opacity = w.scope ? (v.scoped ? 0 : .5) : 1 - s.ads; c.style.setProperty('--g', settings.crossGap + (settings.crossSpread ? Math.min(90, v.spreadPx) : 0) + 'px');
    if (!state) return;
    const t = v.me?.team ?? 0; set($('s0'), String(state.score[t])); set($('s1'), String(state.score[1 - t])); $('score').dataset.team = t; set($('time'), v.left != null ? clock(v.left) : '');
    set($('goal'), v.rules.mode === 'tdm' ? `First to ${v.rules.killGoal}` : `Round ${state.round} · first to ${v.rules.roundGoal}`);
    let big = '', sub = '';
    if (state.phase === 'countdown') { big = String(Math.max(1, Math.ceil(v.left / 1000))); sub = 'Get ready'; }
    else if (state.phase === 'roundEnd') big = state.roundWinner < 0 ? 'Round drawn' : state.roundWinner === t ? 'Round won' : 'Round lost';
    else if (state.phase === 'ended') { big = state.winner < 0 ? 'Draw' : state.winner === t ? 'Victory' : 'Defeat'; sub = 'Back to the lobby in a moment'; }
    set($('big'), big); set($('sub'), sub);
    $('death').hidden = v.alive || state.phase !== 'live'; if (!v.alive) { const n = v.rules.respawn - (performance.now() - v.diedAt) / 1000; set($('respawn'), v.rules.mode === 'rounds' ? 'Out until next round' : n > 0 ? `Respawning in ${n.toFixed(1)}` : 'Respawning'); }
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
  died(e, info) { const p = info.get(e.by); set($('killer'), p ? `${p.name} got you with ${e.how}${e.hp ? ` (${e.hp} health left)` : ''}` : 'You took yourself out'); }
  hit(m) { const h = $('hitmark'); h.className = m.dead ? 'kill' : m.head ? 'head' : ''; h.getAnimations().forEach(a => a.cancel()); h.animate([{ opacity: 1, transform: `translate(-50%,-50%) scale(${m.dead ? 1.5 : 1.2})` }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)', offset: .4 }, { opacity: 0, transform: 'translate(-50%,-50%) scale(1)' }], m.dead ? 420 : 220); }
  /** A health bar and running damage total over whoever you're hitting. */
  damage(m, who) {
    let t = this.tracked.get(m.id);
    if (!t) { const e = el('div', 'foe'), n = el('span', '', who?.name ?? ''), num = el('b'), bar = el('div'), chip = el('i', 'chip'), fill = el('i'); bar.append(chip, fill); e.append(n, num, bar); $('nums').append(e); this.tracked.set(m.id, t = { e, num, chip, fill, total: 0 }); }
    t.total += m.dmg; t.at = performance.now(); t.dead = m.dead; t.p = m.p; t.num.textContent = t.total; t.num.className = m.head ? 'head' : '';
    t.num.animate([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], 110);
  }
  bars(seen, cam, max, canSee) {
    const now = performance.now();
    for (const [id, t] of this.tracked) {
      const e = seen?.get(id), age = now - t.at;
      if (!e || age > (t.dead ? 900 : 2500)) { t.e.remove(); this.tracked.delete(id); continue; }
      const p = t.dead ? t.p : [e.x, e.y + e.h, e.z], v = cam.position.clone().set(p[0], p[1] + .28, p[2]).project(cam);
      const hide = v.z > 1 || !canSee(p[0], p[1] - .2, p[2]); t.e.style.visibility = hide ? 'hidden' : ''; if (hide) continue;
      t.e.style.transform = `translate(${(v.x * .5 + .5) * innerWidth}px, ${(-v.y * .5 + .5) * innerHeight}px) translate(-50%, -100%)`;
      const k = t.dead ? 0 : e.hp / max; t.fill.style.transform = t.chip.style.transform = `scaleX(${k})`;
    }
  }
  hurt(m, ang) { if (ang == null) return; const a = el('i'); a.style.transform = `rotate(${-ang}rad)`; $('hurts').append(a); a.animate([{ opacity: 1 }, { opacity: 0 }], 900).onfinish = () => a.remove(); }
}
