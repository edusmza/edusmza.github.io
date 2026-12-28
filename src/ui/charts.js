// Gráficos en SVG. Azul = lado afectado, naranja = lado sano, en toda la aplicación.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const n1 = (v) => (Math.round(v * 10) / 10).toLocaleString('es-AR');
const TH = { '-1': 'no visto', 0: 'visto solo con el máximo brillo', 4: 'visto', 8: 'visto con luz tenue', 12: 'visto con luz muy tenue' };
const fillOf = (th, full) => (th < 0 ? 'none' : !full ? '#257de0' : { 0: '#b6d5f8', 4: '#6aabf1', 8: '#257de0', 12: '#0f4a96' }[th]);

/** Mapa del campo visual tal como lo ve la persona: la izquierda del mapa es su izquierda. */
export function fieldMap(res, { side, titulo = 'Mapa del campo visual' } = {}) {
  const S = 5, W = 460, H = 292, cx = 230, cy = 125, full = res.modo === 'completa';
  const rings = [10, 20, 30, 40].map((r) => { const h = Math.min(r, 24); return r <= 24 ? `<circle cx="${cx}" cy="${cy}" r="${r * S}"/>` : `<path d="M${cx - Math.sqrt(r * r - h * h) * S} ${cy - h * S}A${r * S} ${r * S} 0 0 0 ${cx - Math.sqrt(r * r - h * h) * S} ${cy + h * S}M${cx + Math.sqrt(r * r - h * h) * S} ${cy - h * S}A${r * S} ${r * S} 0 0 1 ${cx + Math.sqrt(r * r - h * h) * S} ${cy + h * S}"/>`; }).join('');
  const pts = res.puntos.map((p) => {
    const x = cx + p.az * S, y = cy - p.el * S, no = p.th < 0;
    const lugar = `${Math.abs(p.az)}° a la ${p.az < 0 ? 'izquierda' : 'derecha'}, ${Math.abs(p.el)}° hacia ${p.el > 0 ? 'arriba' : 'abajo'}`;
    return `<g class="pt" data-tip="${lugar}: ${TH[p.th]}"><circle cx="${x}" cy="${y}" r="15" fill="transparent"/>${no ? `<path d="M${x - 5} ${y - 5}l10 10M${x + 5} ${y - 5}l-10 10" class="no"/>` : `<circle cx="${x}" cy="${y}" r="9.5" fill="${fillOf(p.th, full)}"/>`}</g>`;
  }).join('');
  return `<figure class="map"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(titulo)}: ve ${n1(res.vistoAfectado)} % de los puntos del lado afectado y ${n1(res.vistoSano)} % del lado sano">
  <g class="rings">${rings}<path d="M${cx - 42 * S} ${cy}H${cx + 42 * S}M${cx} ${cy - 24 * S}V${cy + 24 * S}"/></g>${pts}<circle cx="${cx}" cy="${cy}" r="4" fill="#f2b705" stroke="#12303b"/>
  <g class="lbl"><text x="8" y="284">Izquierda</text><text x="${W - 8}" y="284" text-anchor="end">Derecha</text>${[10, 20, 30, 40].map((r) => `<text x="${cx - side * -1 * r * S}" y="263" text-anchor="middle">${r}°</text>`).join('')}</g></svg></figure>`;
}
export const mapLegend = (full) => `<div class="legend">${(full ? [['#0f4a96', 'Ve luz muy tenue'], ['#257de0', 'Tenue'], ['#6aabf1', 'Media'], ['#b6d5f8', 'Solo la más brillante']] : [['#257de0', 'Vio la luz']]).map(([c, t]) => `<span><i style="background:${c}"></i>${t}</span>`).join('')}<span><svg width="14" height="14" viewBox="0 0 14 14"><path d="M2 2l10 10M12 2l-10 10" class="no"/></svg>No la vio</span></div>`;

