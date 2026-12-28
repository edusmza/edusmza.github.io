import test from 'node:test';
import assert from 'node:assert/strict';
import { FieldTest, makeGrid, locateBlindSpot, fieldMetrics } from '../src/core/field.js';
import { assess, nextLevel } from '../src/core/stats.js';
import { Store, emptyData, toCsv, series, migrate } from '../src/core/store.js';
import { todaySession, needsInitial, fullCheckDue } from '../src/core/plan.js';
import { makeRng } from '../src/core/rng.js';
import { dir, toAzEl } from '../src/core/angles.js';

// Paciente simulado: ve con probabilidad según el umbral real del punto; fp = respuestas al azar; shift = desvío de la mirada
export function runField({ side = -1, mode = 'rapida', limit = 12, fp = 0.02, fn = 0.03, shift = 0, seed = 1 }) {
  const t = new FieldTest({ side, mode, blindSpot: [-side * 15.5, -1.5], seed }), r = makeRng(seed + 999);
  let n = 0;
  while (!t.done) {
    const tr = t.next(); if (++n > 600) throw new Error('no termina');
    let see = false;
    if (tr.type === 'stim') { const az = tr.pt.az - shift; const real = az * side > limit ? -99 : 10; see = real >= tr.db; }
    if (tr.type === 'cen') see = true;
    if (tr.type === 'fix') see = Math.abs(shift) > 3;
    if (see && r() < fn) see = false; if (!see && r() < fp) see = true;
    t.answer(tr, see, 450);
  }
  return t.result();
}
test('ángulos: ida y vuelta', () => { for (const p of [[0, 0], [-39, 4], [56, -12]]) { const q = toAzEl(dir(...p)); assert.ok(Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-6); } assert.ok(dir(-30, 0)[0] < 0, 'negativo es izquierda'); });
test('grilla: espejo entre lados y más densa del afectado', () => { const a = makeGrid(-1), b = makeGrid(1); assert.equal(a.length, b.length); assert.ok(a.filter((p) => p.az < 0).length > a.filter((p) => p.az > 0).length); assert.deepEqual(new Set(a.map((p) => [-p.az, p.el].join())), new Set(b.map((p) => [p.az, p.el].join()))); });
for (const mode of ['rapida', 'completa']) for (const side of [-1, 1]) test(`recupera el borde real: ${mode}, lado ${side}`, () => {
  for (const limit of [6, 12, 24]) { const r = [1, 2, 3, 4, 5].map((seed) => runField({ side, mode, limit, seed, fp: 0, fn: 0 })); for (const x of r) { assert.ok(Math.abs(x.limite - limit) <= 3.01, `${x.limite} vs ${limit}`); assert.equal(x.vistoSano, 100); assert.ok(x.confiable); } }
});
test('avisa si aprieta siempre, si se corre la mirada o si no atiende', () => {
  assert.equal(runField({ fp: 0.7 }).confiable, false); assert.equal(runField({ shift: -8 }).confiable, false);
  const t = new FieldTest({ side: -1, seed: 3 }); while (!t.done) t.answer(t.next(), false); assert.equal(t.result().confiable, false);
});
test('persona atenta: casi nunca se marca como poco confiable', () => { const k = Array.from({ length: 200 }, (_, i) => runField({ seed: i, mode: i % 2 ? 'rapida' : 'completa' })).filter((r) => r.confiable).length; assert.ok(k > 180, `${k}/200`); });
test('mancha ciega', () => { const c = [[13, 0, 2], [15.5, 0, 0], [15.5, -3, 0], [18, 0, 1]].map(([az, el, seen]) => ({ az, el, seen, n: 2 })); assert.equal(locateBlindSpot(c).az, 15.5); assert.equal(locateBlindSpot(c.map((x) => ({ ...x, seen: 0 }))), null); });
test('una isla de visión no agranda el límite', () => { const p = [3, 9, 15, 21].map((x, i) => ({ az: -x, el: 4, th: [4, -1, -1, 4][i] })); assert.equal(fieldMetrics(p, -1).limite, 6); });
test('cambios: ruido no es mejora, una suba sostenida sí', () => {
  assert.equal(assess([40, 41], { minChange: 10 }).estado, 'pocas');
  let falsas = 0; for (let s = 0; s < 300; s++) { const r = makeRng(s), v = Array.from({ length: 20 }, () => 40 + 8 * (r() + r() + r() - 1.5)); if (assess(v, { minChange: 5 }).estado !== 'estable') falsas++; } assert.ok(falsas < 30, `falsas alarmas ${falsas}/300`);
  assert.equal(assess([40, 42, 41, 45, 50, 55, 58, 60, 61], { minChange: 10 }).estado, 'mejora');
  assert.equal(assess([3, 2.9, 3, 2.4, 2, 1.8, 1.7, 1.7], { minChange: 0.25, better: -1 }).estado, 'mejora');
});
test('niveles', () => { assert.equal(nextLevel(3, 0.9, 10), 4); assert.equal(nextLevel(3, 0.7, 10), 3); assert.equal(nextLevel(1, 0.1, 10), 1); assert.equal(nextLevel(10, 1, 10), 10); assert.equal(nextLevel(3, 1, 2), 3); });
const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
test('guardado, respaldo e importación sin duplicar', () => {
  const ls = mem(), a = new Store(ls), ses = { id: 'x', fecha: '2026-01-01T10:00:00Z', modo: 'vr', items: [] }; a.addItem(ses, { tipo: 'medicion', id: 'rapida', lado: -1, res: { vistoAfectado: 40, confiable: true } });
  const b = new Store(ls); assert.equal(b.data.sesiones.length, 1); assert.equal(b.import(JSON.stringify(a.data)), 0); assert.equal(b.data.sesiones.length, 1); assert.equal(series(b.data, 'rapida').length, 1);
  assert.throws(() => b.import('{"a":1}')); assert.throws(() => migrate({ version: 1, sesiones: [{}] })); assert.match(toCsv(b.data), /vistoAfectado;40/);
});
test('datos dañados: arranca igual y avisa', () => { const ls = mem(); ls.setItem('campo-vr/v1', '{rot'); const s = new Store(ls); assert.ok(s.damaged); assert.equal(s.data.sesiones.length, 0); });
test('plan: evaluación primero, control completo a las 10 y medición al final de cada sesión', () => {
  const d = emptyData(); assert.ok(needsInitial(d)); const it = (id, tipo) => ({ id, tipo, res: {} });
  d.sesiones.push({ id: '0', fecha: '2026-01-01', modo: 'vr', items: [it('completa', 'medicion')] }); assert.equal(needsInitial(d), false);
  for (let i = 1; i <= 10; i++) d.sesiones.push({ id: '' + i, fecha: '2026-01-02', modo: 'vr', items: [it('luces', 'ejercicio')] }); assert.ok(fullCheckDue(d));
  for (const m of [10, 20, 30]) { d.ajustes.minutos = m; const q = todaySession(d); assert.equal(q.reduce((s, x) => s + (x.minutos || 0), 0), { 10: 10, 20: 20, 30: 30 }[m]); assert.ok(q.some((x) => x.id === 'rapida') && q.some((x) => x.id === 'luces')); }
});
test('todas las frases que se dicen tienen grabación', async () => {
  const { TODAS } = await import('../src/voz/frases.js'); const C = JSON.parse((await import('node:fs')).readFileSync('src/voz/clips.json', 'utf8'));
  assert.deepEqual(TODAS.filter((f) => !C[f]), []); assert.equal(Object.keys(C).length, TODAS.length, 'sobran grabaciones viejas');
});
