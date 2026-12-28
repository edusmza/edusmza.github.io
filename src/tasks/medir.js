// Mediciones del campo visual y de la exploración.
import * as THREE from 'three';
import { V } from '../voz/frases.js';
import { Task, localDisc, aimAt, disc } from './base.js';
import { FieldTest, makeGrid, locateBlindSpot, isopterArea, median, SEEN_DB } from '../core/field.js';

const R = 5, BG = 0.1, SIZE = 0.86; // fondo al 10 % del brillo máximo; estímulo tamaño Goldmann IV
export const FONDO = new THREE.Color().setRGB(BG, BG, BG);
const YELLOW = new THREE.Color().setRGB(1, 0.62, 0), BLUE = new THREE.Color().setRGB(0.05, 0.25, 1);
const lum = (db) => BG + (1 - BG) * 10 ** (-db / 10);

class HeadField extends Task {
  static gris = true;
  constructor(app, o) {
    super(app, o);
    this.fix = localDisc(0, 0, 0.7, R, YELLOW.clone()); this.fix.renderOrder = 2;
    this.stim = localDisc(0, 0, SIZE, R, 0xffffff); this.stim.visible = false;
    this.h.add(this.fix, this.stim); this.eye = o.eye || 'ambos'; this.rtMean = 0.55;
  }
  /** Mancha ciega: a unos 15° hacia afuera del ojo del lado sano. Ese ojo se mide solo, dibujando nada más que en su imagen. */
  get bsEye() { return this.side < 0 ? 1 : 0; }
  get canBlindSpot() { return this.xr.inVR && (this.eye === 'ambos' || this.eye === (this.bsEye ? 'der' : 'izq')); }
  show(az, el, db, eye = null) {
    aimAt(this.stim, az, el, R); const l = lum(db); this.stim.material.color.setRGB(l, l, l);
    const e = eye ?? (this.eye === 'izq' ? 0 : this.eye === 'der' ? 1 : null);
    this.stim.layers.set(e === null || !this.xr.inVR ? 0 : e + 1); this.stim.visible = true;
  }
  hide() { this.stim.visible = false; this.fix.material.color.copy(YELLOW); }
  get window() { return Math.min(2, Math.max(1, this.rtMean * 2.2)); }
}

