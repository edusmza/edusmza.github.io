// Ejercicios de búsqueda: recorrer el espacio con la mirada, apuntar y elegir.
import * as THREE from 'three';
import { Task, aimAt, byLevel } from './base.js';
import { dir, sep, sizeAt } from '../core/angles.js';
import { signos, copias } from '../engine/lotes.js';
import { FORMAS, COLS, producto } from './productos.js';
import { V, buscaProducto } from '../voz/frases.js';
import { board, textTexture, rr, FONT, COL } from '../engine/ui3d.js';

const R = 2.2;
class Search extends Task {
  static rays = true;
  constructor(app, o) { super(app, o); this.falsas = 0; this.items = []; this.round = new THREE.Group(); this.g.add(this.round); this.head = null; }
  begin() { this.newRound(); }
  /** Reparte n posiciones sin encimarse. share: proporción del lado afectado. */
  scatter(n, { aff, ok, up, gap, share = 0.6 }) {
    const out = []; let g = gap;
    for (let tries = 0; out.length < n; tries++) {
      if (tries > 400) { g *= 0.85; tries = 0; }
      const a = out.length < Math.round(n * share), az = (a ? this.side : -this.side) * this.rng.range(2, a ? aff : ok), el = this.rng.range(-up, up);
      if (out.every((p) => sep([p.az, p.el], [az, el]) > g)) out.push({ az, el, k: a ? 'a' : 's' });
    }
    return this.rng.shuffle(out);
  }
  glyph(txt, p, deg, color = '#ffffff') { const o = aimAt(new THREE.Object3D(), p.az, p.el, R); o.updateMatrix(); (this.pend ||= []).push({ txt, color, deg, m: o.matrix }); }
  /** Dibuja de una vez todos los signos pedidos con glyph(). */
  listo() { this.round.add(signos(this.pend, R)); this.pend = []; }
  title(txt) { if (this.head) { this.g.remove(this.head); this.head.material.map.dispose(); this.head.material.dispose(); this.head.geometry.dispose(); } this.head = board(-this.side * 5, 23, 24, 4.4, R, (x, w, h) => { rr(x, 0, 0, w, h, 20, COL.panel); x.fillStyle = COL.ink; x.font = `700 54px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, w / 2, h / 2 + 3); }); this.g.add(this.head); }
  clearRound() { for (const c of [...this.round.children]) { this.round.remove(c); c.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); } this.items = []; }
  mark(p, color, deg) { const m = new THREE.Mesh(new THREE.RingGeometry(sizeAt(deg * 0.8, R - 0.05) / 2, sizeAt(deg * 0.95, R - 0.05) / 2, 40), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })); aimAt(m, p.az, p.el, R - 0.05); this.round.add(m); return m; }
  nearest(ray, tol) { const a = this.aim(ray, R); if (!a) return null; let best = null, d = tol; for (const it of this.items) { if (it.found) continue; const s = sep([it.az, it.el], a); if (s < d) { d = s; best = it; } } return best; }
  miss(it) { this.falsas++; this.snd.bad(); const m = this.mark(it, 0xe5564f, this.deg * 1.5); this.flash = { m, t: 0.6 }; }
  tick(dt) {
    if (this.flash && (this.flash.t -= dt) <= 0) { this.round.remove(this.flash.m); this.flash = null; }
    if (this.state === 'fin') { if (this.st > 1.4) { this.clearRound(); if (this.t >= this.limit) this.finish(); else this.newRound(); } return; }
    if (this.st > this.maxT) this.timeout();
  }
  result() { return this.bySide(); }
}

/** Números: buscar todas las copias de un dígito entre muchos (entrenamiento sacádico exploratorio de Roth 2009). */
export class Numeros extends Search {
  newRound() {
    const lv = this.level, n = Math.round(byLevel(lv, 12, 46)); this.deg = byLevel(lv, 4.2, 2.2); this.maxT = 50;
    const T = String(this.rng.int(1, 9)), k = this.rng.int(2, 4), others = '123456789'.replace(T, '');
    const pos = this.scatter(n, { aff: byLevel(lv, 24, 50), ok: byLevel(lv, 14, 30), up: byLevel(lv, 11, 17), gap: this.deg * 1.35, share: 0.62 });
    // Dos de cada tres copias van al lado afectado
    const A = pos.filter((p) => p.k === 'a'), S = pos.filter((p) => p.k === 's'), nA = Math.max(1, Math.round(k * 0.67)), target = new Set([...A.slice(0, nA), ...S.slice(0, k - nA)]);
    this.items = pos.map((p) => { const t = target.has(p), txt = t ? T : this.rng.pick([...others]); this.glyph(txt, p, this.deg); return { ...p, t, txt }; }); this.listo();
    this.left = k; this.T = T; this.title(`Buscá los ${T}: ${k === 1 ? 'hay 1' : 'hay ' + k}`); this.set('buscar'); this.last = 0;
  }
  press(ray) {
    if (this.state !== 'buscar') return; const it = this.nearest(ray, Math.max(2.4, this.deg * 0.7)); if (!it) return;
    if (!it.t) return this.miss(it);
    it.found = true; this.mark(it, 0x35c46a, this.deg * 1.5); this.snd.ok(); this.log.push({ side: it.k, hit: true, rt: this.st - this.last }); this.last = this.st;
    if (--this.left === 0) { this.set('fin'); this.title('¡Encontraste todos!'); } else this.title(`Buscá los ${this.T}: ${this.left === 1 ? 'queda 1' : 'quedan ' + this.left}`);
  }
  timeout() { for (const it of this.items) if (it.t && !it.found) { this.log.push({ side: it.k, hit: false }); this.mark(it, 0xf2b705, this.deg * 1.5); } this.title('Acá estaban los que faltaban'); this.set('fin'); this.st = -2; }
}

/** En orden: tocar 1, 2, 3… Obliga a un recorrido ordenado de todo el espacio. */
export class Orden extends Search {
  newRound() {
    const lv = this.level; this.n = Math.round(byLevel(lv, 6, 20)); this.deg = byLevel(lv, 4.6, 2.8); this.maxT = 30 + this.n * 5;
    this.items = this.scatter(this.n, { aff: byLevel(lv, 24, 50), ok: byLevel(lv, 16, 30), up: byLevel(lv, 11, 17), gap: this.deg * 1.6 }).map((p, i) => { this.glyph(String(i + 1), p, this.deg); return { ...p, v: i + 1 }; }); this.listo();
    this.nx = 1; this.last = 0; this.title('Tocá los números en orden: 1'); this.set('buscar');
  }
  press(ray) {
    if (this.state !== 'buscar') return; const it = this.nearest(ray, Math.max(2.6, this.deg * 0.7)); if (!it) return;
    if (it.v !== this.nx) return this.miss(it);
    it.found = true; this.mark(it, 0x35c46a, this.deg * 1.3); this.snd.ok(); this.log.push({ side: it.k, hit: true, rt: this.st - this.last }); this.last = this.st;
    if (++this.nx > this.n) { this.set('fin'); this.title('¡Completo!'); } else this.title('Ahora el ' + this.nx);
  }
  timeout() { const it = this.items.find((i) => i.v === this.nx); this.log.push({ side: it.k, hit: false }); this.mark(it, 0xf2b705, this.deg * 1.3); this.title(`El ${this.nx} estaba acá`); this.set('fin'); this.st = -2; }
}

/** La góndola: encontrar productos en estantes. Es la misma búsqueda, en una situación de todos los días. */
export class Gondola extends Search {
  newRound() {
    const lv = this.level, W = byLevel(lv, 24, 50), wOk = byLevel(lv, 16, 34), step = byLevel(lv, 6.5, 4.6), rows = lv < 4 ? 3 : 4; this.deg = 4.2; this.maxT = 45;
    const f = this.rng.pick(Object.keys(FORMAS)), c = this.rng.pick(Object.keys(COLS)), nm = producto(f, c);
    const els = rows === 3 ? [10, 1, -8] : [13.5, 5, -3.5, -12], slots = [];
    for (const el of els) for (let x = -wOk; x <= W; x += step) slots.push({ az: x * this.side, el, k: x > 0 ? 'a' : 's' });
    const a = this.rng.shuffle(slots.filter((s) => s.k === 'a' && Math.abs(s.az) > 6)), s = this.rng.shuffle(slots.filter((q) => q.k === 's')), k = this.rng.int(2, 3), T = new Set([...a.slice(0, k - 1), s[0]]);
    const P = [], o = new THREE.Object3D(), pon = (clave, color, y) => { const m = o.matrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, y, 0)); P.push({ clave, color, m }); };
    for (const el of els) for (let x = -wOk - 3; x < W + 3; x += 4) { aimAt(o, (x + 2) * this.side, el - 2.6, R); o.updateMatrix(); pon('estante', 0x7c8c94, 0); }
    this.items = slots.map((p) => {
      const t = T.has(p); let ff = f, cc = c; if (!t) do { ff = this.rng.pick(Object.keys(FORMAS)); cc = this.rng.pick(Object.keys(COLS)); } while (ff === f && cc === c);
      aimAt(o, p.az, p.el - 2.5, R); o.rotation.set(0, -p.az * Math.PI / 180, 0); o.updateMatrix(); for (const [k, y, oscuro] of PIEZAS[ff]) pon(k, oscuro ? 0x3d4a50 : COLS[cc], y); return { ...p, t };
    });
    this.round.add(...copias(P, GEOS));
    this.left = k; this.nm = nm; this.title(`Buscá ${nm} (${k})`); this.snd.say(buscaProducto(f, c), k === 2 ? V.hay2 : V.hay3); this.last = 0; this.set('buscar');
  }
  press(ray) {
    if (this.state !== 'buscar') return; const it = this.nearest(ray, 3); if (!it) return; if (!it.t) return this.miss(it);
    it.found = true; this.mark(it, 0x35c46a, 6); this.snd.ok(); this.log.push({ side: it.k, hit: true, rt: this.st - this.last }); this.last = this.st;
    if (--this.left === 0) { this.set('fin'); this.title('¡Encontraste todos!'); } else this.title(`Buscá ${this.nm} (${this.left})`);
  }
  timeout() { for (const it of this.items) if (it.t && !it.found) { this.log.push({ side: it.k, hit: false }); this.mark(it, 0xf2b705, 6); } this.title('Acá estaban los que faltaban'); this.set('fin'); this.st = -2; }
}
const cil = (a, b, h) => () => new THREE.CylinderGeometry(a, b, h, 18);
const GEOS = { estante: () => new THREE.BoxGeometry(sizeAt(4.3, R), 0.02, 0.18), bot1: cil(0.035, 0.035, 0.12), bot2: cil(0.013, 0.034, 0.045), bot3: cil(0.014, 0.014, 0.02), lat1: cil(0.042, 0.042, 0.1), lat2: cil(0.038, 0.042, 0.008), caj1: () => new THREE.BoxGeometry(0.105, 0.16, 0.05), fra1: cil(0.05, 0.05, 0.075), fra2: cil(0.052, 0.052, 0.025) };
// [pieza, altura, ¿es la tapa oscura?]
const PIEZAS = { botella: [['bot1', 0.06], ['bot2', 0.142], ['bot3', 0.175, 1]], lata: [['lat1', 0.055], ['lat2', 0.108, 1]], caja: [['caj1', 0.08]], frasco: [['fra1', 0.0375], ['fra2', 0.088, 1]] };

/** Cancelación: tamizaje de negligencia. Se tocan todas las estrellas; se informa cuántas quedaron sin tocar de cada lado. */
export class Cancelacion extends Search {
  static rays = true;
  begin() {
    this.deg = 2.6; this.maxT = 180; const pos = [];
    // Misma cantidad a cada lado, repartida en columnas: así la diferencia entre lados es interpretable
    for (const s of [-1, 1]) for (let col = 0; col < 5; col++) { const c = this.rng.shuffle([-14, -8.5, -3, 2.5, 8, 13.5]); c.forEach((el, i) => pos.push({ az: s * (5 + col * 7.4 + this.rng.range(-1.6, 1.6)), el: el + this.rng.range(-1, 1), t: i < 3 })); }
    this.items = pos.map((p) => { this.glyph(p.t ? '★' : this.rng.pick(['●', '■', '▲']), p, this.deg, p.t ? '#ffd23f' : '#9fb4bd'); return { ...p, k: p.az * this.side > 0 ? 'a' : 's' }; }); this.listo();
    this.title('Tocá todas las estrellas');
    this.fin = board(0, -21, 14, 4.4, R, (x, w, h) => { rr(x, 0, 0, w, h, 20, COL.accion); x.fillStyle = COL.ink; x.font = `700 54px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Terminé', w / 2, h / 2 + 3); }); this.g.add(this.fin);
    this.set('buscar');
  }
  get progress() { return this.items.filter((i) => i.found).length / 30; }
  press(ray) {
    const a = this.aim(ray, R); if (a && Math.abs(a[0]) < 8 && Math.abs(a[1] + 21) < 3) return this.finish();
    const it = this.nearest(ray, 2.4); if (!it) return; if (!it.t) { this.falsas++; this.snd.bad(); return; }
    it.found = true; this.mark(it, 0x35c46a, 4); this.snd.tick(); if (this.items.every((i) => !i.t || i.found)) this.finish();
  }
  tick() { if (this.st > this.maxT) this.finish(); }
  result() {
    const T = this.items.filter((i) => i.t), om = (k) => T.filter((i) => i.k === k && !i.found).length, F = T.filter((i) => i.found), mean = (a) => a.reduce((s, i) => s + i.az * this.side, 0) / a.length;
    // Centro de cancelación: 0 = parejo; negativo = lo tocado se corre hacia el lado sano
    const half = Math.max(...T.map((i) => Math.abs(i.az))), cen = F.length ? (mean(F) - mean(T)) / half : null;
    return { omitidasAfectado: om('a'), omitidasSano: om('s'), porLado: T.length / 2, centro: cen, consultar: om('a') - om('s') >= 3, falsas: this.falsas, duracion: Math.round(this.t) };
  }
}
