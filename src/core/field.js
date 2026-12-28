// Lógica de la campimetría, sin gráficos: qué estímulo sigue, cómo se interpreta la respuesta y qué se informa.
import { makeRng } from './rng.js';

/** Brillo del estímulo en dB relativos al máximo del visor (0 = el más brillante). No son dB de Humphrey. */
export const LEVELS = [0, 4, 8, 12];
export const SEEN_DB = 4; // un punto cuenta como "visto" si se detecta a 4 dB o más tenue
const ROWS = [20, 12, 4, -4, -12, -20];
const COLS_AFF = [3, 9, 15, 21, 27, 33, 39];
const COLS_OK = [3, 9, 15, 21, 27, 33];

/** Grilla de 6°, más densa del lado afectado. side: -1 izquierda, +1 derecha. */
export function makeGrid(side) {
  const pts = [];
  for (const el of ROWS) for (const c of COLS_AFF) if (Math.hypot(c, el) <= 42) pts.push({ az: side * c, el });
  for (const el of [12, 4, -4, -12]) for (const c of COLS_OK) pts.push({ az: -side * c, el });
  return pts;
}

/**
 * Prueba estática. mode 'rapida': un solo brillo (4 dB) y un segundo intento si no se ve.
 * mode 'completa': búsqueda del brillo mínimo visible entre cuatro niveles.
 * Intercala controles: sin luz (falsos positivos), en la mancha ciega (fijación) y en el centro (atención).
 */
export class FieldTest {
  constructor({ side, mode = 'rapida', points, blindSpot = null, seed } = {}) {
    this.side = side; this.mode = mode; this.rng = makeRng(seed);
    this.blindSpot = blindSpot;
    this.points = (points || makeGrid(side)).map((p, i) => ({ ...p, id: i, th: null, tries: 0, rts: [] }));
    this.queue = this.rng.shuffle(this.points.map((p) => ({ type: 'stim', pt: p, db: mode === 'rapida' ? SEEN_DB : 8 })));
    this.ctl = { fp: [0, 0], fix: [0, 0], cen: [0, 0] }; // [respuestas, presentados]
    this.nStim = 0; this.early = 0; this.nTotal = 0; this.ctlBag = [];
  }
  get done() { return this.queue.length === 0; }
  get progress() { return this.points.filter((p) => p.th !== null).length / this.points.length; }
  next() {
    if (this.done) return null;
    this.nTotal++;
    // Un control cada 5 presentaciones en promedio, en tandas que aseguran la misma cantidad de cada tipo
    if (this.nTotal > 3 && this.rng() < 0.2) {
      if (!this.ctlBag.length) this.ctlBag = this.rng.shuffle(this.blindSpot ? ['fp', 'fix', 'cen'] : ['fp', 'cen']);
      return { type: this.ctlBag.pop() };
    }
    return this.queue.shift();
  }
  answer(trial, seen, rt = null) {
    if (trial.type !== 'stim') { const c = this.ctl[trial.type]; c[1]++; if (seen) c[0]++; return; }
    this.nStim++;
    const p = trial.pt; p.tries++;
    if (seen && rt) p.rts.push(rt);
    const again = (db) => this.queue.splice(Math.floor(this.rng() * (this.queue.length + 1)), 0, { type: 'stim', pt: p, db });
    if (this.mode === 'rapida') {
      if (seen) p.th = SEEN_DB; else if (p.tries >= 2) p.th = -1; else again(SEEN_DB);
      return;
    }
    if (trial.db === 8) again(seen ? 12 : 0);
    else if (trial.db === 12) p.th = seen ? 12 : 8;
    else if (trial.db === 0) { if (seen) again(4); else p.th = -1; }
    else p.th = seen ? 4 : 0;
  }
  result() {
    const pts = this.points.map(({ az, el, th }) => ({ az, el, th }));
    return { modo: this.mode, puntos: pts, ...fieldMetrics(pts, this.side), rt: median(this.points.flatMap((p) => p.rts)), ...reliability(this.ctl), presentaciones: this.nTotal };
  }
}

export function reliability(ctl) {
  const r = ([a, b]) => (b ? a / b : null);
  const fp = r(ctl.fp), fix = r(ctl.fix), cen = ctl.cen[1] ? 1 - r(ctl.cen) : null;
  const motivos = [];
  if (fp !== null && fp > 0.2) motivos.push('apretó varias veces sin que hubiera luz');
  if (fix !== null && fix > 0.25) motivos.push('la mirada se movió del punto central');
  if (cen !== null && cen > 0.33) motivos.push('no respondió a varios cambios del punto central');
  return { controles: ctl, falsosPositivos: fp, perdidasFijacion: fix, fallosCentrales: cen, confiable: motivos.length === 0, motivos };
}

export function fieldMetrics(pts, side) {
  const aff = pts.filter((p) => p.az * side > 0), ok = pts.filter((p) => p.az * side < 0);
  const pct = (a) => (a.length ? (100 * a.filter((p) => p.th >= SEEN_DB).length) / a.length : null);
  const sens = (a) => (a.length ? a.reduce((s, p) => s + Math.max(p.th, -4), 0) / a.length : null);
  // Límite: hasta dónde se ve de corrido desde el centro hacia el lado afectado, fila por fila
  const rows = [...new Set(aff.map((p) => p.el))].map((el) => {
    const r = aff.filter((p) => p.el === el).sort((a, b) => Math.abs(a.az) - Math.abs(b.az));
    let last = 0, lim = null;
    for (const p of r) { const x = Math.abs(p.az); if (p.th < SEEN_DB) { lim = (last + x) / 2; break; } last = x; }
    return { el, grados: lim ?? last };
  });
  return {
    vistoAfectado: pct(aff), vistoSano: pct(ok),
    vistoAfectadoSup: pct(aff.filter((p) => p.el > 0)), vistoAfectadoInf: pct(aff.filter((p) => p.el < 0)),
    sensAfectado: sens(aff), sensSano: sens(ok),
    limite: rows.reduce((s, r) => s + r.grados, 0) / (rows.length || 1), limitePorFila: rows,
  };
}

/** Elige dónde está la mancha ciega: el centro de los candidatos que nunca se vieron. */
export function locateBlindSpot(cands) {
  const miss = cands.filter((c) => c.seen === 0 && c.n >= 2);
  if (!miss.length || miss.length === cands.length) return null; // no se encontró, o no respondió a nada
  const m = [miss.reduce((s, c) => s + c.az, 0) / miss.length, miss.reduce((s, c) => s + c.el, 0) / miss.length];
  return miss.sort((a, b) => Math.hypot(a.az - m[0], a.el - m[1]) - Math.hypot(b.az - m[0], b.el - m[1]))[0];
}

/** Área (en grados²) encerrada por una isóptera dada en radios por meridiano, sobre un arco de meridianos ordenados. */
export function isopterArea(list) {
  let a = 0;
  for (let i = 1; i < list.length; i++) a += 0.5 * list[i - 1].r * list[i].r * Math.sin(((list[i].ang - list[i - 1].ang) * Math.PI) / 180);
  return Math.abs(a);
}

export function median(a) { if (!a.length) return null; const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; }