export class Campimetria extends HeadField {
  constructor(app, o) {
    super(app, o); this.mode = o.mode;
    const eye = this.eye === 'izq' ? 0 : this.eye === 'der' ? 1 : -1;
    const grid = makeGrid(this.side), pts = grid.filter((p) => this.xr.inView(p.az, p.el, 2, eye));
    this.fuera = grid.length - pts.length; this.pts = pts; this.early = 0; this.trial = null;
    this.practice = o.mode === 'practica';
  }
  begin() {
    if (this.practice) {
      const s = this.side;
      this.list = [[-s * 9, 4], [-s * 21, -4], [s * 9, -4], 'cen', [-s * 15, 12], [s * 15, 4], [-s * 27, 4], 'cen', [-s * 9, -12], [s * 3, 4]]
        .map((p) => (p === 'cen' ? { type: 'cen' } : { type: 'stim', pt: { az: p[0], el: p[1] }, db: 0 }));
      this.total = this.list.length; this.hits = 0;
    } else if (this.canBlindSpot) {
      const a = -this.side; this.cands = [13, 15.5, 18].flatMap((x) => [0, -3].map((el) => ({ az: a * x, el, seen: 0, n: 0 })));
      this.list = this.rng.shuffle([...this.cands, ...this.cands, { az: a * 6, el: 4, dummy: 1, seen: 0, n: 0 }, { az: a * 24, el: 4, dummy: 1, seen: 0, n: 0 }]).map((c) => ({ type: 'loc', c }));
    } else this._test(null);
    this.set('iti'); this.iti = 1;
  }
  _test(bs) { this.list = null; this.bs = bs; this.test = new FieldTest({ side: this.side, mode: this.mode, points: this.pts, blindSpot: bs && [bs.az, bs.el], seed: this.rng() * 2 ** 32 }); }
  get progress() { return this.practice ? 1 - this.list.length / this.total : this.test ? this.test.progress : 0; }
  tick() {
    if (this.state === 'pausa') return;
    if (this.state === 'iti') {
      if (this.st < this.iti) return;
      if (this.list) {
        if (this.list.length) this.trial = this.list.shift();
        else if (this.practice) return this.finish();
        else { this._test(locateBlindSpot(this.cands)); return; }
      } else {
        if (this.mode === 'completa' && !this.rested && this.test.progress > 0.5) {
          this.rested = true; this.set('pausa'); this.msg = this.app.notice('Mitad de la prueba', 'Descansá los ojos. Apretá el gatillo para seguir.', V.mitad); return;
        }
        this.trial = this.test.next(); if (!this.trial) return this.finish();
      }
      this.pressed = null; const tr = this.trial;
      if (tr.type === 'stim') this.show(tr.pt.az, tr.pt.el, tr.db);
      else if (tr.type === 'loc') this.show(tr.c.az, tr.c.el, 0, this.bsEye);
      else if (tr.type === 'fix') this.show(this.bs.az, this.bs.el, 0, this.bsEye);
      else if (tr.type === 'cen') this.fix.material.color.copy(BLUE);
      this.set('win');
    } else if (this.state === 'win') {
      if (this.st >= (this.trial.type === 'cen' ? 0.4 : 0.2)) this.hide();
      if (this.st >= this.window || (this.pressed !== null && this.st >= Math.max(0.35, this.pressed + 0.05))) this._end();
    }
  }
  press() {
    if (this.state === 'pausa') { this.app.closeNotice(); this.set('iti'); this.iti = 1.2; return; }
    if (this.state === 'win' && this.pressed === null && this.st >= 0.15) this.pressed = this.st;
    else this.early++;
  }
  _end() {
    const seen = this.pressed !== null, tr = this.trial; this.hide();
    if (seen && tr.type === 'stim') this.rtMean = this.rtMean * 0.85 + this.pressed * 0.15;
    if (tr.type === 'loc') { tr.c.n++; if (seen) tr.c.seen++; }
    else if (this.practice) { if (seen) { this.hits++; this.snd.ok(); } }
    else this.test.answer(tr, seen, seen ? this.pressed * 1000 : null);
    this.trial = null; this.set('iti'); this.iti = this.rng.range(0.35, 0.9);
  }
  /** Una presentación cortada por la pausa se repite después, no cuenta como "no visto". */
  onPause() {
    if (this.state !== 'win') return; const tr = this.trial; this.hide(); this.trial = null;
    if (this.list) this.list.push(tr); else if (tr.type === 'stim') this.test.queue.push(tr);
    this.set('iti'); this.iti = 1.2;
  }
  result() {
    if (this.practice) return { respuestas: this.hits, presentaciones: this.total };
    if (!this.test) return {};
    return { ...this.test.result(), ojo: this.eye, manchaCiega: this.bs ? [this.bs.az, this.bs.el] : null, fueraDeTiempo: this.early, fueraDelVisor: this.fuera, duracion: Math.round(this.t) };
  }
}

/** Cinética: una luz entra desde afuera hacia el centro; se aprieta apenas aparece. Da el borde del campo en grados. */
export class Cinetica extends HeadField {
  constructor(app, o) {
    super(app, o); const s = this.side;
    // Ángulo medido desde el lado afectado (0 = horizontal afectado, 180 = horizontal sano)
    const mer = [-60, -30, 0, 30, 60, 135, 180, 225];
    this.eyeIdx = this.eye === 'izq' ? 0 : this.eye === 'der' ? 1 : -1;
    this.m = mer.map((ang) => { let r = 42; while (r > 10 && !this.xr.inView(...this.at(ang, r, s), 2, this.eyeIdx)) r -= 1; return { ang, max: r, rs: [] }; });
    this.queue = this.rng.shuffle([...this.m, ...this.m, { vacio: 1 }, { vacio: 1 }]); this.total = this.queue.length;
    this.fp = 0; this.early = 0; this.speed = 5;
  }
  at(ang, r, s = this.side) { const a = (ang * Math.PI) / 180; return [s * r * Math.cos(a), r * Math.sin(a)]; }
  begin() { this.set('iti'); this.iti = 1; }
  get progress() { return 1 - (this.queue.length + (this.cur ? 1 : 0)) / this.total; }
  tick() {
    if (this.state === 'iti') {
      if (this.st < this.iti) return;
      this.cur = this.queue.shift(); if (!this.cur) return this.finish();
      this.set('mov');
    }
    if (this.state === 'mov') {
      if (this.cur.vacio) { if (this.st > 4) this._next(); return; }
      this.r = this.cur.max - this.st * this.speed;
      if (this.r <= 0.8) { this.cur.rs.push(0); return this._next(); }
      this.show(...this.at(this.cur.ang, this.r), SEEN_DB);
    }
  }
  press() {
    if (this.state !== 'mov') { this.early++; return; }
    if (this.cur.vacio) this.fp++;
    else if (this.st < 0.15) { this.early++; return; }
    else this.cur.rs.push(this.r);
    this._next();
  }
  onPause() { if (this.state === 'mov') { this.queue.push(this.cur); this._next(); } }
  _next() { this.hide(); this.cur = null; this.set('iti'); this.iti = this.rng.range(0.7, 1.6); }
  result() {
    const mer = this.m.map((m) => ({ ang: m.ang, r: m.rs.length ? m.rs.reduce((a, b) => a + b, 0) / m.rs.length : null, max: m.max }));
    const aff = mer.filter((m) => m.ang <= 60 && m.r !== null), ok = mer.filter((m) => m.ang > 90 && m.r !== null), av = (a) => (a.length ? a.reduce((s, m) => s + m.r, 0) / a.length : null);
    return { meridianos: mer, bordeAfectado: av(aff), bordeSano: av(ok), bordeHorizontal: mer.find((m) => m.ang === 0).r, areaAfectada: isopterArea(aff), falsas: this.fp, confiable: this.fp < 2, motivos: this.fp < 2 ? [] : ['apretó sin que hubiera luz'], ojo: this.eye, duracion: Math.round(this.t) };
  }
}

