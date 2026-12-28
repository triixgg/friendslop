import * as THREE from 'three';
import { gunModel } from './gunmodels.js';
import { buildGun, buildOptic, OPTIC_HEIGHT } from './arsenal.js';
export const TEAM_COLORS = [0x2fb8a6, 0xf2785c];
const mats = new Map();
const mat = c => { if (!mats.has(c)) mats.set(c, new THREE.MeshLambertMaterial({ color: c })); return mats.get(c); };
const unit = new THREE.BoxGeometry(1, 1, 1);
function part(g, c, w, h, d, x, y, z, rx = 0) { const m = new THREE.Mesh(unit, mat(c)); m.scale.set(w, h, d); m.position.set(x, y, z); m.rotation.x = rx; g.add(m); return m; }

export const SIGHTS = [['iron', 'Iron sights'], ['holo', 'Holo'], ['dot', 'Red dot']];
/** kind: 'iron', 'holo' or 'dot'. The sniper always uses its scope. Guns point down -z, grip near the origin. */
export function gun(id, kind = 'iron', lite = false) {
  if (id === 2) kind = 'iron';
  const g = gunModel(id, kind !== 'iron') ?? buildGun(id, kind === 'iron', lite);
  if (kind !== 'iron') {
    const [top, f, k] = g.userData.rail, o = buildOptic(kind), y = top + OPTIC_HEIGHT[kind] * k;
    o.scale.setScalar(k); o.position.set(0, y, -f); g.add(o); g.userData.sight = y; if (id < 5) g.userData.aimZ = f - .245; // every optic sits the same distance from the eye
  }
  g.userData.kind = kind; return g;
}

function label(text, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 48;
  const g = c.getContext('2d'); g.font = '600 30px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 6; g.strokeStyle = 'rgba(16,24,30,.8)'; g.strokeText(text, 128, 24); g.fillStyle = color; g.fillText(text, 128, 24);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, sizeAttenuation: false, transparent: true }));
  s.scale.set(.16, .03, 1); return s;
}

const helmet = new THREE.SphereGeometry(.19, 14, 10);
/** A chunky courier: round helmet with a visor band, padded vest, satchel, stubby legs. */
export class Character {
  constructor(name, team, friendly) {
    const c = TEAM_COLORS[team], r = this.root = new THREE.Group();
    const up = this.upper = new THREE.Group(); r.add(up);
    part(up, c, .5, .5, .3, 0, -.24, 0); part(up, 0x2b3440, .54, .14, .33, 0, -.44, 0); part(up, 0xf1e7d0, .3, .3, .14, .06, -.2, .2);
    const head = this.head = new THREE.Group(); head.position.y = .19; up.add(head);
    head.add(new THREE.Mesh(helmet, mat(c))); part(head, 0x1c232b, .3, .1, .1, 0, .01, -.13); part(head, 0xf1e7d0, .05, .06, .34, 0, .175, 0);
    this.arms = new THREE.Group(); up.add(this.arms);
    part(this.arms, c, .13, .13, .42, .24, -.1, -.16); part(this.arms, c, .13, .13, .5, -.2, -.12, -.2, .1).rotation.y = -.45;
    this.hold = new THREE.Group(); this.hold.position.set(.14, -.04, -.42); this.arms.add(this.hold);
    this.legs = [-.13, .13].map(x => { const l = new THREE.Group(); l.position.x = x; part(l, 0x2b3440, .18, 1, .2, 0, -.5, 0); r.add(l); return l; });
    if (friendly) { this.tag = label(name, '#c9fff4'); r.add(this.tag); }
    this.bubble = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .18, depthWrite: false })); r.add(this.bubble);
    this.weapon = -1; this.phase = 0; this.lean = 0;
  }
  update(e, dt, speed, flags) {
    const r = this.root; r.position.set(e.x, e.y, e.z); r.rotation.y = e.yaw;
    const leg = Math.max(.3, e.h - .88);
    this.upper.position.y = e.h - .36; this.head.rotation.x = e.pitch * .7; this.arms.rotation.x = e.pitch; this.arms.position.y = 0;
    this.lean += ((flags.slide ? .5 : 0) - this.lean) * Math.min(1, dt * 12); this.upper.rotation.x = this.lean * .5;
    this.phase += speed * dt * 2.1;
    const sw = flags.ground ? Math.min(1, speed / 6) * .75 : .5;
    this.legs.forEach((l, i) => { l.position.y = leg; l.scale.y = leg; l.rotation.x = flags.slide ? 1.25 - i * .25 : flags.ground ? Math.sin(this.phase + i * Math.PI) * sw : (i ? -.5 : .35); });
    if (e.weapon !== this.weapon) { this.weapon = e.weapon; this.hold.clear(); this.hold.add(gun(e.weapon, 'iron', true)); }
    this.bubble.visible = flags.shield; this.bubble.position.y = e.h / 2; this.bubble.scale.set(.6, e.h * .62, .6);
    if (this.tag) this.tag.position.y = e.h + .32;
  }
  dispose() { this.bubble.geometry.dispose(); this.bubble.material.dispose(); if (this.tag) { this.tag.material.map.dispose(); this.tag.material.dispose(); } }
}
