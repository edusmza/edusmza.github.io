// Prueba de punta a punta: Chrome real, Quest 2 emulado (IWER) y un paciente simulado con hemianopsia izquierda.
import { chromium } from 'playwright-core';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const OUT = process.env.OUT || 'tests/salida'; mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const errs = [];
async function open(vr, size = { width: 1360, height: 860 }) {
  const cx = await b.newContext({ viewport: size, acceptDownloads: true }), pg = await cx.newPage();
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  if (vr) await pg.addInitScript(readFileSync('node_modules/iwer/build/iwer.min.js', 'utf8') + ';window.__dev=new IWER.XRDevice(IWER.metaQuest2);__dev.installRuntime({forceInstall:true});__dev.position.set(0,1.25,0);__dev.stereoEnabled=true;');
  await pg.goto('file://' + process.cwd() + '/dist/campo-vr.html'); await pg.waitForFunction(() => window.__campo?.xr); return pg;
}
const shot = (pg, n) => pg.screenshot({ path: `${OUT}/${n}.png` });
/** Paciente simulado: mira la escena real (qué está visible y dónde) y responde como alguien que no ve más allá de `limit` grados a la izquierda. */
const PAT = (limit) => {
  const R = Math.PI / 180, C = window.__campo, az = (p) => Math.atan2(p.x, -p.z) / R;
  const rayTo = (a, e) => { const { xr } = C, r = xr.pointer(); r.origin.copy(xr.stage.position); r.direction.set(Math.sin(a * R) * Math.cos(e * R), Math.sin(e * R), -Math.cos(a * R) * Math.cos(e * R)).applyQuaternion(xr.stage.quaternion); return r; };
  let since = 0, was = null, wait = 0;
  window.__step = (secs) => {
    const n = Math.round(secs * 72); for (let i = 0; i < n; i++) {
      C.app.update(1 / 72); const { app } = C, t = app.task;
      if (!t) { if (app.panel && app.phase !== 'cuenta' && ++wait > 30) { wait = 0; if (window.__stopAt === app.cur?.id) return 'alto'; const btn = app.panel.buttons.find((x) => x.primary) || app.panel.buttons[0]; if (btn) app.onBtn(btn); } if (!app.running || app.phase === 'fin') return 'fin'; continue; }
      const id = app.cur.id; let see = null; // identificador de lo que está viendo
      if (t.stim) {
        if (t.state === 'pausa') { t.press(); continue; }
        const s = t.stim, a = az(s.position), e = Math.asin(s.position.y / s.position.length()) / R;
        const ciego = s.layers.mask === 4 && Math.hypot((a - 15.5) / 2.7, (e + 1.5) / 3.6) < 1; // mancha ciega del ojo derecho
        if (s.visible && a > -limit && !ciego) see = 'luz'; if (t.fix.material.color.b > 0.5) see = 'cen';
      } else if (id === 'exploracion' || id === 'luces') { if (t.lamp.visible) see = 'l'; else if (t.state !== 'win') see = null; else see = was; }
      else if (id === 'saltos') { if (t.star.visible) see = 's'; }
      else if (id === 'esquina') { const c = t.cars.find((x) => !x.seen); if (c && Math.abs(c.g.position.x) < 12) see = 'c'; }
      else if (id === 'lectura') { if (t.state === 'leer' && t.st > 15) t.press(); else if (t.state === 'preg' && t.r === undefined && t.st > 1) { const x = t.p.buttons.find((q) => q.id === 0); app.press(C.xr.pointer().set(C.xr.stage.position.clone(), C.xr.stage.localToWorld(x.mesh.position.clone()).sub(C.xr.stage.position).normalize())); } continue; }
      else if (id === 'esferas') { if (t.state === 'elegir' && t.st > 1) { const x = t.s.find((q) => q.t && !q.sel); if (x) app.press(rayTo(x.az, x.el)); } continue; }
      else { if (++wait > 90 && t.state === 'buscar') { wait = 0; const x = t.items.find((q) => !q.found && (id === 'orden' ? q.v === t.nx : q.t)); if (x) app.press(rayTo(x.az, x.el)); } continue; }
      if (see && see !== was) since = 0; if (see) { since += 1 / 72; if (since > 0.45 && since < 0.465) t.press(); } else if (was && since < 0.45 && t.state === 'win') { since += 1 / 72; if (since < 0.45) see = was; else t.press(); }
      was = see;
    } return C.app.phase;
  };
};
const run = async (pg, max = 4000) => { for (let i = 0; i < max / 20; i++) if (await pg.evaluate(() => window.__step(20)) === 'fin') return; throw new Error('la sesión no termina'); };

