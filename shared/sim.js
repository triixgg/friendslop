// The player simulation. The server runs it as the truth; the client runs the same code to predict.
// Anything here must depend only on (state, command, context) or prediction will drift.
import { WEAPONS, MELEE, NADE } from './weapons.js';
import { RADIUS, blocked, move, topAt, raycast, nearby } from './physics.js';

export const TICK = 120, DT = 1 / TICK;                       // simulation steps per second
export const STAND = 1.75, CROUCH = 1.1, EYE = 0.14;
export const B = { FWD: 1, BACK: 2, LEFT: 4, RIGHT: 8, JUMP: 16, CROUCH: 32, SPRINT: 64, FIRE: 128, ADS: 256, RELOAD: 512, MELEE: 1024, NADE: 2048, SLOT1: 4096, SLOT2: 8192, SWAP: 16384, USE: 32768, QUIET: 65536 };

export const MOVE = {
  walk: 5.5, sprint: 7.4, crouch: 3.1, adsMul: 0.88,
  crouchDown: 3.8, crouchUp: 3.4,                             // metres per second of height
  accel: 11.5, friction: 8, stopSpeed: 3, turnKeep: 0.55,     // turnKeep: how much of the speed friction takes in a turn is given back along the new direction
  gravity: 19.5, jump: 6.75, coyote: 0.1, jumpBuffer: 0.12,   // jump needs a fresh press; one made just before landing still counts
  airSteer: 13, landKeep: 0.5, slideKeep: 0.85, maxSpeed: 12,                  // air control bends your path but never adds speed; landing sheds part of any extra, less when you land straight into a slide
  slideMin: 5.2, slideBoost: 2.6, slideTop: 9.9, slideDrag: 1.7, slideBite: 0.4, slideEnd: 3.7, slideCd: 1.3, slideSteer: 0.8,
  climb: 2.15, climbReach: 1.75,                               // the highest edge you can pull yourself onto, from where you jumped, and from your feet: just over your head
  climbHold: 0.1, climbSpeed: 4.4, climbOut: 0.6,             // hang from it for a moment, then pull
};

// Order here is the wire order of the player's own state.
export const FIELDS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'h', 'ground', 'air', 'slide', 'slideCd', 'mantle', 'mx', 'mz', 'prev', 'hop',
  'alive', 'frozen', 'life', 'slot', 'w0', 'w1', 'a0', 'a1', 'cd', 'reload', 'sw', 'ads', 'shots', 'cool', 'melee', 'nades', 'nadeCd', 'trigger', 'hold', 'cook', 'spare', 'base'];

export function newState() {
  const s = {};
  for (const f of FIELDS) s[f] = 0;
  s.h = STAND; s.w1 = 5;
  return s;
}
export function spawnState(s, [x, y, z], w0, w1) {
  const life = (s.life + 1) % 1e6, frozen = s.frozen;
  Object.assign(s, newState(), { x, y: y + 0.01, z, alive: 1, life, frozen, w0, w1, a0: WEAPONS[w0].mag, a1: WEAPONS[w1].mag, spare: WEAPONS[w0].twin ? WEAPONS[w0].mag : 0, nades: NADE.count });
}
/** Rounds in the second magazine of a gun that carries two; it sits in the first slot. Swapping to it is quick while it is more than half full, otherwise both are replaced. */
export const quickSwap = (s, w) => !!w.twin && !s.slot && s.spare > w.mag / 2 && s.spare > s.a0;
export const reloadTime = (s, w) => quickSwap(s, w) ? w.twin : w.reload;
export const weaponOf = s => WEAPONS[s.slot ? s.w1 : s.w0];
export const eyeY = s => s.y + s.h - EYE;

