// Compila todo: dist/campo-vr.html (un archivo, para la PC) y, en la raíz, la versión web instalable en los lentes.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const cfg = JSON.parse(readFileSync('app.config.json', 'utf8'));
const res = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: 'es2021', legalComments: 'none', write: false });
const js = res.outputFiles[0].text.replaceAll('</script', '<\\/script');
const font = (w) => `@font-face{font-family:"Atkinson Hyperlegible";font-weight:${w};src:url(data:font/woff2;base64,${readFileSync(`node_modules/@fontsource/atkinson-hyperlegible/files/atkinson-hyperlegible-latin-${w}-normal.woff2`).toString('base64')}) format("woff2")}`;
let html = readFileSync('src/template.html', 'utf8');
for (const m of ['/*BUNDLE*/', '/*FONTS*/']) if (!html.includes(m)) throw new Error('Falta el marcador ' + m);
html = html.replace('/*FONTS*/', () => font(400) + font(700)).replace('/*BUNDLE*/', () => js);
mkdirSync('dist', { recursive: true }); writeFileSync('dist/campo-vr.html', html); writeFileSync('index.html', html);
writeFileSync('sw.js', readFileSync('src/sw.js', 'utf8').replace('/*VERSION*/', createHash('sha256').update(html).digest('hex').slice(0, 10)));
writeFileSync('manifest.webmanifest', JSON.stringify({ id: '/', name: cfg.nombre, short_name: cfg.nombre, description: 'Entrenamiento y medición del campo visual en realidad virtual', lang: 'es-AR', start_url: './?app=1', scope: './', display: 'standalone', orientation: 'landscape', background_color: '#12303b', theme_color: '#12303b', icons: [192, 512].flatMap((s) => ['any', 'maskable'].map((purpose) => ({ src: `icons/icono-${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose }))) }, null, 2));
mkdirSync('.well-known', { recursive: true });
writeFileSync('.well-known/assetlinks.json', JSON.stringify([{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: cfg.paquete, sha256_cert_fingerprints: [cfg.huella] } }], null, 2));
writeFileSync('.nojekyll', '');
console.log(`dist/campo-vr.html generado (${(html.length / 1024).toFixed(0)} KB)`);
