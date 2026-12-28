// Qué toca hoy. Dosis tomada de los estudios: 30 minutos por día, 5 días por semana, 6 semanas.
import { entorno, entornoActual } from './store.js';
export const META = { sesiones: 30, porSemana: 5 };
const ROT = [['numeros', 'esferas', 'lectura'], ['gondola', 'saltos', 'esquina'], ['orden', 'esferas', 'lectura'], ['numeros', 'saltos', 'esquina']];

const VR = (d) => d.sesiones.filter((s) => s.modo === 'vr');
export const trainings = (d) => VR(d).filter((s) => s.items.some((i) => i.tipo === 'ejercicio' && !i.incompleta));

export function initialEval() {
  return [{ id: 'sintomas', cuando: 'antes' }, { id: 'practica' }, { id: 'completa' }, { id: 'descanso' }, { id: 'cinetica' }, { id: 'descanso' }, { id: 'exploracion' }, { id: 'cancelacion' }, { id: 'sintomas', cuando: 'despues' }];
}
export function needsInitial(d, env = entornoActual(d)) { return !VR(d).some((s) => entorno(s) === env && s.items.some((i) => (i.id === 'completa' || i.id === 'rapida') && !i.incompleta)); }

/** Control completo cada 10 sesiones de entrenamiento desde el último. */
export function fullCheckDue(d) {
  let n = 0;
  for (const s of VR(d)) { if (s.items.some((i) => i.id === 'completa' && !i.incompleta)) n = 0; if (s.items.some((i) => i.tipo === 'ejercicio' && !i.incompleta)) n++; }
  return n >= 10;
}
export function todaySession(d) {
  const n = trainings(d).length, min = d.ajustes.minutos;
  const rot = ROT[n % ROT.length];
  // La estimulación audiovisual va siempre; el resto rota. Los minutos de medición se suman aparte.
  const parts = min <= 10 ? [['luces', 5], [rot[n % 2], 5]] : min <= 20 ? [['luces', 8], [rot[0], 6], [rot[1], 6]] : [['luces', 10], [rot[0], 7], [rot[1], 7], [rot[2], 6]];
  const q = [{ id: 'sintomas', cuando: 'antes' }];
  parts.forEach(([id, m], i) => { if (i) q.push({ id: 'descanso' }); q.push({ id, minutos: m }); });
  q.push({ id: 'descanso' }, { id: 'rapida' }, { id: 'exploracion' }, { id: 'sintomas', cuando: 'despues' });
  return q;
}
export function sessionsLast7(d, now = new Date()) {
  const from = now.getTime() - 7 * 864e5;
  return new Set(trainings(d).filter((s) => new Date(s.fecha).getTime() > from).map((s) => new Date(s.fecha).toDateString())).size;
}
