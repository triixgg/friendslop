// Every gun stat lives here. Server and client both read this file.
// dmg: per pellet · rpm · head: headshot multiplier · near/far/min: falloff start, end, floor
// hip/ads: spread in radians (0.003 is 3 cm at 10 m); moving, jumping and spraying never add to it. The sniper is the exception: true only when scoped in and standing still · kick: [up, side] degrees per shot · twin: the gun carries two magazines, and this is the seconds it takes to change from one to the other · zoom: ADS field-of-view multiplier
export const WEAPONS = [
  { id: 0, name: 'VK-47', kind: 'Assault rifle', slot: 0, auto: true, dmg: 21, rpm: 660, head: 1.5, mag: 30, reload: 1.9, near: 24, far: 45, min: 0.65,
    hip: 0.003, ads: 0, adsTime: 0.17, zoom: 0.78, move: 1.0, draw: 0.35, kick: [0.52, 0.2], pellets: 1 },
  { id: 1, name: 'MP5K', kind: 'SMG', slot: 0, auto: true, dmg: 15, rpm: 930, head: 1.4, mag: 34, reload: 1, near: 20, far: 42, min: 0.65,
    hip: 0.0035, ads: 0, adsTime: 0.12, zoom: 0.86, move: 1.06, draw: 0.28, kick: [0.36, 0.26], pellets: 1 },
  { id: 2, name: 'M-98 Phantom', kind: 'Bolt-action sniper', slot: 0, auto: false, dmg: 80, rpm: 52, head: 2.2, mag: 5, reload: 2.4, near: 200, far: 201, min: 1,
    hip: 0.07, ads: 0, adsTime: 0.26, zoom: 0.33, move: 0.95, draw: 0.5, kick: [2.6, 0.5], pellets: 1, scope: true },
  { id: 3, name: 'M-12 Riot', kind: 'Pump shotgun', slot: 0, auto: false, dmg: 6, rpm: 78, head: 1, mag: 6, reload: 2.3, near: 5, far: 13, min: 0.12,
    hip: 0.044, ads: 0.038, adsTime: 0.16, zoom: 0.88, move: 1.02, draw: 0.4, kick: [2.4, 0.6], pellets: 10 },
  { id: 4, name: 'M60 Titan', kind: 'Light machine gun', slot: 0, auto: true, dmg: 24, rpm: 540, head: 1.4, mag: 60, reload: 3.3, near: 30, far: 55, min: 0.7,
    hip: 0.0045, ads: 0, adsTime: 0.27, zoom: 0.8, move: 0.9, draw: 0.6, kick: [0.6, 0.32], pellets: 1 },
  { id: 5, name: 'P-19', kind: 'Pistol', slot: 1, auto: false, dmg: 27, rpm: 400, head: 1.6, mag: 14, reload: 1.25, near: 14, far: 32, min: 0.55,
    hip: 0.0025, ads: 0, adsTime: 0.1, zoom: 0.88, move: 1.08, draw: 0.2, kick: [0.8, 0.25], pellets: 1 },
  { id: 6, name: '.44 Revenant', kind: 'Heavy revolver', slot: 1, auto: false, dmg: 58, rpm: 145, head: 1.75, mag: 6, reload: 2.0, near: 18, far: 40, min: 0.6,
    hip: 0.0025, ads: 0, adsTime: 0.15, zoom: 0.82, move: 1.04, draw: 0.3, kick: [2.2, 0.4], pellets: 1 },
  { id: 7, name: 'ARX-250', kind: 'Twin-mag rifle', slot: 0, auto: true, dmg: 17, rpm: 800, head: 1.5, mag: 30, reload: 1.2, twin: 0.4, near: 32, far: 48, min: 0.55,
    hip: 0.003, ads: 0, adsTime: 0.15, zoom: 0.8, move: 1.03, draw: 0.32, kick: [0.44, 0.24], pellets: 1 },
];
export const PRIMARIES = WEAPONS.filter(w => w.slot === 0).map(w => w.id);
export const SECONDARIES = WEAPONS.filter(w => w.slot === 1).map(w => w.id);
export const MELEE = { dmg: 110, range: 2.1, cd: 0.7 };
// fuse: seconds from pulling the pin, whether it is still in the hand or already thrown · draw: time to take it out or get the gun back
/** Light enough to run with in one hand, held straight up. The rest are carried low in both. */
export const oneHanded = w => !!w.slot || w.id === 1;
export const NADE = { count: 1, fuse: 3, draw: 0.28, speed: 17, cd: 0.7, radius: 6,
  dmg: [[1, 200], [2, 150], [3, 150], [5, 75], [6, 75]] };           // [metres from the blast, damage], sliding evenly from one to the next; nothing beyond the radius
export function blast(d) {
  if (d > NADE.radius) return 0; const l = NADE.dmg, i = l.findIndex(p => d <= p[0]); if (i <= 0) return l[0][1];
  const [a, x] = l[i - 1], [b, y] = l[i]; return Math.round(x + (y - x) * (d - a) / (b - a));
}

export function falloff(w, dist) {
  if (dist <= w.near) return 1;
  if (dist >= w.far) return w.min;
  return 1 - (1 - w.min) * (dist - w.near) / (w.far - w.near);
}
