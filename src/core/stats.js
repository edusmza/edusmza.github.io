// Interpretación de los cambios: separa una mejora sostenida del vaivén normal entre una medición y otra.
import { median } from './field.js';
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;

/**
 * values: mediciones confiables en orden. minChange: cambio mínimo que tomamos en serio aunque el ruido sea bajo.
 * Punto de partida = mediana de las 3 primeras; ahora = mediana de las 3 últimas (sin compartir mediciones).
 */
export function assess(values, { minChange, better = 1 }) {
  const n = values.length;
  if (n < 6) return { estado: 'pocas', n, faltan: 6 - n };
  const base = median(values.slice(0, 3)), now = median(values.slice(-3));
  const d = values.slice(1).map((v, i) => v - values[i]);
  const sw = Math.sqrt(mean(d.map((x) => x * x)) / 2); // variación entre mediciones vecinas
  const umbral = Math.max(minChange, 1.96 * sw * Math.SQRT2 * 0.67); // 0.67 ≈ ganancia de usar la mediana de 3
  const cambio = now - base;
  return { estado: Math.abs(cambio) < umbral ? 'estable' : cambio * better > 0 ? 'mejora' : 'baja', base, now, cambio, umbral, n };
}

/** Sube o baja el nivel según el porcentaje de aciertos del bloque. */
export function nextLevel(level, acc, trials, max = 10) {
  if (trials < 4 || acc === null) return level;
  if (acc >= 0.85) return Math.min(max, level + 1);
  if (acc < 0.6) return Math.max(1, level - 1);
  return level;
}
export { mean };