export function lookDir(yaw, pitch) {
  const c = Math.cos(pitch);
  return [-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c];
}
function rand(n) {                                            // small integer hash to 0..1
  n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39);
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
}
/** Pellet directions for a shot. Seeded by the command number so both sides agree. */
export function shotDirs(w, spread, yaw, pitch, seq) {
  const out = [];
  for (let i = 0; i < w.pellets; i++) {
    const a = rand(seq * 31 + i * 7 + 1) * Math.PI * 2, r = Math.sqrt(rand(seq * 17 + i * 13 + 5)) * spread;
    const [fx, fy, fz] = lookDir(yaw, pitch), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const u = [Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), Math.cos(yaw) * Math.sin(pitch)];
    const cx = Math.cos(a) * r, cy = Math.sin(a) * r;
    const x = fx + rx * cx + u[0] * cy, y = fy + u[1] * cy, z = fz + rz * cx + u[2] * cy;
    const l = Math.hypot(x, y, z);
    out.push([x / l, y / l, z / l]);
  }
  return out;
}
/** How far shots can stray right now. A scoped rifle is only true when its owner stands still on the ground and is fully scoped in. */
export function spreadOf(s, w) {
  const aim = w.hip + (w.ads - w.hip) * s.ads; if (!w.scope) return aim;
  return Math.max(aim, w.hip * (s.ground ? Math.min(1, Math.max(0, Math.hypot(s.vx, s.vz) - .3) / 2.5) : 1));
}

/**
 * Advance one player by one tick.
 * cmd: { seq, btn, yaw, pitch }   ctx: { solids, speed }
 * on:  optional callbacks { fire, melee, frag, pin, nade, jump, land, slide, mantle, reload, swap, dry }
 */
export function step(s, cmd, ctx, on = null) {
  if (!s.alive) { s.prev = cmd.btn; return; }
  let btn = cmd.btn;
  if (s.frozen) btn &= ~(B.FWD | B.BACK | B.LEFT | B.RIGHT | B.JUMP | B.CROUCH | B.FIRE | B.MELEE | B.NADE);
  const pressed = btn & ~s.prev;
  s.prev = btn;
  movement(s, btn, pressed, cmd.yaw, ctx, on);
  weapons(s, btn, pressed, cmd, on);
}

function accelerate(s, wx, wz, speed, rate) {
  const add = speed - (s.vx * wx + s.vz * wz);
  if (add <= 0) return;
  const a = Math.min(add, rate * speed * DT);
  s.vx += wx * a; s.vz += wz * a;
}

