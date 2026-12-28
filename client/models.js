import * as THREE from 'three';
import { gunModel } from './gunmodels.js';
import { WEAPONS } from '../shared/weapons.js';
import { wear } from './skin.js';
import { buildGun, buildOptic, OPTIC_HEIGHT, OPTIC_SIZE } from './arsenal.js';

export const SIGHTS = [['iron', 'Iron sights'], ['holo', 'Holo'], ['dot', 'Red dot']];
/** kind: 'iron', 'holo' or 'dot'. The sniper always uses its scope. camo: from camoOf in skin.js, or null for the gun's own look. paint: the same for the holo or red dot. Guns point down -z, grip near the origin. */
export function gun(id, kind = 'iron', lite = false, camo = null, paint = null) {
  if (id === 2) kind = 'iron';
  const g = gunModel(id, kind !== 'iron', lite) ?? buildGun(id, kind === 'iron', lite); if (camo !== null) wear(g, id, camo);
  if (kind !== 'iron') {
    const [top, f, size] = g.userData.rail, k = size * OPTIC_SIZE[kind], o = buildOptic(kind), y = top + OPTIC_HEIGHT[kind] * k;
    if (paint !== null) wear(o.children[0], kind, paint); o.scale.setScalar(k); o.position.set(0, y, -f); g.add(o); g.userData.sight = y; g.userData.aimMark = o.userData.mark; if (!WEAPONS[id].slot) g.userData.aimZ = f - .245; // every optic sits the same distance from the eye
  }
  g.userData.kind = kind; g.userData.camo = camo; g.userData.paint = paint; return g;
}

export function label(text, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 48;
  const g = c.getContext('2d'); g.font = '600 30px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 6; g.strokeStyle = 'rgba(16,24,30,.8)'; g.strokeText(text, 128, 24); g.fillStyle = color; g.fillText(text, 128, 24);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, sizeAttenuation: false, transparent: true }));
  s.scale.set(.16, .03, 1); return s;
}
