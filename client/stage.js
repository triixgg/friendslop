// The room you stand in before a match: everyone in the lobby, on a dark stage lit in purple, with the crown on the wall behind.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Character, TEAM_COLORS } from './character.js';
import { settings } from './settings.js';
import { onTheme, shade } from './theme.js';
import { crown } from './brand.js';

// Where people stand: you in front, everyone else to either side and behind. [x, z, turned]
const SPOTS = [[0, 0, .5], [-1.32, -.5, .28], [1.32, -.5, -.3], [-2.35, -1.25, .2], [2.35, -1.25, -.35], [-.72, -1.9, .1], [.72, -1.9, -.12], [-3.1, -2.3, .3]];
const HEAD = new THREE.Vector3();

export class Stage {
  constructor(renderer) {
    this.r = renderer; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(27, 1, .1, 60); this.people = new Map(); this.t = 0; this.aim = [0, 0]; this.shift = this.side = 0; this.eye = [0, 0];
    const p = new THREE.PMREMGenerator(renderer); this.env = p.fromScene(new RoomEnvironment(), .04); p.dispose(); this.scene.environment = this.env.texture; this.scene.environmentIntensity = .32;
    this.colour = new THREE.Color(TEAM_COLORS[0]); this.scene.background = new THREE.Color(0x07050c); this.scene.fog = new THREE.Fog(0x07050c, 10, 26);
    const tinted = [], tint = (c, home, k = 1) => { tinted.push([c, home, k]); return c; }, [light, mid, dark, bright] = ['#3a2458', '#281840', '#1c112e', '#6a1edb'].map(home => { const m = new THREE.MeshLambertMaterial(); tint(m.color, home); return m; }), box = (w, h, d, m, x, y, z, roll = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.rotation.z = roll; b.receiveShadow = true; this.scene.add(b); return b; };
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 40).rotateX(-Math.PI / 2), mid); floor.receiveShadow = true; this.scene.add(floor);
    box(60, 24, .3, dark, 0, 10, -7.4);
    // Big slanted slabs at different depths, so the light catches their edges
    for (const [x, w, z, m] of [[-9.4, 2.4, -6.6, mid], [-6.2, 1.5, -6.2, light], [-3.4, 3.2, -6.8, mid], [.7, 3.7, -6.35, light], [4.7, 1.1, -5.9, bright], [7.2, 2.6, -6.7, mid], [10.6, 2.4, -6.2, light]]) box(w, 24, .4, m, x, 3.5, z, -.36);
    this.glow = new THREE.MeshBasicMaterial({ fog: false }); tint(this.glow.color, '#7a2bff', 1.9);
    const pic = document.createElement('canvas'); pic.width = pic.height = 512; crown(pic.getContext('2d'), 256, 256, 470, '#fff'); const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.7, 4.7), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(pic), transparent: true, opacity: .42, depthWrite: false, fog: false })); tint(sign.material.color, '#4a16a8'); sign.position.set(1.5, 2.15, -5.6); this.scene.add(sign); for (const [x, z] of [[-4.98, -6.2], [2.93, -6.05], [8.8, -6.3]]) box(.05, 24, .05, this.glow, x, 3.5, z, -.36);
    // A low stand under the front player
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(.92, .98, .09, 64), dark); stand.position.y = .045; stand.receiveShadow = true; this.scene.add(stand); const ring = new THREE.Mesh(new THREE.TorusGeometry(.95, .012, 8, 90).rotateX(Math.PI / 2), this.ring = new THREE.MeshBasicMaterial({ fog: false })); ring.position.y = .09; this.scene.add(ring);
    const key = this.key = new THREE.DirectionalLight(0xfff1dc, 3.1); key.position.set(-3.2, 5.6, 5.2); key.castShadow = true; key.shadow.mapSize.setScalar(2048); key.shadow.bias = -.0004; key.shadow.normalBias = .02; key.shadow.radius = 4; Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -3, near: 1, far: 20 });
    const rim = new THREE.DirectionalLight(0xffffff, 5); tint(rim.color, '#9a62ff'); rim.position.set(3.5, 3.4, -4.5); const fill = new THREE.HemisphereLight(0xffffff, 0x8a8a8a, .85); this.scene.add(key, rim, fill);
    tint(this.scene.background, '#07050c'); tint(this.scene.fog.color, '#07050c'); onTheme(() => { for (const [c, home, k] of tinted) c.set(shade(home)).multiplyScalar(k); });
    addEventListener('pointermove', this.look = e => { this.aim = [e.clientX / innerWidth - .5, e.clientY / innerHeight - .5]; });
  }
  /** list: [{ id, team, gun }], you first. */
  set(list, team) {
    this.team = team; this.order = list.map(p => p.id);
    for (const [id, c] of this.people) { const p = list.find(q => q.id === id); if (!p || c.team !== p.team) { this.scene.remove(c.root); c.dispose(); this.people.delete(id); } }
    list.forEach((p, i) => { let c = this.people.get(p.id); if (!c) { c = new Character('', p.team, false); c.in = 0; this.scene.add(c.root); this.people.set(p.id, c); } const [x, z, turn] = SPOTS[i] ?? SPOTS.at(-1); Object.assign(c, { gunId: p.gun, skins: p.skin, to: [x, i ? 0 : .09, z], turn }); c.at ??= [...c.to]; });
  }
  /** Where to write something over a spot, in page pixels. n: a place in the line-up. */
  above(n, y) { const [x, z] = SPOTS[n]; HEAD.set(x, y, z).project(this.cam); return [(HEAD.x * .5 + .5) * innerWidth, (-HEAD.y * .5 + .5) * innerHeight]; }
  resize() { const r = this.r; r.setPixelRatio(Math.min(devicePixelRatio, 2) * Math.min(1, settings.renderScale)); r.setSize(innerWidth, innerHeight); this.cam.aspect = innerWidth / innerHeight; this.cam.fov = this.cam.aspect < 1.2 ? 40 : 27; this.cam.updateProjectionMatrix(); }
  frame(dt) {
    const r = this.r, k = 1 - Math.exp(-5 * dt); this.t += dt; dt = Math.min(dt, .1);
    this.colour.lerp(new THREE.Color(TEAM_COLORS[this.team ?? 0]), k);
    this.ring.color.copy(this.colour).multiplyScalar(1.25);
    this.eye = this.eye.map((v, i) => v + (this.aim[i] - v) * k * .6); this.cam.position.set(this.eye[0] * .5, 1.18 - this.eye[1] * .2, 6.6); this.side += (this.shift - this.side) * k; this.cam.lookAt(this.eye[0] * .12, 1.0, -.2); this.cam.setViewOffset(innerWidth, innerHeight, -innerWidth * .07 * this.side, 0, innerWidth, innerHeight); this.cam.updateMatrixWorld();
    let i = 0; for (const c of this.people.values()) { const w = this.t * 1.35 + i++ * 1.9, b = Math.sin(w); c.at = c.at.map((v, q) => v + (c.to[q] - v) * k); c.update({ x: c.at[0], y: c.at[1], z: c.at[2], yaw: Math.PI + c.turn + this.eye[0] * .35 + Math.sin(w * .31) * .03, pitch: -.03 - this.eye[1] * .12 + b * .012, h: 1.75 + b * .0045, weapon: c.gunId }, dt, 0, { ground: true }); if (c.shaded !== c.gun) { c.shaded = c.gun; c.root.traverse(o => { if (o.isMesh && !o.material.transparent) o.castShadow = true; }); } }
    r.setRenderTarget(null); r.autoClear = true; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1; r.shadowMap.enabled = true; r.shadowMap.autoUpdate = true; r.render(this.scene, this.cam);
  }
}