/** Exploración: ojos y cabeza libres. Mide cuánto compensa la persona, que es lo que más mejora con el entrenamiento. */
export class Exploracion extends Task {
  constructor(app, o) {
    super(app, o); const L = [];
    for (const s of [-1, 1]) for (const x of [8, 24, 40, 56]) for (let i = 0; i < 3; i++) L.push({ az: s * x, el: this.rng.pick([-8, 0, 8]) });
    for (let i = 0; i < 4; i++) L.push({ vacio: 1 });
    this.queue = this.rng.shuffle(L); this.total = L.length; this.det = []; this.fp = 0; this.early = 0;
  }
  begin() { this.fix = disc(0, 0, 1, 3, 0xf2b705); this.lamp = disc(0, 0, 1.4, 3, 0xffffff); this.lamp.visible = false; this.g.add(this.fix, this.lamp); this.set('iti'); this.iti = 1; }
  get progress() { return 1 - this.queue.length / this.total; }
  tick(dt) {
    if (this.state === 'iti') {
      if (!this.facing()) { this.st = Math.max(0, this.st - 2 * dt); this.fix.scale.setScalar(1 + 0.3 * Math.sin(this.t * 5)); return; }
      this.fix.scale.setScalar(1); if (this.st < this.iti) return;
      this.cur = this.queue.shift(); if (!this.cur) return this.finish();
      if (!this.cur.vacio) { aimAt(this.lamp, this.cur.az, this.cur.el, 3); this.lamp.visible = true; }
      this.set('win');
    } else if (this.st > 3) this._end(null);
  }
  press() { if (this.state !== 'win' || this.st < 0.12) { this.early++; return; } this._end(this.st); }
  onPause() { if (this.state === 'win') { this.queue.push(this.cur); this.lamp.visible = false; this.set('iti'); this.iti = 1.2; } }
  _end(rt) {
    if (this.cur.vacio) { if (rt !== null) this.fp++; } else { this.det.push({ ...this.cur, rt }); this.log.push({ side: this.cur.az * this.side > 0 ? 'a' : 's', hit: rt !== null, rt }); }
    this.lamp.visible = false; this.set('iti'); this.iti = this.rng.range(0.8, 1.6);
  }
  result() {
    const b = this.bySide(); delete b.nivelSiguiente; delete b.aciertos;
    const porAngulo = [8, 24, 40, 56].map((x) => { const f = (s) => { const d = this.det.filter((p) => p.az === s * x); return { vistas: d.filter((p) => p.rt !== null).length, de: d.length, rt: median(d.filter((p) => p.rt !== null).map((p) => p.rt * 1000)) }; }; return { ang: x, afectado: f(this.side), sano: f(-this.side) }; });
    // La demora cuenta los no vistos como 3 s: si no, perder luces haría parecer que mejoró
    const dem = (k) => { const a = this.log.filter((x) => x.side === k); return a.length ? (1000 * a.reduce((s, x) => s + (x.hit ? x.rt : 3), 0)) / a.length : null; };
    return { ...b, falsas: this.fp, demoraAfectado: dem('a'), demoraSano: dem('s'), porAngulo, confiable: this.fp < 2, motivos: this.fp < 2 ? [] : ['apretó sin que hubiera luz'], duracion: Math.round(this.t) };
  }
}
