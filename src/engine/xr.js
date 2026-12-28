// Dibujo, sesión VR, controles y vista de la PC. Basado en plant-vr-viewer (misma forma de abrir la sesión por Air Link).
import * as THREE from 'three';
import { toAzEl } from '../core/angles.js';

export class XR {
  constructor({ mount, log, onState }) {
    this.log = log; this.onState = onState;
    const canvas = document.createElement('canvas');
    // Contexto "apto para VR" y en la placa de alto rendimiento desde el inicio
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance', xrCompatible: true });
    if (!gl) throw new Error('Este navegador no puede dibujar en 3D (falta WebGL 2)');
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: true });
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    r.xr.enabled = true; r.xr.setReferenceSpaceType('local-floor');
    mount.appendChild(canvas); this.canvas = canvas; this.mount = mount;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, 1, 0.05, 200);
    this.camera.position.set(0, 1.3, 0); this.camera.rotation.order = 'YXZ';
    this.rig = new THREE.Group(); this.rig.add(this.camera); this.scene.add(this.rig);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8893a0, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(0.4, 1, 0.6); this.scene.add(sun);

    /** Fijo a la cabeza: solo para la campimetría. */
    this.head = new THREE.Group(); this.camera.add(this.head);
    /** Fijo al mundo, centrado en la cabeza al recentrar: ejercicios y carteles. */
    this.stage = new THREE.Group(); this.stage.position.copy(this.camera.position); this.scene.add(this.stage);
    this.room = makeRoom(); this.scene.add(this.room);

    this.spect = new THREE.PerspectiveCamera(75, 1, 0.05, 200); this.spect.layers.enable(1); this.spect.layers.enable(2);
    this.enQuest = /Quest/.test(navigator.userAgent); this.rend = { total: 0, perdidos: 0 }; this.mirror = true; this.sess = null; this.pending = false; this.quality = 0.8;
    this.headPos = new THREE.Vector3(0, 1.3, 0); this.headQuat = new THREE.Quaternion();
    this.presses = []; this.onPress = null; this.onMenu = null; this.fps = 0;
    this._controllers(); this._mouse();
    new ResizeObserver(() => this.resize()).observe(mount); this.resize();
    canvas.addEventListener('webglcontextlost', () => log('Se perdió el contexto gráfico'));
    r.xr.addEventListener('sessionstart', () => { log('Sesión VR iniciada'); this._first = true; this.needRecenter = 3; onState('vr'); });
    r.xr.addEventListener('sessionend', () => {
      log('Sesión VR terminada'); this.sess = null;
      this.camera.position.set(0, 1.3, 0); this.camera.quaternion.identity(); this.camera.fov = 75;
      this.resize(); this.syncHead(); this.recenter(); onState('listo');
    });
  }
  get inVR() { return this.renderer.xr.isPresenting; }
  resize() {
    const w = this.mount.clientWidth || 1, h = this.mount.clientHeight || 1;
    this.w = w; this.h = h;
    if (!this.inVR) { this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  }
  async detect() {
    if (!navigator.xr) { this.log('Este navegador no tiene WebXR'); return this.onState('sin-webxr'); }
    try {
      const ok = await navigator.xr.isSessionSupported('immersive-vr');
      this.log(ok ? 'Lentes VR detectados' : 'No se detectan lentes VR (¿Link conectado?)');
      if (!this.inVR) this.onState(ok ? 'listo' : 'sin-lentes');
    } catch (e) { this.log('Error al buscar lentes: ' + e.message); this.onState('sin-lentes'); }
  }
  async enter() {
    if (this.sess || this.pending) return !!this.sess;
    this.pending = true; this.onState('abriendo');
    try {
      const s = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] });
      this.sess = s;
      // Lentes sacados o menú de Meta abierto: se pausa solo
      s.addEventListener('visibilitychange', () => { if (s.visibilityState !== 'visible') this.onHide?.(); });
      this.renderer.xr.setFramebufferScaleFactor(this.quality);
      // three.js baja la nitidez de los bordes por defecto. Acá los bordes son justo lo que se mide: nitidez pareja
      this.renderer.xr.setFoveation(0);
      await this.renderer.xr.setSession(s);
      // 90 cuadros por segundo si el visor los ofrece
      const F = [...(s.supportedFrameRates || [])].filter((x) => x <= 90); if (F.length && s.updateTargetFrameRate) await s.updateTargetFrameRate(Math.max(...F)).catch((e) => this.log('No se pudo fijar la frecuencia: ' + e.message));
      this.log(`Sesión a ${s.frameRate || '?'} Hz, nitidez ${this.quality}`);
      return true;
    } catch (e) { this.sess = null; this.log('No se pudo abrir la sesión VR: ' + (e?.message || e)); this.onState('error', e?.message); return false; } finally { this.pending = false; }
  }
  exit() { this.sess?.end(); }

  _controllers() {
    this.ctrls = [0, 1].map((i) => {
      const c = this.renderer.xr.getController(i), grip = this.renderer.xr.getControllerGrip(i);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.11, 16).rotateX(Math.PI / 2 - 0.5), new THREE.MeshLambertMaterial({ color: 0x2b3a42 }));
      body.position.set(0, -0.01, 0.03); grip.add(body);
      const ray = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 1, 6).rotateX(Math.PI / 2).translate(0, 0, -0.5), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 }));
      ray.scale.z = 3; c.add(ray); c.userData.ray = ray;
      this.rig.add(c, grip); c.userData.grip = grip; c.visible = grip.visible = false;
      c.addEventListener('connected', (e) => { c.userData.src = e.data; });
      c.addEventListener('disconnected', () => { c.userData.src = null; });
      c.addEventListener('selectstart', () => { this.active = c; this._press(); });
      c.userData.prev = [];
      return c;
    });
    this.active = this.ctrls[1]; this.showRays = true;
  }
  _press() { this.onPress?.(this.pointer()); }
  /** Botones además del gatillo: A y X también responden; B e Y abren la pausa. */
  _poll() {
    for (const c of this.ctrls) {
      const g = c.userData.src?.gamepad; if (!g) continue;
      const now = g.buttons.map((b) => b.pressed), prev = c.userData.prev;
      if (now[4] && !prev[4]) { this.active = c; this._press(); }
      if (now[5] && !prev[5]) this.onMenu?.();
      c.userData.prev = now;
      c.userData.ray.visible = this.showRays; c.userData.grip.children[0].visible = this.showRays;
    }
  }
  _mouse() {
    const ndc = this.ndc = new THREE.Vector2(0, 0), el = this.canvas; let drag = null;
    const set = (e) => { const b = el.getBoundingClientRect(); ndc.set(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2); };
    el.addEventListener('pointermove', (e) => { set(e); if (drag) { this.look((drag[0] - e.clientX) * 0.15, (e.clientY - drag[1]) * -0.15); drag = [e.clientX, e.clientY]; } });
    el.addEventListener('pointerdown', (e) => { set(e); if (this.inVR) return; if (e.button === 2) { drag = [e.clientX, e.clientY]; el.setPointerCapture(e.pointerId); } else if (e.button === 0) this._press(); });
    el.addEventListener('pointerup', () => { drag = null; });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  look(dyaw, dpitch) {
    if (this.inVR) return;
    const r = this.camera.rotation; r.y = Math.max(-1.4, Math.min(1.4, r.y + dyaw * Math.PI / 180)); r.x = Math.max(-0.8, Math.min(0.8, r.x + dpitch * Math.PI / 180));
    this.syncHead();
  }
  /** Rayo del puntero en coordenadas del escenario: { origin, dir, az, el }. */
  pointer() {
    const o = new THREE.Vector3(), d = new THREE.Vector3(0, 0, -1);
    if (this.inVR) { const m = this.active.matrixWorld; o.setFromMatrixPosition(m); d.transformDirection(m); }
    else { const rc = new THREE.Raycaster(); rc.setFromCamera(this.ndc, this.camera); o.copy(rc.ray.origin); d.copy(rc.ray.direction); }
    return new THREE.Ray(o, d);
  }
  syncHead() { this.camera.updateWorldMatrix(true, false); this.camera.matrixWorld.decompose(this.headPos, this.headQuat, new THREE.Vector3()); }
  /** Dirección de la cara respecto del escenario, en grados. */
  headAzEl() {
    const d = new THREE.Vector3(0, 0, -1).applyQuaternion(this.headQuat).applyQuaternion(this.stage.quaternion.clone().invert());
    return toAzEl([d.x, d.y, d.z]);
  }
  recenter() {
    const d = new THREE.Vector3(0, 0, -1).applyQuaternion(this.headQuat);
    this.stage.position.copy(this.headPos); this.stage.rotation.set(0, Math.atan2(-d.x, -d.z), 0); this.stage.updateMatrixWorld(true);
    this.room.position.set(this.headPos.x, 0, this.headPos.z); this.room.rotation.y = this.stage.rotation.y;
  }
  /** Límites reales del visor en tangentes, por ojo. Permite no tomar como "no visto" lo que el lente no llega a mostrar. */
  frusta() {
    const cams = this.inVR ? this.renderer.xr.getCamera().cameras : [this.camera];
    return cams.map((c) => { const e = c.projectionMatrix.elements; return { l: (e[8] - 1) / e[0], r: (e[8] + 1) / e[0], b: (e[9] - 1) / e[5], t: (e[9] + 1) / e[5] }; });
  }
  inView(az, el, margin = 2, eye = -1) {
    const R = Math.PI / 180, fr = this.frusta(), z = Math.cos(az * R) * Math.cos(el * R); if (z <= 0.05) return false;
    const x = (Math.sin(az * R) * Math.cos(el * R)) / z, y = Math.sin(el * R) / z, m = Math.tan(margin * R);
    return fr.some((f, i) => (eye < 0 || fr.length < 2 || i === eye) && x > f.l + m * (1 + x * x) && x < f.r - m * (1 + x * x) && y > f.b + m && y < f.t - m);
  }
  start(update) {
    let last = 0, n = 0, t0 = 0;
    this.renderer.setAnimationLoop((t) => {
      const real = last ? (t - last) / 1000 : 0, dt = Math.min(real, 0.1), hz = this.inVR && this.sess?.frameRate; last = t;
      if (hz && real > 0 && real < 1) { const n = Math.max(1, Math.round(real * hz)); this.rend.total += n; this.rend.perdidos += n - 1; }
      this.frame(dt, update);
      n++; if (t - t0 > 1000) { this.fps = Math.round((n * 1000) / (t - t0)); n = 0; t0 = t; }
    });
  }
  frame(dt, update) {
    if (this.inVR) {
      this.syncHead(); this._poll();
      if (this.needRecenter && --this.needRecenter === 0) this.recenter();
    }
    update(dt);
    if (!this.inVR && !document.body.classList.contains('run')) return; // el panel tapa todo: no gastar placa
    this.renderer.render(this.scene, this.camera);
    if (this.inVR && this.mirror && !this.enQuest) this._spectator();
  }
  /** Compila los sombreadores antes de empezar: el primer destello no puede llegar tarde. */
  preparar() { this.renderer.compile(this.scene, this.camera); this.rend = { total: 0, perdidos: 0 }; }
  /** Cuadros perdidos, en %. null si el visor no informa su frecuencia. */
  get perdidos() { return this.rend.total > 90 ? (100 * this.rend.perdidos) / this.rend.total : null; }
  _spectator() {
    if ((this._sf = (this._sf || 0) + 1) & 1) return; // la mitad de los cuadros alcanza para la PC
    const r = this.renderer, s = this.spect, cv = this.canvas;
    s.position.copy(this.headPos); s.quaternion.slerp(this.headQuat, 0.35);
    s.aspect = this.w / this.h; s.updateProjectionMatrix(); s.updateMatrixWorld();
    // Lo que va pegado a la cabeza se dibuja donde lo ve el paciente, aunque la vista de la PC esté suavizada
    if (this.head.children.length) { s.quaternion.copy(this.headQuat); s.updateMatrixWorld(); }
    const target = r.getRenderTarget();
    r.xr.enabled = false; r.setRenderTarget(null); r.setViewport?.(0, 0, cv.width / r.getPixelRatio(), cv.height / r.getPixelRatio());
    r.render(this.scene, s);
    r.setRenderTarget(target); r.xr.enabled = true;
  }
}

/** Ambiente tranquilo con piso y horizonte quietos: dan referencia y evitan mareo. */
function makeRoom() {
  const g = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x24363f }));
  const grid = new THREE.GridHelper(40, 40, 0x4a626d, 0x355059); grid.position.y = 0.003;
  g.add(floor, grid); return g;
}
export function clearGroup(g) {
  for (const c of [...g.children]) {
    g.remove(c);
    c.traverse((o) => { if (o.userData.shared) return; o.geometry?.dispose(); for (const m of [o.material].flat()) { m?.map?.dispose(); m?.dispose(); } });
  }
}
