// Conduce la sesión: consigna, cuenta regresiva, prueba o ejercicio, resultado, descanso y guardado.
import * as THREE from 'three';
import { Panel, board, rr, FONT, COL } from './engine/ui3d.js';
import { V } from './voz/frases.js';
import { CATALOGO } from './tasks/catalogo.js';
import { abrirMenu } from './menu.js';
import { FONDO } from './tasks/medir.js';
import { todaySession, initialEval, needsInitial } from './core/plan.js';

const NOCHE = new THREE.Color(0x172930), DIA = new THREE.Color(0xa9c3cf);
const ESCALA = ['Nada', 'Un poco', 'Bastante', 'Mucho'];

export class App {
  constructor({ xr, snd, store, onChange }) {
    Object.assign(this, { xr, snd, store, onChange }); this.phase = 'libre'; this.queue = []; this.paused = false; this.panel = null; this.task = null;
    xr.scene.background = NOCHE.clone();
    this.cursor = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false })); this.cursor.renderOrder = 50; this.cursor.visible = false; xr.scene.add(this.cursor);
    xr.onPress = (ray) => this.press(ray); xr.onMenu = () => (this.paused ? this.resume() : this.pause()); xr.onHide = () => this.pause();
  }
  get side() { return this.store.data.perfil.lado; }
  get running() { return this.phase !== 'libre'; }
  get offset() { return -this.side * 6; } // los carteles van corridos hacia el lado que sí ve

  // ---------- carteles ----------
  open(o) { this.close(); this.panel = new Panel(this.xr.stage, { az: this.offset, ...o }); if (o.decir) this.snd.say(o.decir); }
  close() { this.panel?.dispose(); this.panel = null; const a = this.adorno; if (a) { a.removeFromParent(); a.geometry.dispose(); a.material.map.dispose(); a.material.dispose(); this.adorno = null; } }
  notice(title, body, decir) { this.open({ title, body, decir }); }
  closeNotice() { this.close(); }
  hint(t) {
    if (this.hintM) { this.hintM.removeFromParent(); this.hintM.geometry.dispose(); this.hintM.material.map.dispose(); this.hintM.material.dispose(); this.hintM = null; }
    if (!t) return;
    this.hintM = board(-this.side * 4, -23, 34, 3.6, 2, (x, w, h) => { rr(x, 0, 0, w, h, 18, COL.panel); x.fillStyle = COL.ink; x.font = `700 44px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, w / 2, h / 2 + 2); }); this.xr.stage.add(this.hintM);
  }

  // ---------- sesión ----------
  start(items) {
    if (this.running) this.end();
    this.snd.unlock();
    this.queue = items.map((q) => ({ ...q })); this.i = -1; this.t0 = Date.now();
    this.ses = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, fecha: new Date().toISOString(), modo: this.xr.inVR ? 'vr' : 'pantalla', visor: this.xr.inVR ? navigator.userAgent.match(/Quest( \d\w*| Pro)?/)?.[0] || 'PC con lentes' : 'pantalla', items: [] };
    this.xr.recenter(); this.next();
  }
  startToday() { const d = this.store.data; this.start(needsInitial(d, this.xr.enQuest ? 'quest' : 'pc') ? initialEval() : todaySession(d)); }
  menu() {
    if (this.running || !this.xr.inVR) return;
    this.phase = 'libre'; this.env('noche'); abrirMenu(this);
  }
  get cur() { return this.queue[this.i]; }
  next() {
    this.i++; const q = this.cur; this.close(); this.hint(null);
    if (!q) return this.finishSession();
    this.env('noche');
    if (q.id === 'sintomas') this.survey(q.cuando);
    else if (q.id === 'descanso') {
      this.phase = 'descanso'; this.left = 45;
      this.open({ title: 'Descanso', body: 'Cerrá los ojos unos segundos y respirá tranquilo. Seguimos en 45 segundos, o cuando quieras.', buttons: [{ id: 'ya', text: 'Seguir ahora', primary: true }], decir: V.descanso });
      this.onBtn = () => this.next();
    } else {
      const c = CATALOGO[q.id]; this.phase = 'consigna';
      this.open({ title: c.nombre, body: c.guia, buttons: [{ id: 'ok', text: 'Empezar', primary: true }, { id: 'rep', text: 'Escuchar otra vez' }], decir: c.guia });
      this.onBtn = (b) => { if (b.id === 'rep') return this.snd.say(c.guia); this.close(); this.snd.hush(); this.phase = 'cuenta'; this.left = 3; this.notice('Mirá al frente', 'Empieza en 3 segundos.', V.frente); };
    }
    this.onChange();
  }
  launch() {
    const q = this.cur, c = CATALOGO[q.id], d = this.store.data; this.close();
    this.xr.recenter(); this.env(c.T.gris ? 'gris' : q.id === 'esquina' ? 'dia' : 'noche');
    q.nivel = c.tipo === 'ejercicio' ? d.niveles[q.id] || 1 : undefined;
    this.task = new c.T(this, { side: this.side, level: q.nivel || 1, minutes: q.minutos || 5, eye: d.ajustes.ojo, ...c.o }); this.phase = 'tarea'; this.task.begin(); this.xr.preparar(); this.onChange();
  }
  env(k) { this.xr.room.visible = k === 'noche'; this.xr.scene.background.copy(k === 'gris' ? FONDO : k === 'dia' ? DIA : NOCHE); }
  endTask(incompleta) {
    const t = this.task, q = this.cur, c = CATALOGO[q.id]; if (!t) return;
    const res = t.result(); t.dispose(); this.task = null; this.hint(null); this.close(); this.env('noche');
    const keep = q.id !== 'practica' && !(incompleta && t.t < 20) && Object.keys(res).length;
    if (keep) {
      this.store.addItem(this.ses, { tipo: c.tipo, id: q.id, hora: new Date().toISOString(), lado: this.side, ...(q.nivel ? { nivel: q.nivel } : {}), segundos: Math.round(t.t), ...(this.xr.perdidos === null ? {} : { perdidos: Math.round(this.xr.perdidos * 10) / 10, hz: this.xr.sess?.frameRate }), ...(incompleta ? { incompleta: true } : {}), res });
      if (c.tipo === 'ejercicio' && !incompleta && this.ses.modo === 'vr') this.store.data.niveles[q.id] = res.nivelSiguiente;
      this.store.save();
    }
    return { res, c, q };
  }
  taskDone() {
    const { res, c, q } = this.endTask(false); this.phase = 'resultado';
    let body, decir, buttons = [{ id: 'ok', text: 'Seguir', primary: true }];
    if (q.id === 'practica') {
      const mal = res.respuestas < 5; decir = mal ? V.practicaMal : V.practicaBien; body = mal ? 'Se vieron pocas luces. Conviene practicar otra vez antes de medir.' : 'Muy bien. Ahora viene la medición de verdad.';
      buttons = mal ? [{ id: 'otra', text: 'Practicar otra vez', primary: true }, { id: 'ok', text: 'Seguir igual' }] : buttons;
    } else if (c.tipo === 'medicion') { decir = res.confiable === false ? V.dudosa : V.guardada; body = res.confiable === false ? 'La medición quedó guardada, pero marcada como poco confiable: ' + res.motivos.join(' y ') + '.' : 'La medición quedó guardada.'; }
    else { decir = res.nivelSiguiente > q.nivel ? V.sube : res.nivelSiguiente < q.nivel ? V.baja : V.igual; body = `${res.aciertos === null ? '' : `Aciertos: ${Math.round(res.aciertos)} %. `}${res.nivelSiguiente > q.nivel ? `¡La próxima vez pasás al nivel ${res.nivelSiguiente}!` : res.nivelSiguiente < q.nivel ? 'La próxima vez va a ser un poco más fácil.' : `Seguís en el nivel ${q.nivel}.`}`; }
    this.open({ title: 'Listo: ' + c.nombre, body, buttons, decir }); this.onBtn = (b) => { if (b.id === 'otra') this.i--; this.next(); }; this.onChange();
  }
  survey(cuando) {
    this.phase = 'preguntas'; const r = {}, d = cuando === 'despues';
    const Q = [
      ...(d ? [] : [['nuevo', '¿Hoy hay algo nuevo o que empeoró de golpe?', 'Por ejemplo: ver mucho peor, debilidad, dificultad para hablar o un dolor de cabeza muy fuerte.', ['No, todo igual', 'Sí']]]),
      ['mareo', d ? '¿Te mareaste?' : '¿Estás mareado?', '', ESCALA], ['cansancio', '¿Estás cansado?', '', ESCALA],
    ];
    const ask = (i) => {
      if (i === Q.length) { this.store.addItem(this.ses, { tipo: 'sintomas', id: cuando, hora: new Date().toISOString(), res: r }); return !d && r.mareo >= 2 ? this.stopFor('Mejor otro día', 'Con mareo no conviene usar los lentes. Descansá y probá mañana.', V.otroDia) : this.next(); }
      const [k, title, body, ops] = Q[i]; this.open({ title, body, buttons: ops.map((text, v) => ({ id: v, text })), cols: ops.length > 2 ? 2 : 1, decir: k === 'nuevo' ? V.nuevo : k === 'cansancio' ? V.cansancio : d ? V.mareoDespues : V.mareoAntes });
      this.onBtn = (b) => { r[k] = b.id; if (k === 'nuevo' && b.id === 1) { this.store.addItem(this.ses, { tipo: 'sintomas', id: cuando, hora: new Date().toISOString(), res: r }); return this.stopFor('No sigas con la sesión', 'Puede ser una urgencia. Sacate los lentes y llamá ahora a emergencias: 107 en Argentina, o el número de tu zona.', V.urgencia); } ask(i + 1); };
    };
    ask(0); this.onChange();
  }
  stopFor(title, body, decir) { this.queue.length = this.i + 1; this.phase = 'aviso'; this.open({ title, body, buttons: [{ id: 'ok', text: 'Terminar', primary: true }], decir }); this.onBtn = () => this.next(); this.onChange(); }
  finishSession() {
    const fin = this.ses.items.find((i) => i.id === 'despues'), malo = fin && (fin.res.mareo >= 2 || fin.res.cansancio >= 3);
    const algo = this.ses.items.some((i) => i.tipo !== 'sintomas');
    this.phase = 'fin'; this.open({ title: algo ? '¡Terminaste por hoy!' : 'Sesión terminada', body: malo ? 'Descansá sentado unos minutos antes de levantarte. La próxima sesión conviene que sea más corta.' : 'Quedate sentado un momento antes de levantarte.', buttons: [{ id: 'ok', text: 'Cerrar', primary: true }], decir: V.fin });
    this.onBtn = () => this.end(); this.onChange();
  }
  /** Corta en cualquier momento y guarda lo hecho. */
  end() {
    this.cuidarFluidez();
    if (this.task) this.endTask(true);
    this.paused = false; this.snd.ctx?.resume(); this.snd.hush(); this.close(); this.pausePanel?.dispose(); this.pausePanel = null; this.hint(null); this.phase = 'libre'; this.queue = []; this.env('noche'); this.onChange('fin'); this.menu();
  }
  /** Si en los lentes solos se perdieron cuadros, la próxima sesión baja un poco la nitidez. Nunca cambia en medio de una sesión. */
  cuidarFluidez() {
    const a = this.store.data.ajustes, peor = Math.max(0, ...(this.ses?.items || []).map((i) => i.perdidos || 0));
    if (this.xr.enQuest && this.ses && !this.ses.revisada && peor > 3 && a.calidadQuest > 0.8) { a.calidadQuest = Math.round((a.calidadQuest - 0.1) * 10) / 10; this.xr.quality = a.calidadQuest; this.store.save(); }
    if (this.ses) Object.defineProperty(this.ses, 'revisada', { value: true, configurable: true });
  }
  medidor(dt) {
    if ((this._mt = (this._mt || 0) + dt) < 1) return; this._mt = 0;
    if (this.medM) { this.medM.removeFromParent(); this.medM.geometry.dispose(); this.medM.material.map.dispose(); this.medM.material.dispose(); this.medM = null; }
    if (!this.store.data.ajustes.medidor || !this.xr.inVR) return; const p = this.xr.perdidos;
    this.medM = board(0, -17, 18, 2.4, 1.6, (x, w, h) => { rr(x, 0, 0, w, h, 10, '#12303b'); x.fillStyle = '#fff'; x.font = `700 34px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(`${this.xr.fps} de ${this.xr.sess?.frameRate || '?'} Hz, perdidos ${p === null ? '…' : p.toFixed(1) + ' %'}`, w / 2, h / 2 + 2); }); this.xr.head.add(this.medM);
  }
  skip() { if (!this.running) return; if (this.paused) this.resume(); if (this.task) this.endTask(true); this.next(); }
  pause() {
    if (this.paused || !this.running) return; this.paused = true; this.task?.onPause?.(); this.snd.hush(); this.snd.ctx?.suspend();
    if (this.task) this.task.g.visible = this.task.h.visible = false; if (this.panel) this.panel.g.visible = false; if (this.hintM) this.hintM.visible = false;
    this.xr.recenter(); this.env('noche');
    this.pausePanel = new Panel(this.xr.stage, { az: this.offset, title: 'Pausa', body: 'Tomate el tiempo que necesites.', buttons: [{ id: 'seguir', text: 'Seguir', primary: true }, { id: 'saltar', text: 'Pasar a lo siguiente' }, { id: 'fin', text: 'Terminar por hoy' }] }); this.onChange();
  }
  resume() {
    if (!this.paused) return; this.paused = false; this.snd.ctx?.resume(); this.pausePanel?.dispose(); this.pausePanel = null; this.xr.recenter();
    if (this.task) { this.task.g.visible = this.task.h.visible = true; const c = this.cur; this.env(CATALOGO[c.id].T.gris ? 'gris' : c.id === 'esquina' ? 'dia' : 'noche'); } if (this.panel) this.panel.g.visible = true; if (this.hintM) this.hintM.visible = true; this.onChange();
  }

  // ---------- por cuadro ----------
  press(ray) {
    if (!this.paused && this.snd.ctx?.state !== 'running') this.snd.unlock(); // abierta desde el ícono, el audio recién se habilita al primer gatillo
    if (this.paused) { const b = this.pausePanel.hit(ray); if (b?.id === 'seguir') this.resume(); else if (b?.id === 'saltar') this.skip(); else if (b?.id === 'fin') this.end(); return; }
    if (this.phase === 'tarea') return this.task.press(ray);
    const b = this.panel?.hit(ray); if (b) { this.snd.tick(); const f = this.onBtn; f?.(b); }
  }
  update(dt) {
    this.medidor(dt); this.snd.listener(this.xr.headPos, this.xr.headQuat);
    const T = this.phase === 'tarea' && !this.paused, ptr = !T || CATALOGO[this.cur.id].T.rays; this.xr.showRays = ptr;
    const p = this.paused ? this.pausePanel : this.panel, ray = ptr && (p || T) ? this.xr.pointer() : null; if (p && ray) p.hover(ray);
    this.cursor.visible = !!ray && (this.xr.inVR || T);
    if (this.cursor.visible) { const s = new THREE.Sphere(this.xr.stage.position, 1.95), q = this._cur ||= new THREE.Vector3(); const hit = farHit(ray, s, q); this.cursor.visible = hit; if (hit) { this.cursor.position.copy(q); for (const c of this.xr.ctrls) if (c === this.xr.active) c.userData.ray.scale.z = ray.origin.distanceTo(q); } }
    if (this.paused) return;
    if (T) { this.task.update(dt); if (this.task?.done) this.taskDone(); return; }
    if (this.phase === 'cuenta' && (this.left -= dt) <= 0) this.launch();
    if (this.phase === 'descanso' && (this.left -= dt) <= 0) this.next();
  }
}
function farHit(ray, s, out) { const o = ray.origin.clone().sub(s.center), b = o.dot(ray.direction), d = b * b - o.lengthSq() + s.radius ** 2; if (d < 0) return false; ray.at(-b + Math.sqrt(d), out); return true; }
