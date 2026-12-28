// Convención: azimut positivo = derecha, elevación positiva = arriba, en grados desde el centro de la mirada.
export const RAD = Math.PI / 180;
export function dir(az, el, r = 1) {
  const a = az * RAD, e = el * RAD;
  return [Math.sin(a) * Math.cos(e) * r, Math.sin(e) * r, -Math.cos(a) * Math.cos(e) * r];
}
export function toAzEl([x, y, z]) {
  const r = Math.hypot(x, y, z) || 1;
  return [Math.atan2(x, -z) / RAD, Math.asin(y / r) / RAD];
}
/** Tamaño (en metros) que ocupa un ángulo visual `deg` a distancia `r`. */
export const sizeAt = (deg, r) => 2 * r * Math.tan((deg * RAD) / 2);
export const sep = (a, b) => {
  const p = dir(...a), q = dir(...b);
  return Math.acos(Math.min(1, Math.max(-1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2]))) / RAD;
};
