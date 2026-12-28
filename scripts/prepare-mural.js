// Paints client/assets/tex/mural.webp, the big wall poster, from the game's own character and rifle.
// Usage: start the server, then: node scripts/prepare-mural.js [http://localhost:3000]   (needs playwright with chromium)
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 1024, height: 1280 } });
await p.goto(process.argv[2] ?? 'http://localhost:3000');
const url = await p.evaluate(async () => {
  const T = await import('three'), { Character, loadRunner } = await import('/character.js'), { loadGunModels } = await import('/gunmodels.js'); await Promise.all([loadRunner(), loadGunModels()]);
  const r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(1024, 1280); r.toneMapping = T.ACESFilmicToneMapping; const s = new T.Scene(); s.add(new T.HemisphereLight(0xffffff, 0x9a8468, 2.2)); for (const [x, y, z, k] of [[-2, 3, -3, 3.4], [3, 2, 1, 1.6]]) { const l = new T.DirectionalLight(0xfff2e0, k); l.position.set(x, y, z); s.add(l); }
  const c = new Character('', 0, false); c.bubble.visible = false; s.add(c.root); for (let n = 0; n < 90; n++) c.update({ x: 0, y: 0, z: 0, yaw: 0, pitch: .04, h: 1.75, weapon: 0 }, 1 / 60, 0, { ground: true, ads: true });
  const cam = new T.PerspectiveCamera(24, .8, .1, 50), a = 143 * Math.PI / 180; cam.position.set(Math.sin(a) * 2.9, 1.28, Math.cos(a) * 2.9); cam.lookAt(-.1, 1.12, -.12); r.setClearColor(0, 0); r.render(s, cam);
  const k = document.createElement('canvas'); k.width = 1024; k.height = 1280; const g = k.getContext('2d'); g.fillStyle = '#f2bd1f'; g.fillRect(0, 0, 1024, 1280); g.fillStyle = '#17181b'; g.font = '900 218px "Arial Narrow", Arial, sans-serif'; g.save(); g.translate(48, 226); g.scale(.92, 1.12); g.fillText('FRIEND', 0, 0); g.fillText('SLOP', 0, 186); g.restore();
  g.beginPath(); g.moveTo(690, 1100); g.lineTo(830, 850); g.lineTo(890, 960); g.lineTo(810, 1100); g.moveTo(850, 1100); g.lineTo(925, 970); g.lineTo(1000, 1100); g.fill();
  g.drawImage(r.domElement, 0, 90); for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#17181b' : '#fbf3e0'; g.fillRect(968, 60 + i * 30, 16, 30); } g.fillStyle = '#17181b'; g.fillRect(0, 1216, 1024, 64); g.fillStyle = '#f2bd1f'; g.font = 'italic 800 34px Arial, sans-serif'; g.fillText('BRING FRIENDS.', 48, 1260);
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '40,30,10'},${Math.random() * .06})`; g.fillRect(Math.random() * 1024, Math.random() * 1280, Math.random() * 60, Math.random() * 5); } return k.toDataURL('image/webp', .86); });
writeFileSync(new URL('../client/assets/tex/mural.webp', import.meta.url), Buffer.from(url.split(',')[1], 'base64')); await b.close();
