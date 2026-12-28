// The guns and optics themselves. All original designs, built with gunkit.js.
import * as THREE from 'three';
import { Kit, STEEL, BLACK, OLIVE, TAN, WOOD, SILVER, BRASS, VOID, RED, GLASS } from './gunkit.js';

/** Notch-and-post irons whose tops meet at height y. base: height of the gun under each. */
function irons(k, y, rear, front, rb, fb) {
  k.box(rear - .009, rear + .009, rb - .002, rb + .007, .034, BLACK);
  for (const x of [-.0135, .0135]) k.plate([[rear - .009, rb + .004], [rear + .009, rb + .004], [rear + .004, y + .001], [rear - .004, y + .001]], .0052, BLACK, { x, bevel: .001 });
  k.box(front - .01, front + .01, fb - .002, fb + .007, .026, BLACK); k.plate([[front - .007, fb + .005], [front + .007, fb + .005], [front + .002, y - .002], [front - .002, y - .002]], .0034, BLACK, { bevel: .0006 });
  k.box(front - .0028, front - .0021, y - .007, y - .003, .0028, BRASS, { bevel: .0002 });
  for (const x of [-1, 1]) k.plate([[front - .008, fb + .004], [front + .008, fb + .004], [front + .004, y + .004], [front - .004, y + .004]], .0028, BLACK, { x: x * .0125, bevel: .0008 });
  return y;
}
const G = [];
// Kestrel: rifle with a slotted wedge handguard and an open strut stock
G[0] = { top: .072, muzzle: .625, aimZ: -.2, rail: [.072, .045, 1], build(k, iron) {
  k.plate([[-.12, .0], [-.12, .044], [.21, .044], [.21, .002], [.15, -.024], [.055, -.026], [.03, -.004]], .044, OLIVE, { bevel: .004 });
  k.plate([[-.125, .038], [-.112, .064], [.2, .064], [.222, .038]], .04, STEEL, { bevel: .005 }); k.rail(-.095, .215, .072);
  const slots = [0, 1, 2, 3].map(i => { const f = .25 + i * .05; return [[f, .012], [f + .026, .012], [f + .036, .042], [f + .01, .042]]; });
  k.plate([[.2, -.012], [.2, .058], [.42, .058], [.475, .04], [.465, .006], [.43, -.006]], .05, STEEL, { bevel: .007, holes: slots }); k.rail(.225, .415, .066);
  k.tube(.016, .2, .46, .027, BLACK); k.tube(.0095, .4, .565, .028, STEEL); k.tube(.013, .56, .625, .028, BLACK, { r1: .0145, seg: 10, wear: .4 }); k.grooves(.572, .614, .02, .036, .0285, 3); k.muzzle(.625, .028, .007);
  k.plate([[.068, -.018], [.136, -.018], [.15, -.09], [.178, -.158], [.118, -.182], [.086, -.105]], .025, BLACK, { bevel: .004 }); for (let i = 0; i < 4; i++) k.plate([[.092 + i * .007, -.068 - i * .024], [.143 + i * .009, -.055 - i * .024], [.144 + i * .009, -.06 - i * .024], [.093 + i * .007, -.073 - i * .024]], .0262, STEEL, { bevel: .0004 });
  k.plate([[.113, -.176], [.182, -.151], [.186, -.162], [.117, -.189]], .031, OLIVE);
  k.grip(OLIVE); k.trigger(.07, -.006);
  k.plate([[-.115, .05], [-.115, .004], [-.19, -.018], [-.268, -.076], [-.3, -.076], [-.3, .054]], .032, OLIVE, { bevel: .005, holes: [[[-.145, .032], [-.145, .014], [-.2, -.002], [-.268, -.05], [-.268, .032]]] }); k.box(-.314, -.298, -.08, .057, .036, BLACK, { bevel: .004 }); k.grooves(-.313, -.299, -.07, .05, .0366, 2);
  k.box(.05, .122, .044, .057, .0415, VOID, { wear: 0 }); k.box(.062, .118, .046, .055, .042, SILVER); k.box(-.06, -.03, .05, .06, .058, BLACK, { bevel: .003 });
  for (const [f, y] of [[-.1, .02], [.19, .018], [.035, .03], [.16, .03]]) k.screw(f, y, .044); k.box(-.09, -.06, .01, .014, .0446, BRASS, { bevel: .0004 }); k.pin(.007, .05, .0, .022, BLACK);
  return iron ? irons(k, .108, -.02, .4, .072, .066) : 0; } };