function movement(s, btn, pressed, yaw, ctx, on) {
  const M = MOVE, solids = ctx.solids, w = weaponOf(s);
  const f = (btn & B.FWD ? 1 : 0) - (btn & B.BACK ? 1 : 0), r = (btn & B.RIGHT ? 1 : 0) - (btn & B.LEFT ? 1 : 0);
  const sin = Math.sin(yaw), cos = Math.cos(yaw), n = f && r ? Math.SQRT1_2 : 1;
  const wx = (-sin * f + cos * r) * n, wz = (-cos * f - sin * r) * n, wish = f || r;
  s.slideCd = Math.max(0, s.slideCd - DT);

  if (s.mantle) {                                             // hands on the edge: hang for a moment, pull up, go over
    s.air += DT; s.vx = s.vz = 0; const left = s.mantle - s.y;
    // The body folds as it comes up, so your eyes start level with the edge or just under it
    s.h = Math.max(CROUCH, Math.min(s.h - 6 * DT, CROUCH + Math.max(0, left - 0.9) * 0.64));
    if (s.air < M.climbHold) {
      const nx = s.x + s.mx * 3 * DT, nz = s.z + s.mz * 3 * DT; if (!blocked(solids, nx, s.y + 0.01, nz, s.h)) { s.x = nx; s.z = nz; }     // up against it
      s.vy = left < 0.75 ? -3 : 0; if (s.vy && !blocked(solids, s.x, s.y + s.vy * DT, s.z, s.h)) s.y += s.vy * DT;                           // your weight comes onto your hands
    } else { s.vy = Math.min(M.climbSpeed, 1 + (s.air - M.climbHold) * 20, 1.8 + Math.max(0, left) * 6); s.y = left > 0 ? Math.min(s.mantle, s.y + s.vy * DT) : Math.max(s.mantle, s.y - 3 * DT); }
    if (s.y === s.mantle && s.h < CROUCH + 0.05) {
      s.mantle = 0; s.vy = 0; s.h = CROUCH; s.air = OVER;
      const v = M.sprint * M.climbOut * ctx.speed;
      s.vx = s.mx * v; s.vz = s.mz * v;
    }
    return;
  }

  // Stance
  const wantLow = !!(btn & B.CROUCH);
  if (wantLow) s.h = Math.max(CROUCH, s.h - M.crouchDown * DT);
  else if (s.h < STAND) {
    const h = Math.min(STAND, s.h + M.crouchUp * DT);
    if (!blocked(solids, s.x, s.y + 0.01, s.z, h)) s.h = h;
  }
  const low = s.h < 1.45;
  let speed = Math.hypot(s.vx, s.vz);

  if (s.ground) {
    s.air = 0; s.base = s.y;
    if (wantLow && !s.slide && speed > M.slideMin) {
      s.slide = 1;
      if (!s.slideCd) {
        const to = Math.max(speed, Math.min(speed + M.slideBoost, M.slideTop * ctx.speed));
        s.vx *= to / speed; s.vz *= to / speed; speed = to;
        s.slideCd = M.slideCd;
      }
      on?.slide?.();
    }
  } else s.air += DT;
  if (s.slide && (!wantLow || (s.ground && speed < M.slideEnd))) s.slide = 0;

  s.hop = pressed & B.JUMP ? M.jumpBuffer : Math.max(0, s.hop - DT);
  const canJump = s.ground || (s.air < M.coyote && s.vy <= 0);
  if (s.hop && canJump && !blocked(solids, s.x, s.y + 0.05, s.z, s.h)) {
    s.vy = M.jump; s.ground = 0; s.air = 1; s.slide = 0; s.hop = 0;
    on?.jump?.();
  }

  if (s.ground) {
    if (s.slide) {
      const k = Math.max(0, speed - (M.slideDrag + Math.max(0, M.slideTop - speed) * M.slideBite) * DT) / (speed || 1);
      s.vx *= k; s.vz *= k;
      if (wish) {                                             // steer without gaining speed
        const nx = s.vx + wx * M.slideSteer * 6 * DT, nz = s.vz + wz * M.slideSteer * 6 * DT, l = Math.hypot(nx, nz) || 1, keep = speed * k;
        s.vx = nx / l * keep; s.vz = nz / l * keep;
      }
    } else {
      if (speed > 0) {
        const k = Math.max(0, speed - Math.max(speed, M.stopSpeed) * M.friction * DT) / speed;
        s.vx *= k; s.vz *= k;
      }
      if (wish) {
        const sprint = btn & B.SPRINT && !(btn & B.QUIET) && f > 0 && !low;
        let v = low ? M.crouch : sprint ? M.sprint : M.walk;
        v *= ctx.speed * w.move * (1 - (1 - M.adsMul) * s.ads);
        // Changing direction bends your run instead of braking it first
        const now = Math.hypot(s.vx, s.vz), along = s.vx * wx + s.vz * wz;
        if (now > 1 && along > 0) {
          const turn = 1 - Math.exp(-M.accel * M.turnKeep * DT), nx = s.vx + (wx * now - s.vx) * turn, nz = s.vz + (wz * now - s.vz) * turn, l = Math.hypot(nx, nz) || 1;
          s.vx = nx / l * now; s.vz = nz / l * now;
        }
        accelerate(s, wx, wz, v, M.accel);
      }
    }
  } else {
    s.vy -= M.gravity * DT;
    if (wish) {
      const top = Math.max(Math.hypot(s.vx, s.vz), M.walk * ctx.speed);
      s.vx += wx * M.airSteer * DT; s.vz += wz * M.airSteer * DT;
      const over = Math.hypot(s.vx, s.vz) / top; if (over > 1) { s.vx /= over; s.vz /= over; }
    }
  }
  const cap = M.maxSpeed * ctx.speed, now = Math.hypot(s.vx, s.vz);
  if (now > cap) { s.vx *= cap / now; s.vz *= cap / now; }

  const wasGround = s.ground, fall = s.vy;
  const floor = move(solids, s, DT);
  if (s.ground && !wasGround) {
    const v = Math.hypot(s.vx, s.vz), top = M.sprint * ctx.speed;
    if (v > top) { const k = (top + (v - top) * (btn & B.CROUCH ? M.slideKeep : M.landKeep)) / v; s.vx *= k; s.vz *= k; }
    on?.land?.(-fall);
  }
  if (floor?.dir && s.slide) {                                // ramps feed a slide downhill and eat it uphill
    const ax = floor.dir[1] === 'x', up = floor.dir[0] === '+' ? 1 : -1;
    const g = (floor.y1 - floor.y0) / (ax ? floor.x1 - floor.x0 : floor.z1 - floor.z0);
    s[ax ? 'vx' : 'vz'] -= up * g * M.gravity * 0.9 * DT;
  }

  // Mantle: airborne, holding jump and forward into an edge. After one, the next needs your feet on the ground first.
  if (!s.ground && btn & B.JUMP && f > 0 && s.vy < 6.2 && s.air < OVER) {
    const top = ledgeAt(solids, s, sin, cos);
    if (top !== null) { s.mantle = top + 0.02; s.mx = -sin; s.mz = -cos; s.slide = s.air = 0; on?.mantle?.(); }
  }
}
const OVER = 9;                                               // s.air after a mantle, until landing

