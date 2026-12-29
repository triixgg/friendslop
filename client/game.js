// The match as seen by one player: prediction, reconciliation, interpolation, camera and viewmodel.
import * as THREE from 'three';
import { MAPS } from '../shared/maps.js';
import { NADE, WEAPONS, oneHanded } from '../shared/weapons.js';
import { B, DT, FIELDS, ledgeAt, newState, step, weaponOf, eyeY, quickSwap, reloadTime, shotDirs, spreadOf, stepNade } from '../shared/sim.js';
import { raycast, rayPlayer, topAt } from '../shared/physics.js';
import { encodeInput, F } from '../shared/protocol.js';
import { buttons, input, setView, view } from './input.js';
import { settings } from './settings.js';
import { buildWorld } from './world.js';
import { gun } from './models.js';
import { frag } from './arsenal.js';
import { camoOf, wearing } from './skin.js';
import { Post } from './post.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Arms, Character, TEAM_COLORS, setTeamColors } from './character.js';
import { Objective } from './bomb.js';
import { Minimap } from './minimap.js';
import { Effects } from './effects.js';
import { sfx, setEar } from './audio.js';

const RAD = Math.PI / 180, lerp = (a, b, k) => a + (b - a) * k;
const angle = (a, b, k) => a + (b - a - Math.PI * 2 * Math.round((b - a) / (Math.PI * 2))) * k;
const damp = (rate, dt) => 1 - Math.exp(-rate * dt);

