// Seguir la esfera: seguimiento de objetos múltiples con sonido espacial (protocolo 3D-MOT-IVR de Daibert-Nido, Reber y col.).
import * as THREE from 'three';
import { Task, byLevel } from './base.js';
import { dir, sep, sizeAt } from '../core/angles.js';
const R = 3, OR = new THREE.Color(0xff8a2a), AZ = new THREE.Color(0x2f8bff), OK = new THREE.Color(0x35c46a);
export class Esferas extends Task {
  static rays = true;
  begin() {
    const lv = this.level; this.n = lv < 3 ? 5 : lv < 6 ? 6 : 8; this.k = lv >= 7 ? 2 : 1; this.dur = byLevel(lv, 10, 20); this.speed = byLevel(lv, 8, 45); this.maxSpeed = 0; this.trials = [];
    const geo = new THREE.SphereGeometry(sizeAt(byLevel(lv, 3, 1.8), R) / 2, 24, 16);
    this.s = Array.from({ length: this.n }, () => { const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: OR.clone() })); this.g.add(m); return { m }; });
    this.halo = new THREE.Mesh(new THREE.RingGeometry(sizeAt(3.6, R) / 2, sizeAt(4.2, R) / 2, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })); this.halo.visible = false; this.g.add(this.halo); this.new();
  }
  new() {
    // La caja se corre hacia el lado afectado para que los objetos lo atraviesen seguido
    const c = this.side * 6; this.box = { a0: c - 34, a1: c + 34, e0: -20, e1: 20 };
    const put = []; for (const s of this.s) { do { s.az = this.rng.range(this.box.a0, this.box.a1); s.el = this.rng.range(this.box.e0, this.box.e1); } while (put.some((p) => sep([p.az, p.el], [s.az, s.el]) < 7)); put.push(s); const h = this.rng.range(0, Math.PI * 2); s.vx = Math.cos(h); s.vy = Math.sin(h); s.t = false; s.sel = false; s.m.material.color.copy(OR); this.pos(s); }
    this.s.slice(0, this.k).forEach((s) => { s.t = true; s.m.material.color.copy(AZ); }); this.halo.visible = false; this.affT = 0; this.set('ver');
    this.snds = this.s.slice(0, this.k).map((s, i) => ({ s, f: this.snd.follow(i ? 330 : 220) }));
  }
  pos(s) { s.m.position.set(...dir(s.az, s.el, R)); }
  tick(dt) {
    if (this.state === 'ver' && this.st > 3) { for (const s of this.s) s.m.material.color.copy(OR); this.set('mover'); }
    if (this.state === 'mover') {
      const v = this.speed * dt, b = this.box;
      for (const s of this.s) {
        s.az += s.vx * v; s.el += s.vy * v;
        if (s.az < b.a0 || s.az > b.a1) { s.vx = Math.abs(s.vx) * (s.az < b.a0 ? 1 : -1); s.az = Math.min(b.a1, Math.max(b.a0, s.az)); }
        if (s.el < b.e0 || s.el > b.e1) { s.vy = Math.abs(s.vy) * (s.el < b.e0 ? 1 : -1); s.el = Math.min(b.e1, Math.max(b.e0, s.el)); }
      }
      for (let i = 0; i < this.n; i++) for (let j = i + 1; j < this.n; j++) { const p = this.s[i], q = this.s[j], dx = q.az - p.az, dy = q.el - p.el, d = Math.hypot(dx, dy); if (d < 3.4 && (q.vx - p.vx) * dx + (q.vy - p.vy) * dy < 0) { [p.vx, q.vx] = [q.vx, p.vx]; [p.vy, q.vy] = [q.vy, p.vy]; } }
      for (const s of this.s) this.pos(s);
      if (this.s[0].az * this.side > 0) this.affT += dt;
      for (const x of this.snds) x.f.move(this.xr.stage.localToWorld(x.s.m.position.clone()));
      if (this.st > this.dur) { this.cleanup(); this.picks = 0; this.good = 0; this.set('elegir'); this.app.hint(this.k > 1 ? 'Señalá las 2 esferas que eran azules' : 'Señalá la esfera que era azul'); }
    }
    if (this.state === 'elegir' && this.st > 20) this.end();
    if (this.state === 'fin' && this.st > 1.8) { if (this.t >= this.limit) this.finish(); else this.new(); }
  }
  press(ray) {
    if (this.state !== 'elegir' || this.st < 0.3) return; const a = this.aim(ray, R); if (!a) return;
    const it = this.s.filter((s) => !s.sel).map((s) => [sep([s.az, s.el], a), s]).sort((x, y) => x[0] - y[0])[0]; if (!it || it[0] > 4) return;
    it[1].sel = true; it[1].m.material.color.set(it[1].t ? OK : 0xe5564f); if (it[1].t) { this.good++; this.snd.ok(); } else this.snd.bad();
    if (++this.picks >= this.k) this.end();
  }
  end() {
    const ok = this.good === this.k; this.trials.push(ok); if (ok) this.maxSpeed = Math.max(this.maxSpeed, this.speed);
    this.log.push({ side: this.affT > this.st0() / 2 ? 'a' : 's', hit: ok }); this.speed = Math.min(90, Math.max(4, this.speed * (ok ? 1.12 : 0.85)));
    for (const s of this.s) if (s.t) s.m.material.color.copy(OK); this.app.hint(null); this.set('fin');
  }
  st0() { return this.dur; }
  cleanup() { for (const x of this.snds || []) x.f.stop(); this.snds = []; }
  result() { return this.bySide({ velocidadMax: Math.round(this.maxSpeed) }); }
}
