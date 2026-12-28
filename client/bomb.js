// Search and destroy as you see it: the bomb itself, site and bomb markers, prompts, progress and its sounds.
import * as THREE from 'three';
import { B } from '../shared/sim.js';
import { $, el } from './hud.js';
import { sfx } from './audio.js';
import { keyName, settings } from './settings.js';

const V = new THREE.Vector3();
const box = (w, h, d, c, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: c })); m.position.set(x, y, z); m.castShadow = true; return m; };
function model() {
  const g = new THREE.Group(); g.add(box(.44, .13, .3, 0x3a4246, 0, .065), box(.46, .03, .32, 0xd9a441, 0, .1), box(.2, .025, .13, 0x15201c, -.07, .14, .03), box(.012, .2, .012, 0x20272b, .19, .22, -.11));
  for (const x of [-.12, .02, .14]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.032, .032, .24, 10), new THREE.MeshLambertMaterial({ color: 0xb8432f })); c.rotation.x = Math.PI / 2; c.position.set(x, .155, -.06); g.add(c); }
  g.light = new THREE.Mesh(new THREE.SphereGeometry(.028, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff3b2a })); g.light.position.set(.13, .15, .09); g.add(g.light); return g;
}
export class Objective {
  constructor(scene, map) {
    this.scene = scene; this.map = map; this.mesh = model(); this.mesh.visible = false; scene.add(this.mesh); this.next = 0;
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
  /** v: { state, stateAt, left, me, team, alive, s, seen, cam, canSee } */
  frame(v, dt) {
    const st = v.state, b = st?.bomb, live = st?.phase === 'live', attack = st && v.team === st.att, now = performance.now();
    $('act').hidden = $('holdkey').hidden = true; $('carry').hidden = !(b?.st === 'carried' && b.by === v.me && v.alive);
    for (const t of this.tags) t.e.hidden = true; this.mesh.visible = false; if (!st || !b) return;
    // The bomb: on the ground, or on its carrier's back for their own team
    const c = b.st === 'carried' && b.by !== v.me ? v.seen?.get(b.by) : null, down = b.st === 'dropped' || b.st === 'planted' || b.st === 'defused';
    if (down) { this.mesh.visible = true; this.mesh.position.set(...b.p); this.mesh.rotation.set(0, .5, 0); } else if (c && c.flags & 1) { this.mesh.visible = true; this.mesh.position.set(c.x + Math.sin(c.yaw) * .2, c.y + c.h * .68, c.z + Math.cos(c.yaw) * .2); this.mesh.rotation.set(-Math.PI / 2, 0, c.yaw, 'YXZ'); this.mesh.rotation.set(Math.PI / 2, c.yaw, 0, 'YXZ'); }
    if (b.st === 'planted' && live) { if (now > this.next) { const k = Math.max(0, Math.min(1, v.left / 40000)); this.next = now + 130 + 870 * k; this.blink = 1; sfx.tick(b.p); } } else this.blink = Math.sin(now / 260) > .6 ? 1 : 0;
    this.blink = b.st === 'planted' ? Math.max(0, (this.blink ?? 0) - dt * 9) : this.blink; this.mesh.light.scale.setScalar(.6 + this.blink * 1.5);
    // Markers stay on screen: at the edge when what they point at is behind you
    if (live || st.phase === 'countdown') for (const t of this.tags) {
      if (t.bomb) { if (!(b.st === 'planted' || attack && b.st === 'dropped' || c && attack)) continue; t.at = c ? [c.x, c.y + c.h + .75, c.z] : [b.p[0], b.p[1] + .7, b.p[2]]; } else if (b.st === 'planted' && b.site !== t.s.id) continue;
      if (!t.bomb && b.st === 'planted') continue;
      V.set(...t.at).project(v.cam); const back = V.z > 1; let x = back ? -V.x : V.x, y = back ? -1 : V.y; const k = Math.max(1, Math.abs(x) / .9, back ? 1 : 0); x = Math.max(-.9, Math.min(.9, x / (back ? Math.max(.2, k * .5) : 1))); y = Math.max(-.3, Math.min(.72, y));
      const d = Math.hypot(t.at[0] - v.cam.position.x, t.at[2] - v.cam.position.z); t.e.hidden = false; t.e.style.transform = `translate(${(x * .5 + .5) * innerWidth}px, ${(-y * .5 + .5) * innerHeight}px) translate(-50%, -50%)`; t.e.style.opacity = Math.hypot(x, y) < .12 ? .35 : .92; const m = Math.round(d) + ' m'; if (t.e.lastChild.textContent !== m) t.e.lastChild.textContent = m; t.e.classList.toggle('hot', b.st === 'planted');
    }
    // Progress for whoever is working on it, and the prompt before that
    const a = b.act, mine = a?.by === v.me; if (live && a && (mine || v.watching === a.by)) { $('act').hidden = false; $('act').firstElementChild.textContent = a.kind === 'plant' ? 'Planting' : 'Defusing'; $('act').lastElementChild.firstElementChild.style.transform = `scaleX(${Math.min(1, (a.t + now - v.stateAt) / a.need)})`; }
    else if (live && v.alive) { const s = v.s, inSite = this.map.sites.some(q => s.x > q.x0 && s.x < q.x1 && s.z > q.z0 && s.z < q.z1 && s.y < q.y1), kind = b.st === 'carried' && b.by === v.me && inSite ? 'plant' : b.st === 'planted' && !attack && Math.hypot(s.x - b.p[0], s.z - b.p[2]) < 2 ? 'defuse' : null; if (kind && !(s.prev & B.USE)) { const t = `Hold ${keyName(settings.binds.use.find(Boolean)) || 'the use key'} to ${kind}`; $('holdkey').hidden = false; if ($('holdkey').textContent !== t) $('holdkey').textContent = t; } }
  }
  dispose() { for (const t of this.tags) t.e.remove(); this.scene.remove(this.mesh); this.mesh.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); for (const id of ['act', 'holdkey', 'carry']) $(id).hidden = true; $('call').getAnimations().forEach(a => a.cancel()); }
}
