// The guns and optics themselves. All original designs, built with gunkit.js.
import * as THREE from 'three';
import { Kit, STEEL, BLACK, OLIVE, TAN, WOOD, SILVER, BRASS, VOID, RED, GLASS } from './gunkit.js';

/** Notch-and-post irons whose tops meet at height y. base: height of the gun under each. */
function irons(k, y, rear, front, rb, fb) {
  k.box(rear - .009, rear + .009, rb - .002, rb + .006, .029, BLACK);
  for (const x of [-.0115, .0115]) k.plate([[rear - .009, rb + .004], [rear + .009, rb + .004], [rear + .004, y + .001], [rear - .004, y + .001]], .004, BLACK, { x, bevel: .001 });
  k.box(front - .01, front + .01, fb - .002, fb + .006, .022, BLACK); k.plate([[front - .007, fb + .005], [front + .007, fb + .005], [front + .002, y - .002], [front - .002, y - .002]], .0034, BLACK, { bevel: .0006 });
  k.box(front - .0028, front - .0021, y - .007, y - .003, .0028, BRASS, { bevel: .0002 });
  for (const x of [-1, 1]) k.plate([[front - .008, fb + .004], [front + .008, fb + .004], [front + .004, y + .004], [front - .004, y + .004]], .0028, BLACK, { x: x * .0105, bevel: .0006 });
  k.pin(.0052, .008, rear, rb + .008, BLACK, .018, 14); k.pin(.0036, .0094, rear, rb + .008, STEEL, .018, 8); // windage knob
  k.screw(front, fb + .0035, .026, .0022); return y;
}
const G = [];
// VK-47: rifle with a slotted wedge handguard and an open strut stock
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
// MP5K uses a model file; this compact stand-in shows only until that loads
G[1] = { top: .066, muzzle: .38, aimZ: -.2, rail: [.066, .045, 1], build(k, iron) {
  k.plate([[-.1, -.004], [-.1, .058], [.2, .058], [.2, .0]], .04, STEEL, { bevel: .006 }); k.tube(.017, .19, .34, .03, BLACK); k.tube(.01, .33, .38, .03, STEEL); k.muzzle(.38, .03, .006); k.grip(BLACK); k.trigger(); k.plate([[.1, 0], [.14, 0], [.16, -.19], [.12, -.19]], .024, BLACK); return iron ? irons(k, .1, -.02, .18, .058, .058) : 0; } };
// M-98 Phantom: chassis bolt gun with a fluted barrel and a big glass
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
// M-12 Riot: twin-tube pump gun, walnut and steel, shells on the side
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
// M60 Titan: squat belt-fed look with a drum, perforated jacket and folded bipod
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
// P-19: compact pistol with a stepped slide
G[5] = { top: .05, muzzle: .205, aimZ: -.36, rail: [.05, .015, .74], build(k, iron) {
  k.plate([[-.056, .014], [-.06, .04], [-.052, .05], [.12, .05], [.19, .044], [.2, .034], [.2, .014]], .029, STEEL, { bevel: .004 }); k.grooves(-.05, -.014, .018, .046, .0296, 6, .004); k.grooves(.145, .178, .018, .042, .0296, 5, .004); k.tube(.0078, .195, .205, .032, SILVER); k.muzzle(.205, .032, .005);
  k.box(.03, .082, .036, .051, .0205, VOID, { x: .006, wear: 0 }); k.box(.034, .08, .038, .0505, .02, SILVER, { x: .005 });
  k.plate([[-.05, .016], [.188, .016], [.184, -.004], [.1, -.008], [.03, -.012], [-.03, -.01], [-.066, .004], [-.07, .012]], .027, BLACK, { bevel: .003 }); k.grip(BLACK, .92, -.004); k.trigger(.066, -.006); k.plate([[-.058, -.104], [.004, -.114], [.003, -.122], [-.06, -.113]], .036, STEEL);
  k.box(.12, .175, -.007, -.003, .021, STEEL); k.screw(.02, .004, .027, .0026); k.screw(.105, .004, .027, .0026); k.box(-.012, .016, .006, .011, .031, SILVER, { bevel: .001 }); k.plate([[-.066, .02], [-.056, .02], [-.058, .036], [-.07, .034]], .008, SILVER);
  if (!iron) return 0;
  for (const x of [-.0088, .0088]) k.box(-.046, -.036, .048, .0615, .0072, BLACK, { x, bevel: .001 }); k.box(.165, .176, .042, .0605, .0036, BLACK, { bevel: .0008 }); k.box(.1645, .1652, .0555, .0595, .0028, BRASS, { bevel: .0002 }); return .0625; } };
