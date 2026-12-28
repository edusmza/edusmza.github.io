// Todo lo que la aplicación dice en voz alta. Las grabaciones de clips.json salen de esta lista (scripts/voz.py).
import { CATALOGO } from '../tasks/catalogo.js';
import { FORMAS, COLS, producto } from '../tasks/productos.js';
import { TEXTOS } from '../tasks/textos.js';
export const V = {
  descanso: 'Descanso. Cerrá los ojos unos segundos.',
  frente: 'Mirá al frente. Empieza en tres segundos.',
  mitad: 'Mitad de la prueba. Descansá los ojos. Apretá el gatillo para seguir.',
  guardada: 'Listo. La medición quedó guardada.',
  dudosa: 'Listo. La medición quedó guardada, pero marcada como poco confiable. No pasa nada, la próxima sale mejor.',
  practicaBien: 'Muy bien. Ahora viene la medición de verdad.',
  practicaMal: 'Se vieron pocas luces. Conviene practicar otra vez antes de medir.',
  sube: '¡Muy bien! La próxima vez pasás de nivel.', baja: 'Listo. La próxima vez va a ser un poco más fácil.', igual: 'Listo. Seguís en el mismo nivel.',
  nuevo: '¿Hoy hay algo nuevo o que empeoró de golpe? Por ejemplo: ver mucho peor, debilidad, dificultad para hablar, o un dolor de cabeza muy fuerte.',
  mareoAntes: '¿Estás mareado?', mareoDespues: '¿Te mareaste durante la sesión de hoy?', cansancio: '¿Estás cansado?',
  otroDia: 'Mejor otro día. Con mareo no conviene usar los lentes. Descansá y probá mañana.',
  urgencia: 'No sigas con la sesión. Puede ser una urgencia. Sacate los lentes y llamá ahora a emergencias.',
  fin: 'Terminaste por hoy. Quedate sentado un momento antes de levantarte.',
  prueba: 'Primero vas a escuchar un sonido a la izquierda, y después uno a la derecha.',
  hay2: 'Tenés que encontrar dos.', hay3: 'Tenés que encontrar tres.',
};
export const buscaProducto = (f, c) => `Buscá ${producto(f, c)}.`;
export const TODAS = [...new Set([
  ...Object.values(V), ...Object.values(CATALOGO).map((c) => c.guia), ...TEXTOS.map((t) => t.p),
  ...Object.keys(FORMAS).flatMap((f) => Object.keys(COLS).map((c) => buscaProducto(f, c))),
])];