// Wasp uses a model file; this compact stand-in shows only until that loads
G[1] = { top: .066, muzzle: .38, aimZ: -.2, rail: [.066, .045, 1], build(k, iron) {
  k.plate([[-.1, -.004], [-.1, .058], [.2, .058], [.2, .0]], .04, STEEL, { bevel: .006 }); k.tube(.017, .19, .34, .03, BLACK); k.tube(.01, .33, .38, .03, STEEL); k.muzzle(.38, .03, .006); k.grip(BLACK); k.trigger(); k.plate([[.1, 0], [.14, 0], [.16, -.19], [.12, -.19]], .024, BLACK); return iron ? irons(k, .1, -.02, .18, .058, .058) : 0; } };
// Longbill: chassis bolt gun with a fluted barrel and a big glass
G[2] = { top: .06, muzzle: .92, build(k) {
  k.plate([[-.14, -.004], [-.14, .032], [.36, .03], [.42, .02], [.41, -.002], [.3, -.014], [.17, -.026], [.04, -.022]], .05, OLIVE, { bevel: .008, holes: [0, 1, 2].map(i => [[.235 + i * .045, .002], [.258 + i * .045, .003], [.264 + i * .045, .018], [.241 + i * .045, .018]]) });
  k.tube(.0195, -.13, .24, .042, STEEL, { seg: 20 }); k.rail(-.12, .2, .067); k.tube(.0155, .24, .82, .042, STEEL, { r1: .0115, seg: 12, wear: .5 }); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; k.tube(.003, .3, .76, .042 + Math.sin(a) * .0128, VOID, { x: Math.cos(a) * .0128, seg: 6 }); }
  k.box(.815, .92, .022, .062, .036, BLACK, { bevel: .007 }); k.grooves(.835, .905, .03, .054, .0366, 3, .004); k.muzzle(.92, .042, .0085);
  k.box(-.03, .06, .036, .054, .0395, VOID, { wear: 0 }); k.tube(.0125, -.1, .05, .044, SILVER, { x: .008 }); k.plate([[-.06, .044], [-.048, .044], [-.062, .018], [-.074, .02]], .007, SILVER, { x: .03 }); k.pin(.004, .026, -.054, .043, SILVER, .02); k.pin(.0095, .015, -.07, .015, BLACK, .034, 14);
  k.grip(OLIVE); k.trigger(.07, -.018); k.plate([[.09, -.02], [.165, -.024], [.165, -.082], [.095, -.076]], .028, BLACK, { bevel: .004 });
  k.plate([[-.135, .03], [-.135, -.004], [-.2, -.03], [-.33, -.086], [-.36, -.086], [-.36, .038], [-.2, .04]], .038, OLIVE, { bevel: .007, holes: [[[-.175, .004], [-.21, -.012], [-.31, -.054], [-.31, -.014], [-.21, .01]]] }); k.box(-.31, -.18, .04, .062, .03, BLACK, { bevel: .006 }); k.box(-.378, -.358, -.09, .044, .042, BLACK, { bevel: .005 });
  const y = .115; k.tube(.0165, -.14, .15, y, BLACK, { seg: 24 }); k.tube(.0235, -.21, -.135, y, BLACK, { r1: .0215, seg: 24 }); k.tube(.0165, .13, .165, y, BLACK, { r1: .029, seg: 24 }); k.tube(.029, .165, .245, y, BLACK, { seg: 24 }); k.tube(.0255, .243, .2456, y, GLASS, { seg: 24 }); k.tube(.0195, -.2106, -.208, y, GLASS, { seg: 24 }); k.tube(.0245, -.19, -.165, y, STEEL, { seg: 14, wear: .5 });
  k.post(.013, y, y + .034, .0, BLACK, 0, 18); k.post(.0142, y + .024, y + .036, .0, STEEL, 0, 14); k.pin(.012, .028, .0, y, BLACK, .024, 18); for (const f of [-.075, .085]) { k.box(f - .012, f + .012, .062, y - .008, .024, STEEL, { bevel: .003 }); k.tube(.0205, f - .01, f + .01, y, STEEL, { seg: 24 }); k.screw(f, y - .02, .03); }
  for (const x of [-.018, .018]) { k.tube(.006, .39, .6, -.004, BLACK, { x }); k.tube(.009, .595, .618, -.004, OLIVE, { x }); } k.box(.36, .4, -.016, .004, .05, STEEL, { bevel: .004 }); for (const f of [-.11, .19, .34]) k.screw(f, .014, .05);
  return y; } };
