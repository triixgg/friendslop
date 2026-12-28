// Search and destroy as you see it: the bomb itself, site and bomb markers, prompts, progress and its sounds.
import * as THREE from 'three';
import { B } from '../shared/sim.js';
import { $, el } from './hud.js';
import { sfx } from './audio.js';
import { keyName, settings } from './settings.js';
import { bombGrip } from './character.js';

const V = new THREE.Vector3();
const box = (w, h, d, c, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: c })); m.position.set(x, y, z); m.castShadow = true; return m; };
function model() {
  const g = new THREE.Group(), M = c => new THREE.MeshStandardMaterial({ color: c, roughness: .55, metalness: .25 }), put = (geo, c, x, y, z) => { const m = new THREE.Mesh(geo, typeof c === 'number' ? M(c) : c); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; }, cube = (w, h, d, c, x, y, z) => put(new THREE.BoxGeometry(w, h, d), c, x, y, z);
  cube(.44, .1, .3, 0x33393d, 0, .055, 0); cube(.47, .022, .33, 0xd9a441, 0, .1, 0); for (const x of [-.215, .215]) for (const z of [-.145, .145]) cube(.045, .13, .045, 0x1c2124, x, .065, z);
  for (const x of [-.13, -.04, .05]) { put(new THREE.CylinderGeometry(.03, .03, .25, 14).rotateZ(Math.PI / 2), 0xb8432f, .02, .135, -.115 + (x + .13) * .72); }
  for (const x of [-.09, .1]) cube(.02, .075, .22, 0x15191c, x, .145, -.05);
  cube(.15, .035, .12, 0x15191c, -.035, .125, .085); for (let i = 0; i < 9; i++) cube(.026, .012, .02, 0xb9c0c2, -.07 + i % 3 * .036, .147, .055 + Math.floor(i / 3) * .03); // keypad
  cube(.1, .012, .045, new THREE.MeshBasicMaterial({ color: 0x2b1512 }), .115, .118, .105); g.screen = cube(.084, .014, .03, new THREE.MeshBasicMaterial({ color: 0xff5140 }), .115, .119, .105);
  for (const [x, c] of [[-.03, 0xd8d3c4], [.03, 0x2f6fb0], [.08, 0xc9a24a]]) put(new THREE.TorusGeometry(.045, .006, 6, 14, Math.PI), c, x, .15, .02).rotation.y = Math.PI / 2;
  cube(.01, .2, .01, 0x20272b, .2, .2, -.12); g.light = put(new THREE.SphereGeometry(.018, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff3b2a }), .2, .125, .03); return g;
}
const ease = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }, M4 = new THREE.Matrix4();
/** How far along the hands are, for progress t from 0 to 1: how low the bomb is, how much they are typing, and the press of each key. */
export function handiwork(kind, t, need) {
  const plant = kind === 'plant', down = plant ? ease((t - .1) / .32) : 1, typing = plant ? ease((t - .42) / .1) * (1 - ease((t - .93) / .07)) : ease(t / .08), keys = t * need / 1000 * 3.1, k = keys % 1;
  return { down, typing, tap: Math.max(0, Math.sin(Math.min(1, k * 1.7) * Math.PI)), side: [-1, .4, 1, -.3, .7][Math.floor(keys) % 5], keys: Math.floor(keys) };
}
export class Objective {
  constructor(scene, map) {
    this.scene = scene; this.map = map; this.mesh = model(); this.mesh.visible = false; scene.add(this.mesh); this.next = 0; this.work = null;
    this.tags = [...map.sites.map(s => ({ s, e: this.tag(s.id), at: [(s.x0 + s.x1) / 2, s.y0 + 2, (s.z0 + s.z1) / 2] })), { bomb: true, e: this.tag('', 'bomb'), at: [0, 0, 0] }];
  }
  tag(text, cls = '') { const e = el('div', 'mark ' + cls); e.append(el('b', '', text), el('small')); $('marks').append(e); return e; }
  event(e, team, info, att) {
    const who = info.get(e.by)?.name ?? 'Someone', mine = team === att;
    if (e.k === 'planted') { sfx.planted(); this.say(`Bomb planted at ${e.site}`); this.next = 0; }
    else if (e.k === 'defused') { sfx.defused(); this.say(`${who} defused the bomb`); }
    else if (e.k === 'planting' || e.k === 'defusing') sfx.arming(e.p.some(Boolean) ? e.p : null);
    else if (e.k === 'pick' && mine) this.say(`${who} has the bomb`); else if (e.k === 'drop' && mine) this.say('The bomb was dropped');
  }
  say(text) { const e = $('call'); e.textContent = text; e.getAnimations().forEach(a => a.cancel()); e.animate([{ opacity: 0 }, { opacity: 1, offset: .06 }, { opacity: 1, offset: .8 }, { opacity: 0 }], 3200); }
  /** Someone's hands are on the bomb: puts it where they are holding it. from: [x, y, z] in front of their chest. Returns what the arms need. */
  handle(act, sinceState, from) {
    const t = Math.min(1, (act.t + sinceState) / act.need), h = handiwork(act.kind, t, act.need), [x, y, z] = act.p, k = h.down;
    this.mesh.visible = true; this.mesh.position.set(from[0] + (x - from[0]) * k, from[1] + (y - from[1]) * k + Math.sin(k * Math.PI) * .05, from[2] + (z - from[2]) * k); this.mesh.rotation.set((1 - k) * .45, act.yaw, 0, 'YXZ'); this.mesh.updateMatrix();
    if (h.typing > .8 && h.keys !== this.key) { this.key = h.keys; sfx.key([x, y, z]); }
    return this.work = { by: act.by, kind: act.kind, t, at: M4.copy(this.mesh.matrix), grip: bombGrip(h.typing, h.tap, h.side) };
  }
  /** v: { state, stateAt, left, me, team, alive, s, seen, cam, canSee } */
  frame(v, dt) {
    const st = v.state, b = st?.bomb, live = st?.phase === 'live', attack = st && v.team === st.att, now = performance.now();
    $('act').hidden = $('holdkey').hidden = true; $('carry').hidden = !(b?.st === 'carried' && b.by === v.me && v.alive);
    for (const t of this.tags) t.e.hidden = true; this.mesh.visible = false; if (!b?.act) this.work = null; if (!st || !b) return;
    // The bomb: on the ground, or on its carrier's back for their own team
    const c = b.st === 'carried' && b.by !== v.me ? v.seen?.get(b.by) : null, down = b.st === 'dropped' || b.st === 'planted' || b.st === 'defused';
    if (b.act && this.work?.by === b.act.by) this.mesh.visible = true; else if (down) { this.mesh.visible = true; this.mesh.position.set(...b.p); this.mesh.rotation.set(0, b.yaw ?? .5, 0); } else if (c && c.flags & 1) { this.mesh.visible = true; this.mesh.position.set(c.x + Math.sin(c.yaw) * .2, c.y + c.h * .68, c.z + Math.cos(c.yaw) * .2); this.mesh.rotation.set(-Math.PI / 2, 0, c.yaw, 'YXZ'); this.mesh.rotation.set(Math.PI / 2, c.yaw, 0, 'YXZ'); }
    if (b.st === 'planted' && live) { if (now > this.next) { const k = Math.max(0, Math.min(1, v.left / 40000)); this.next = now + 130 + 870 * k; this.blink = 1; sfx.tick(b.p); } } else this.blink = Math.sin(now / 260) > .6 ? 1 : 0;
    this.blink = b.st === 'planted' ? Math.max(0, (this.blink ?? 0) - dt * 9) : this.blink; this.mesh.light.scale.setScalar(.7 + this.blink * .7); this.mesh.screen.visible = b.st === 'planted' || !!this.work;
    // Markers stay on screen: at the edge when what they point at is behind you
    if ((live || st.phase === 'countdown') && this.work?.by !== v.me) for (const t of this.tags) {
      // Nothing floats over a planted bomb for defenders: they know the site, and have to find the rest themselves
      if (t.bomb) { if (!attack || !(down || c) || b.st === 'defused') continue; t.at = c ? [c.x, c.y + c.h + .75, c.z] : [b.p[0], b.p[1] + .7, b.p[2]]; } else if (b.st === 'planted' && (attack || b.site !== t.s.id)) continue;
      V.set(...t.at).project(v.cam); const back = V.z > 1; let x = back ? -V.x : V.x, y = back ? -1 : V.y; const k = Math.max(1, Math.abs(x) / .9, back ? 1 : 0); x = Math.max(-.9, Math.min(.9, x / (back ? Math.max(.2, k * .5) : 1))); y = Math.max(-.3, Math.min(.72, y));
      const d = Math.hypot(t.at[0] - v.cam.position.x, t.at[2] - v.cam.position.z), planted = b.st === 'planted', far = planted ? t.bomb ? 14 : 24 : t.bomb && !c ? 3 : 0, show = far ? Math.min(1, (d - far) / 5) : 1; if (show <= 0) continue; t.e.hidden = false; t.e.classList.toggle('small', planted); t.e.style.transform = `translate(${(x * .5 + .5) * innerWidth}px, ${(-y * .5 + .5) * innerHeight}px) translate(-50%, -50%)`; t.e.style.opacity = (Math.hypot(x, y) < .14 ? .3 : planted ? .6 : .92) * show; const m = Math.round(d) + ' m'; if (t.e.lastChild.textContent !== m) t.e.lastChild.textContent = m; t.e.classList.toggle('hot', planted);
    }
    // Progress for whoever is working on it, and the prompt before that
    const a = b.act, mine = a?.by === v.me; if (live && a && (mine || v.watching === a.by)) { $('act').hidden = false; $('act').firstElementChild.textContent = a.kind === 'plant' ? 'Planting' : 'Defusing'; $('act').lastElementChild.firstElementChild.style.transform = `scaleX(${Math.min(1, (a.t + now - v.stateAt) / a.need)})`; }
    else if (live && v.alive) { const s = v.s, inSite = this.map.sites.some(q => s.x > q.x0 && s.x < q.x1 && s.z > q.z0 && s.z < q.z1 && s.y < q.y1), kind = b.st === 'carried' && b.by === v.me && inSite ? 'plant' : b.st === 'planted' && !attack && Math.hypot(s.x - b.p[0], s.z - b.p[2]) < 2 ? 'defuse' : null; if (kind && !(s.prev & B.USE)) { const t = `Hold ${keyName(settings.binds.use.find(Boolean)) || 'the use key'} to ${kind}`; $('holdkey').hidden = false; if ($('holdkey').textContent !== t) $('holdkey').textContent = t; } }
  }
  dispose() { for (const t of this.tags) t.e.remove(); this.scene.remove(this.mesh); this.mesh.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); for (const id of ['act', 'holdkey', 'carry']) $(id).hidden = true; $('call').getAnimations().forEach(a => a.cancel()); }
}