// ---------- 1. alta y sesión en VR ----------
const pg = await open(true); await pg.waitForTimeout(500); await shot(pg, '01-inicio');
await pg.click('text=Guardar y continuar'); assert.match(await pg.textContent('#falta'), /todas las condiciones/);
await pg.fill('[name=nombre]', 'Prueba <b>'); for (const c of await pg.$$('#alta input[type=checkbox]')) await c.check();
await pg.click('text=Guardar y continuar'); await pg.waitForSelector('text=Empezar la evaluación en VR'); await shot(pg, '02-hoy-vacio');
await pg.click('text=Empezar la evaluación en VR'); await pg.waitForFunction(() => __campo.app.phase === 'preguntas'); await pg.waitForTimeout(1200);
assert.equal(await pg.evaluate(() => __campo.app.ses.modo), 'vr'); await shot(pg, '03-vr-pregunta');
await pg.evaluate(PAT, 12);
const vis = await pg.evaluate(() => ({ f: __campo.xr.frusta().map((x) => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, Math.round(Math.atan(v) * 57.3)]))), n: [[-39, 4], [39, 4], [3, 20], [-33, -20]].map(([a, e]) => __campo.xr.inView(a, e)) })); console.log('visor emulado', JSON.stringify(vis));
await pg.evaluate(() => { window.__stopAt = 'completa'; }); await pg.evaluate(() => { for (let i = 0; i < 40; i++) if (window.__step(5) === 'alto') break; }); await pg.waitForTimeout(400); await shot(pg, '04-vr-consigna'); await pg.evaluate(() => { window.__stopAt = null; });
await pg.evaluate(() => { for (let i = 0; i < 4000 && !(__campo.app.task?.test && __campo.app.task.stim.visible); i++) window.__step(1 / 72); }); await shot(pg, '05-vr-campimetria');
await run(pg);
const R1 = await pg.evaluate(() => __campo.store.data.sesiones[0].items.map((i) => ({ id: i.id, seg: i.segundos, ...i.res, puntos: i.res.puntos?.length, meridianos: undefined, porAngulo: undefined, limitePorFila: undefined, controles: JSON.stringify(i.res.controles) }))); console.log(R1);
const comp = R1.find((x) => x.id === 'completa'); assert.ok(comp.confiable); assert.ok(comp.manchaCiega, 'encuentra la mancha ciega'); assert.ok(Math.abs(comp.limite - 12) < 3.5); assert.equal(comp.vistoSano, 100); assert.ok(comp.fueraDelVisor <= 4, 'la grilla entra en el visor');
assert.ok(Math.abs(R1.find((x) => x.id === 'cinetica').bordeHorizontal - 12) < 4);
await pg.evaluate(() => __campo.app.end()); await pg.waitForTimeout(300);

// ---------- 2. cada ejercicio, en VR, en niveles 1, 5 y 10 ----------
for (const id of ['luces', 'numeros', 'orden', 'gondola', 'esferas', 'saltos', 'esquina', 'lectura']) for (const lv of [1, 5, 10]) {
  await pg.evaluate(([id, lv]) => { __campo.store.data.niveles[id] = lv; __campo.app.start([{ id, minutos: 2 }]); for (let i = 0; i < 4000 && !(__campo.app.task && __campo.app.task.t > 4.3); i++) window.__step(1 / 72); }, [id, lv]);
  if (lv === 5) { await pg.waitForTimeout(250); await shot(pg, `ej-${id}`); }
  await run(pg); const r = await pg.evaluate(() => { const i = __campo.store.data.sesiones.at(-1).items[0]; __campo.app.end(); return i; });
  console.log(id, lv, JSON.stringify(r.res)); assert.ok(r.res.aciertos > (lv === 10 ? 40 : 80), `${id} nivel ${lv}`);
}
// ---------- 3. pausa, corte y datos en curso ----------
const P = await pg.evaluate(() => {
  const A = __campo.app; A.start([{ id: 'rapida' }]); for (let i = 0; i < 9000 && !(A.task?.test?.nStim > 10 && A.task.state === 'win'); i++) window.__step(1 / 72);
  const n = A.task.test.nStim, q = A.task.test.queue.length, tr = A.task.trial.type; A.pause(); for (let i = 0; i < 500; i++) A.update(1 / 72); const quieto = A.task.test.nStim === n, vuelve = A.task.test.queue.length - q; A.resume(); A.end();
  return { quieto, vuelve, tr, inc: __campo.store.data.sesiones.at(-1).items.at(-1)?.incompleta };
}); console.log(P); assert.ok(P.quieto && P.inc); assert.equal(P.vuelve, P.tr === 'stim' ? 1 : 0);
// Se sacan los lentes en medio de una prueba: queda guardado y vuelve a la PC
await pg.evaluate(() => { __campo.app.start([{ id: 'luces', minutos: 3 }]); for (let i = 0; i < 40 && !(__campo.app.task?.t > 30); i++) window.__step(1); __campo.xr.exit(); }); await pg.waitForFunction(() => !__campo.xr.inVR && !__campo.app.running);
assert.ok(await pg.evaluate(() => __campo.store.data.sesiones.at(-1).items[0].incompleta)); await pg.waitForTimeout(400);