/** Height of the edge that someone at s, facing (-sin, -cos), can grab and pull themselves up onto: a window sill, a crate, a wall. Or null. */
export function ledgeAt(solids, s, sin, cos) {
  const M = MOVE; let best = null;
  for (const d of [RADIUS + 0.3, RADIUS + 0.12]) {
    const px = s.x - sin * d, pz = s.z - cos * d, here = nearby(solids, px, pz).filter(b => !b.clip && px >= b.x0 && px <= b.x1 && pz >= b.z0 && pz <= b.z1);
    for (const b of here) {
      const top = topAt(b, px, pz), rise = top - s.y; if (rise < -0.5 || rise > M.climbReach || top - s.base > M.climb || best !== null && top >= best) continue;
      let gap = Infinity; for (const o of here) if (o.y0 > top + 0.02) gap = Math.min(gap, o.y0 - top);
      if (gap >= 2 && (rise < 0.4 || b.y0 >= s.y + s.h || top - s.base < 1.05 && s.vy > 0)) continue;     // out in the open, whatever a jump clears needs no hands
      if (blocked(solids, px, top + 0.01, pz, CROUCH, 0.2) || blocked(solids, s.x, Math.min(s.y, top) + 0.02, s.z, Math.max(rise, 0) + CROUCH)) continue;   // room up there, and nothing in the way of getting there
      best = top;
    }
    if (best !== null) break;
  }
  return best;
}