// .44 Revenant: heavy six-shot with an eight-sided barrel and walnut grip
G[6] = { top: .06, muzzle: .325, aimZ: -.36, rail: [.062, .0, .74], build(k, iron) {
  k.plate([[-.052, -.012], [-.058, .034], [-.036, .056], [.102, .058], [.108, -.014], [.05, -.026]], .022, SILVER, { bevel: .004, holes: [[[.008, -.012], [.008, .046], [.078, .046], [.078, -.012]]] });
  k.tube(.0285, .01, .076, .018, STEEL, { seg: 24 }); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + .52; k.tube(.0062, .034, .0766, .018 + Math.sin(a) * .0272, VOID, { x: Math.cos(a) * .0272, seg: 10 }); k.tube(.0062, .009, .0125, .018 + Math.sin(a + .52) * .018, BRASS, { x: Math.cos(a + .52) * .018, seg: 10 }); }
  k.tube(.0162, .1, .322, .038, SILVER, { seg: 8, wear: .7 }); k.tube(.0145, .315, .325, .038, STEEL, { seg: 16 }); k.muzzle(.325, .038, .0078); k.plate([[.104, .028], [.104, -.004], [.27, .006], [.3, .026]], .018, SILVER, { bevel: .004 }); k.tube(.0042, .1, .25, .006, STEEL); k.box(.1, .312, .05, .058, .009, STEEL, { bevel: .001 }); k.grooves(.108, .306, .0555, .0584, .0092, 22);
  k.plate([[-.054, .012], [-.05, -.014], [-.008, -.018], [-.02, -.05], [-.044, -.092], [-.05, -.122], [-.094, -.12], [-.098, -.096], [-.076, -.046], [-.07, .0]], .034, WOOD, { bevel: .009, wear: .2 }); k.pin(.005, .0352, -.056, -.052, BRASS); k.trigger(.03, -.014); k.plate([[-.062, .03], [-.044, .034], [-.046, .052], [-.066, .066], [-.074, .06], [-.06, .048]], .009, STEEL, { bevel: .0015 });
  k.screw(.092, .004, .022); k.screw(-.036, .012, .022);
  if (!iron) return 0;
  for (const x of [-.0088, .0088]) k.box(-.034, -.022, .054, .0705, .0072, BLACK, { x, bevel: .001 }); k.box(.29, .306, .056, .0695, .0036, RED, { bevel: .0008 }); return .0715; } };

