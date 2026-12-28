// Sonido ubicado en el espacio (HRTF) y voz que lee las consignas.
import { dir } from '../core/angles.js';
import { Vector3 } from 'three';
import CLIPS from '../voz/clips.json';

export class Sound {
  constructor() { this.voz = true; this.on = true; this.clips = {}; this.hablando = []; this.turno = 0; this.salida = null; this.salidas = []; }
  /** Los navegadores solo dejan abrir el audio después de un clic. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const c = this.ctx = new AC({ latencyHint: 'interactive' });
      this.out = c.createDynamicsCompressor(); this.out.connect(c.destination);
      this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }
  listener(pos, quat) {
    if (!this.ctx) return;
    const l = this.ctx.listener, f = new Vector3(0, 0, -1).applyQuaternion(quat), u = new Vector3(0, 1, 0).applyQuaternion(quat);
    if (l.positionX) { const t = this.ctx.currentTime; for (const [k, v] of [['positionX', pos.x], ['positionY', pos.y], ['positionZ', pos.z], ['forwardX', f.x], ['forwardY', f.y], ['forwardZ', f.z], ['upX', u.x], ['upY', u.y], ['upZ', u.z]]) l[k].setValueAtTime(v, t); }
    else { l.setPosition(pos.x, pos.y, pos.z); l.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z); }
  }
  _panner(p) { const n = this.ctx.createPanner(); n.panningModel = 'HRTF'; n.distanceModel = 'linear'; n.rolloffFactor = 0; n.positionX.value = p.x; n.positionY.value = p.y; n.positionZ.value = p.z; n.connect(this.out); return n; }
  _env(gain, t, dur, vol) { gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(vol, t + 0.005); gain.gain.setValueAtTime(vol, t + Math.max(0.006, dur - 0.01)); gain.gain.linearRampToValueAtTime(0, t + dur); }
  /** Golpe de ruido blanco desde una dirección del escenario, como en el entrenamiento audiovisual clásico. */
  burst(stage, az, el, dur = 0.1, vol = 0.35) {
    if (!this.ctx || !this.on) return;
    const p = stage.localToWorld(new Vector3(...dir(az, el, 2))), t = this.ctx.currentTime, s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = this.noise; this._env(g, t, dur, vol); s.connect(g).connect(this._panner(p)); s.start(t, Math.random() * 0.5, dur + 0.02);
  }
  /** Tono continuo que acompaña a un objeto en movimiento. */
  follow(freq = 220, vol = 0.12) {
    if (!this.ctx || !this.on) return { move() {}, stop() {} };
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), p = this._panner(new Vector3(0, 0, -2));
    o.type = 'triangle'; o.frequency.value = freq; g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(vol, c.currentTime + 0.1); o.connect(g).connect(p); o.start();
    return { move: (v) => { const t = c.currentTime; p.positionX.setTargetAtTime(v.x, t, 0.01); p.positionY.setTargetAtTime(v.y, t, 0.01); p.positionZ.setTargetAtTime(v.z, t, 0.01); }, stop: () => { g.gain.cancelScheduledValues(c.currentTime); g.gain.setTargetAtTime(0, c.currentTime, 0.05); o.stop(c.currentTime + 0.4); } };
  }
  _beep(freqs, vol = 0.12) {
    if (!this.ctx || !this.on) return;
    freqs.forEach((f, i) => { const t = this.ctx.currentTime + i * 0.09, o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.frequency.value = f; this._env(g, t, 0.09, vol); o.connect(g).connect(this.out); o.start(t); o.stop(t + 0.1); });
  }
  ok() { this._beep([660, 880]); }
  bad() { this._beep([220], 0.1); }
  tick() { this._beep([520], 0.07); }
  /**
   * Voz grabada, que suena por la misma salida que el resto. La voz del navegador queda solo de reserva:
   * siempre sale por el dispositivo predeterminado de Windows y no se puede mandar a los lentes.
   */
  async say(...frases) {
    this.hush(); if (!this.voz) return; const turno = this.turno;
    if (this.ctx && frases.every((f) => CLIPS[f])) {
      try {
        const B = await Promise.all(frases.map((f) => this._clip(f))); if (turno !== this.turno) return; // ya se pidió otra cosa
        let t = this.ctx.currentTime + 0.05; this.hablando = B.map((b) => { const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.out); s.start(t); t += b.duration + 0.15; return s; }); return;
      } catch { /* sigue con la voz del navegador */ }
    }
    if (!window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(frases.join(' ')), vs = speechSynthesis.getVoices().filter((v) => v.lang.startsWith('es'));
    u.lang = 'es-AR'; u.voice = vs.find((v) => /es[-_]AR/.test(v.lang)) || vs[0] || null; u.rate = 0.95; speechSynthesis.speak(u);
  }
  /** Segundos que dura una frase grabada (mp3 a 40 kbps constantes). */
  duracion(f) { return CLIPS[f] ? (CLIPS[f].length * 0.75 * 8) / 40000 : 4; }
  _clip(f) { return this.clips[f] ||= this.ctx.decodeAudioData(Uint8Array.from(atob(CLIPS[f]), (c) => c.charCodeAt(0)).buffer); }
  hush() { this.turno++; for (const s of this.hablando) try { s.stop(); } catch { /* ya terminó */ } this.hablando = []; window.speechSynthesis?.cancel(); }

  // ---------- por dónde suena ----------
  static get elegible() { return 'setSinkId' in (window.AudioContext?.prototype || {}) && !!navigator.mediaDevices?.enumerateDevices; }
  /**
   * Manda el sonido a los lentes. Chrome solo deja ver los nombres de los parlantes con permiso de micrófono:
   * se pide, se suelta en el acto y no se graba nada. pedir=false: solo si el permiso ya estaba dado.
   * Devuelve { ok, nombre } o { ok: false, motivo }.
   */
  async aLentes({ pedir = true, id } = {}) {
    if (!Sound.elegible) return { ok: false, motivo: 'navegador' };
    const listar = async () => (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audiooutput');
    let L = await listar();
    if (!L.some((d) => d.label)) {
      if (!pedir) return { ok: false, motivo: 'permiso' };
      try { (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach((t) => t.stop()); }
      catch (e) { return { ok: false, motivo: e.name === 'NotFoundError' ? 'sin-microfono' : 'permiso' }; }
      L = await listar();
    }
    this.salidas = L.filter((d) => !['default', 'communications'].includes(d.deviceId)).map((d) => ({ id: d.deviceId, nombre: d.label }));
    const d = id ? this.salidas.find((x) => x.id === id) : this.salidas.find((x) => /oculus|quest|meta\b/i.test(x.nombre));
    if (!d) return { ok: false, motivo: 'no-esta' };
    try { this.unlock(); await this.ctx.setSinkId(d.id); this.salida = d; return { ok: true, nombre: d.nombre }; } catch (e) { return { ok: false, motivo: 'error', detalle: e.message }; }
  }
  async aWindows() { try { await this.ctx?.setSinkId?.(''); } catch { /* ya estaba */ } this.salida = null; }
}
