import * as THREE from 'three';
import { clearGroup, } from '../engine/xr.js';
import { toAzEl, dir, sizeAt } from '../core/angles.js';
import { makeRng } from '../core/rng.js';
import { median } from '../core/field.js';
import { nextLevel } from '../core/stats.js';

/** Base común: el tiempo avanza solo por update(dt), así la pausa y las pruebas automáticas son exactas. */
export class Task {
  static rays = false; // ¿se apunta con el control?
  static gris = false; // ¿fondo uniforme de campimetría?
  constructor(app, { side, level = 1, minutes = 5, seed } = {}) {
    this.app = app; this.xr = app.xr; this.snd = app.snd; this.side = side; this.level = level; this.limit = minutes * 60;
    this.rng = makeRng(seed); this.t = 0; this.st = 0; this.state = ''; this.done = false; this.log = [];
    this.g = new THREE.Group(); this.xr.stage.add(this.g);
    this.h = new THREE.Group(); this.xr.head.add(this.h);
  }
  begin() {}
  set(state) { this.state = state; this.st = 0; }
  update(dt) { this.t += dt; this.st += dt; this.tick(dt); }
  tick() {}
  press() {}
  get progress() { return Math.min(1, this.t / this.limit); }
  finish() { this.done = true; }
  dispose() { this.cleanup?.(); clearGroup(this.g); clearGroup(this.h); this.g.removeFromParent(); this.h.removeFromParent(); }
  /** ¿La cara apunta al frente? En los Quest sin seguimiento ocular es la única referencia de la mirada. */
  facing(tol = 12) { const [a, e] = this.xr.headAzEl(); return Math.hypot(a, e) < tol; }
  /** Dónde toca el puntero la esfera de radio r alrededor de la persona. */
  aim(ray, r) {
    const l = ray.clone().applyMatrix4(this.xr.stage.matrixWorld.clone().invert());
    const b = l.origin.dot(l.direction), c = l.origin.lengthSq() - r * r, disc = b * b - c;
    if (disc < 0) return null;
    const p = l.at(-b + Math.sqrt(disc), new THREE.Vector3()); return toAzEl([p.x, p.y, p.z]);
  }
  /** Resumen por lado a partir de this.log: [{ side: 'a'|'s', hit, rt }] */
  bySide(extra = {}) {
    const f = (k) => this.log.filter((x) => x.side === k), acc = (a) => (a.length ? (100 * a.filter((x) => x.hit).length) / a.length : null), rt = (a) => median(a.filter((x) => x.hit && x.rt).map((x) => x.rt * 1000));
    const A = f('a'), S = f('s'), all = this.log.length ? this.log.filter((x) => x.hit).length / this.log.length : null;
    const fa = this.falsas || 0;
    // Las respuestas equivocadas descuentan: apretar siempre no hace subir de nivel
    const neto = all === null ? null : Math.max(0, all - fa / Math.max(1, this.log.length) * 0.5);
    return { aciertos: neto === null ? null : neto * 100, afectado: acc(A), sano: acc(S), rtAfectado: rt(A), rtSano: rt(S), presentaciones: this.log.length, falsas: fa, nivelSiguiente: nextLevel(this.level, neto, this.log.length), ...extra };
  }
}
export function disc(az, el, deg, r, color, seg = 32) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(sizeAt(deg, r) / 2, seg), new THREE.MeshBasicMaterial({ color }));
  m.position.set(...dir(az, el, r)); m.lookAt(0, 0, 0); return m;
}
/** Como disc, pero orientado con coordenadas locales (sirve dentro de grupos que se mueven con la cabeza). */
export function localDisc(az, el, deg, r, color, seg = 32) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(sizeAt(deg, r) / 2, seg), new THREE.MeshBasicMaterial({ color }));
  return aimAt(m, az, el, r);
}
export function aimAt(m, az, el, r) { m.position.set(...dir(az, el, r)); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), m.position, new THREE.Vector3(0, 1, 0))); return m; }
export const lerp = (a, b, k) => a + (b - a) * Math.min(1, Math.max(0, k));
/** Interpola un parámetro entre nivel 1 y nivel 10. */
export const byLevel = (lv, a, b) => lerp(a, b, (lv - 1) / 9);
