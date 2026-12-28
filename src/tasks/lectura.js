// Lectura: con pérdida izquierda cuesta encontrar el comienzo del renglón; con pérdida derecha, avanzar en él.
import { Task, byLevel } from './base.js';
import { board, Panel, rr, wrap, FONT, COL } from '../engine/ui3d.js';
import { TEXTOS } from './textos.js';
export class Lectura extends Task {
  static rays = true;
  begin() { this.ppm = []; this.goodQ = 0; this.nq = 0; this.order = this.rng.shuffle(TEXTOS.map((_, i) => i)); this.page(); }
  page() {
    const lv = this.level, T = this.T = TEXTOS[this.order[this.ppm.length % TEXTOS.length]], s = this.side;
    const W = byLevel(lv, 30, 50), px = 32, fs = byLevel(lv, 1.9, 1.15) * px, lh = fs * 1.65;
    const m = document.createElement('canvas').getContext('2d'); m.font = `400 ${fs}px ${FONT}`; const L = wrap(m, T.t, (W - 5) * px), H = (L.length * lh) / px + 3.4;
    this.b = board(0, 1.5, W, H, 2.2, (x, w, h) => {
      rr(x, 0, 0, w, h, 24, COL.panel); x.textBaseline = 'middle';
      // Ancla de color en el borde afectado: la señal hacia la que hay que llevar la mirada en cada renglón
      const g = byLevel(lv, 1.4, 0.35) * px; x.fillStyle = '#f47230'; x.fillRect(s < 0 ? 0.8 * px : w - 0.8 * px - g, 0.8 * px, g, h - 1.6 * px);
      L.forEach((l, i) => { const y = 1.7 * px + (i + 0.5) * lh; x.fillStyle = COL.ink; x.font = `400 ${fs}px ${FONT}`; x.fillText(l, 2.9 * px, y); if (lv <= 6) { x.fillStyle = '#fff'; x.font = `700 ${Math.min(g, fs) * 0.62}px ${FONT}`; x.textAlign = 'center'; x.fillText(String(i + 1), s < 0 ? 0.8 * px + g / 2 : w - 0.8 * px - g / 2, y); x.textAlign = 'left'; } });
    });
    this.g.add(this.b); this.app.hint('Cuando termines de leer, apretá el gatillo'); this.set('leer');
  }
  tick() { if (this.state === 'preg') { this.p.hover(this.xr.pointer()); if (this.r !== undefined && this.st > 1.3) { this.p.dispose(); this.p = null; this.r = undefined; if (this.t >= this.limit) this.finish(); else this.page(); } } }
  press(ray) {
    if (this.state === 'leer') {
      if (this.st < 2) return; const w = this.T.t.split(/\s+/).length; this.ppm.push(Math.round((w / this.st) * 60));
      this.g.remove(this.b); this.b.geometry.dispose(); this.b.material.map.dispose(); this.b.material.dispose(); this.app.hint(null);
      const ops = this.rng.shuffle(this.T.o.map((text, i) => ({ id: i, text }))); this.p = new Panel(this.g, { az: -this.side * 4, el: 0, title: this.T.p, buttons: ops }); this.snd.say(this.T.p); this.set('preg');
    } else if (this.r === undefined) { const b = this.p.hit(ray); if (!b) return; this.r = b.id === 0; this.nq++; if (this.r) { this.goodQ++; this.snd.ok(); } else this.snd.bad(); this.st = 0; }
  }
  cleanup() { this.p?.dispose(); this.app.hint(null); }
  result() {
    const a = this.nq ? this.goodQ / this.nq : null, v = [...this.ppm].sort((x, y) => x - y), med = v.length ? v[v.length >> 1] : null;
    return { aciertos: a === null ? null : a * 100, palabrasPorMinuto: med, textos: this.ppm.length, preguntas: this.nq, nivelSiguiente: this.nq >= 2 && a >= 0.75 ? Math.min(10, this.level + 1) : this.nq >= 2 && a < 0.5 ? Math.max(1, this.level - 1) : this.level };
  }
}
