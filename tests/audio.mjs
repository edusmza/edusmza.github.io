// Prueba del sonido: que pase a los lentes, que la voz salga por el mismo camino y que los errores se expliquen.
import { chromium } from 'playwright-core'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
const go = async (args, init) => { const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', ...args] }); const p = await (await b.newContext()).newPage(); if (init) await p.addInitScript(init); await p.goto('file://' + process.cwd() + '/dist/campo-vr.html'); await p.waitForFunction(() => window.__campo?.dash); await p.evaluate(() => { __campo.store.data.perfil.lista = 'x'; __campo.dash.view = 'hoy'; __campo.dash.render(); }); return [b, p]; };
const FAKE = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'];
// Chrome con parlantes simulados: uno se presenta con el nombre que usa Windows para los lentes
const NOMBRE = `window.__sin=false; const o=navigator.mediaDevices.enumerateDevices.bind(navigator.mediaDevices); navigator.mediaDevices.enumerateDevices=async()=>{const L=(await o()).map(d=>({kind:d.kind,deviceId:d.deviceId,label:d.label})); const a=L.filter(d=>d.kind==='audiooutput'&&d.label&&d.deviceId!=='default'); if(a.length) a.at(-1).label='Auriculares (Oculus Virtual Audio Device)'; return window.__sin?L.filter(d=>!/Oculus/.test(d.label)):L;};`;
{
  const [b, p] = await go(FAKE, NOMBRE); await p.click('text=Pasar el sonido a los lentes'); await p.waitForSelector('text=Sonido en los lentes.');
  const r = await p.evaluate(async () => { const s = __campo.snd; await new Promise((k) => setTimeout(k, 300)); return { sink: s.ctx.sinkId, id: s.salida.id, voz: s.hablando.length, nav: speechSynthesis.speaking || speechSynthesis.pending, guardado: __campo.store.data.ajustes.salida }; });
  console.log(r); assert.ok(r.sink && r.sink === r.id); assert.equal(r.voz, 1); assert.equal(r.nav, false); assert.equal(r.guardado, 'lentes');
  // La voz tiene señal real en la salida común
  const nivel = await p.evaluate(async () => { const s = __campo.snd, a = s.ctx.createAnalyser(); a.fftSize = 2048; s.out.connect(a); s.say(...['Descanso. Cerrá los ojos unos segundos.']); let m = 0; const d = new Float32Array(2048); for (let i = 0; i < 20; i++) { await new Promise((k) => setTimeout(k, 60)); a.getFloatTimeDomainData(d); m = Math.max(m, ...d.map(Math.abs)); } return m; }); console.log('nivel de la voz', nivel); assert.ok(nivel > 0.1);
  // Se corta Air Link: vuelve a Windows
  await p.evaluate(() => { window.__sin = true; navigator.mediaDevices.dispatchEvent(new Event('devicechange')); }); await p.waitForSelector('text=Pasar el sonido a los lentes'); assert.equal(await p.evaluate(() => __campo.snd.ctx.sinkId), '');
  // Y si vuelve, se reconecta solo
  await p.evaluate(() => { window.__sin = false; navigator.mediaDevices.dispatchEvent(new Event('devicechange')); }); await p.waitForSelector('text=Sonido en los lentes.');
  await p.click('text=Volver a la salida de Windows'); await p.waitForSelector('text=Pasar el sonido a los lentes'); await b.close();
}
{ const [b, p] = await go(FAKE); await p.click('text=Pasar el sonido a los lentes'); await p.waitForSelector('text=No aparece el audio de los lentes'); await p.click('[data-go=ajustes]'); const n = await p.locator('#salida option').count(); assert.ok(n >= 2); await p.selectOption('#salida', { index: 1 }); await p.waitForSelector('text=Sonido en los lentes.'); await b.close(); }
{ const [b, p] = await go([]); await p.click('text=Pasar el sonido a los lentes'); await p.waitForSelector('[role=alert]'); console.log(await p.textContent('.son [role=alert]')); await b.close(); }
console.log('AUDIO OK');