// Breaker: twin-tube pump gun, walnut and steel, shells on the side
G[3] = { top: .064, muzzle: .64, aimZ: -.2, rail: [.066, .03, 1], build(k, iron) {
  k.plate([[-.105, -.012], [-.12, .03], [-.09, .058], [.15, .058], [.15, -.014], [.05, -.02]], .042, STEEL, { bevel: .006 }); k.rail(-.07, .11, .066);
  k.tube(.0142, .14, .635, .043, STEEL, { seg: 20 }); k.tube(.0165, .6, .64, .043, BLACK, { seg: 20, wear: .4 }); k.muzzle(.64, .043, .0112); k.tube(.0128, .14, .55, .011, BLACK, { seg: 18 }); k.tube(.0145, .545, .572, .011, STEEL, { seg: 10, wear: .5 });
  k.box(.5, .52, .0, .056, .034, BLACK, { bevel: .004 }); k.screw(.51, .027, .034);
  k.plate([[.225, -.012], [.24, -.024], [.4, -.024], [.425, -.01], [.425, .028], [.41, .036], [.235, .036], [.225, .026]], .05, WOOD, { bevel: .009, wear: .25 }); k.grooves(.25, .405, -.018, .028, .0506, 9);
  k.box(.03, .11, .024, .046, .0425, VOID, { wear: 0 }); k.box(.036, .1, .027, .043, .043, SILVER); k.box(.02, .13, -.0205, -.016, .026, VOID, { wear: 0 });
  k.plate([[-.1, .046], [-.09, -.012], [-.06, -.03], [-.078, -.09], [-.118, -.1], [-.14, -.05], [-.2, -.052], [-.33, -.086], [-.352, -.084], [-.352, .02], [-.2, .036]], .04, WOOD, { bevel: .01, wear: .25 }); k.box(-.37, -.35, -.09, .024, .043, BLACK, { bevel: .005 }); k.grooves(-.369, -.352, -.08, .015, .0436, 3);
  k.trigger(-.01, -.014); k.box(-.05, .1, .004, .026, .012, BLACK, { x: -.026, bevel: .002 }); for (let i = 0; i < 5; i++) { const f = -.036 + i * .03; k.post(.0092, -.014, .034, f, RED, -.036, 14); k.post(.0098, -.02, -.006, f, BRASS, -.036, 14); }
  for (const [f, y] of [[-.075, .03], [.13, .02], [-.03, -.002]]) k.screw(f, y, .042); k.post(.0024, .056, .066, .62, BRASS);
  return iron ? irons(k, .098, -.02, .5, .066, .056) : 0; } };
// Drumlin: squat belt-fed look with a drum, perforated jacket and folded bipod
G[4] = { top: .078, muzzle: .7, aimZ: -.2, rail: [.08, .045, 1.05], build(k, iron) {
  k.plate([[-.15, -.012], [-.15, .046], [.24, .046], [.24, -.016], [.05, -.02]], .058, STEEL, { bevel: .005 }); k.plate([[-.13, .042], [-.11, .072], [.19, .072], [.225, .042]], .052, BLACK, { bevel: .006 }); k.rail(-.09, .17, .08);
  k.pin(.074, .062, .125, -.086, BLACK, 0, 28); k.pin(.06, .068, .125, -.086, TAN, 0, 28); k.pin(.018, .074, .125, -.086, STEEL, 0, 16); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; k.pin(.0042, .0705, .125 + Math.cos(a) * .042, -.086 + Math.sin(a) * .042, VOID, 0, 8); } k.box(.085, .165, -.03, -.008, .05, STEEL);
  k.tube(.0245, .235, .5, .024, STEEL, { seg: 12, wear: .5 }); for (let j = 0; j < 7; j++) for (const [x, y] of [[0, .0246], [.0213, .0123], [-.0213, .0123], [.0213, -.0123], [-.0213, -.0123]]) k.tube(.0045, .257 + j * .034, .273 + j * .034, .024 + y * .86, VOID, { x: x * .9, seg: 8 });
  k.tube(.0115, .49, .66, .024, BLACK); k.tube(.0135, .63, .7, .024, STEEL, { r1: .021, seg: 14, wear: .4 }); k.muzzle(.7, .024, .0165); k.tube(.0085, .24, .47, -.012, BLACK);
  k.grip(TAN); k.trigger(.07, -.018); k.box(.255, .4, -.03, -.004, .05, TAN, { bevel: .008 }); k.grooves(.27, .388, -.026, -.01, .0506, 6);
  k.plate([[-.145, .042], [-.145, -.006], [-.2, -.03], [-.31, -.08], [-.34, -.08], [-.34, .05], [-.18, .05]], .042, TAN, { bevel: .008, holes: [[[-.18, .02], [-.21, -.004], [-.3, -.044], [-.3, .022]]] }); k.box(-.358, -.338, -.086, .056, .046, BLACK, { bevel: .005 });
  k.box(.0, .1, .046, .062, .059, VOID, { wear: 0 }); for (let i = 0; i < 4; i++) k.tube(.0055, .006 + i * .001, .06, .056 - i * .013, BRASS, { x: -.034 - i * .004 }); k.box(.09, .125, .05, .06, .078, SILVER, { bevel: .003 });
  for (const x of [-.02, .02]) { k.tube(.0055, .28, .53, -.036, BLACK, { x }); k.tube(.009, .27, .292, -.036, STEEL, { x }); } for (const [f, y] of [[-.13, .02], [-.05, .02], [.215, .02], [.2, .058]]) k.screw(f, y, .058);
  return iron ? irons(k, .116, -.02, .46, .08, .048) : 0; } };
