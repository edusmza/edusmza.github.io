// Ejercicios de una sola acción: apretar cuando aparece algo.
import * as THREE from 'three';
import { Task, disc, aimAt, byLevel } from './base.js';
import { dir, sizeAt } from '../core/angles.js';
import { unir } from '../engine/lotes.js';
import { textTexture } from '../engine/ui3d.js';

/** Luces y sonidos: estimulación audiovisual coincidente (Bolognini, Bertini, Diana). El doble de estímulos del lado afectado. */
export class Luces extends Task {
  begin() {
    const lv = this.level;
    this.dur = [2, 1.5, 1, 0.7, 0.5, 0.35, 0.25, 0.2, 0.15, 0.1][lv - 1];
    this.azs = [8, 16, 24, 32, 40, 48, 56].slice(0, 3 + Math.ceil(lv / 2.5));
    this.fix = disc(0, 0, 1, 2.5, 0xf2b705); this.lamp = disc(0, 0, byLevel(lv, 2.2, 1), 2.5, 0xff5a3c); this.lamp.visible = false;
    this.g.add(this.fix, this.lamp); this.bag = []; this.falsas = 0; this.set('iti'); this.iti = 1;
  }
  tick(dt) {
    if (this.state === 'iti') {
      if (!this.facing()) { this.st = Math.max(0, this.st - 2 * dt); this.fix.scale.setScalar(1 + 0.3 * Math.sin(this.t * 5)); return; }
      this.fix.scale.setScalar(1); if (this.st < this.iti) return;
      if (this.t >= this.limit) return this.finish();
      if (!this.bag.length) this.bag = this.rng.shuffle([...'aaaaaaaassss'].map((k, i) => ({ k, tipo: this.level >= 4 && i % 4 === 3 ? 'luz' : 'ambos' })).concat([{ k: 'a', tipo: 'sonido' }, { k: 's', tipo: 'sonido' }]));
      this.cur = this.bag.pop(); this.cur.az = (this.cur.k === 'a' ? this.side : -this.side) * this.rng.pick(this.azs); this.cur.el = this.rng.pick([-12, 0, 12]);
      if (this.cur.tipo !== 'sonido') { aimAt(this.lamp, this.cur.az, this.cur.el, 2.5); this.lamp.visible = true; }
      if (this.cur.tipo !== 'luz') this.snd.burst(this.xr.stage, this.cur.az, this.cur.el, 0.1);
      this.set('win');
    } else {
      if (this.st >= this.dur) this.lamp.visible = false;
      if (this.st > this.dur + 1.5) this._end(null);
    }
  }
  press() { if (this.state === 'win' && this.st > 0.12) this._end(this.st); }
  onPause() { if (this.state === 'win') { this.bag.push(this.cur); this.lamp.visible = false; this.set('iti'); this.iti = 1.2; } }
  _end(rt) {
    if (this.cur.tipo === 'sonido') { if (rt !== null) { this.falsas++; this.snd.bad(); } }
    else { this.log.push({ side: this.cur.k, hit: rt !== null, rt }); if (rt !== null) this.snd.ok(); }
    this.lamp.visible = false; this.set('iti'); this.iti = this.rng.range(0.9, 1.7);
  }
  result() { return this.bySide(); }
}

/** Saltos de mirada: movimiento amplio y rápido hacia el lado afectado para reconocer una figura antes de que se vaya. */
export class Saltos extends Task {
  begin() {
    const lv = this.level; this.deg = byLevel(lv, 5, 2.4); this.dur = byLevel(lv, 2.6, 0.9); this.min = byLevel(lv, 10, 20); this.max = byLevel(lv, 22, 50);
    const fig = (star) => {
      const tex = textTexture(256, 256, (x) => { x.fillStyle = star ? '#ffd23f' : '#ffd23f'; x.beginPath(); const n = star ? 5 : 4; for (let i = 0; i < n * 2; i++) { const r = i % 2 ? (star ? 50 : 78) : 118, a = (i * Math.PI) / n - Math.PI / 2; x.lineTo(128 + r * Math.cos(a), 128 + r * Math.sin(a)); } x.fill(); });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(sizeAt(this.deg, 2.5), sizeAt(this.deg, 2.5)), new THREE.MeshBasicMaterial({ map: tex, transparent: true })); m.visible = false; this.g.add(m); return m;
    };
    this.star = fig(true); this.other = fig(false); this.fix = disc(0, 0, 1, 2.5, 0xffffff); this.g.add(this.fix);
    this.falsas = 0; this.set('iti'); this.iti = 1;
  }
  tick(dt) {
    if (this.state === 'iti') {
      if (!this.facing()) { this.st = Math.max(0, this.st - 2 * dt); return; }
      if (this.st < this.iti) return; if (this.t >= this.limit) return this.finish();
      const a = this.rng() < 0.75; this.cur = { k: a ? 'a' : 's', go: this.rng() < 0.65, az: (a ? this.side : -this.side) * this.rng.range(this.min, this.max), el: this.rng.range(-10, 10) };
      const m = this.cur.go ? this.star : this.other; aimAt(m, this.cur.az, this.cur.el, 2.5); m.visible = true; this.set('win');
    } else if (this.st > this.dur + 0.8) this._end(null);
    else if (this.st > this.dur) this.star.visible = this.other.visible = false;
  }
  press() { if (this.state === 'win' && this.st > 0.15) this._end(this.st); }
  onPause() { if (this.state === 'win') { this.star.visible = this.other.visible = false; this.set('iti'); this.iti = 1.2; } }
  _end(rt) {
    if (this.cur.go) { this.log.push({ side: this.cur.k, hit: rt !== null, rt }); if (rt !== null) this.snd.ok(); }
    else if (rt !== null) { this.falsas++; this.snd.bad(); }
    this.star.visible = this.other.visible = false; this.set('iti'); this.iti = this.rng.range(0.6, 1.3);
  }
  result() { return this.bySide(); }
}

