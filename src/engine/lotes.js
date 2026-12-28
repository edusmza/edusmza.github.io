// Menos órdenes de dibujo: en el Quest 2 es lo que más cuesta. Junta muchas piezas en una sola.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sizeAt } from '../core/angles.js';
import { FONT } from './ui3d.js';

/** Une piezas de colores lisos en una malla. partes: [{ geo, color, x, y, z }] */
export function unir(partes) {
  const c = new THREE.Color(), L = partes.map(({ geo, color, x = 0, y = 0, z = 0 }) => {
    geo.translate(x, y, z); c.set(color); const n = geo.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo;
  });
  const g = mergeGeometries(L); L.forEach((x) => x.dispose());
  return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
}

/** Dibuja todos los signos (números, figuras) con una sola textura y una sola malla. L: [{ txt, color, deg, m }], m = matriz de ubicación. */
export function signos(L, r) {
  const key = (s) => s.txt + s.color, U = [...new Map(L.map((s) => [key(s), s])).values()], idx = new Map(U.map((s, i) => [key(s), i]));
  const cols = Math.ceil(Math.sqrt(U.length)), C = 160, IN = 128, M = 16, cv = document.createElement('canvas'); cv.width = cv.height = cols * C;
  const x = cv.getContext('2d'); x.font = `700 118px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  U.forEach((s, i) => { x.fillStyle = s.color; x.fillText(s.txt, (i % cols) * C + C / 2, Math.floor(i / cols) * C + C / 2 + 6); });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const pos = [], uv = [], ix = [], v = new THREE.Vector3(), W = cols * C;
  L.forEach((s, k) => {
    const i = idx.get(key(s)), h = sizeAt(s.deg, r) / 2, u0 = ((i % cols) * C + M) / W, v0 = 1 - (Math.floor(i / cols) * C + M) / W, d = IN / W;
    for (const [a, b] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) { v.set(a * h, b * h, 0).applyMatrix4(s.m); pos.push(v.x, v.y, v.z); uv.push(u0 + ((a + 1) / 2) * d, v0 - ((1 - b) / 2) * d); }
    ix.push(k * 4, k * 4 + 2, k * 4 + 1, k * 4 + 2, k * 4 + 3, k * 4 + 1);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
}

/** Muchas copias de pocas formas. L: [{ clave, color, m }], formas: { clave: () => geometría } */
export function copias(L, formas) {
  const por = new Map(); for (const p of L) (por.get(p.clave) || por.set(p.clave, []).get(p.clave)).push(p);
  const c = new THREE.Color();
  return [...por].map(([k, P]) => { const im = new THREE.InstancedMesh(formas[k](), new THREE.MeshLambertMaterial(), P.length); P.forEach((p, i) => { im.setMatrixAt(i, p.m); im.setColorAt(i, c.set(p.color)); }); im.frustumCulled = false; return im; });
}
