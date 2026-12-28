import * as THREE from 'three';
import { gunModel } from './gunmodels.js';
export const TEAM_COLORS = [0x2fb8a6, 0xf2785c];
const mats = new Map();
const mat = c => { if (!mats.has(c)) mats.set(c, new THREE.MeshLambertMaterial({ color: c })); return mats.get(c); };
const unit = new THREE.BoxGeometry(1, 1, 1);
function part(g, c, w, h, d, x, y, z, rx = 0) { const m = new THREE.Mesh(unit, mat(c)); m.scale.set(w, h, d); m.position.set(x, y, z); m.rotation.x = rx; g.add(m); return m; }

// Guns point down -z with the grip near the origin. `sight` is the height that lines up with the eye.
const GREY = 0x39424c, DARK = 0x20262c, PALE = 0xe9e2d0;
const posts = (g, y, z, c) => { part(g, DARK, .104, .012, .04, 0, y - .098, z); part(g, DARK, .03, .05, .04, 0, y - .12, z); for (const x of [-.05, .05]) { part(g, DARK, .007, .1, .024, x, y - .046, z, .2); part(g, c, .009, .014, .024, x, y + .008, z + .01, .2); } return y; };
const BUILD = [
  g => { part(g, PALE, .07, .1, .42, 0, .02, -.1); part(g, GREY, .05, .06, .34, 0, .03, -.44); part(g, 0x2fa7b8, .072, .03, .3, 0, .0, -.12); part(g, DARK, .05, .2, .08, 0, -.12, -.16, .2); part(g, DARK, .05, .13, .06, 0, -.09, .06, -.3); part(g, GREY, .06, .09, .2, 0, 0, .2); return posts(g, .21, -.06, 0x2fa7b8); },
  g => { part(g, 0xf0b429, .08, .11, .28, 0, .01, -.08); part(g, DARK, .04, .04, .16, 0, .03, -.28); part(g, DARK, .045, .24, .05, 0, -.15, -.12); part(g, DARK, .05, .12, .06, 0, -.09, .05, -.3); part(g, GREY, .02, .02, .2, 0, .02, .16); return posts(g, .205, -.05, 0xf0b429); },
  g => { part(g, 0x5b7a52, .07, .1, .5, 0, 0, -.05); part(g, DARK, .035, .035, .62, 0, .03, -.6); part(g, DARK, .07, .07, .26, 0, .12, -.08); part(g, 0x8fd3e8, .05, .05, .01, 0, .12, .055); part(g, 0x5b7a52, .06, .13, .24, 0, -.03, .28); part(g, DARK, .05, .1, .08, 0, -.09, -.1); part(g, PALE, .09, .02, .02, .05, .04, .05); return .12; },
  g => { part(g, 0xa8603c, .075, .09, .3, 0, -.01, .08); part(g, DARK, .05, .05, .56, 0, .04, -.34); part(g, DARK, .045, .045, .46, 0, -.012, -.3); part(g, 0xa8603c, .075, .06, .18, 0, -.015, -.3); part(g, 0xa8603c, .06, .12, .2, 0, -.05, .28, .15); part(g, 0xf0b429, .014, .02, .014, 0, .075, -.6); return .09; },
  g => { part(g, 0x7a4f8f, .1, .14, .46, 0, 0, -.06); part(g, DARK, .05, .05, .42, 0, .03, -.48); part(g, GREY, .16, .17, .18, -.03, -.14, -.12); part(g, DARK, .05, .13, .06, 0, -.11, .1, -.3); part(g, GREY, .07, .1, .22, 0, 0, .27); return posts(g, .215, -.04, 0xb887cf); },
  g => { part(g, PALE, .045, .06, .22, 0, .02, -.08); part(g, DARK, .042, .13, .06, 0, -.07, .0, -.2); part(g, 0xf2785c, .047, .015, .16, 0, -.015, -.08); part(g, DARK, .01, .02, .015, 0, .058, -.17); return .07; },
  g => { part(g, 0xc7ccd1, .045, .05, .3, 0, .035, -.16); part(g, 0xc7ccd1, .075, .075, .09, 0, .01, -.02); part(g, 0xa8603c, .045, .14, .06, 0, -.09, .06, -.35); part(g, DARK, .01, .025, .02, 0, .07, -.29); return .082; },
];
export function gun(id) { const model = gunModel(id); if (model) return model; const g = new THREE.Group(); g.userData.sight = BUILD[id](g); g.userData.muzzle = [-.62, -.38, -.92, -.63, -.7, -.2, -.32][id]; return g; }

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
    if (e.weapon !== this.weapon) { this.weapon = e.weapon; this.hold.clear(); this.hold.add(gun(e.weapon)); }
    this.bubble.visible = flags.shield; this.bubble.position.y = e.h / 2; this.bubble.scale.set(.6, e.h * .62, .6);
    if (this.tag) this.tag.position.y = e.h + .32;
  }
  dispose() { this.bubble.geometry.dispose(); this.bubble.material.dispose(); if (this.tag) { this.tag.material.map.dispose(); this.tag.material.dispose(); } }
}
