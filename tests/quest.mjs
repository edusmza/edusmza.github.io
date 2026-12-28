// La app instalada: se abre desde el ícono, sin PC, con un Quest 2 emulado, y también sin internet.
import { chromium } from 'playwright-core'; import assert from 'node:assert/strict'; import { readFileSync, mkdirSync, existsSync } from 'node:fs'; import { createServer } from 'node:http'; import { extname } from 'node:path';
const OUT = process.env.OUT || 'tests/salida'; mkdirSync(OUT, { recursive: true });
const T = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const srv = createServer((q, r) => { let f = '.' + new URL(q.url, 'http://x').pathname; if (f === './otra-app/') { r.setHeader('content-type', 'text/html'); return r.end('<title>Otra app</title>'); } if (f.endsWith('/')) f += 'index.html'; if (!existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', T[extname(f)] || 'text/plain'); r.end(readFileSync(f)); }).listen(0); await new Promise((k) => srv.once('listening', k));
const U = `http://localhost:${srv.address().port}/`;
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const cx = await b.newContext({ viewport: { width: 1280, height: 800 } }), p = await cx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await p.addInitScript(readFileSync('node_modules/iwer/build/iwer.min.js', 'utf8') + ';window.__dev=new IWER.XRDevice(IWER.metaQuest2);__dev.installRuntime({forceInstall:true});__dev.position.set(0,1.25,0);');
const abrir = async () => { await p.goto(U + '?app=1'); await p.waitForFunction(() => window.__campo?.xr.inVR && __campo.app.panel, null, { timeout: 30000 }); };
/** Aprieta un botón del cartel apuntando de verdad con el control emulado. */
const tocar = async (id) => { await p.evaluate(async (id) => {
  const { app, xr } = __campo, bt = app.panel.buttons.find((x) => String(x.id) === String(id)); if (!bt) throw new Error('no está el botón ' + id + ': ' + app.panel.buttons.map((x) => x.id));
  const o = xr.headPos.clone(); o.y -= 0.25; const v = xr.stage.localToWorld(bt.mesh.position.clone()), c = __dev.controllers.right; c.position.set(o.x, o.y, o.z);
  const d = v.sub(o).normalize(), q = xr.headQuat.clone().setFromUnitVectors(o.clone().set(0, 0, -1), d); c.quaternion.set(q.x, q.y, q.z, q.w);
  const esp = (n) => new Promise((k) => { const f = () => (n-- && xr.sess ? setTimeout(f, 30) : k()); f(); }); await esp(4); c.updateButtonValue('trigger', 1); await esp(4); c.updateButtonValue('trigger', 0); await esp(4);
}, id); await p.waitForTimeout(80); };
const titulo = (t) => (process.env.VER && console.log('espera', t), 1) && p.waitForFunction((t) => __campo.app.panel?.titulo?.includes(t), t, { timeout: 8000 });
const foto = (n) => (process.env.VER && console.log('foto', n), 1) && p.waitForTimeout(250).then(() => p.screenshot({ path: `${OUT}/${n}.png` }));

await abrir(); await titulo('Antes de empezar (1'); await foto('q1-condicion');
await tocar('no'); await titulo('Todavía no'); await tocar('v'); for (let i = 0; i < 5; i++) { await titulo(`(${i + 1} de`); await tocar('si'); } await titulo('De qué lado'); await tocar(-1); await titulo('Hola'); await foto('q2-menu');
const s = await p.evaluate(() => ({ fov: __campo.xr.renderer.xr.getFoveation(), hz: __campo.xr.sess.frameRate, nit: __campo.xr.quality, lado: __campo.store.data.perfil.lado, quest: __campo.xr.enQuest })); console.log(s); assert.deepEqual(s, { fov: 0, hz: 90, nit: 1.2, lado: -1, quest: true });
await tocar('resultados'); await titulo('Resultados'); await tocar('volver'); await tocar('ajustes'); await titulo('Ajustes'); await tocar('minutos'); await tocar('medidor'); assert.deepEqual(await p.evaluate(() => [__campo.store.data.ajustes.minutos, __campo.store.data.ajustes.medidor]), [20, true]); await foto('q3-ajustes'); await tocar('volver');
await tocar('ejercicios'); await titulo('Ejercicios'); await foto('q4-ejercicios'); await tocar('gondola'); await titulo('La góndola'); await tocar('ok'); await p.waitForFunction(() => __campo.app.task, null, { timeout: 15000 }); await p.waitForTimeout(2500); await foto('q5-gondola-medidor');
assert.equal(await p.evaluate(() => __campo.app.ses.visor), 'Quest 2'); assert.ok(await p.evaluate(() => __campo.xr.rend.total > 0 && !!__campo.app.medM));
// Pausa con el botón B y fin
await p.evaluate(() => { __campo.app.pause(); }); assert.ok(await p.evaluate(() => __campo.app.paused)); await p.evaluate(() => __campo.app.end()); await titulo('Hola');
// Una medición guardada se ve en Resultados; las de Air Link no se mezclan
await p.evaluate(() => { const d = __campo.store.data, M = (v, f, x) => ({ id: 'm' + f, fecha: `2026-12-${f}T10:00:00Z`, modo: 'vr', visor: v, items: [{ tipo: 'medicion', id: 'rapida', lado: -1, hora: `2026-12-${f}T10:00:00Z`, res: { modo: 'rapida', vistoAfectado: x, vistoSano: 100, limite: 9, confiable: true, puntos: [-39, -27, -15, -9, -3, 3, 9, 15, 27].flatMap((az) => [12, 4, -4, -12].map((el) => ({ az, el, th: az > -12 ? 4 : -1 }))) } }] }); d.sesiones = [M('PC con lentes', 10, 77), M('Quest 2', 20, 40)]; __campo.store.save(); });
assert.deepEqual(await p.evaluate(() => __campo.dash.campos().map((x) => x.vistoAfectado)), [40]); await tocar('resultados'); await titulo('40 de cada 100'); await foto('q6-resultados'); await tocar('volver');
// Pérdida de cuadros: baja la nitidez para la próxima, una sola vez
assert.equal(await p.evaluate(() => { const A = __campo.app; A.ses = { items: [{ perdidos: 8 }] }; A.cuidarFluidez(); A.cuidarFluidez(); return __campo.store.data.ajustes.calidadQuest; }), 1.1);
await tocar('salir'); await p.waitForFunction(() => !__campo.xr.inVR); await p.waitForSelector('text=Entrar en VR'); await p.waitForSelector('text=Vio 40 de cada 100'); await foto('q7-panel');
// Otra app en el mismo sitio (/otra-app/) se abre normalmente, aunque Campo VR ya esté guardada
await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(800); { const q = await cx.newPage(); await q.goto(U + 'otra-app/'); assert.equal(await q.title(), 'Otra app'); await q.close(); }
// Sin internet: el servidor se apaga y la app abre igual, con sus datos
await p.waitForFunction(() => navigator.serviceWorker.controller || navigator.serviceWorker.ready.then(() => true)); await p.waitForTimeout(800); srv.closeAllConnections(); await new Promise((k) => srv.close(k)); await cx.setOffline(true);
await abrir(); await titulo('Hola'); assert.equal(await p.evaluate(() => __campo.store.data.sesiones.length), 2); console.log('abre sin internet');
console.log('errores:', errs); assert.equal(errs.length, 0); await b.close(); console.log('QUEST OK'); process.exit(0);