function weapons(s, btn, pressed, cmd, on) {
  s.melee = Math.max(0, s.melee - DT);
  s.nadeCd = Math.max(0, s.nadeCd - DT);
  s.sw = Math.max(0, s.sw - DT);
  s.cd -= DT;
  s.cool += DT;
  if (s.cool > 0.22) s.shots = 0;

  // Grenade. hold: it is in your hand. cook: seconds since the pin came out. Let go of fire to throw it with the fuse that is left.
  if (s.frozen) s.hold = s.cook = 0;
  if (s.cook) {
    s.cook += DT;
    if (btn & B.FIRE && s.cook < NADE.fuse) return;
    const left = Math.max(0, NADE.fuse - s.cook);
    s.nades--; s.hold = s.cook = s.trigger = 0; s.nadeCd = NADE.cd; s.sw = NADE.draw;
    on?.nade?.(cmd, left); return;
  }
  const away = s.hold && pressed & (B.NADE | B.SLOT1 | B.SLOT2 | B.SWAP | B.MELEE);

  let slot = s.slot;
  if (pressed & B.SLOT1) slot = 0;
  if (pressed & B.SLOT2) slot = 1;
  if (pressed & B.SWAP && !away) slot = 1 - slot;           // with a grenade out, swap goes back to the gun you had
  if (away) s.hold = s.trigger = 0;
  if (slot !== s.slot || away) {
    s.slot = slot; s.reload = 0; s.shots = 0; s.ads = 0; s.cd = 0;
    s.sw = weaponOf(s).draw;
    on?.swap?.();
  }
  const w = weaponOf(s), ammo = s.slot ? 'a1' : 'a0';
  if (s.hold) {
    s.ads = Math.max(0, s.ads - DT / (w.adsTime * 0.8));
    if (pressed & B.FIRE) s.trigger = 1;
    if (!(btn & B.FIRE)) s.trigger = 0;                       // a fresh click, so spraying into the grenade key doesn't pull the pin
    if (s.trigger && !s.sw && !s.mantle) { s.cook = DT; on?.pin?.(); }
    return;
  }

  const busy = s.sw > 0 || s.melee > MELEE.cd - 0.35 || s.nadeCd > NADE.cd - 0.3 || s.mantle;
  const aim = btn & B.ADS && !busy && !s.reload;
  s.ads = aim ? Math.min(1, s.ads + DT / w.adsTime) : Math.max(0, s.ads - DT / (w.adsTime * 0.8));

  if (s.reload > 0) {
    s.reload -= DT;
    if (s.reload <= 0) { s.reload = 0; if (quickSwap(s, w)) [s.a0, s.spare] = [s.spare, s.a0]; else { s[ammo] = w.mag; if (w.twin && !s.slot) s.spare = w.mag; } }
  }
  if (pressed & B.MELEE && !s.melee && !s.mantle) { s.melee = MELEE.cd; s.reload = 0; on?.melee?.(cmd); return; }
  if (pressed & B.NADE && !away && s.nades > 0 && !s.nadeCd && !s.mantle) { s.hold = 1; s.reload = s.trigger = s.shots = 0; s.sw = NADE.draw; on?.frag?.(); return; }
  if (busy) return;

  const wantsReload = pressed & B.RELOAD && (s[ammo] < w.mag || w.twin && !s.slot && s.spare < w.mag);
  if (!s.reload && (wantsReload || (s[ammo] === 0 && s.cd < 0 && btn & B.FIRE))) {
    if (s[ammo] === 0 && !wantsReload) on?.dry?.();
    s.reload = reloadTime(s, w); on?.reload?.(w, quickSwap(s, w));
    return;
  }
  // Semi-auto guns accept a click made slightly early, so fast clicking never drops shots.
  if (pressed & B.FIRE) s.trigger = 1;
  if (!(btn & B.FIRE)) s.trigger = 0;
  const pull = w.auto ? btn & B.FIRE : s.trigger;
  if (pull && s.cd <= 0 && s[ammo] > 0 && !s.reload) {
    const spread = spreadOf(s, w);
    s.cd = Math.max(s.cd, -DT) + 60 / w.rpm;
    s[ammo]--; s.shots++; s.cool = 0; s.trigger = 0;
    on?.fire?.({ w, spread, seq: cmd.seq, yaw: cmd.yaw, pitch: cmd.pitch, n: s.shots });
  }
}

// ---- Grenades: simple bouncing points, stepped the same way everywhere.
export function throwNade(s, yaw, pitch, left = NADE.fuse) {
  const [dx, dy, dz] = lookDir(yaw, Math.min(1.5, pitch + 0.12)), v = NADE.speed;
  return { x: s.x, y: eyeY(s), z: s.z, vx: dx * v + s.vx * 0.5, vy: dy * v + Math.max(0, s.vy) * 0.3, vz: dz * v + s.vz * 0.5, t: left };
}
export function stepNade(g, solids) {
  g.t -= DT;
  g.vy -= 18 * DT;
  const v = Math.hypot(g.vx, g.vy, g.vz), d = v * DT;
  if (d < 1e-5) return;
  const hit = raycast(solids, g.x, g.y, g.z, g.vx / v, g.vy / v, g.vz / v, d + 0.08);
  if (!hit) { g.x += g.vx * DT; g.y += g.vy * DT; g.z += g.vz * DT; return; }
  const into = g.vx * hit.nx + g.vy * hit.ny + g.vz * hit.nz;
  g.vx = (g.vx - 1.45 * into * hit.nx) * 0.8; g.vy = (g.vy - 1.45 * into * hit.ny) * 0.8; g.vz = (g.vz - 1.45 * into * hit.nz) * 0.8;
}
