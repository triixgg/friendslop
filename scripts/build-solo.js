// Builds dist/: a static, bots-only version that needs no server. Used for quick play-testing.
import { build } from 'esbuild';
import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url).pathname, out = root + 'dist/';
await rm(out, { recursive: true, force: true }); await mkdir(out);
await build({
  entryPoints: [root + 'client/main.js'], outfile: out + 'game.js', bundle: true, format: 'esm', target: 'es2022', legalComments: 'inline',
  loader: { '.glb': 'binary', '.wav': 'binary', '.webp': 'dataurl' },
  plugins: [{ name: 'solo', setup(b) {
    b.onResolve({ filter: /^\.\/net\.js$/ }, a => a.importer.endsWith('main.js') ? { path: root + 'client/net-local.js' } : null);
    // Licensed files are not in the repository; build without them if they are missing.
    b.onResolve({ filter: /^\.\/assets\/licensed\// }, a => { const path = root + 'client/' + a.path.slice(2); return existsSync(path) ? { path } : { path, namespace: 'missing' }; });
    b.onLoad({ filter: /./, namespace: 'missing' }, () => ({ contents: 'export default null;' }));
    b.onResolve({ filter: /^\.\/modelfiles\.js$/ }, () => ({ path: root + 'client/modelfiles-inline.js' }));
  } }],
});
let html = await readFile(root + 'client/index.html', 'utf8');
const picture = async f => `data:image/webp;base64,${(await readFile(root + 'client/' + f)).toString('base64')}`;
html = html.replace('src="assets/brand/logo.webp"', `src="${await picture('assets/brand/logo.webp')}"`);
html = html.replace(/<script type="importmap">.*\n/, '').replace(/<link rel="modulepreload".*\n/, '')
  .replace('<title>friendslop</title>', '<title>friendslop</title>\n<meta name="claude:search" content="A playable first-person arena shooter called friendslop, in a solo version against bots. Pick a map, team size, weapons and match rules, then run, slide, mantle and shoot. Black, purple and white look with a brush crown logo. Has full sensitivity, crosshair and keybind settings.">')
  .replace('src="main.js"', 'src="game.js"').replace('<body>', '<body class="solo">');
await writeFile(out + 'index.html', html);
// Fonts and pictures go inside the stylesheet, so there are no more files to serve
let css = await readFile(root + 'client/style.css', 'utf8');
for (const [, f] of [...css.matchAll(/url\((assets\/fonts\/[^)]+)\)/g)]) css = css.replace(f, 'data:font/woff2;base64,' + (await readFile(root + 'client/' + f)).toString('base64'));
for (const f of new Set([...css.matchAll(/url\((assets\/brand\/[^)]+)\)/g)].map(m => m[1]))) css = css.replaceAll(f, await picture(f));
await writeFile(out + 'style.css', css); await cp(root + 'client/icon.svg', out + 'icon.svg');