// ---------- 4. panel con seis semanas de datos simulados ----------
await pg.evaluate(() => {
  const d = __campo.store.data, base = d.sesiones[0], ex = d.sesiones.slice(1, 25).map((s) => s.items[0]), E = (id) => structuredClone(ex.find((x) => x.id === id)); d.sesiones = [];
  for (let i = 0; i < 24; i++) { const f = new Date(Date.now() - (24 - i) * 1.4 * 864e5).toISOString(), lim = 9 + i * 0.35, s = { id: 'sim' + i, fecha: f, modo: 'vr', visor: 'Quest 2', items: i ? ['luces', 'numeros'].map((k) => ({ ...E(k), hora: f, nivel: Math.min(8, 1 + (i >> 2)) })) : [] };
    if (!i) s.items.push(...base.items.filter((x) => ['cinetica', 'cancelacion'].includes(x.id)));
    const m = structuredClone(base.items.find((x) => x.id === 'completa')); m.id = 'rapida'; m.hora = f; m.res.modo = 'rapida'; m.res.puntos.forEach((p) => { p.th = p.az < -(lim + 3 * Math.sin(i * 7 + p.el)) ? -1 : 4; }); const A = m.res.puntos.filter((p) => p.az < 0); m.res.vistoAfectado = (100 * A.filter((p) => p.th > 0).length) / A.length; m.res.limite = lim; s.items.push(m);
    const x = structuredClone(base.items.find((q) => q.id === 'exploracion')); x.hora = f; x.res.demoraAfectado = 2400 - i * 45 + 150 * Math.sin(i * 3); x.res.demoraSano = 620 + 40 * Math.cos(i * 5); s.items.push(x); d.sesiones.push(s); }
  __campo.store.save(); __campo.dash.view = 'hoy'; __campo.dash.render();
});
await pg.waitForTimeout(200); await shot(pg, '10-hoy'); assert.equal(await pg.locator('#panel b', { hasText: 'Prueba' }).count(), 0);
for (const v of ['mediciones', 'ejercicios', 'historial', 'informe', 'ajustes', 'ayuda']) { await pg.click(`[data-go=${v}]`); await pg.waitForTimeout(80); await shot(pg, '11-' + v); if (v === 'mediciones') { await pg.evaluate(() => { document.querySelector('#panel').scrollTop = 620; }); await shot(pg, '11-mediciones-b'); } }
await pg.click('[data-go=informe]'); await pg.pdf({ path: `${OUT}/informe.pdf`, format: 'A4', printBackground: true });
await pg.click('[data-go=historial]'); const [dl] = await Promise.all([pg.waitForEvent('download'), pg.click('text=Descargar respaldo')]); const file = await dl.path();
await pg.reload(); await pg.waitForFunction(() => window.__campo?.store); assert.equal(await pg.evaluate(() => __campo.store.data.sesiones.length), 24, 'persiste al recargar');
// ---------- 5. otra PC sin lentes: importar y probar en pantalla con el mouse; lado derecho ----------
const p2 = await open(false); assert.equal(await p2.evaluate(() => __campo.store.data.sesiones.length), 0);
await p2.click('[data-go=ajustes]'); await p2.setInputFiles('#importar', { name: 'r.json', mimeType: 'application/json', buffer: readFileSync(file) }); await p2.waitForSelector('text=Se sumaron 24 sesiones');
await p2.setInputFiles('#importar', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('hola') }); await p2.waitForSelector('text=No se pudo leer');
await p2.selectOption('[data-aj="p.lado"]', '1'); await p2.click('[data-go=ejercicios]'); await p2.waitForTimeout(100); await shot(p2, '20-lado-derecho');
await p2.click('[data-do=demo][data-id=numeros]'); await p2.waitForTimeout(800); await shot(p2, '21-pantalla-consigna');
// Clic real sobre el botón «Empezar» dibujado en 3D
const xy = await p2.evaluate(() => { const { app, xr } = __campo, v = app.panel.buttons[0].mesh.position.clone(); xr.stage.localToWorld(v).project(xr.camera); const r = xr.canvas.getBoundingClientRect(); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; });
await p2.mouse.move(...xy); await p2.mouse.click(...xy); await p2.waitForFunction(() => __campo.app.phase === 'tarea', null, { timeout: 15000 }); await p2.waitForTimeout(700); await shot(p2, '22-pantalla-numeros');
assert.equal(await p2.evaluate(() => __campo.app.ses.modo), 'pantalla'); await p2.click('text=Terminar sesión');
const m = await open(false, { width: 390, height: 844 }); await shot(m, '30-celular'); assert.ok(await m.evaluate(() => document.documentElement.scrollWidth <= 390));
console.log('errores de consola:', errs); assert.equal(errs.length, 0); await b.close(); console.log('E2E OK');
