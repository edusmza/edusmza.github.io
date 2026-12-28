// Menú dentro de los lentes: permite usar todo sin PC.
import { board, rr, COL, FONT } from './engine/ui3d.js';
import { CATALOGO, EJERCICIOS, MEDICIONES } from './tasks/catalogo.js';
import { needsInitial } from './core/plan.js';
import { LISTA } from './core/condiciones.js';

const VOLVER = { id: 'volver', text: 'Volver' };
export function abrirMenu(app, pag = 'principal') {
  const d = app.store.data, ir = (p) => abrirMenu(app, p), guardar = () => { app.store.save(); app.dash?.applySettings(); };
  if (!d.perfil.lista && !pag.startsWith('alta')) return ir('alta0');

  if (pag.startsWith('alta')) {
    const i = Number(pag.slice(4));
    if (i < LISTA.length) {
      app.open({ title: `Antes de empezar (${i + 1} de ${LISTA.length})`, body: LISTA[i][1], buttons: [{ id: 'si', text: 'Sí, se cumple', primary: true }, { id: 'no', text: 'No se cumple' }] });
      app.onBtn = (b) => {
        if (b.id === 'si') return ir('alta' + (i + 1));
        app.open({ title: 'Todavía no', body: 'Para usar los lentes hacen falta todas las condiciones. Si esta no se cumple, consultá primero con el equipo médico.', buttons: [{ id: 'v', text: 'Volver a la pregunta', primary: true }, { id: 'salir', text: 'Salir' }] });
        app.onBtn = (x) => (x.id === 'v' ? ir(pag) : app.xr.exit());
      };
    } else {
      app.open({ title: '¿De qué lado perdió visión?', body: 'De esto dependen los ejercicios y las mediciones. Se puede cambiar en Ajustes.', buttons: [{ id: -1, text: 'Izquierdo' }, { id: 1, text: 'Derecho' }], cols: 2 });
      app.onBtn = (b) => { d.perfil.lado = b.id; d.perfil.lista = new Date().toISOString(); navigator.storage?.persist?.(); guardar(); ir('principal'); };
    }
    return;
  }
  if (pag === 'principal') {
    const ini = needsInitial(d, app.xr.enQuest ? 'quest' : 'pc');
    app.open({ title: 'Hola' + (d.perfil.nombre ? ', ' + d.perfil.nombre : ''), body: ini ? 'Hoy empezamos midiendo cómo está la vista. Son unos 15 a 20 minutos, con descansos.' : 'Está lista la sesión de hoy.', cols: 2, buttons: [{ id: 'hoy', text: ini ? 'Evaluación inicial' : 'Sesión de hoy', primary: true }, { id: 'resultados', text: 'Resultados' }, { id: 'ejercicios', text: 'Ejercicios' }, { id: 'mediciones', text: 'Mediciones' }, { id: 'ajustes', text: 'Ajustes' }, { id: 'salir', text: 'Salir' }] });
    app.onBtn = (b) => (b.id === 'hoy' ? app.startToday() : b.id === 'salir' ? app.xr.exit() : ir(b.id));
  } else if (pag === 'ejercicios' || pag === 'mediciones') {
    const ej = pag === 'ejercicios', L = ej ? EJERCICIOS : MEDICIONES;
    app.open({ title: ej ? 'Ejercicios' : 'Mediciones', body: ej ? 'Se puede hacer uno suelto, de 5 minutos.' : 'Conviene medir descansado.', cols: 2, width: 44, buttons: [...L.map((k) => ({ id: k, text: CATALOGO[k].nombre })), VOLVER] });
    app.onBtn = (b) => (b === undefined || b.id === 'volver' ? ir('principal') : app.start([{ id: b.id, minutos: 5 }]));
  } else if (pag === 'resultados') resultados(app, ir);
  else if (pag === 'ajustes') {
    const a = d.ajustes, on = (v) => (v ? 'sí' : 'no');
    app.open({ title: 'Ajustes', cols: 2, width: 44, buttons: [{ id: 'lado', text: 'Lado: ' + (d.perfil.lado < 0 ? 'izquierdo' : 'derecho') }, { id: 'minutos', text: `Ejercicios: ${a.minutos} min` }, { id: 'voz', text: 'Voz: ' + on(a.voz) }, { id: 'sonido', text: 'Sonidos: ' + on(a.sonido) }, { id: 'medidor', text: 'Medidor: ' + on(a.medidor) }, { ...VOLVER, primary: true }] });
    app.onBtn = (b) => {
      if (b.id === 'volver') return ir('principal');
      if (b.id === 'lado') d.perfil.lado *= -1; else if (b.id === 'minutos') a.minutos = { 10: 20, 20: 30, 30: 10 }[a.minutos] || 10; else a[b.id] = !a[b.id];
      guardar(); ir('ajustes');
    };
  }
}

function resultados(app, ir) {
  const c = app.dash.campos(true), u = c.at(-1), txt = (k) => { const t = document.createElement('div'); t.innerHTML = app.dash.frase(k); return t.textContent.trim(); };
  if (!u) { app.open({ title: 'Resultados', body: 'Todavía no hay mediciones hechas con los lentes.', buttons: [{ ...VOLVER, primary: true }] }); app.onBtn = () => ir('principal'); return; }
  const f = new Date(u.fecha).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' });
  app.open({ el: -10, width: 46, title: `Vio ${Math.round(u.vistoAfectado)} de cada 100 puntos del lado afectado`, body: `Medición del ${f}.${u.confiable === false ? ' Poco confiable.' : ''}\nCampo visual: ${txt('campo')}\nRapidez para encontrar cosas: ${txt('demora')}`, buttons: [{ ...VOLVER, primary: true }] });
  app.onBtn = () => ir('principal');
  app.adorno = board(app.offset, 14, 40, 22, 2, (x, w, h) => mapa(x, w, h, u)); app.xr.stage.add(app.adorno);
}
/** El mismo mapa de la PC, dibujado en un cartel. */
function mapa(x, w, h, r) {
  rr(x, 0, 0, w, h, 26, COL.panel); const S = w / 88, cx = w / 2, cy = h * 0.46;
  x.strokeStyle = '#cfdce1'; x.lineWidth = 2; for (const g of [10, 20]) { x.beginPath(); x.arc(cx, cy, g * S, 0, 7); x.stroke(); }
  for (const p of r.puntos) { const a = cx + p.az * S, b = cy - p.el * S * 0.92; if (p.th < 0) { x.strokeStyle = COL.ink; x.lineWidth = 5; x.beginPath(); x.moveTo(a - 10, b - 10); x.lineTo(a + 10, b + 10); x.moveTo(a + 10, b - 10); x.lineTo(a - 10, b + 10); x.stroke(); } else { x.fillStyle = COL.azul; x.beginPath(); x.arc(a, b, 19, 0, 7); x.fill(); } }
  x.fillStyle = COL.accion; x.beginPath(); x.arc(cx, cy, 9, 0, 7); x.fill();
  x.fillStyle = COL.soft; x.font = `400 38px ${FONT}`; x.textBaseline = 'alphabetic'; x.textAlign = 'left'; x.fillText('Izquierda', 28, h - 22); x.textAlign = 'right'; x.fillText('Derecha', w - 28, h - 22); x.textAlign = 'center'; x.fillText('● la vio    × no la vio', cx, h - 22);
}