// ARX-250: slim fast rifle with a vented eight-sided handguard, a skeleton stock and two magazines clamped side by side
G[7] = { top: .066, muzzle: .56, aimZ: -.2, rail: [.07, .045, 1], apart: .0285, build(k, iron) {
  k.plate([[-.115, .004], [-.115, .05], [-.1, .06], [.17, .06], [.185, .05], [.185, .002], [.14, -.018], [.06, -.02], [.035, -.004]], .04, STEEL, { bevel: .005 }); k.rail(-.1, .18, .07);
  k.plate([[.062, -.014], [.14, -.012], [.148, -.046], [.074, -.05]], .0295, BLACK, { bevel: .003 }); k.grooves(.084, .138, -.044, -.018, .0302, 3, -.004);
  const vents = [0, 1, 2, 3, 4].map(i => { const f = .212 + i * .041; return [[f, .022], [f + .024, .022], [f + .03, .031], [f + .024, .04], [f, .04], [f - .006, .031]]; });
  k.plate([[.18, .006], [.18, .058], [.4, .058], [.425, .048], [.425, .018], [.405, .004]], .042, BLACK, { bevel: .009, holes: vents }); k.rail(.19, .4, .066, .018); k.tube(.0135, .2, .42, .031, STEEL, { seg: 14 });
  k.plate([[.2, -.001], [.385, -.001], [.37, .008], [.21, .008]], .03, STEEL, { bevel: .003 });
  k.tube(.0088, .42, .5, .031, STEEL, { seg: 18 }); k.tube(.0125, .495, .56, .031, BLACK, { seg: 8, r1: .0135, wear: .5 }); for (const f of [.51, .525, .54]) k.box(f, f + .006, .02, .042, .0285, VOID, { bevel: .0002, wear: 0 }); k.muzzle(.56, .031, .0062); k.box(.43, .446, .018, .046, .021, STEEL, { bevel: .003 });
  k.grip(BLACK); k.trigger(.052, -.006);
  k.tube(.0125, -.24, -.11, .036, STEEL, { seg: 16 }); k.plate([[-.2, .05], [-.2, .022], [-.225, .014], [-.262, -.062], [-.292, -.062], [-.292, .052]], .028, BLACK, { bevel: .005, holes: [[[-.232, .036], [-.238, .01], [-.268, -.044], [-.277, -.044], [-.277, .036]]] }); k.box(-.304, -.29, -.068, .056, .034, OLIVE, { bevel: .004 }); k.grooves(-.303, -.291, -.058, .048, .0346, 7);
  k.box(.045, .125, .03, .05, .0408, VOID, { wear: 0 }); k.box(.052, .12, .033, .047, .0412, SILVER); k.plate([[-.085, .058], [-.05, .058], [-.055, .066], [-.082, .066]], .03, BLACK, { bevel: .002 }); k.pin(.0065, .047, .012, .018, BLACK); k.plate([[.008, .0165], [.03, .0215], [.03, .0245], [.01, .0215]], .046, SILVER, { bevel: .0008 });
  for (const [f, y] of [[-.095, .03], [.16, .012], [.03, .008], [.17, .044]]) k.screw(f, y, .04); for (const f of [.205, .39]) k.screw(f, .012, .042); k.box(-.07, -.045, .024, .027, .0406, BRASS, { bevel: .0004 });
  return iron ? irons(k, .104, -.03, .375, .07, .066) : 0; },
  // The first magazine is in the gun, the second hangs `apart` to its right.
  mags(k) {
    for (const x of [0, .0285]) {
      k.plate([[.074, -.016], [.136, -.016], [.144, -.07], [.164, -.142], [.108, -.158], [.086, -.085]], .022, x ? STEEL : BLACK, { x, bevel: .003 }); k.plate([[.103, -.152], [.168, -.134], [.171, -.144], [.106, -.163]], .0262, BLACK, { x, bevel: .002 });
      if (!k.lite) for (let i = 0; i < 5; i++) k.plate([[.092 + i * .0052, -.074 - i * .015], [.139 + i * .0052, -.062 - i * .015], [.14 + i * .0052, -.066 - i * .015], [.093 + i * .0052, -.078 - i * .015]], .0232, VOID, { x, bevel: .0003, wear: 0 });
      if (x) { k.box(.08, .13, -.0165, -.0125, .012, SILVER, { x, bevel: .001 }); for (const f of [.088, .1, .112]) k.box(f, f + .008, -.0128, -.009, .011, BRASS, { x, bevel: .001 }); }
    }
    for (const [f, y] of [[.082, -.062], [.098, -.118]]) { k.plate([[f, y], [f + .056, y + .013], [f + .053, y + .025], [f - .002, y + .012]], .056, OLIVE, { x: .01425, bevel: .002 }); k.pin(.004, .0585, f + .026, y + .0125, STEEL, .01425, 10); }
  } };