// Finch: compact pistol with a stepped slide
G[5] = { top: .05, muzzle: .205, aimZ: -.36, rail: [.05, .015, .74], build(k, iron) {
  k.plate([[-.056, .014], [-.06, .04], [-.052, .05], [.12, .05], [.19, .044], [.2, .034], [.2, .014]], .029, STEEL, { bevel: .004 }); k.grooves(-.05, -.014, .018, .046, .0296, 6, .004); k.grooves(.145, .178, .018, .042, .0296, 5, .004); k.tube(.0078, .195, .205, .032, SILVER); k.muzzle(.205, .032, .005);
  k.box(.03, .082, .036, .051, .0205, VOID, { x: .006, wear: 0 }); k.box(.034, .08, .038, .0505, .02, SILVER, { x: .005 });
  k.plate([[-.05, .016], [.188, .016], [.184, -.004], [.1, -.008], [.03, -.012], [-.03, -.01], [-.066, .004], [-.07, .012]], .027, BLACK, { bevel: .003 }); k.grip(BLACK, .92, -.004); k.trigger(.066, -.006); k.plate([[-.058, -.104], [.004, -.114], [.003, -.122], [-.06, -.113]], .036, STEEL);
  k.box(.12, .175, -.007, -.003, .021, STEEL); k.screw(.02, .004, .027, .0026); k.screw(.105, .004, .027, .0026); k.box(-.012, .016, .006, .011, .031, SILVER, { bevel: .001 }); k.plate([[-.066, .02], [-.056, .02], [-.058, .036], [-.07, .034]], .008, SILVER);
  if (!iron) return 0;
  for (const x of [-.0088, .0088]) k.box(-.046, -.036, .048, .0615, .0072, BLACK, { x, bevel: .001 }); k.box(.165, .176, .042, .0605, .0036, BLACK, { bevel: .0008 }); k.box(.1645, .1652, .0555, .0595, .0028, BRASS, { bevel: .0002 }); return .0625; } };
// Gavel: heavy six-shot with an eight-sided barrel and walnut grip
G[6] = { top: .06, muzzle: .325, aimZ: -.36, rail: [.062, .0, .74], build(k, iron) {
  k.plate([[-.052, -.012], [-.058, .034], [-.036, .056], [.102, .058], [.108, -.014], [.05, -.026]], .022, SILVER, { bevel: .004, holes: [[[.008, -.012], [.008, .046], [.078, .046], [.078, -.012]]] });
  k.tube(.0285, .01, .076, .018, STEEL, { seg: 24 }); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + .52; k.tube(.0062, .034, .0766, .018 + Math.sin(a) * .0272, VOID, { x: Math.cos(a) * .0272, seg: 10 }); k.tube(.0062, .009, .0125, .018 + Math.sin(a + .52) * .018, BRASS, { x: Math.cos(a + .52) * .018, seg: 10 }); }
  k.tube(.0162, .1, .322, .038, SILVER, { seg: 8, wear: .7 }); k.tube(.0145, .315, .325, .038, STEEL, { seg: 16 }); k.muzzle(.325, .038, .0078); k.plate([[.104, .028], [.104, -.004], [.27, .006], [.3, .026]], .018, SILVER, { bevel: .004 }); k.tube(.0042, .1, .25, .006, STEEL); k.box(.1, .312, .05, .058, .009, STEEL, { bevel: .001 }); k.grooves(.108, .306, .0555, .0584, .0092, 22);
  k.plate([[-.054, .012], [-.05, -.014], [-.008, -.018], [-.02, -.05], [-.044, -.092], [-.05, -.122], [-.094, -.12], [-.098, -.096], [-.076, -.046], [-.07, .0]], .034, WOOD, { bevel: .009, wear: .2 }); k.pin(.005, .0352, -.056, -.052, BRASS); k.trigger(.03, -.014); k.plate([[-.062, .03], [-.044, .034], [-.046, .052], [-.066, .066], [-.074, .06], [-.06, .048]], .009, STEEL, { bevel: .0015 });
  k.screw(.092, .004, .022); k.screw(-.036, .012, .022);
  if (!iron) return 0;
  for (const x of [-.0088, .0088]) k.box(-.034, -.022, .054, .0705, .0072, BLACK, { x, bevel: .001 }); k.box(.29, .306, .056, .0695, .0036, RED, { bevel: .0008 }); return .0715; } };

