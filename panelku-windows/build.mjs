// Menyusun folder app/ dari sumber web, menanam huruf, lalu membundel proses utama.
import { build } from 'esbuild';
import fs from 'node:fs';
const src = process.env.PANELKU_SRC || '../panelku';
fs.rmSync('app', { recursive: true, force: true }); fs.rmSync('dist', { recursive: true, force: true });
fs.cpSync(src, 'app', { recursive: true }); fs.mkdirSync('app/fonts');
const FACES = { 'comic-neue': [400, 700, '400i', '700i'], 'comic-relief': [400, 700], 'patrick-hand': [400], mali: [400, 700, '400i', '700i'], kalam: [400, 700], 'gochi-hand': [400], 'permanent-marker': [400], bangers: [400], 'luckiest-guy': [400], anton: [400], creepster: [400], inter: [400, 500, 600, 700] };
let css = '';
for (const [f, list] of Object.entries(FACES)) for (const w of list) {
  const it = String(w).endsWith('i'), n = parseInt(w), dir = `node_modules/@fontsource/${f}/`;
  // Setiap CSS memuat potongan unicode-range sendiri (latin, latin-ext, vietnamese, ...)
  css += fs.readFileSync(`${dir}${n}${it ? '-italic' : ''}.css`, 'utf8').replace(/,\s*url\([^)]*\.woff\)\s*format\(['"]woff['"]\)/g, '').replace(/url\(\.\/files\/([^)]+)\)/g, (_, x) => { fs.copyFileSync(`${dir}files/${x}`, `app/fonts/${x}`); return `url(fonts/${x})`; });
  fs.copyFileSync(`${dir}LICENSE`, `app/fonts/LICENSE-${f}.txt`);
}
fs.writeFileSync('app/fonts.css', css);
let html = fs.readFileSync('app/index.html', 'utf8');
html = html.replace(/<link rel="preconnect".*\n/, '').replace(/<link rel="stylesheet" href="https:\/\/fonts[^>]*>/, '<link rel="stylesheet" href="fonts.css">').replace('  <claude-share></claude-share>\n', '')
  .replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; font-src 'self' blob: data:; connect-src 'self' blob:; object-src 'none'; base-uri 'none'">`);
if (/https:\/\//.test(html)) throw new Error('index.html masih memuat sumber luar');
fs.writeFileSync('app/index.html', html);
await build({ entryPoints: ['main/main.js'], outfile: 'dist/main.mjs', bundle: true, platform: 'node', format: 'esm', target: 'node22', external: ['electron'], banner: { js: "import { createRequire as _cr } from 'node:module'; const require = _cr(import.meta.url);" } });
fs.copyFileSync('main/preload.cjs', 'dist/preload.cjs');