// ---- Optics. Origin is the centre of the glass, which always sits at the exact centre of the screen when aiming.
// Walls stay thin and the solid parts sit under the glass, so the target is never hidden.
const circle = (r, hole) => { const s = new THREE.Shape(); s.absarc(0, 0, r, 0, Math.PI * 2); if (hole) { const h = new THREE.Path(); h.absarc(0, 0, hole, 0, Math.PI * 2, true); s.holes.push(h); } return s; };
/** Rounded window outline: half width, bottom, top, corner radius (bottom corners are tighter). */
function pane(w, lo, hi, r) {
  const pts = []; for (const [cx, cy, q, from] of [[w - r, hi - r, r, 0], [-w + r, hi - r, r, 1], [-w + r * .45, lo + r * .45, r * .45, 2], [w - r * .45, lo + r * .45, r * .45, 3]]) for (let i = 0; i <= 7; i++) { const a = (from + i / 7) * Math.PI / 2; pts.push([cx + Math.cos(a) * q, cy + Math.sin(a) * q]); }
  return pts;
}
const hood = (t, k = 0) => pane(.0345 + t, -.025 - t, .025 + t, .011 + t * .8 + k);  // centred on the origin, so the ring is too
const hex = (k, x, y, f, r = .0026) => { k.tube(r, f - .0012, f + .001, y, STEEL, { x, seg: 12 }); k.tube(r * .5, f - .0016, f, y, VOID, { x, seg: 6 }); };
const side = (k, f, y, x, r = .0028) => { const s = Math.sign(x); k.pin(r, .0016, f, y, STEEL, x, 14); k.pin(r * .52, .0018, f, y, VOID, x + s * .0003, 6); };
/** A cap with finger grooves, along x ('x') or y ('y'). */
function knob(k, axis, r, len, f, y, x, color = BLACK) {
  const n = 16; if (axis === 'x') { k.pin(r, len, f, y, color, x, 24); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; k.pin(r * .09, len * .82, f + Math.cos(a) * r, y + Math.sin(a) * r, STEEL, x, 5); } const o = x + Math.sign(x) * (len / 2); k.pin(r * .72, .0012, f, y, STEEL, o, 20); k.box(f - r * .55, f + r * .55, y - r * .07, y + r * .07, .0024, VOID, { x: o, bevel: .0001, wear: 0 }); }
  else { k.post(r, y, y + len, f, color, x, 24); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; k.post(r * .09, y + len * .1, y + len * .9, f + Math.cos(a) * r, STEEL, x + Math.sin(a) * r, 5); } k.post(r * .72, y + len, y + len + .0006, f, STEEL, x, 20); k.box(f - r * .55, f + r * .55, y + len, y + len + .0009, r * .14, VOID, { x, bevel: .0001, wear: 0 }); }
}
export const OPTIC_SIZE = { holo: .7, dot: .76 }, OPTIC_HEIGHT = { holo: .0352, dot: .0332 };       // glass centre above the rail, before scaling: low enough that the base clamps round it
const OPTICS = {
  // Holographic: a rolled protective hood over square glass, on a flat body with a battery tube and rear buttons.
  holo(k) {
    k.face(Kit.shape(hood(.0034), [hood(.0008)]), -.012, .016, BLACK, .0007, 0); k.face(Kit.shape(hood(.0042), [hood(.0014)]), .0135, .0175, BLACK, .0006, 0); // hood with a front lip
    k.face(Kit.shape(hood(.0012), [hood(-.0004)]), -.006, -.003, STEEL, .0003, 0); k.face(Kit.shape(hood(.0012), [hood(-.0004)]), .006, .009, STEEL, .0003, 0); // glass seats
    for (const x of [-1, 1]) { k.plate([[-.0125, -.028], [.0165, -.028], [.0155, -.004], [.009, .003], [-.006, .003], [-.0115, -.004]], .0022, BLACK, { x: x * .0388, bevel: .0007 }); side(k, -.0065, -.0155, x * .0402); side(k, .0105, -.0155, x * .0402); side(k, .002, -.003, x * .0402, .0022); }
    k.plate([[-.036, -.0385], [.034, -.0385], [.0345, -.031], [.03, -.0272], [-.0225, -.0272], [-.036, -.0305]], .0605, BLACK, { bevel: .0016 }); k.box(-.0215, .0245, -.0292, -.0264, .066, BLACK, { bevel: .0009 });
    for (const x of [-.0125, .0125]) { k.tube(.0043, -.0378, -.0355, -.0343, STEEL, { x, seg: 20 }); k.tube(.0035, -.0385, -.0365, -.0343, BLACK, { x, seg: 20, r1: .0039 }); k.box(-.0389, -.0384, -.0346, -.034, .0036, SILVER, { x, bevel: .00005, wear: 0 }); if (x > 0) k.box(-.0389, -.0384, -.0361, -.0325, .0006, SILVER, { x, bevel: .00005, wear: 0 }); }
    for (const x of [-.0262, .0262]) hex(k, x, -.0343, -.0362, .0021);
    k.pin(.0066, .0585, .0275, -.0335, BLACK, 0, 24); knob(k, 'x', .0071, .0062, .0275, -.0335, -.0322); k.pin(.0071, .003, .0275, -.0335, STEEL, .0302, 20);
    k.box(-.028, .032, -.0435, -.0378, .0265, STEEL, { bevel: .001 }); for (const x of [-1, 1]) k.plate([[-.026, -.0385], [.03, -.0385], [.028, -.0455], [-.024, -.0455]], .0032, BLACK, { x: x * .0142, bevel: .0008 }); knob(k, 'x', .0046, .005, -.012, -.0415, .0185); k.plate([[.004, -.0395], [.026, -.0405], [.027, -.0435], [.004, -.0445]], .0026, STEEL, { x: .0172, bevel: .0008 }); side(k, .0225, -.042, .0188, .002);
  },
  // Red dot: a sealed tube with capped adjusters, a brightness dial and a coated front lens.
  dot(k) {
    const T = (r, h, a, b, c = BLACK) => k.face(circle(r, h), a, b, c, .0004, 0);
    T(.0238, .0214, -.017, .02); T(.0256, .0218, -.0205, -.0145); T(.0258, .0218, .0165, .0245); T(.0245, .0212, -.0185, -.0165, STEEL); T(.0246, .0211, .0205, .0225, STEEL);
    for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; k.tube(.0008, -.0198, -.0152, Math.sin(a) * .0257, STEEL, { x: Math.cos(a) * .0257, seg: 5 }); }
    k.plate([[-.008, .0205], [.0095, .0205], [.0075, .0255], [-.006, .0255]], .014, BLACK, { bevel: .001 }); knob(k, 'y', .0052, .0042, .0008, .025, 0); k.box(-.0065, .0085, -.007, .007, .007, BLACK, { x: .0245, bevel: .001 }); knob(k, 'x', .0052, .0042, .001, 0, .0298);
    k.box(-.008, .009, -.008, .008, .007, BLACK, { x: -.0245, bevel: .001 }); knob(k, 'x', .0078, .0066, .0005, 0, -.031);
    for (let i = 0; i < 7; i++) { const a = i * .5 + .1; k.pin(.0006, .0004, .0005 + Math.cos(a) * .0063, Math.sin(a) * .0063, SILVER, -.0346, 6); }
    k.plate([[-.0165, -.0205], [.0195, -.0205], [.0215, -.0285], [.024, -.035], [-.021, -.035], [-.0185, -.0285]], .0235, BLACK, { bevel: .0016, holes: [[[-.0065, -.0252], [.0095, -.0252], [.0115, -.0315], [-.0085, -.0315]]] });
    k.box(-.0225, .0255, -.0405, -.034, .0275, STEEL, { bevel: .001 }); for (const x of [-1, 1]) k.plate([[-.021, -.0355], [.024, -.0355], [.0225, -.043], [-.0195, -.043]], .003, BLACK, { x: x * .0146, bevel: .0008 }); for (const f of [-.011, .014]) { side(k, f, -.0385, .0164, .003); side(k, f, -.0385, -.0164, .003); }
  },
};
const panes = { holo: () => new THREE.ShapeGeometry(Kit.shape(hood(.0002))), dot: () => new THREE.CircleGeometry(.0214, 40) };
/** Coated glass: nearly invisible in the middle, colour gathering at the rim, one soft streak of reflected sky. */
function coating(kind) {
  const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), rim = kind === 'dot' ? ['214,92,60', '70,130,190'] : ['88,150,190', '150,96,170'];
  const r = g.createRadialGradient(n / 2, n / 2, n * .3, n / 2, n / 2, n * .56); r.addColorStop(0, `rgba(${rim[0]},0)`); r.addColorStop(.75, `rgba(${rim[0]},.12)`); r.addColorStop(1, `rgba(${rim[1]},.34)`); g.fillStyle = r; g.fillRect(0, 0, n, n);
  const l = g.createLinearGradient(0, 0, n * .7, n * .6); l.addColorStop(.06, 'rgba(235,246,255,0)'); l.addColorStop(.14, 'rgba(235,246,255,.13)'); l.addColorStop(.2, 'rgba(235,246,255,.05)'); l.addColorStop(.25, 'rgba(235,246,255,.09)'); l.addColorStop(.31, 'rgba(235,246,255,0)'); g.fillStyle = l; g.fillRect(0, 0, n, n);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide });
}
/** The glowing mark, drawn on the glass itself so it is always in the middle of it. */
const RINGS = {}; function ring(kind) {
  if (RINGS[kind]) return RINGS[kind]; const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.translate(128, 128); g.strokeStyle = g.fillStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 7; g.lineWidth = 6.5; const dot = q => { g.beginPath(); g.arc(0, 0, q, 0, 7); g.fill(); };
  if (kind === 'holo') { g.beginPath(); g.arc(0, 0, 88, 0, 7); g.stroke(); for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.beginPath(); g.moveTo(88, 0); g.lineTo(114, 0); g.stroke(); } dot(6.5); } else dot(26);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.anisotropy = 4; return RINGS[kind] = t;
}
function mark(kind) { const m = new THREE.Mesh(new THREE.PlaneGeometry(kind === 'holo' ? .036 : .0105, kind === 'holo' ? .036 : .0105), new THREE.MeshBasicMaterial({ map: ring(kind), transparent: true, opacity: 0, depthWrite: false, depthTest: false, toneMapped: false })); m.renderOrder = 5; return m; }
function glass(kind) { const g = panes[kind](), p = g.attributes.position, uv = g.attributes.uv; g.computeBoundingBox(); const { min, max } = g.boundingBox; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - min.x) / (max.x - min.x), (p.getY(i) - min.y) / (max.y - min.y)); return new THREE.Mesh(g, coating(kind)); }