const SOUND = { metal: 'metal', plate: 'metal', container: 'metal', wood: 'wood', crate: 'wood', deck: 'wood', soil: 'soft', plain: 'soft', leaf: 'soft', gravel: 'soft', fabric: 'soft' };
const CLIMB = .35; // how much of each gun's view climb is used; the picture stays nearly still while firing
// Where the gun sits before you aim: right of centre, below the sight line, and how far ahead of its aiming spot.
const IN_VIEW = new THREE.Matrix4();
const HIP = [.105, .045, -.05];
export class Game {
  constructor(renderer, net, hud, me, rules) {
    Object.assign(this, { renderer, net, hud, me, rules, map: MAPS[rules.map], state: null, info: new Map() });
    this.ctx = { solids: this.map.solids, speed: rules.speed / 100 };
    setTeamColors(rules.color0, rules.color1); this.scene = new THREE.Scene(); 
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .82; renderer.shadowMap.enabled = settings.shadows;
    this.world = buildWorld(this.map, renderer, rules.time); this.scene.add(this.world.root); { const far = Math.hypot(...this.map.bounds); this.scene.fog = new THREE.Fog(this.world.fog, 30 + far * .6, 260 + far * 4); } if (this.world.env) { this.scene.environment = this.world.env.texture; this.scene.environmentIntensity = this.world.envLevel; }
    this.post = settings.detail === 'low' ? null : new Post(renderer, { samples: settings.antialias ? 4 : 0, ao: settings.detail === 'high' }); this.squeeze = 1; this.slow = 0;
    this.fx = new Effects(this.scene); this.goal = rules.mode === 'snd' ? new Objective(this.scene, this.map) : null;
    this.cam = new THREE.PerspectiveCamera(75, 1, 0.05, 1300); this.cam.rotation.order = 'YXZ';
    // The gun is drawn in its own scene on top, so it never pokes into walls.
    this.gunScene = new THREE.Scene(); { const p = new THREE.PMREMGenerator(renderer); this.env = p.fromScene(new RoomEnvironment(), .03); this.gunScene.environment = this.env.texture; p.dispose(); } this.gunCam = new THREE.PerspectiveCamera(58, 1, 0.01, 10);
    const dim = this.world.night ? .5 : 1; this.gunScene.environmentIntensity = dim; this.gunScene.add(new THREE.HemisphereLight(dim < 1 ? 0xbfcdf0 : 0xffffff, 0xb09a80, 1.5 * dim)); const l = new THREE.DirectionalLight(dim < 1 ? 0xc6d6ff : this.map.sunColor, 2.2 * dim); l.position.set(1, 2, 1); this.gunScene.add(l);
    this.pivot = new THREE.Group(); this.rig = new THREE.Group(); this.pivot.add(this.rig); this.gunScene.add(this.pivot);
    this.guns = WEAPONS.map(w => { const g = gun(w.id, settings.sights[w.id], false, camoOf(wearing(w.id), 0), camoOf(wearing(w.id, 'optics'), 0)); g.visible = false; this.rig.add(g); return g; });
    this.flash = new THREE.Mesh(new THREE.PlaneGeometry(.2, .2), new THREE.MeshBasicMaterial({ map: this.fx.stars.m.material.map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); this.flash.visible = false; this.rig.add(this.flash);
    this.flare = new THREE.PointLight(0xffa640, 0, 1.6, 1.4); this.rig.add(this.flare); // each shot lights the inside of the sight
    this.frag = new THREE.Group(); this.frag.add(frag(), frag(false, false)); this.frag.visible = false; this.rig.add(this.frag); // with its pin, and without

    this.s = newState(); this.prev = { x: 0, y: 0, z: 0, h: 1.75 };
    this.seq = 0; this.acc = 0; this.pending = []; this.hist = new Map(); this.outbox = [];
    this.snaps = []; this.chars = new Map(); this.nades = new Map(); this.last = performance.now();
    this.err = [0, 0, 0]; this.stepOff = 0; this.recPend = 0; this.recPendYaw = 0; this.sinceShot = 9; this.bobT = 0; 
    this.dip = 0; this.stride = 0; this.roll = 0; this.rush = 0; this.eye = [0, 5, 0]; this.fixes = 0; this.killer = null; this.diedAt = 0;
    this.hooks = {
      fire: s => this.onFire(s), jump: () => { if (!this.quiet) sfx.jump(); }, land: v => { if (v > 3) { if (!this.quiet) { sfx.land(null, Math.min(1.3, v / 6)); sfx.step(null, this.floor(this.s), 1.2); } this.dipPend = Math.min(.2, v * .02); } }, slide: () => { this.stride = 0; },
      mantle: () => { if (!this.quiet) sfx.mantle(); const s = this.s; this.climb = { k: 0, up: 0, out: 0, from: s.y, top: s.mantle, step: 0, at: this.ledge(s, -s.mx, -s.mz, s.mantle - .02, Math.atan2(-s.mx, -s.mz)) }; }, reload: (w, quick) => sfx.reload(null, quick), swap: () => sfx.swap(), dry: () => sfx.dry(), melee: () => { sfx.melee(); this.swing = 1; }, frag: () => sfx.swap(), pin: () => { sfx.pin(); this.beat = 0; }, nade: () => { sfx.melee(); this.toss = 1; },
    };
    this.kneel = 0; this.radar = new Minimap(renderer, this.map, this.scene); this.resize();
  }
  resize() {
    const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * settings.renderScale * this.squeeze); this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = settings.shadows; this.world.sun.castShadow = settings.shadows; this.world.sun.shadow.needsUpdate = true;
    for (const c of [this.cam, this.gunCam]) { c.aspect = w / h; c.updateProjectionMatrix(); }
  }

  /** Automatic resolution: when frames keep coming too slowly, draw a little smaller. Only ever steps down, so it can't flicker. */
  ease(dt) {
    if (!settings.autoScale || this.squeeze <= .55 || dt > .25 || document.hidden) return; this.slow = Math.max(0, this.slow + (dt > 1 / 55 ? dt : -dt * 2));
    if (this.slow > 1.6) { this.slow = -1; this.squeeze -= .15; this.resize(); }
  }

  // ---- From the server
  spawn(m) { setView(m.yaw); this.killer = null; this.recPend = this.recPendYaw = 0; }
  snap(s) {
    this.snaps.push(s); while (this.snaps.length > 40) this.snaps.shift();
    const mine = s.ents.find(e => e.id === this.me); this.hp = mine?.hp ?? 0; this.shield = !!(mine && mine.flags & F.SHIELD);
    while (this.pending.length && this.pending[0].seq <= s.ack) this.pending.shift();
    const was = this.hist.get(s.ack); for (const k of this.hist.keys()) { if (k < s.ack) this.hist.delete(k); else break; } // keep the acked one: it may be acked again
    if (was && FIELDS.every(f => Math.abs(was[f] - s.self[f]) < (f[0] === 'v' ? .08 : .02))) return;
    // Prediction missed (hit by a blast, respawned, round reset...). Take the server's word and replay what it hasn't seen.
    const [ox, oy, oz] = [this.s.x, this.s.y, this.s.z], life = this.s.life;
    Object.assign(this.s, s.self); this.hist.clear(); this.hist.set(s.ack, { ...s.self }); this.fixes++;
    for (const c of this.pending) { this.keepPrev(); step(this.s, c, this.ctx); this.hist.set(c.seq, { ...this.s }); }
    const d = [ox - this.s.x, oy - this.s.y, oz - this.s.z];
    if (life !== this.s.life || Math.hypot(...d) > 2.5) { this.err = [0, 0, 0]; this.stepOff = 0; this.keepPrev(); } else this.err = this.err.map((e, i) => e + d[i]);
  }
  setState(m) {
    const old = this.state?.phase; this.state = m; this.stateAt = performance.now(); this.info = new Map(m.players.map(p => [p.id, p]));
    if (old !== m.phase && m.phase === 'live') sfx.beep(true);
  }
  events(list) {
    for (const e of list) {
      const other = e.by !== this.me, at = this.seen?.get(e.by);
      if (e.e === 'shot' && other) {
        const c = this.chars.get(e.by), from = c?.muzzle ?? e.o; if (c) c.shotAt = performance.now(); sfx.shot(e.w, e.o);
        for (let i = 0; i < e.p.length; i += 3) this.fx.tracer(from, e.p.slice(i, i + 3), 0xffc9a0);
        this.fx.strike(e.p.slice(0, 3), [0, 0, 0], .4, 4);
        this.whizz(e);
      } else if (e.e === 'reload' && other && at) sfx.reload([at.x, at.y + 1, at.z], e.q);
      else if (e.e === 'melee' && other && at) sfx.melee([at.x, at.y + 1, at.z]);
      else if (e.e === 'nade') { const [x, y, z, vx, vy, vz, t] = e.g, mesh = frag(true, false); mesh.scale.setScalar(1.7); this.scene.add(mesh); this.nades.set(e.id, { x, y, z, vx, vy, vz, t, mesh, acc: 0, mine: e.by === this.me }); }
      else if (e.e === 'boom') { const n = this.nades.get(e.id); if (n) { this.scene.remove(n.mesh); this.nades.delete(e.id); } this.fx.boom(e.p); sfx.boom(e.p); }
      else if (e.e === 'bomb') {
        if (e.k === 'blast') { sfx.blast(e.p); for (const [x, y, z] of [[0, .5, 0], [3, 1, 1], [-3, 1.4, -1], [1, 3, -3], [-1, 2.4, 3]]) this.fx.boom([e.p[0] + x, e.p[1] + y, e.p[2] + z]); }
        this.goal?.event(e, this.info.get(this.me)?.team, this.info, this.state?.att);
      }
      else if (e.e === 'kill') {
        this.hud.feed(e, this.info); const v = this.seen?.get(e.id);
        if (v) this.fx.finish([v.x, v.y + 1, v.z], TEAM_COLORS[this.info.get(e.id)?.team ?? 0]);
        if (e.id === this.me) { this.killer = e.by; this.diedAt = performance.now(); this.hud.died(e, this.info); }
      }
    }
  }
  whizz(e) { // a near miss makes a little snap past your ear
    const [ax, ay, az] = e.o, d = [e.p[0] - ax, e.p[1] - ay, e.p[2] - az], l = Math.hypot(...d) || 1, k = ((this.eye[0] - ax) * d[0] + (this.eye[1] - ay) * d[1] + (this.eye[2] - az) * d[2]) / l;
    if (k < 3 || k > l) return; const q = [ax + d[0] / l * k, ay + d[1] / l * k, az + d[2] / l * k]; if (Math.hypot(q[0] - this.eye[0], q[1] - this.eye[1], q[2] - this.eye[2]) < 1.3) sfx.bounce(q);
  }
  hit(m) { sfx.hit(m.head); if (m.dead) sfx.kill(); this.hud.hit(m); if (settings.dmgNumbers) this.hud.damage(m, this.info.get(m.id)); }
  hurt(m) { sfx.hurt(); this.hud.hurt(m, m.from ? Math.atan2(-(m.from[0] - this.s.x), -(m.from[1] - this.s.z)) - input.yaw : null); }

  onFire({ w, spread, seq, yaw, pitch, n }) {
    sfx.shot(w.id); this.sinceShot = 0; this.flashT = .035; this.jolt = Math.min(1.5, .75 + w.kick[0] * .3);
    this.eject();
    // Recoil is a gentle, learnable climb of the view. The gun itself only gives a small bounce, see drawGun.
    const [up, side] = w.kick, ease = .8 - this.s.ads * .22 - (this.s.h < 1.4 ? .12 : 0);
    // Climbs first, then settles into a slow left-right sway that can be learned.
    this.recPend += up * CLIMB * RAD * ease * (w.auto ? (n < 4 ? 1.15 : n < 12 ? .9 : .55) : 1);
    this.recPendYaw += side * CLIMB * RAD * ease * Math.sin(n * .55 + w.id) * (n > 3 || !w.auto ? 1 : .35);
    const o = [this.s.x, eyeY(this.s), this.s.z], from = this.muzzleWorld();
    for (const d of shotDirs(w, spread, yaw, pitch, seq)) {
      const wall = raycast(this.map.solids, ...o, ...d, 150); let t = wall?.t ?? 150, body = false;
      for (const [id, e] of this.seen ?? []) if (id !== this.me && e.flags & F.ALIVE) { const h = rayPlayer(...o, ...d, e.x, e.y, e.z, e.h, t); if (h) { t = h.t; body = id; } }
      const p = o.map((v, i) => v + d[i] * t); this.fx.tracer(from, p, 0xfff0c0); if (body) { this.fx.strike(p, d.map(v => -v), w.pellets > 1 ? .3 : .5, w.pellets > 1 ? 3 : 9); this.fx.burst(p, 3, TEAM_COLORS[this.info.get(body)?.team ?? 1], 4, d.map(v => -v)); } else if (wall) this.fx.impact(p, [wall.nx, wall.ny, wall.nz]);
    }
  }
  eject() {
    const v = new THREE.Vector3(.08, -.09, -.42).applyQuaternion(this.cam.quaternion), r = new THREE.Vector3(1, .5, .1).applyQuaternion(this.cam.quaternion);
    this.fx.casing([this.eye[0] + v.x, this.eye[1] + v.y, this.eye[2] + v.z], [r.x * 2.1 + this.s.vx, r.y * 1.2 + .3, r.z * 2.1 + this.s.vz]);
  }
  muzzleWorld() { const v = new THREE.Vector3(.11 * (1 - this.s.ads), -.11 + .04 * this.s.ads, -.75).applyQuaternion(this.cam.quaternion); return [this.eye[0] + v.x, this.eye[1] + v.y, this.eye[2] + v.z]; }

  // ---- Every frame
  keepPrev() { const p = this.prev, s = this.s; p.x = s.x; p.y = s.y; p.z = s.z; p.h = s.h; }
  simulate(dt) {
    this.acc += Math.min(dt, .1);
    const fired = this.outbox.length;
    while (this.acc >= DT) {
      this.acc -= DT;
      if (!this.snaps.length) { buttons(); continue; }
      // Working on the bomb puts you on one knee, for real: everyone sees and hits you there.
      let btn = buttons(); if (this.job && Math.hypot(this.s.vx, this.s.vz) < 3) btn |= B.CROUCH;
      if (input.lock) this.lockOn(btn); const cmd = { seq: ++this.seq, btn, ...view() }, y = this.s.y, wasGround = this.s.ground, m = this.s.mantle;
      this.quiet = !!(btn & B.QUIET); // silent walk: none of your own movement makes a sound, for anyone
      this.keepPrev(); step(this.s, cmd, this.ctx, this.hooks);
      const dy = this.s.y - y; if (wasGround && this.s.ground && !m && Math.abs(dy) > .04) { this.stepOff = Math.max(-.6, Math.min(.6, this.stepOff - dy)); this.prev.y += dy; }
      this.pending.push(cmd); if (this.pending.length > 240) this.pending.shift();
      this.hist.set(cmd.seq, { ...this.s }); this.outbox.push(cmd);
    }
    // Usually two commands per packet, but a trigger pull goes out right away.
    if (this.outbox.length >= 2 || (this.outbox.length > fired && this.sinceShot === 0)) { this.net.sendRaw(encodeInput(this.outbox.slice(-120), this.drawTime ?? this.net.viewTime())); this.outbox = []; }
  }
  /** The secret code from the settings: while you aim or fire, your view stays on the head of whichever enemy in sight is nearest your crosshair. */
  lockOn(btn) {
    const s = this.s, mine = this.info.get(this.me)?.team; if (!s.alive || this.job || s.hold || !input.active || !(btn & (B.ADS | B.FIRE))) { this.target = null; return; }
    const ox = s.x + s.vx * DT, oy = eyeY(s) + s.vy * DT, oz = s.z + s.vz * DT, now = view(); let best = null, score = 1e9;
    for (const [id, e] of this.seen ?? []) {
      if (id === this.me || !(e.flags & F.ALIVE) || e.flags & F.SHIELD || (this.info.get(id)?.team ?? mine) === mine) continue;
      for (const y of [e.y + e.h - .17, e.y + e.h * .55]) {
        const dx = e.x - ox, dy = y - oy, dz = e.z - oz, d = Math.hypot(dx, dy, dz) || 1; if (raycast(this.map.solids, ox, oy, oz, dx / d, dy / d, dz / d, d)) continue;
        const yaw = Math.atan2(-dx, -dz), pitch = Math.asin(dy / d), off = id === this.target ? -1 : Math.hypot(angle(now.yaw, yaw, 1) - now.yaw, pitch - now.pitch); if (off < score) { score = off; best = { id, yaw, pitch }; } break;
      }
    }
    this.target = best?.id ?? null; if (best) { input.yaw = angle(now.yaw, best.yaw, 1) - input.recoilYaw; input.pitch = best.pitch - input.recoil; }
  }
  interpolate() {
    const t = Math.max(this.drawTime ?? 0, this.net.viewTime(this.last)), q = this.snaps; this.drawTime = t; if (!q.length) return;
    let i = q.length - 1; while (i > 0 && q[i - 1].time > t) i--;
    const b = q[i], a = q[i - 1] ?? b, k = b.time > a.time ? Math.max(0, Math.min(1, (t - a.time) / (b.time - a.time))) : 1;
    const old = new Map(a.ents.map(e => [e.id, e])); this.seen = new Map();
    for (const e of b.ents) { const p = old.get(e.id), jump = !p || Math.hypot(p.x - e.x, p.z - e.z) > 3 || !(p.flags & F.ALIVE); this.seen.set(e.id, jump ? e : { ...e, x: lerp(p.x, e.x, k), y: lerp(p.y, e.y, k), z: lerp(p.z, e.z, k), h: lerp(p.h, e.h, k), yaw: angle(p.yaw, e.yaw, k), pitch: lerp(p.pitch, e.pitch, k) }); }
  }
  frame(now) {
    const dt = Math.max(0, Math.min(.25, (now - this.last) / 1000)); this.last = now; this.interpolate();
    // Recoil: kick in fast, hold while firing, then ease back.
    const r = damp(38, dt), a = this.recPend * r, b = this.recPendYaw * r; input.recoil += a; input.recoilYaw += b; this.recPend -= a; this.recPendYaw -= b;
    this.sinceShot += dt; if (this.sinceShot > .13) { const k = 1 - damp(9, dt); input.recoil *= k; input.recoilYaw *= k; }
    const act = this.state?.bomb?.act; this.job = act?.by === this.me && this.state.phase === 'live' ? act : null;
    this.simulate(dt);
    const s = this.s, w = weaponOf(s), alive = !!s.alive, k = Math.min(1, this.acc / DT), ease = damp(16, dt);
    this.err = this.err.map(e => e * (1 - ease)); this.stepOff *= 1 - ease; this.dip *= 1 - damp(7, dt); { const q = (this.dipPend ?? 0) * damp(26, dt); this.dip += q; this.dipPend = (this.dipPend ?? 0) - q; }
    const v = view(), speed = Math.hypot(s.vx, s.vz); let zoom = 1;
    if (alive) {
      const h = this.high = lerp(this.high ?? s.h, lerp(this.prev.h, s.h, k), damp(30, dt)); // rounds off the start and end of crouching
      this.eye = [lerp(this.prev.x, s.x, k) + this.err[0], lerp(this.prev.y, s.y, k) + h - .14 + this.err[1] + this.stepOff - this.dip, lerp(this.prev.z, s.z, k) + this.err[2]];
      this.roll += ((s.slide ? .018 : 0) - this.roll) * damp(10, dt);
      this.cam.position.set(...this.eye); this.cam.rotation.set(v.pitch, v.yaw, this.roll); this.kneelDown(dt, v); this.climbView(dt); if (settings.adsFov || w.scope) zoom = lerp(1, w.zoom, s.ads);
      if (s.ground && !s.slide && speed > 2) { this.stride += speed * dt; this.bobT += dt * speed * 1.35; if (this.stride > 2.7) { this.stride = 0; if (s.h > 1.4 && !this.quiet) sfx.step(null, this.floor(s), speed > 6 ? 1 : .7); } }
    } else { this.kneel = 0; this.high = this.climb = null; this.deathCam(dt); }
    // The slider is horizontal FOV at 16:9; three wants vertical.
    const half = Math.tan(settings.fov * RAD / 2) * zoom, rush = alive && speed > 7.6 * this.ctx.speed ? Math.min(5, (speed / this.ctx.speed - 7.6) * 2) : 0; this.rush += (rush - this.rush) * damp(6, dt);
    this.cam.fov = 2 * Math.atan(half * 9 / 16) / RAD + this.rush; this.cam.updateProjectionMatrix();
    const mult = w.scope ? settings.scopeSens : settings.adsSens; input.zoomScale = alive ? lerp(1, mult * (settings.adsScale === 'fov' ? zoom : 1), s.ads) : 1;
    setEar(...this.eye, this.cam.rotation.y);
    this.working(); this.drawPlayers(dt); this.hud.bars(this.seen, this.cam, this.rules.health, (x, y, z) => this.canSee(x, y, z)); this.hud.eyes(input.eyes ? [...(this.seen ?? [])].filter(([id, e]) => id !== this.me && id !== this.watching && e.flags & F.ALIVE && this.info.has(id) && this.info.get(id).team !== this.info.get(this.me)?.team) : [], this.info, this.cam); this.drawNades(dt); this.fuses(alive); this.goal?.frame({ state: this.state, stateAt: this.stateAt, left: this.state?.left == null ? 0 : Math.max(0, this.state.left - (now - this.stateAt)), me: this.me, team: this.info.get(this.me)?.team, alive, s, seen: this.seen, cam: this.cam, watching: this.watching }, dt); this.fx.update(dt, this.cam); this.drawGun(dt, alive, w, speed);
    { const b = this.state?.bomb, mate = this.watching != null ? this.seen?.get(this.watching) : null, known = b && (b.st === 'dropped' && b.spot || b.st === 'planted' && b.spot); this.radar.frame({ x: mate ? mate.x : this.eye[0], z: mate ? mate.z : this.eye[2], yaw: mate ? mate.yaw : v.yaw, alive: alive || !!mate, team: this.info.get(this.me)?.team, me: this.watching ?? this.me, seen: this.seen, info: this.info, bomb: known ? b.p : null, sites: this.rules.mode === 'snd', site: b?.st === 'planted' ? b.site : null, color: this.teamColor ??= '#' + TEAM_COLORS[this.info.get(this.me)?.team ?? 0].toString(16).padStart(6, '0') }, dt); }
    const R = this.renderer; R.autoClear = false; if (this.post) this.post.render(this.scene, this.cam); else { R.clear(); R.render(this.scene, this.cam); }
    const scoped = alive && w.scope && s.ads > .85; if (alive && !scoped) { R.clearDepth(); R.render(this.gunScene, this.gunCam); }
    this.hud.frame({ yaw: v.yaw, seen: this.seen, meId: this.me, busy: !!this.job, s, w, hp: this.hp, max: this.rules.health, alive, scoped, shield: this.shield, state: this.state, left: this.state?.left == null ? null : Math.max(0, this.state.left - (now - this.stateAt)), me: this.info.get(this.me), rules: this.rules,
      spreadPx: spreadOf(s, w) / (2 * Math.atan(half * 9 / 16)) * innerHeight, rtt: this.net.rtt, diedAt: this.diedAt, dt });
  }
  /** Planting and defusing. Planting takes your eyes down to the bomb as you set it on the ground; they come back up by themselves. */
  kneelDown(dt, v) {
    const act = this.job; if (act) this.lastJob = act; this.kneel += ((act?.kind === 'plant' ? 1 : 0) - this.kneel) * damp(act ? 6.5 : 9, dt); if (this.kneel < .002) { this.kneel = 0; if (!act) this.hands = null; }
    if (act) { const y = v.yaw, e = this.eye; this.hands = this.goal.handle(act, performance.now() - this.stateAt, [e[0] - Math.sin(y) * .5, e[1] - .62, e[2] - Math.cos(y) * .5]); }
    if (!this.kneel) return; const [x, y, z] = this.lastJob.p, dx = x - this.eye[0], dz = z - this.eye[2], flat = Math.hypot(dx, dz), k = this.kneel * this.kneel * (3 - 2 * this.kneel);
    { const near = Math.max(0, flat - .42) * k; this.eye = [this.eye[0] + dx / (flat || 1) * near, this.eye[1] - .2 * k, this.eye[2] + dz / (flat || 1) * near]; this.cam.position.set(...this.eye); } // lean in over it
    const nod = (this.hands?.at.elements[13] ?? y) + .12;
    this.cam.rotation.set(lerp(v.pitch, Math.atan2(nod - this.eye[1], Math.max(Math.min(flat, .42), .3)), k), flat > .25 ? angle(v.yaw, Math.atan2(-dx, -dz), k) : v.yaw, this.roll);
  }
  /** Where the edge of a ledge is that someone at s is pulling themselves up onto, as a matrix facing it. */
  ledge(s, sin, cos, top, yaw) { const d = Math.min(.7, raycast(this.map.solids, s.x, top - .06, s.z, -sin, 0, -cos, 1)?.t ?? .35); return new THREE.Matrix4().makeRotationY(yaw).setPosition(s.x - sin * d, top, s.z - cos * d); }
  /** Moves one climb along. y: how high their feet are, on: still pulling. Returns null once the hands have let go. */
  climbing(c, dt, y, on, hurry = false) {
    c.up = Math.max(c.up, Math.min(1, (y - c.from) / Math.max(.3, c.top - c.from))); if (on && !c.out) c.k += (1 - c.k) * damp(30, dt); else { c.out += dt / (hurry ? .09 : .36); c.up = 1; } const stride = c.step; c.step += dt * 15;
    c.kick = on && Math.floor(stride / Math.PI) !== Math.floor(c.step / Math.PI) && c.top - y > .5; c.show = c.k * (1 - Math.max(0, Math.min(1, c.out)) ** 2); return c.out >= 1 ? null : c;
  }
  /** Your own climb: the view tips to bring the edge and your hands into sight, sags as they take the weight, and heaves over the top. */
  climbView(dt) {
    const s = this.s, c = this.climb; if (!c) return; if (!(this.climb = this.climbing(c, dt, this.eye[1] - this.high + .14, s.mantle > 0, s.ads > .02 || this.sinceShot < .1 || s.prev & B.FIRE))) return;
    if (c.kick && !this.quiet) sfx.step(null, 'stone', .7); const q = c.show * Math.min(1, settings.bob / .6), over = Math.sin(Math.min(1, c.out ? .5 + c.out / 2 : c.up / 2) * Math.PI);
    const e = c.at.elements, down = Math.atan2(this.cam.position.y - e[13], Math.max(.3, Math.hypot(e[12] - this.cam.position.x, e[14] - this.cam.position.z))) + this.cam.rotation.x; // how far below the middle of the view the edge is
    this.cam.rotation.x -= c.show * (c.out ? .55 * Math.max(0, 1 - c.out * 2) : 1 - .45 * c.up) * Math.max(-.3, Math.min(.55, down - Math.max(-.3, Math.min(.36, down)))); this.cam.position.y -= q * (1 - c.up) * .04; this.cam.rotation.x -= q * over * .07; this.cam.rotation.z += q * over * .024;
  }
  /** What the ground under someone sounds like. */
  floor({ x, y, z }) {
    let best = null, top = -9; for (const b of this.map.solids) if (!b.clip && x > b.x0 - .2 && x < b.x1 + .2 && z > b.z0 - .2 && z < b.z1 + .2) { const t = topAt(b, x, z); if (t > top && t < y + .35 && t > y - .6) { top = t; best = b; } }
    return SOUND[best?.tex] ?? 'stone';
  }
  canSee(x, y, z) { const [a, b, c] = this.eye, d = Math.hypot(x - a, y - b, z - c) || 1; return !raycast(this.map.solids, a, b, c, (x - a) / d, (y - b) / d, (z - c) / d, d); }
  deathCam(dt) {
    const mine = this.info.get(this.me)?.team, mates = this.rules.mode !== 'tdm' && performance.now() - this.diedAt > 2000 ? [...(this.seen ?? [])].filter(([id, e]) => id !== this.me && e.flags & F.ALIVE && this.info.get(id)?.team === mine) : [];
    if (mates.length) { const [id, e] = mates[0]; this.watching = id; this.eye = [e.x, e.y + e.h - .14, e.z]; this.cam.position.set(...this.eye); this.cam.rotation.set(e.pitch, e.yaw, 0); return; }
    this.watching = null; this.eye[1] = Math.min(this.eye[1] + dt * .6, this.s.y + 2.4); this.cam.position.set(...this.eye);
    const k = this.killer != null && this.seen?.get(this.killer); if (k) { const dx = k.x - this.eye[0], dy = k.y + 1 - this.eye[1], dz = k.z - this.eye[2], q = damp(7, dt); this.cam.rotation.set(lerp(this.cam.rotation.x, Math.atan2(dy, Math.hypot(dx, dz)), q), angle(this.cam.rotation.y, Math.atan2(-dx, -dz), q), 0); }
  }
  /** Someone else with their hands on the bomb. */
  working() {
    const act = this.state?.bomb?.act; if (!act || act.by === this.me) return; const e = this.seen?.get(act.by); if (!e) return;
    this.goal.handle(act, performance.now() - this.stateAt, [e.x - Math.sin(e.yaw) * .42, e.y + e.h - .75, e.z - Math.cos(e.yaw) * .42]);
  }
  drawPlayers(dt) {
    const mine = this.info.get(this.me)?.team;
    for (const [id, e] of this.seen ?? []) {
      if (id === this.me) continue; const p = this.info.get(id); if (!p) continue; let c = this.chars.get(id);
      if (!c) { c = new Character(p.name, p.team, p.team === mine); this.scene.add(c.root); this.chars.set(id, c); c.x = e.x; c.z = e.z; c.stride = 0; }
      const alive = !!(e.flags & F.ALIVE); c.root.visible = alive && this.watching !== id; c.ghost(input.eyes && p.team !== mine); const dx = e.x - c.x, dz = e.z - c.z, moved = Math.hypot(dx, dz), v = moved < 1.5 && dt ? moved / dt : 0; c.x = e.x; c.z = e.z; c.v = lerp(c.v ?? 0, v, damp(15, dt)); if (moved < 1.5 && dt) { c.vx = lerp(c.vx ?? 0, dx / dt, damp(15, dt)); c.vz = lerp(c.vz ?? 0, dz / dt, damp(15, dt)); } if (!alive) continue;
      const ground = !!(e.flags & F.GROUND), slide = !!(e.flags & F.SLIDE), quiet = !!(e.flags & F.QUIET);
      if (ground && !slide && e.h > 1.4) { c.stride += moved; if (c.stride > 2.4) { c.stride = 0; if (c.v > 3 && !quiet) sfx.step([e.x, e.y, e.z], this.floor(e), c.v > 6 ? 1 : .7); } }
      const up = !!(e.flags & F.CLIMB); if (up && !c.wasUp) { const sin = Math.sin(e.yaw), cos = Math.cos(e.yaw), top = ledgeAt(this.map.solids, { ...e, base: e.y, vy: 0 }, sin, cos) ?? e.y + .8; c.climb = { k: 0, up: 0, out: 0, from: e.y, top, step: 0, at: this.ledge(e, sin, cos, top, e.yaw) }; if (!quiet) sfx.mantle([e.x, e.y + 1, e.z]); } c.wasUp = up; if (c.climb) c.climb = this.climbing(c.climb, dt, e.y, up);
      c.skins = p.skin; c.update(e, dt, c.v, { ground, slide, busy: performance.now() - (c.shotAt ?? -1e4) < 450 || !!(e.flags & (F.ADS | F.RELOAD | F.FRAG)), frag: !!(e.flags & F.FRAG), ads: !!(e.flags & F.ADS), work: this.goal?.work?.by === id ? this.goal.work : null, climb: c.climb && { ...c.climb, k: c.climb.show }, shield: !!(e.flags & F.SHIELD), far: Math.hypot(e.x - this.eye[0], e.z - this.eye[2]) * (this.cam.fov / 80) > 11, vx: c.vx, vz: c.vz }); const cp = Math.cos(e.pitch); c.muzzle = [e.x + Math.cos(e.yaw) * .075 - Math.sin(e.yaw) * cp * .9, e.y + e.h - (e.flags & F.ADS ? .28 : .46) + Math.sin(e.pitch) * .9, e.z - Math.sin(e.yaw) * .075 - Math.cos(e.yaw) * cp * .9];
    }
    for (const [id, c] of this.chars) if (this.seen && !this.seen.has(id)) { this.scene.remove(c.root); c.dispose(); this.chars.delete(id); }
  }
  /** The closing rings: one on the crosshair while you cook, then one on your own grenade once it is thrown. Nobody else's are ever marked: you see the grenade in their hands, but not whether it is cooking. */
  fuses(alive) {
    const s = this.s, cook = alive && s.cook ? s.cook : 0; if (cook) { const beat = Math.floor(cook / NADE.fuse * 8); if (beat > this.beat) { this.beat = beat; sfx.cook(cook / NADE.fuse); } }
    const list = [...this.nades].filter(([, n]) => n.t > 0 && n.mine).map(([id, n]) => [id, n, n.t / NADE.fuse]);
    this.hud.fuses(alive && s.hold && !this.job ? 1 - cook / NADE.fuse : null, !!cook, list, this.cam);
  }
  drawNades(dt) { for (const n of this.nades.values()) { n.acc += dt; while (n.acc >= DT && n.t > 0) { n.acc -= DT; const vy = n.vy; stepNade(n, this.map.solids); if (vy < -1.5 && n.vy > 0) sfx.bounce([n.x, n.y, n.z]); } n.mesh.position.set(n.x, n.y, n.z); const v = Math.hypot(n.vx, n.vz); n.mesh.rotation.x -= v * dt * .9; n.mesh.rotation.z += v * dt * .35; } }
  drawGun(dt, alive, w, speed) {
    const s = this.s, kind = w.scope ? 'iron' : settings.sights[w.id] ?? 'iron', side = this.info.get(this.me)?.team ?? 0, camo = camoOf(wearing(w.id), side), paint = camoOf(wearing(w.id, 'optics'), side), worn = this.guns[w.id].userData;
    if (worn.kind !== kind || worn.camo !== camo || worn.paint !== paint) { this.rig.remove(this.guns[w.id]); this.rig.add(this.guns[w.id] = gun(w.id, kind, false, camo, paint)); }
    // Hands full: the gun drops out of view before the bomb comes up
    const climb = !this.job && this.climb, full = this.job || climb && climb.out < .6 ? 1 : 0; this.stow = (this.stow ?? 0) + (full - (this.stow ?? 0)) * damp(climb ? full ? 30 : 16 : full ? 13 : s.prev & B.FIRE || s.ads > .02 ? 26 : 10, dt); const stowed = this.stow > .75 || this.hands && this.kneel > .3;
    this.nadeOut = !!s.hold || (this.toss ?? 0) > .45; const g = this.guns[w.id]; this.guns.forEach(x => { x.visible = x === g && !stowed && !this.nadeOut; }); if (!alive) { this.frag.visible = false; return; }
    // The gun is fixed to the view: turning never moves it. Only running, sliding, landing, reloading and a small bounce per shot do.
    const a = s.ads * s.ads * (3 - 2 * s.ads), free = 1 - a;
    // Each shot knocks it straight back and it springs home. Aiming, it slides along the line of sight only, so the sight never leaves the target.
    this.jolt = (this.jolt ?? 0) * Math.exp(-dt * 17); this.bounce = (this.bounce ?? 0) + (this.jolt - (this.bounce ?? 0)) * damp(70, dt); const hop = this.bounce;
    this.swing = Math.max(0, (this.swing ?? 0) - dt * 3.4); this.toss = Math.max(0, (this.toss ?? 0) - dt * 3.2);
    const bob = settings.bob * free * (s.ground && !s.slide ? Math.min(1, speed / 8) : 0), re = s.reload > 0 ? Math.sin(Math.min(1, (1 - s.reload / reloadTime(s, w)) * 1.02) * Math.PI) : 0, low = (s.sw / w.draw) * .3 + this.stow * .6 + Math.sin(this.toss * Math.PI) * .25, sw = Math.sin(this.swing * Math.PI);
    if (this.wasReload && !s.reload && !s.sw) { if (this.wasQuick) this.second = !this.second; else sfx.ready(); } this.wasReload = s.reload > 0; const quick = this.wasQuick = s.reload > 0 && quickSwap(s, w);
    if (g.userData.mags) { const k = !quick ? 0 : Math.max(0, Math.min(1, (1 - s.reload / w.twin) * 2.4 - .7)), at = this.second ? 1 - k : k; g.userData.mags.position.set(-g.userData.apart * at, -Math.sin(k * Math.PI) * .03, 0); } // the pair slides across to put the other magazine in the gun
    // Sprinting carries the gun low by the body, pointing down and across, so nothing is in front of the crosshair. Small guns go straight up in the right hand instead, out to the side. Sliding and falling let it settle low. Any shot or aim brings it straight back.
    const busy = this.sinceShot < .45 || s.prev & B.FIRE || s.ads > .02 || s.reload > 0 || s.sw > 0 || this.swing > 0 || this.toss > 0;
    const hurry = !busy && !s.slide && s.h > 1.5 && speed > 6.1 * this.ctx.speed * w.move ? 1 : 0; this.carry = (this.carry ?? 0) + (hurry - (this.carry ?? 0)) * damp(busy ? 34 : 9, dt);
    this.glide = (this.glide ?? 0) + ((s.slide ? 1 : 0) - (this.glide ?? 0)) * damp(9, dt); this.lift = (this.lift ?? 0) + ((s.ground ? 0 : Math.max(-.07, Math.min(.07, -s.vy * .011))) - (this.lift ?? 0)) * damp(9, dt);
    const run = this.carry * this.carry * (3 - 2 * this.carry) * free, up = oneHanded(w) ? 0 : run, tall = run - up, gl = this.glide * free;
    this.rig.position.set(up * -.03 + tall * (w.slot ? .16 : .23) + gl * .03 + lerp(HIP[0], 0, a) + Math.sin(this.bobT) * .012 * bob - sw * .16 + (quick ? re * .03 : 0), -g.userData.sight - (w.slot ? .07 : HIP[1]) * free - Math.abs(Math.cos(this.bobT)) * .014 * bob - low + re * (quick ? .045 : -.1) - this.dip * .45 * free + this.lift * free - up * (w.scope ? .085 : .035) - tall * (w.id === 6 ? .1 : w.slot ? .06 : .12) - gl * .03 - (w.scope ? .03 * free : 0) + hop * .003 * free, (g.userData.hipZ ??= w.slot ? -.46 : (g.userData.aimZ ?? -.2) + HIP[2]) * free + (g.userData.aimZ ?? -.42) * a - sw * .2 + up * .02 - tall * (w.slot ? .02 : .3) - (w.scope ? .13 * free : 0) + hop * lerp(.02, .009, a));
    this.rig.rotation.set(-re * (quick ? -.2 : .5) - low * 1.2 - up * .3 + tall * 1.36 + this.lift * 1.2 * free + hop * .022 * free, sw * .7 + up * .6, gl * .1 + up * .2 + re * (quick ? -.85 : .5));
    // Grenade out: held up in front, drawn back beside your head as it cooks, then swung through the throw with the hand empty
    this.frag.visible = !!s.hold && !stowed; this.pull = (this.pull ?? 0) + ((s.cook ? 1 : 0) - (this.pull ?? 0)) * damp(s.cook ? 11 : 20, dt);
    if (this.nadeOut) { const p = this.pull, go = s.hold ? 0 : 1 - (this.toss - .45) / .55, down = s.hold ? s.sw / NADE.draw : 0; this.frag.children[0].visible = !s.cook; this.frag.children[1].visible = !!s.cook; this.rig.position.set(lerp(.1, .155, p) - go * .13 + up * .02, lerp(-.115, -.075, p) - down * .2 - go * .1 + Math.sin(this.bobT) * .006 * bob - this.stow * .5, lerp(-.36, -.33, p) - go * .2); this.rig.rotation.set(lerp(-.1, .3, p) - go * 1.1, lerp(.25, .05, p), lerp(-.12, -.3, p)); }
    const mine = this.info.get(this.me)?.team ?? 0; if (this.arms?.team !== mine) { if (this.arms) { this.pivot.remove(this.arms.root); this.arms.dispose(); } this.arms = new Arms(mine); this.pivot.add(this.arms.root); } this.arms.root.visible = !stowed || !!this.hands && !!this.job || !!climb;
    { const fov = lerp(58, this.cam.fov, stowed ? 1 : 0); if (Math.abs(this.gunCam.fov - fov) > .01) { this.gunCam.fov = fov; this.gunCam.updateProjectionMatrix(); } }
    if (stowed && climb) { this.cam.updateMatrixWorld(); this.arms.climb(IN_VIEW.copy(this.cam.matrixWorld).invert().multiply(climb.at), climb.up, climb.show); } else if (stowed && this.hands) { this.cam.updateMatrixWorld(); this.arms.bomb(IN_VIEW.copy(this.cam.matrixWorld).invert().multiply(this.hands.at), this.hands.grip); } else this.arms.update(this.rig, this.nadeOut ? this.frag : g, this.nadeOut ? 'frag' : w.id, this.nadeOut ? Math.max(this.pull, s.hold ? 0 : 1) * 3 : re, this.nadeOut ? 0 : tall);
    if (g.userData.aimMark) { g.userData.aimMark.material.color.set(settings.reticle); g.userData.aimMark.scale.setScalar(kind === 'holo' && settings.reticleSize > 1 ? 1 + (settings.reticleSize - 1) * .42 : settings.reticleSize); /* the ring stays inside its glass */ g.userData.aimMark.material.opacity = Math.max(0, (a - .35) / .65); }
    this.flash.visible = this.flashT > 0 && s.ads < .5; this.flash.position.set(0, g.userData.bore, g.userData.muzzle - .03); this.flash.rotation.z = s.shots * 2.3; this.flare.position.set(0, g.userData.sight * .8, -.24); this.flare.intensity = this.flashT > 0 ? .5 : 0; this.flashT = Math.max(0, (this.flashT ?? 0) - dt);
  }
  dispose() { for (const c of this.chars.values()) c.dispose(); this.world.dispose(); this.post?.dispose(); this.fx.dispose(); this.env.dispose(); this.arms?.dispose(); this.flash.geometry.dispose(); this.flash.material.dispose(); input.recoil = input.recoilYaw = 0; }
}