// ---- Optics. Origin is the centre of the glass, which always sits at the exact centre of the screen when aiming.
const circle = (r, hole) => { const s = new THREE.Shape(); s.absarc(0, 0, r, 0, Math.PI * 2); if (hole) { const h = new THREE.Path(); h.absarc(0, 0, hole, 0, Math.PI * 2, true); s.holes.push(h); } return s; };
// Window outline, grown outward by t for the rim. Clipped top corners, square feet.
const lens = t => [[-.034 - t, -.024 - t], [-.036 - t, .017 + t * .4], [-.028 - t * .4, .025 + t], [.028 + t * .4, .025 + t], [.036 + t, .017 + t * .4], [.034 + t, -.024 - t]];
export const OPTIC_HEIGHT = { holo: .036, dot: .034 };        // glass centre above the rail: as low as each body allows
const OPTICS = {
  // Thin, shallow rim around a big window. Everything solid sits under the glass, flat on the rail.
  holo(k) {
    k.face(Kit.shape(lens(.0026), [lens(0)]), -.007, .009, BLACK, .0006); k.box(-.004, .011, .0268, .0282, .044, STEEL, { bevel: .0004 });
    k.plate([[-.03, -.036], [.036, -.036], [.036, -.0315], [.028, -.0262], [-.022, -.0262], [-.03, -.03]], .058, BLACK, { bevel: .0018 });
    for (const x of [-.017, .017]) k.box(-.0306, -.0296, -.0338, -.0312, .009, STEEL, { x, bevel: .0003 }); k.box(-.0308, -.0298, -.0332, -.0318, .006, BRASS, { bevel: .0002 });
    k.pin(.0036, .062, .016, -.0315, STEEL, 0, 10); k.grooves(-.012, .006, -.034, -.0285, .0586, 4); k.box(-.024, .03, -.041, -.0355, .026, STEEL, { bevel: .001 });
  },
  // Slim open ring on a low saddle.
  dot(k) {
    k.face(circle(.0252, .0228), -.008, .012, BLACK, .0006); k.face(circle(.0262, .0238), -.0085, -.005, STEEL, .0005);
    k.plate([[-.022, -.034], [.026, -.034], [.026, -.029], [.018, -.0238], [-.014, -.0238], [-.022, -.028]], .036, BLACK, { bevel: .0016 });
    k.pin(.0052, .008, .002, -.004, BLACK, .0275, 14); k.pin(.0038, .0095, .002, -.004, BRASS, .0275, 6); k.pin(.0032, .04, .012, -.0295, STEEL, 0, 8); k.box(-.018, .022, -.039, -.0335, .025, STEEL, { bevel: .001 });
  },
};
const panes = { holo: () => new THREE.ShapeGeometry(Kit.shape(lens(0))), dot: () => new THREE.CircleGeometry(.0228, 28) };
const tint = new THREE.MeshBasicMaterial({ color: 0x9fdcff, transparent: true, opacity: .02, depthWrite: false, side: THREE.DoubleSide });

const cache = new Map(), once = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
export function buildGun(id, iron, lite = false) {
  const d = G[id], c = once(id + (iron ? 'i' : '') + (lite ? 'l' : ''), () => { const k = new Kit(lite), sight = d.build(k, iron); return { mesh: k.mesh(), sight }; }), g = new THREE.Group();
  g.add(c.mesh.clone()); Object.assign(g.userData, { sight: c.sight, muzzle: -d.muzzle, aimZ: d.aimZ, rail: d.rail, bore: id === 5 ? .032 : id === 6 ? .038 : .03 }); return g;
}
export function buildOptic(kind) {
  const c = once(kind, () => { const k = new Kit(); OPTICS[kind](k); return { mesh: k.mesh(), pane: new THREE.Mesh(panes[kind](), tint) }; }), g = new THREE.Group();
  g.add(c.mesh.clone(), c.pane.clone()); return g;
}