/** Borde del campo (cinética). */
export function isopter(res, side) {
  const S = 4, cx = 200, cy = 180, at = (m, r) => { const a = (m.ang * Math.PI) / 180; return [cx + side * r * Math.cos(a) * S, cy - r * Math.sin(a) * S]; };
  const M = res.meridianos.filter((m) => m.r !== null);
  return `<figure class="map"><svg viewBox="0 0 400 360" role="img" aria-label="Borde del campo visual"><g class="rings">${[10, 20, 30, 40].map((r) => `<circle cx="${cx}" cy="${cy}" r="${r * S}"/>`).join('')}</g><polygon points="${M.map((m) => at(m, m.r).join()).join(' ')}" fill="#257de022" stroke="#257de0" stroke-width="2"/>${M.map((m) => { const [x, y] = at(m, m.r); return `<g data-tip="Vio la luz a ${n1(m.r)}° (máximo del visor: ${m.max}°)"><circle cx="${x}" cy="${y}" r="14" fill="transparent"/><circle cx="${x}" cy="${y}" r="5" fill="#257de0" stroke="#fff" stroke-width="2"/></g>`; }).join('')}<g class="lbl">${[10, 20, 30, 40].map((r) => `<text x="${cx + 3}" y="${cy - r * S - 3}">${r}°</text>`).join('')}<text x="4" y="355">Izquierda</text><text x="396" y="355" text-anchor="end">Derecha</text></g></svg></figure>`;
}

/** Evolución. series: [{ nombre, color, pts: [{ x: Date, y, tip }] }] ; banda: { y, d } zona de variación normal. */
export function trend({ series, min = 0, max, unit = '', banda, alt }) {
  const W = 620, H = 240, L = 46, R = 14, T = 12, B = 30, all = series.flatMap((s) => s.pts); if (!all.length) return '';
  const n = Math.max(...series.map((s) => s.pts.length)), hi = max ?? niceMax(Math.max(...all.map((p) => p.y), 0.001));
  const X = (i) => (n === 1 ? L + (W - L - R) / 2 : L + 8 + (i * (W - L - R - 16)) / (n - 1)), Y = (v) => T + (1 - (v - min) / (hi - min)) * (H - T - B);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((k) => min + (hi - min) * k), f = (d) => d.toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric' }), lab = [...new Set([0, Math.floor((n - 1) / 2), n - 1])], P = series[0].pts;
  const cl = (v) => Math.min(hi, Math.max(min, v));
  return `<svg class="trend" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(alt)}">${ticks.map((t) => `<line x1="${L}" x2="${W - R}" y1="${Y(t)}" y2="${Y(t)}" class="gr"/><text x="${L - 8}" y="${Y(t) + 4}" text-anchor="end">${n1(t)}${unit}</text>`).join('')}
  ${banda ? `<rect x="${L}" width="${W - L - R}" y="${Y(cl(banda.y + banda.d))}" height="${Math.max(2, Y(cl(banda.y - banda.d)) - Y(cl(banda.y + banda.d)))}" fill="#257de0" opacity=".1"/>` : ''}
  ${series.map((s) => `<polyline points="${s.pts.map((p, i) => `${X(i)},${Y(cl(p.y))}`).join(' ')}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round"/>${s.pts.map((p, i) => `<g data-tip="${esc(p.tip)}"><circle cx="${X(i)}" cy="${Y(cl(p.y))}" r="14" fill="transparent"/><circle cx="${X(i)}" cy="${Y(cl(p.y))}" r="4.5" fill="${s.color}" stroke="#fff" stroke-width="2"/></g>`).join('')}`).join('')}
  ${lab.map((i) => `<text x="${X(i)}" y="${H - 8}" text-anchor="${i === 0 && n > 1 ? 'start' : i === n - 1 && n > 1 ? 'end' : 'middle'}">${f(P[i].x)}</text>`).join('')}</svg>`;
}
function niceMax(v) { const p = 10 ** Math.floor(Math.log10(v)); return [1, 2, 4, 5, 8, 10].map((k) => k * p).find((k) => k >= v * 1.02) || 10 * p; }
export const legend2 = '<div class="legend"><span><i style="background:#257de0"></i>Lado afectado</span><span><i style="background:#f47230"></i>Lado sano</span></div>';
export { n1 };
