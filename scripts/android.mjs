// Genera la carpeta android/ con la herramienta de Meta. Solo hace falta si cambian app.config.json o el ícono.
// Uso: npm i --no-save @meta-quest/bubblewrap-core@1.24.1 && npm run build && node scripts/android.mjs
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, rmSync, chmodSync, mkdirSync } from 'node:fs';
const { TwaManifest, TwaGenerator, ConsoleLog } = createRequire(process.env.BW || import.meta.url)('@meta-quest/bubblewrap-core');
const cfg = JSON.parse(readFileSync('app.config.json', 'utf8'));
const srv = createServer((q, r) => { r.setHeader('content-type', 'image/png'); r.end(readFileSync('icons/icono-512.png')); }).listen(0, '127.0.0.1'); await new Promise((k) => srv.once('listening', k));
const icono = `http://127.0.0.1:${srv.address().port}/icono.png`;
const m = new TwaManifest({
  packageId: cfg.paquete, host: cfg.host, name: cfg.nombre, launcherName: cfg.nombre, startUrl: '/?app=1', display: 'standalone', orientation: 'landscape',
  themeColor: '#12303b', themeColorDark: '#12303b', navigationColor: '#12303b', navigationColorDark: '#12303b', navigationDividerColor: '#12303b', navigationDividerColorDark: '#12303b', backgroundColor: '#12303b',
  iconUrl: icono, maskableIconUrl: icono, enableNotifications: false, shortcuts: [], splashScreenFadeOutDuration: 300, signingKey: { path: './campo.keystore', alias: 'campovr' },
  appVersionCode: 1, appVersion: '1.0.0', generatorApp: 'bubblewrap-cli', webManifestUrl: `https://${cfg.host}/manifest.webmanifest`, fullScopeUrl: `https://${cfg.host}/`, fallbackType: 'customtabs', features: {}, alphaDependencies: { enabled: false }, enableSiteSettingsShortcut: false, isChromeOSOnly: false, isMetaQuest: true, horizonOSAppMode: 'immersive', fingerprints: [{ name: 'principal', value: cfg.huella }], additionalTrustedOrigins: [], retainedBundles: [], minSdkVersion: 29,
});
const err = m.validate(); if (err) throw new Error(err);
rmSync('android', { recursive: true, force: true });
const gen = new TwaGenerator();
// La herramienta baja el manifiesto de internet; se usa el recién compilado, así no hace falta haber publicado antes
gen.writeWebManifest = async (_, dir) => { mkdirSync(`${dir}/app/src/main/res/raw`, { recursive: true }); writeFileSync(`${dir}/app/src/main/res/raw/web_app_manifest.json`, JSON.stringify({ ...JSON.parse(readFileSync('manifest.webmanifest', 'utf8')), start_url: '/?app=1' })); };
await gen.createTwaProject('android', m, new ConsoleLog('android'), () => {}); srv.close();
// Correcciones que pide la guía de Meta
for (const f of ['android/build.gradle']) writeFileSync(f, readFileSync(f, 'utf8').replaceAll('jcenter()', 'mavenCentral()'));
chmodSync('android/gradlew', 0o755); console.log('android/ generado para', cfg.host); process.exit(0); // el servidor local deja conexiones abiertas