/** La esquina: autos y bicicletas que cruzan desde los costados. La persona está quieta, así que no marea. */
export class Esquina extends Task {
  begin() {
    const L = [], box = (w, h, d, color, x, y, z) => L.push({ geo: new THREE.BoxGeometry(w, h, d), color, x, y, z });
    // Se construye desde el piso real: el escenario está a la altura de los ojos
    this.scene = new THREE.Group(); this.scene.position.y = -Math.max(1.05, this.xr.stage.position.y); this.g.add(this.scene);
    box(70, 0.02, 7, 0x3a4247, 0, 0.01, -8); box(70, 0.12, 3, 0x9ba7ab, 0, 0.06, -13); box(12, 0.12, 3.2, 0x9ba7ab, 0, 0.06, -2.6);
    for (let i = -8; i <= 8; i++) box(1.6, 0.02, 0.14, 0xe8e8e0, i * 4, 0.03, -8);
    const cols = [0xb9785a, 0xd9c7a3, 0x7f9aa6, 0xa9b08c, 0xc4a0a0];
    for (let i = -4; i <= 4; i++) { const h = 5 + ((i * 7 + 40) % 5); box(7.4, h, 6, cols[(i + 10) % 5], i * 7.6, h / 2, -18); for (let k = 0; k < 3; k++) box(1.2, 1.4, 0.1, 0x30434d, i * 7.6 - 2.2 + k * 2.2, 2.4, -14.96); }
    this.scene.add(unir(L));
    this.falsas = 0; this.cars = []; this.speed = byLevel(this.level, 4, 11); this.gap = byLevel(this.level, 3.5, 1.4); this.next = 1;
  }
  _spawn() {
    const a = this.rng() < 0.65, s = a ? this.side : -this.side, bike = this.rng() < 0.35, L = [], add = (geo, color, x, y, z) => L.push({ geo, color, x, y, z });
    if (bike) { for (const x of [-0.5, 0.5]) add(new THREE.TorusGeometry(0.33, 0.04, 6, 20), 0x222222, x, 0.35, 0); add(new THREE.BoxGeometry(1, 0.06, 0.06), 0xd9342b, 0, 0.6, 0); add(new THREE.CapsuleGeometry(0.2, 0.6, 4, 10), 0x257de0, 0, 1.2, 0); add(new THREE.SphereGeometry(0.15, 12, 10), 0xe0b090, 0, 1.8, 0); }
    else { const c = this.rng.pick([0xd9342b, 0x257de0, 0xf2f2f2, 0xf2b705, 0x2f8f5b]); add(new THREE.BoxGeometry(4, 0.7, 1.7), c, 0, 0.65, 0); add(new THREE.BoxGeometry(2.1, 0.6, 1.5), 0x25343c, 0, 1.3, 0); for (const x of [-1.2, 1.2]) for (const z of [-0.85, 0.85]) add(new THREE.CylinderGeometry(0.33, 0.33, 0.2, 14).rotateX(Math.PI / 2), 0x111111, x, 0.33, z); }
    const g = unir(L); g.position.set(s * 17, 0, s > 0 ? -9.5 : -6.5); this.scene.add(g);
    this.cars.push({ g, s, k: a ? 'a' : 's', t: 0, seen: false, v: this.speed * (bike ? 0.7 : 1) });
  }
  tick(dt) {
    // De a uno: así cada respuesta corresponde a un solo vehículo
    if (!this.cars.length) { if (this.t >= this.limit) return this.finish(); this.next -= dt; if (this.next <= 0) { this._spawn(); this.next = this.gap * this.rng.range(0.6, 1.3); } }
    for (const c of [...this.cars]) {
      c.t += dt; c.g.position.x -= c.s * c.v * dt;
      if (!c.seen && c.g.position.x * c.s < 1) { c.seen = true; this.log.push({ side: c.k, hit: false }); this.snd.bad(); } // llegó al frente sin aviso
      if (c.g.position.x * c.s < -20) { this.scene.remove(c.g); c.g.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); this.cars.splice(this.cars.indexOf(c), 1); }
    }
  }
  press() {
    const c = this.cars.find((x) => !x.seen);
    if (!c || c.t < 0.15) { this.falsas++; this.snd.bad(); return; }
    c.seen = true; this.log.push({ side: c.k, hit: true, rt: c.t }); this.snd.ok();
  }
  result() { return this.bySide(); }
}