const cache = new Map(), once = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
export function buildGun(id, iron, lite = false) {
  const d = G[id], c = once(id + (iron ? 'i' : '') + (lite ? 'l' : ''), () => { const k = new Kit(lite), sight = d.build(k, iron), m = d.mags && new Kit(lite); m && d.mags(m); return { mesh: k.mesh(lite), mags: m && m.mesh(lite), sight }; }), g = new THREE.Group();
  g.add(c.mesh.clone()); if (c.mags) { g.userData.mags = c.mags.clone(); g.userData.apart = d.apart; g.add(g.userData.mags); } Object.assign(g.userData, { sight: c.sight, muzzle: -d.muzzle, aimZ: d.aimZ, rail: d.rail, bore: id === 5 ? .032 : id === 6 ? .038 : .03 }); return g;
}
export function buildOptic(kind) {
  const c = once(kind, () => { const k = new Kit(); OPTICS[kind](k); return { mesh: k.mesh(), pane: glass(kind), mark: mark(kind) }; }), g = new THREE.Group();
  const m = c.mark.clone(); m.material = m.material.clone(); g.add(c.mesh.clone(), c.pane.clone(), m); g.userData.mark = m; return g;
}

/** The frag grenade, upright around the origin. pin: it still has its pin and ring. */
export function frag(lite = false, pin = true) {
  const c = once('frag' + lite + pin, () => {
    const k = new Kit(lite), prof = [[0, -.041], [.012, -.041], [.0225, -.036], [.0295, -.024], [.0325, -.006], [.0315, .01], [.0265, .023], [.0165, .031], [.0135, .034], [0, .034]].map(p => new THREE.Vector2(...p)), n = lite ? 12 : 28;
    k.add(new THREE.LatheGeometry(prof, n), OLIVE); for (const y of [-.022, -.004, .012]) k.add(new THREE.TorusGeometry(y === -.004 ? .0318 : .0296, .0014, 6, n).rotateX(Math.PI / 2).translate(0, y, 0), BLACK);
    k.add(new THREE.CylinderGeometry(.0245, .0275, .005, n).translate(0, .0235, 0), BRASS); k.add(new THREE.CylinderGeometry(.0115, .0125, .02, lite ? 8 : 16).translate(0, .044, 0), STEEL);
    k.plate([[-.012, .052], [-.012, .057], [.016, .057], [.036, .034], [.039, -.012], [.036, -.012], [.032, .032], [.013, .052]], .011, SILVER, { bevel: .0008 }); // the lever, down the front
    if (pin) { k.add(new THREE.TorusGeometry(.0115, .0014, 6, 18).rotateY(Math.PI / 2).translate(-.0165, .036, .004), SILVER); k.pin(.0016, .034, 0, .047, SILVER); }
    return k.mesh(lite);
  }), g = new THREE.Group(); g.add(c.clone()); return g;
}
