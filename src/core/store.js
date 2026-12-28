// Guardado local (en este navegador) con copia de respaldo en archivo. Nada se envía a internet.
const KEY = 'campo-vr/v1';
export const emptyData = () => ({
  version: 1,
  perfil: { nombre: '', lado: -1, fechaAcv: '', lista: null },
  ajustes: { minutos: 10, voz: true, sonido: true, ojo: 'ambos', calidad: 0.8, calidadQuest: 1.2, medidor: false, espejo: true, salida: 'windows' },
  niveles: {}, sesiones: [],
});
export class Store {
  constructor(storage) {
    try { this.ls = storage || window.localStorage; this.ls.getItem(KEY); } catch { this.ls = null; }
    this.data = emptyData(); this.ok = !!this.ls; this.damaged = false;
    try { const t = this.ls?.getItem(KEY); if (t) this.data = migrate(JSON.parse(t)); }
    catch { this.damaged = true; try { this.ls.setItem(KEY + '/danado-' + Date.now(), this.ls.getItem(KEY)); } catch { /* sin lugar */ } }
  }
  save() {
    try { this.ls.setItem(KEY, JSON.stringify(this.data)); this.ok = true; } catch { this.ok = false; }
    return this.ok;
  }
  /** Agrega el ítem a la sesión y guarda en el momento: un corte de luz no pierde lo hecho. */
  addItem(ses, item) { if (!this.data.sesiones.includes(ses)) this.data.sesiones.push(ses); ses.items.push(item); return this.save(); }
  import(text) {
    const d = migrate(JSON.parse(text));
    // Une por identificador: importar dos veces el mismo respaldo no duplica sesiones
    const map = new Map(this.data.sesiones.map((s) => [s.id, s]));
    let nuevas = 0;
    for (const s of d.sesiones) { const old = map.get(s.id); if (!old) nuevas++; if (!old || s.items.length > old.items.length) map.set(s.id, s); }
    this.data = { ...d, perfil: this.data.perfil.lista ? this.data.perfil : d.perfil, sesiones: [...map.values()].sort((a, b) => a.fecha.localeCompare(b.fecha)) };
    this.save(); return nuevas;
  }
  deleteSession(id) { this.data.sesiones = this.data.sesiones.filter((s) => s.id !== id); this.save(); }
}
export function migrate(d) {
  if (!d || d.version !== 1 || !Array.isArray(d.sesiones)) throw new Error('El archivo no es un respaldo de Campo VR');
  for (const s of d.sesiones) if (typeof s.id !== 'string' || typeof s.fecha !== 'string' || !Array.isArray(s.items)) throw new Error('El respaldo tiene sesiones incompletas');
  const e = emptyData();
  return { ...e, ...d, perfil: { ...e.perfil, ...d.perfil }, ajustes: { ...e.ajustes, ...d.ajustes } };
}
/** Con los lentes solos o por Air Link: la imagen llega distinta, así que las mediciones no se mezclan. */
export const entorno = (s) => (/Quest/.test(s.visor || '') ? 'quest' : 'pc');
/** El que se usó la última vez: es el que muestran los gráficos. */
export const entornoActual = (d) => { const u = d.sesiones.filter((s) => s.modo === 'vr').at(-1); return u ? entorno(u) : 'pc'; };
/** Mediciones de un tipo, en orden. Solo las hechas con lentes: las de pantalla son de práctica. */
export function series(data, id, { soloConfiables = true, lado } = {}) {
  const out = [], med = ['rapida', 'completa', 'cinetica', 'exploracion', 'cancelacion'].includes(id), env = entornoActual(data);
  for (const s of data.sesiones) if (s.modo === 'vr' && (!med || entorno(s) === env)) for (const it of s.items) {
    if (it.id !== id || it.incompleta) continue;
    if (lado && it.lado !== lado) continue;
    if (soloConfiables && it.res.confiable === false) continue;
    out.push({ fecha: it.hora || s.fecha, ses: s, item: it, ...it.res });
  }
  return out;
}
const csvCell = (v) => { let t = v === null || v === undefined ? '' : typeof v === 'number' ? String(Math.round(v * 100) / 100).replace('.', ',') : String(v); if (/^[=+@]|^-(?!\d)/.test(t)) t = "'" + t; return /[;"\n]/.test(t) ? '"' + t.replaceAll('"', '""') + '"' : t; };
export function toCsv(data) {
  const rows = [['fecha', 'modo', 'tipo', 'prueba', 'nivel', 'completa', 'dato', 'valor']];
  for (const s of data.sesiones) for (const it of s.items) for (const [k, v] of Object.entries(it.res))
    if (v === null || ['number', 'string', 'boolean'].includes(typeof v)) rows.push([it.hora || s.fecha, s.modo, it.tipo, it.id, it.nivel ?? '', it.incompleta ? 'no' : 'sí', k, v]);
  return '\ufeff' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n');
}
