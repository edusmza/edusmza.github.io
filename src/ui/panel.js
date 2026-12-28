// Pantalla de la PC: la usa quien acompaña.
import { fieldMap, mapLegend, isopter, trend, legend2, esc, n1 } from './charts.js';
import { CATALOGO, EJERCICIOS, MEDICIONES } from '../tasks/catalogo.js';
import { series, toCsv, emptyData } from '../core/store.js';
import { assess } from '../core/stats.js';
import { META, trainings, needsInitial, fullCheckDue, todaySession, initialEval, sessionsLast7 } from '../core/plan.js';
import { LISTA } from '../core/condiciones.js';
import { entornoActual } from '../core/store.js';
import { Sound } from '../engine/audio.js';
import { V } from '../voz/frases.js';
import { AYUDA } from './ayuda.js';

const $ = (s, r = document) => r.querySelector(s);
const fecha = (f, h) => new Date(f).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', ...(h ? { hour: '2-digit', minute: '2-digit' } : {}) });
const dia = (k) => { const d = new Date(k); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const MET = {
  campo: { id: ['rapida', 'completa'], t: 'Puntos vistos del lado afectado', a: 'vistoAfectado', s: 'vistoSano', max: 100, unit: ' %', minCh: 10, better: 1, exp: 'De todos los puntos de luz que se mostraron mirando fijo al centro, cuántos vio.' },
  limite: { id: ['rapida', 'completa'], t: 'Hasta dónde ve de corrido', a: 'limite', max: 40, unit: '°', minCh: 4, better: 1, exp: 'Grados desde el centro hacia el lado afectado. Los lentes muestran hasta unos 40°.' },
  demora: { id: ['exploracion'], t: 'Tiempo para encontrar una luz', a: 'demoraAfectado', s: 'demoraSano', k: 0.001, unit: ' s', minCh: 0.25, better: -1, exp: 'Moviendo ojos y cabeza. Menos es mejor.' },
};

export class Dashboard {
  constructor({ app, xr, store, snd, logs }) {
    Object.assign(this, { app, xr, store, snd, logs }); this.view = store.data.perfil.lista ? 'hoy' : 'inicio'; this.vr = 'buscando';
    this.root = $('#panel');
    document.addEventListener('click', (e) => { const b = e.target.closest('[data-go],[data-do]'); if (!b) return; if (b.dataset.go) { this.view = b.dataset.go; this.render(); this.root.scrollTop = 0; } else this.act(b.dataset.do, b.dataset.id, b); });
    document.addEventListener('change', (e) => { if (e.target.dataset.aj) this.setting(e.target); if (e.target.id === 'importar') this.importFile(e.target); if (e.target.id === 'salida') this.elegirSalida(e.target.value); });
    document.addEventListener('submit', (e) => { e.preventDefault(); if (e.target.id === 'alta') this.alta(e.target); });
    const tip = $('#tip');
    document.addEventListener('pointermove', (e) => { const t = e.target.closest?.('[data-tip]'); tip.hidden = !t; if (t) { tip.textContent = t.dataset.tip; tip.style.left = Math.min(innerWidth - tip.offsetWidth - 8, e.clientX + 14) + 'px'; tip.style.top = Math.max(4, e.clientY - 40) + 'px'; } });
    window.addEventListener('keydown', (e) => {
      if (!app.running || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      if (e.code === 'Space' && !xr.inVR) { e.preventDefault(); if (!e.repeat) xr._press(); } if (e.key === 'Escape') app.paused ? app.resume() : app.pause();
      if (!xr.inVR && e.key.startsWith('Arrow')) { e.preventDefault(); xr.look(e.key === 'ArrowLeft' ? 4 : e.key === 'ArrowRight' ? -4 : 0, e.key === 'ArrowUp' ? 3 : e.key === 'ArrowDown' ? -3 : 0); }
    });
  }
  get d() { return this.store.data; }
  get ladoTxt() { return this.d.perfil.lado < 0 ? 'izquierdo' : 'derecho'; }
  vrState(s) { this.vr = s; if (this.view === 'inicio' && this.d.perfil.lista) this.view = 'hoy'; // el alta se pudo hacer desde los lentes
    this.render(); }

  async act(a, id) {
    const { app, xr, store } = this;
    if (a === 'vr') { this.snd.unlock(); if (xr.inVR) xr.exit(); else if (this.lista()) await xr.enter(); }
    else if (a === 'hoy') { this.snd.unlock(); if (!this.lista()) return; if (!xr.inVR && !(await xr.enter())) return; app.startToday(); }
    else if (a === 'inicial' || a === 'una') { this.snd.unlock(); if (!this.lista()) return; if (!xr.inVR && !(await xr.enter())) return; app.start(a === 'inicial' ? initialEval() : [{ id, minutos: 5 }]); }
    else if (a === 'demo') { if (xr.inVR) return; app.start([{ id, minutos: 3 }]); }
    else if (a === 'pausa') app.paused ? app.resume() : app.pause();
    else if (a === 'saltar') app.skip(); else if (a === 'centrar') xr.recenter(); else if (a === 'terminar') app.end();
    else if (a === 'respaldo') this.download(`campo-vr-respaldo-${dia(Date.now())}.json`, JSON.stringify(this.d, null, 1), 'application/json');
    else if (a === 'csv') this.download(`campo-vr-datos-${dia(Date.now())}.csv`, toCsv(this.d), 'text/csv');
    else if (a === 'imprimir') window.print();
    else if (a === 'borrar') { if (this.borrar !== id) { this.borrar = id; this.render(); } else { this.borrar = null; store.deleteSession(id); this.render(); } }
    else if (a === 'sonido') { this.snd.unlock(); this.probarSonido(); }
    else if (a === 'lentes') { const r = await this.snd.aLentes(); this.d.ajustes.salida = r.ok ? 'lentes' : 'windows'; store.save(); this.avisoSnd = r; if (r.ok) this.probarSonido(); this.render(); }
    else if (a === 'windows') { await this.snd.aWindows(); this.d.ajustes.salida = 'windows'; this.avisoSnd = null; store.save(); this.render(); }
    else if (a === 'todo') { if (!this.seguro) { this.seguro = true; this.render(); } else { this.seguro = false; store.data = emptyData(); store.save(); this.view = 'inicio'; this.render(); } }
  }
  probarSonido() { const { snd, xr } = this; snd.say(V.prueba); clearTimeout(this.tS); this.tS = setTimeout(() => { snd.burst(xr.stage, -60, 0, 0.35); this.tS = setTimeout(() => snd.burst(xr.stage, 60, 0, 0.35), 1200); }, 1000 * (snd.duracion(V.prueba) + 0.6)); }
  /** Al abrir: si ya se había elegido y Chrome recuerda el permiso, se conecta solo. */
  async iniciarSonido() { if (this.d.ajustes.salida !== 'lentes') return; const r = await this.snd.aLentes({ pedir: false }); if (r.ok) this.avisoSnd = r; this.render(); }
  /** En el navegador de los propios Quest el sonido ya sale por los lentes. */
  get enQuest() { return this.xr.enQuest; }
  sonido() {
    if (this.enQuest) return ''; const s = this.snd.salida, f = this.avisoSnd && !this.avisoSnd.ok ? this.avisoSnd.motivo : null;
    const pasos = ' También se puede hacer desde Windows: clic en el parlante de la barra de tareas, flecha, y elegir <b>Oculus Virtual Audio Device</b>.';
    const err = { navegador: 'Este navegador no deja elegir la salida. Actualizá Chrome o Edge.' + pasos, permiso: 'Chrome no tiene permiso para ver los parlantes. Tocá el ícono a la izquierda de la dirección, permití el micrófono y probá otra vez. No se graba nada.' + pasos, 'sin-microfono': 'Windows no encuentra ningún micrófono, y Chrome lo necesita para mostrar los parlantes. Conectá los lentes por Air Link y probá otra vez.' + pasos, 'no-esta': 'No aparece el audio de los lentes. Conectá primero Air Link y probá otra vez, o elegilo en la lista de Ajustes.' + pasos, error: 'No se pudo usar esa salida.' + pasos }[f];
    return s ? `<p class="nota son"><b>Sonido en los lentes.</b> ${esc(s.nombre)}. <button class="link" data-do="sonido">Probar</button> <button class="link" data-do="windows">Volver a la salida de Windows</button></p>` : `<div class="son"><p class="nota"><b>El sonido sale por donde indica Windows,</b> que suele ser la PC.</p><button class="sec" data-do="lentes">Pasar el sonido a los lentes</button>${err ? `<p class="alerta" role="alert">${err}</p>` : '<p class="nota">Chrome va a pedir permiso de micrófono: es la única forma de ver los parlantes. No se graba nada.</p>'}</div>`;
  }
  lista() { if (this.d.perfil.lista) return true; this.view = 'inicio'; this.render(); return false; }
  setting(el) {
    const k = el.dataset.aj, v = el.type === 'checkbox' ? el.checked : el.type === 'number' || el.dataset.num ? Number(el.value) : el.value;
    if (k.startsWith('p.')) this.d.perfil[k.slice(2)] = v; else if (k.startsWith('n.')) this.d.niveles[k.slice(2)] = v; else this.d.ajustes[k] = v;
    this.store.save(); this.applySettings(); if (k === 'p.lado') this.render();
  }
  async elegirSalida(id) { if (id) { this.avisoSnd = await this.snd.aLentes({ id }); if (this.avisoSnd.ok) this.probarSonido(); } else await this.snd.aWindows(); this.d.ajustes.salida = this.snd.salida ? 'lentes' : 'windows'; this.store.save(); this.render(); }
  applySettings() { const a = this.d.ajustes; this.snd.voz = a.voz; this.snd.on = a.sonido; this.xr.quality = this.xr.enQuest ? a.calidadQuest : a.calidad; this.xr.mirror = a.espejo; document.body.dataset.lado = this.d.perfil.lado < 0 ? 'izq' : 'der'; }
  alta(f) {
    const x = new FormData(f), falta = LISTA.filter(([k]) => !x.get(k)); if (falta.length) { $('#falta').textContent = 'Para usar los lentes hacen falta todas las condiciones. Si alguna no se cumple, consultá primero con el equipo médico.'; return; }
    Object.assign(this.d.perfil, { nombre: x.get('nombre').trim(), lado: Number(x.get('lado')), fechaAcv: x.get('fechaAcv'), lista: new Date().toISOString() }); this.store.save(); navigator.storage?.persist?.(); this.applySettings(); this.view = 'hoy'; this.render();
  }
  importFile(el) { const f = el.files[0]; if (!f) return; f.text().then((t) => { const n = this.store.import(t); this.applySettings(); this.aviso = n === 0 ? 'Respaldo leído: no había sesiones nuevas.' : `Se sumaron ${n} sesiones del respaldo.`; }).catch((e) => { this.aviso = 'No se pudo leer: ' + (e instanceof SyntaxError ? 'el archivo no es un respaldo de Campo VR' : e.message) + '.'; }).finally(() => this.render()); }
  download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }

  render() {
    const run = this.app.running; document.body.classList.toggle('run', run); document.body.classList.toggle('envr', this.xr.inVR);
    $('#nav').innerHTML = [['hoy', 'Hoy'], ['mediciones', 'Mediciones'], ['ejercicios', 'Ejercicios'], ['historial', 'Historial'], ['informe', 'Informe'], ['ajustes', 'Ajustes'], ['ayuda', 'Ayuda y evidencia']].map(([k, t]) => `<button data-go="${k}" ${this.view === k ? 'aria-current="page"' : ''}>${t}</button>`).join('') + `<div class="vr st-${this.vr}">${this.vrText()}</div>`;
    if (run) this.bar(); else this.root.innerHTML = (this.store.ok ? '' : '<p class="alerta">Este navegador no está guardando los datos. Descargá un respaldo al terminar cada sesión.</p>') + (this.store.damaged ? '<p class="alerta">Los datos guardados estaban dañados y se apartaron. Podés recuperar un respaldo desde Ajustes.</p>' : '') + this['v_' + this.view]();
  }
  vrText() { const t = { buscando: 'Buscando lentes…', 'sin-webxr': 'Este navegador no sirve para VR. Usá Chrome o Edge.', 'sin-lentes': this.enQuest ? 'La realidad virtual no está disponible. Reiniciá los lentes.' : 'No se detectan lentes. Conectá Air Link y volvé a abrir Chrome.', listo: this.enQuest ? 'Listo para entrar' : 'Lentes conectados', abriendo: 'Abriendo la realidad virtual…', vr: 'En realidad virtual', error: 'No se pudo abrir la realidad virtual. Mirá el diagnóstico en Ajustes.' }[this.vr]; return `<p>${t}</p>${['listo', 'error', 'vr'].includes(this.vr) ? `<button class="sec" data-do="vr">${this.xr.inVR ? 'Salir de VR' : 'Entrar en VR'}</button>` : ''}`; }
  bar() {
    const a = this.app, q = a.cur, nm = a.phase === 'fin' ? 'Sesión terminada' : q?.id === 'sintomas' ? 'Preguntas' : q?.id === 'descanso' ? 'Descanso' : CATALOGO[q?.id]?.nombre || '';
    $('#bar').innerHTML = `<div class="ahora"><b>${esc(nm)}</b><span>${a.phase === 'fin' ? '' : `Paso ${Math.max(1, a.i + 1)} de ${a.queue.length}`}${a.paused ? ', en pausa' : ''}</span><progress id="prog" max="1" value="0"></progress></div><div class="acc"><button data-do="pausa">${a.paused ? 'Seguir' : 'Pausar'}</button><button data-do="saltar">Saltear</button><button data-do="centrar">Recentrar</button><button data-do="terminar">Terminar sesión</button></div>${this.xr.inVR ? '' : '<p class="nota">Modo pantalla, para probar. Clic o barra espaciadora: apretar. Flechas: girar la cabeza. Lo que hagas acá no entra en los gráficos.</p>'}`;
  }
  tick() { if (this.app.running && this.app.task) { const p = $('#prog'); if (p) p.value = this.app.task.progress; } }

  // ---------- vistas ----------
  campos(all) { return ['rapida', 'completa'].flatMap((id) => series(this.d, id, { soloConfiables: !all, lado: this.d.perfil.lado })).sort((a, b) => a.fecha.localeCompare(b.fecha)); }
  datos(m) { return m.id[0] === 'rapida' ? this.campos() : series(this.d, m.id[0], { lado: this.d.perfil.lado }); }
  juicio(k) { const m = MET[k]; return assess(this.datos(m).filter((r) => r[m.a] !== null).map((r) => r[m.a] * (m.k || 1)), { minChange: m.minCh, better: m.better }); }
  frase(k) {
    const j = this.juicio(k), m = MET[k], v = (x) => n1(x) + m.unit;
    if (j.estado === 'pocas') return `<p class="juicio">Con ${j.faltan === 1 ? '1 medición más' : j.faltan + ' mediciones más'} se va a poder decir si hay un cambio real.</p>`;
    const det = `Al empezar: ${v(j.base)}. Ahora: ${v(j.now)}.`;
    return `<p class="juicio ${j.estado}"><b>${{ mejora: '▲ Mejoró', baja: '▼ Empeoró', estable: '● Sin cambio claro' }[j.estado]}.</b> ${det} ${j.estado === 'estable' ? `La diferencia entra en la variación normal entre mediciones (±${v(j.umbral)}).` : j.estado === 'baja' ? 'Mostrale estos datos al equipo médico.' : ''}</p>`;
  }
  v_inicio() {
    const p = this.d.perfil; return `<h1>Antes de empezar</h1><p class="lead">Campo VR sirve para entrenar y medir el campo visual después de un ACV. No reemplaza al equipo médico ni a la campimetría del consultorio.</p>
    <form id="alta"><div class="campos"><label>Nombre de quien va a entrenar<input name="nombre" value="${esc(p.nombre)}" autocomplete="off"></label><label>Lado donde perdió visión<select name="lado"><option value="-1" ${p.lado < 0 ? 'selected' : ''}>Izquierdo</option><option value="1" ${p.lado > 0 ? 'selected' : ''}>Derecho</option></select></label><label>Fecha del ACV<input type="date" name="fechaAcv" value="${esc(p.fechaAcv)}"></label></div>
    <fieldset><legend>Condiciones para usar los lentes</legend>${LISTA.map(([k, t]) => `<label class="chk"><input type="checkbox" name="${k}" ${p.lista ? 'checked' : ''}><span>${t}</span></label>`).join('')}</fieldset><p id="falta" class="error" role="alert"></p><button class="pri">Guardar y continuar</button></form>`;
  }
  v_hoy() {
    const d = this.d, p = d.perfil, ini = needsInitial(d, this.enQuest ? 'quest' : undefined), tr = trainings(d), last = this.campos(true).at(-1), q = (ini ? initialEval() : todaySession(d)).filter((x) => CATALOGO[x.id] && x.id !== 'practica'), hechas = tr.length, sem = sessionsLast7(d);
    const listo = ['listo', 'vr', 'error'].includes(this.vr), hoyYa = tr.some((s) => new Date(s.fecha).toDateString() === new Date().toDateString());
    return `<div class="hoy"><section class="mapa">${last ? `<h1>${last.vistoAfectado >= 99 ? `Vio todos los puntos del lado ${this.ladoTxt}` : `Vio ${n1(Math.round(last.vistoAfectado))} de cada 100 puntos del lado ${this.ladoTxt}`}</h1><p class="lead">Medición del ${fecha(last.fecha)}, mirando fijo al centro.${last.confiable === false ? ` Poco confiable: ${last.motivos.join(' y ')}.` : ''}</p>${fieldMap(last, { side: p.lado })}${mapLegend(last.modo === 'completa')}<div class="frases"><h2>Campo visual</h2>${this.frase('campo')}<h2>Rapidez para encontrar cosas</h2>${this.frase('demora')}</div>` : `<h1>Empecemos por saber cómo está la vista</h1><p class="lead">La primera vez se mide el campo visual completo, el borde, la exploración y la atención. Ese es el punto de partida para comparar.</p>${vacio(p.lado)}`}</section>
    <section class="plan"><h2>${ini ? 'Evaluación inicial' : 'Sesión de hoy'}</h2><ol>${q.map((x) => `<li><b>${CATALOGO[x.id].nombre}</b><span>${x.minutos ? x.minutos + ' min' : CATALOGO[x.id].dura}</span></li>`).join('')}</ol>
    <button class="pri" data-do="hoy" ${listo ? '' : 'disabled'}>${ini ? 'Empezar la evaluación en VR' : 'Empezar la sesión en VR'}</button>${listo ? '' : `<p class="nota">${this.vrText().replace(/<button.*/, '').replace(/<\/?p>/g, '')} Mientras tanto podés probar los ejercicios en esta pantalla.</p>`}${hoyYa ? '<p class="nota">Hoy ya entrenó. Alcanza con una sesión por día.</p>' : ''}
    ${!ini && fullCheckDue(d) ? '<p class="alerta">Ya pasaron 10 sesiones desde el último control completo. <button class="link" data-do="una" data-id="completa">Hacer el campo visual completo</button>, descansado y en otro momento del día.</p>' : ''}
    <h2>Sonido</h2>${this.sonido()}
    <h2>Recorrido</h2><p>${hechas} de ${META.sesiones} sesiones. En los últimos 7 días entrenó ${sem === 1 ? '1 día' : sem + ' días'}; la meta es ${META.porSemana}.</p><div class="puntos" aria-hidden="true">${Array.from({ length: Math.max(META.sesiones, hechas) }, (_, i) => `<i class="${i < hechas ? 'si' : ''}"></i>`).join('')}</div></section></div>`;
  }
  graf(k) {
    const m = MET[k], D = this.datos(m).filter((r) => r[m.a] !== null), f = m.k || 1; if (!D.length) return '';
    const mk = (key, nm) => D.filter((r) => r[key] !== null).map((r) => ({ x: new Date(r.fecha), y: r[key] * f, tip: `${fecha(r.fecha)}, ${nm}: ${n1(r[key] * f)}${m.unit}` })), j = this.juicio(k);
    return `<article class="graf"><h2>${m.t}</h2><p class="nota">${m.exp}</p>${m.s ? legend2 : ''}${trend({ alt: m.t, max: m.max, unit: m.unit, banda: j.base !== undefined ? { y: j.base, d: j.umbral } : null, series: [{ color: '#257de0', pts: mk(m.a, 'lado afectado') }, ...(m.s ? [{ color: '#f47230', pts: mk(m.s, 'lado sano') }] : [])] })}${j.base !== undefined ? '<p class="nota">La franja celeste es la variación normal alrededor del punto de partida.</p>' : ''}${this.frase(k)}</article>`;
  }
  comparar() { const c = this.campos(); if (!c.length) return ''; const a = c[0], b = c.at(-1), s = this.d.perfil.lado, f = (r, t) => `<div><h3>${t}: ${fecha(r.fecha)}</h3>${fieldMap(r, { side: s, titulo: t })}${mapLegend(r.modo === 'completa')}<p>Lado afectado: ${n1(r.vistoAfectado)} %. Lado sano: ${n1(r.vistoSano)} %. Límite: ${n1(r.limite)}°.</p></div>`; return `<div class="dos">${f(a, 'Primera')}${c.length > 1 ? f(b, 'Última') : ''}</div>`; }
  v_mediciones() {
    const d = this.d, l = d.perfil.lado, kin = series(d, 'cinetica', { lado: l }), can = series(d, 'cancelacion', { lado: l }).at(-1), hay = this.campos(true).length;
    const mezcla = new Set(d.sesiones.filter((x) => x.modo === 'vr').map((x) => /Quest/.test(x.visor || ''))).size > 1;
    return `<h1>Mediciones</h1>${mezcla ? `<p class="alerta">Hay mediciones hechas con los lentes solos y otras por Air Link. No se mezclan, porque la imagen llega distinta. Acá se ven las hechas ${entornoActual(d) === 'quest' ? 'con los lentes solos' : 'por Air Link'}, que es como se usó la última vez.</p>` : ''}${hay ? this.comparar() + this.graf('campo') + this.graf('limite') + this.graf('demora') : `<p class="lead">Todavía no hay mediciones hechas con los lentes.</p>`}
    ${kin.length ? `<article class="graf"><h2>Borde del campo</h2><p class="nota">Última: ${fecha(kin.at(-1).fecha)}. Lado afectado: ${n1(kin.at(-1).bordeAfectado ?? 0)}° en promedio. Lado sano: ${n1(kin.at(-1).bordeSano ?? 0)}°.</p>${isopter(kin.at(-1), l)}</article>` : ''}
    ${can ? `<article class="graf"><h2>Prueba de atención</h2><p>${fecha(can.fecha)}: quedaron sin tocar ${can.omitidasAfectado} de ${can.porLado} estrellas del lado afectado y ${can.omitidasSano} de ${can.porLado} del lado sano.</p>${can.consultar ? '<p class="alerta">Quedaron bastantes más sin tocar del lado afectado. Puede haber negligencia además de la pérdida de campo. Contáselo al neurólogo o terapista: el tratamiento es distinto.</p>' : ''}</article>` : ''}
    <h2>Hacer una medición</h2><div class="lista">${MEDICIONES.map((k) => this.fila(k)).join('')}</div>`;
  }
  fila(k) { const c = CATALOGO[k], n = this.d.niveles[k] || 1, dis = ['listo', 'vr', 'error'].includes(this.vr) ? '' : 'disabled'; return `<div class="item"><div><h3>${c.nombre}</h3><p>${c.que}</p><p class="nota">${c.tipo === 'ejercicio' ? `${c.evidencia}. ${c.base}. Nivel ${n} de 10.` : `Dura unos ${c.dura}.`}</p></div><div class="btns"><button class="sec" data-do="una" data-id="${k}" ${dis}>Hacer en VR</button><button class="link" data-do="demo" data-id="${k}">Probar en pantalla</button></div></div>`; }
  v_ejercicios() {
    return `<h1>Ejercicios</h1><p class="lead">La sesión de hoy ya elige los que corresponden. Desde acá se puede hacer uno suelto.</p><div class="lista">${EJERCICIOS.map((k) => this.fila(k)).join('')}</div>${this.niveles()}`;
  }
  niveles() { const S = EJERCICIOS.map((k) => [k, series(this.d, k, { soloConfiables: false })]).filter(([, s]) => s.length); return S.length ? `<h2>Avance por ejercicio</h2><table><thead><tr><th>Ejercicio</th><th>Veces</th><th>Primer nivel</th><th>Nivel actual</th><th>Aciertos, última vez</th></tr></thead><tbody>${S.map(([k, s]) => `<tr><td>${CATALOGO[k].nombre}</td><td>${s.length}</td><td>${s[0].item.nivel}</td><td>${this.d.niveles[k] || s.at(-1).item.nivel}</td><td>${s.at(-1).aciertos === null ? 'Sin dato' : n1(Math.round(s.at(-1).aciertos)) + ' %'}</td></tr>`).join('')}</tbody></table>` : ''; }
  v_historial() {
    const S = [...this.d.sesiones].reverse(), E = ['nada', 'un poco', 'bastante', 'mucho'];
    const res = (i) => { const r = i.res; if (i.tipo === 'sintomas') return [r.nuevo ? 'avisó un síntoma nuevo' : '', r.mareo !== undefined ? `mareo: ${E[r.mareo] ?? '?'}` : '', r.cansancio !== undefined ? `cansancio: ${E[r.cansancio] ?? '?'}` : ''].filter(Boolean).join(', '); if (i.id === 'cinetica') return `borde afectado ${n1(r.bordeAfectado ?? 0)}°, sano ${n1(r.bordeSano ?? 0)}°`; if (i.id === 'exploracion') return `encontró ${n1(Math.round(r.afectado ?? 0))} % del lado afectado en ${n1((r.demoraAfectado ?? 0) / 1000)} s`; if (i.id === 'cancelacion') return `sin tocar: ${r.omitidasAfectado} afectado, ${r.omitidasSano} sano`; if (i.tipo === 'medicion') return `afectado ${n1(r.vistoAfectado ?? 0)} %, sano ${n1(r.vistoSano ?? 0)} %${r.confiable === false ? ` (poco confiable: ${esc((r.motivos || []).join(', '))})` : ''}`; return `nivel ${esc(i.nivel)}${r.aciertos === null || r.aciertos === undefined ? '' : `, ${n1(Math.round(r.aciertos))} % de aciertos`}${r.palabrasPorMinuto ? `, ${esc(r.palabrasPorMinuto)} palabras por minuto` : ''}`; };
    return `<h1>Historial</h1><div class="btns"><button class="sec" data-do="respaldo">Descargar respaldo</button><button class="sec" data-do="csv">Descargar para Excel</button></div>${S.length ? S.map((s) => `<article class="ses"><header><h2>${fecha(s.fecha, 1)}</h2><span>${s.modo === 'vr' ? 'Con lentes' : 'Prueba en pantalla'}</span><button class="link" data-do="borrar" data-id="${esc(s.id)}">${this.borrar === s.id ? 'Confirmar: borrar esta sesión' : 'Borrar'}</button></header><ul>${s.items.map((i) => `<li><b>${i.tipo === 'sintomas' ? (i.id === 'antes' ? 'Al llegar' : 'Al terminar') : esc(CATALOGO[i.id]?.nombre || i.id)}</b> ${res(i)}${i.incompleta ? ' (incompleto)' : ''}${i.perdidos > 3 ? ` (se perdieron ${n1(i.perdidos)} % de los cuadros)` : ''}</li>`).join('')}</ul></article>`).join('') : '<p class="lead">Acá van a aparecer las sesiones, con cada ejercicio y cada medición.</p>'}`;
  }
  v_informe() {
    const p = this.d.perfil, tr = trainings(this.d), hay = this.campos().length, seg = tr.reduce((a, s) => a + s.items.reduce((b, i) => b + (i.tipo === 'ejercicio' ? i.segundos || 0 : 0), 0), 0);
    return `<div class="informe"><div class="btns noprint"><button class="pri" data-do="imprimir">Imprimir o guardar en PDF</button></div><h1>Informe de entrenamiento visual</h1><p>${esc(p.nombre) || 'Sin nombre'}. Pérdida del lado ${this.ladoTxt}. ${p.fechaAcv ? `ACV: ${new Date(p.fechaAcv + 'T12:00').toLocaleDateString('es-AR')}. ` : ''}Fecha del informe: ${new Date().toLocaleDateString('es-AR')}.</p><p>${tr.length} sesiones, ${Math.round(seg / 60)} minutos de ejercicios.</p>
    ${hay ? this.comparar() + this.graf('campo') + this.graf('limite') + this.graf('demora') + this.niveles() : '<p class="lead">El informe se completa solo cuando haya mediciones con los lentes.</p>'}
    <h2>Cómo se midió</h2><p>Campimetría estática supraumbral binocular en lentes de realidad virtual, con los estímulos fijos a la cabeza, tamaño 0,86° (Goldmann IV) sobre fondo gris, grilla de 6° horizontales hasta 39° del lado afectado. Fijación controlada con estímulos en la mancha ciega (Heijl-Krakauer), cambios del punto central y presentaciones sin luz. El brillo del visor no está calibrado: los valores sirven para comparar a esta persona consigo misma, en los mismos lentes, y no equivalen a dB de Humphrey. No es un estudio diagnóstico.</p></div>`;
  }
  v_ajustes() {
    const a = this.d.ajustes, p = this.d.perfil, sel = (k, v, ops, num) => `<select data-aj="${k}" ${num ? 'data-num="1"' : ''}>${ops.map(([x, t]) => `<option value="${x}" ${String(v) === String(x) ? 'selected' : ''}>${t}</option>`).join('')}</select>`, chk = (k, t) => `<label class="chk"><input type="checkbox" data-aj="${k}" ${a[k] ? 'checked' : ''}><span>${t}</span></label>`;
    return `<h1>Ajustes</h1>${this.aviso ? `<p class="alerta" role="status">${esc(this.aviso)}</p>` : ''}<div class="campos"><label>Nombre<input data-aj="p.nombre" value="${esc(p.nombre)}"></label><label>Lado donde perdió visión${sel('p.lado', p.lado, [[-1, 'Izquierdo'], [1, 'Derecho']], 1)}</label><label>Minutos de ejercicios por sesión${sel('minutos', a.minutos, [[10, '10, para empezar o si se cansa'], [20, '20'], [30, '30, como en los estudios']], 1)}</label><label>Ojo que se mide${sel('ojo', a.ojo, [['ambos', 'Los dos juntos'], ['izq', 'Solo el izquierdo'], ['der', 'Solo el derecho']])}</label><label>Nitidez en VR${this.enQuest ? sel('calidadQuest', a.calidadQuest, [[1.3, 'Muy alta'], [1.2, 'Alta'], [1.1, 'Media alta'], [1, 'Media'], [0.9, 'Media baja'], [0.8, 'Baja, más fluida']], 1) : sel('calidad', a.calidad, [[1, 'Alta'], [0.8, 'Media'], [0.6, 'Baja, más fluida']], 1)}</label></div>
    ${chk('voz', 'Leer las consignas en voz alta')}${chk('sonido', 'Sonidos de los ejercicios')}${chk('espejo', 'Mostrar en la PC lo que ve con los lentes')}<h2>Sonido</h2>${this.sonido()}${this.snd.salidas.length ? `<div class="campos"><label>Por dónde suena<select id="salida"><option value="">La salida de Windows</option>${this.snd.salidas.map((x) => `<option value="${esc(x.id)}" ${this.snd.salida?.id === x.id ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}</select></label></div>` : ''}<div class="btns"><button class="sec" data-do="sonido">Probar el sonido a izquierda y derecha</button></div>
    <h2>Nivel de cada ejercicio</h2><p class="nota">Sube y baja solo. Cambialo a mano si hace falta.</p><div class="campos">${EJERCICIOS.map((k) => `<label>${CATALOGO[k].nombre}${sel('n.' + k, this.d.niveles[k] || 1, Array.from({ length: 10 }, (_, i) => [i + 1, 'Nivel ' + (i + 1)]), 1)}</label>`).join('')}</div>
    <h2>Datos</h2><p>Todo queda guardado en este navegador y no se envía a ningún lado. Si se borran los datos de navegación, se pierde: descargá un respaldo cada semana.</p><div class="btns"><button class="sec" data-do="respaldo">Descargar respaldo</button><label class="sec file">Recuperar un respaldo<input type="file" id="importar" accept=".json"></label><button class="link" data-do="todo">${this.seguro ? 'Confirmar: borrar todos los datos para siempre' : 'Borrar todos los datos'}</button></div>
    <details><summary>Diagnóstico</summary><p class="nota">${this.xr.fps} cuadros por segundo.</p><ol>${this.logs.map((l) => `<li>${esc(l)}</li>`).join('')}</ol></details>`;
  }
  v_ayuda() { return AYUDA; }
}
function vacio(lado) { const pts = []; for (const el of [20, 12, 4, -4, -12, -20]) for (const c of [3, 9, 15, 21, 27, 33, 39]) for (const s of [-1, 1]) if (Math.hypot(c, el) <= 42) pts.push(`<circle cx="${230 + s * c * 5}" cy="${125 - el * 5}" r="9.5" fill="#dbe5e9"/>`); return `<figure class="map" aria-hidden="true"><svg viewBox="0 0 460 250">${pts.join('')}<circle cx="230" cy="125" r="4" fill="#f2b705" stroke="#12303b"/></svg></figure>`; }
