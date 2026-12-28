// Carteles y botones dentro de la realidad virtual. Letra grande: 1° de alto o más.
import * as THREE from 'three';
import { dir, sizeAt } from '../core/angles.js';
export const FONT = '"Atkinson Hyperlegible", system-ui, sans-serif';
export const COL = { panel: '#f3f7f8', ink: '#12303b', soft: '#4a636d', accion: '#f2b705', azul: '#257de0' };

export function textTexture(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const x = cv.getContext('2d'); draw(x, w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export function wrap(x, text, max) {
  const out = [];
  for (const par of String(text).split('\n')) { let l = ''; for (const w of par.split(' ')) { const n = l ? l + ' ' + w : w; if (x.measureText(n).width > max && l) { out.push(l); l = w; } else l = n; } out.push(l); }
  return out;
}
const PX = 32; // píxeles por grado: más que la resolución de los Quest
/** Plano que mira a la persona, en la dirección (az, el), de w×h grados. */
export function board(az, el, wDeg, hDeg, r, draw) {
  const W = Math.round(wDeg * PX), H = Math.round(hDeg * PX);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(sizeAt(wDeg, r), sizeAt(hDeg, r)), new THREE.MeshBasicMaterial({ map: textTexture(W, H, draw), transparent: true, depthWrite: false }));
  place(m, az, el, r); return m;
}
export function place(m, az, el, r) { m.position.set(...dir(az, el, r)); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), m.position, new THREE.Vector3(0, 1, 0))); return m; }
export function rr(x, a, b, w, h, r, fill, stroke) { x.beginPath(); x.roundRect(a, b, w, h, r); if (fill) { x.fillStyle = fill; x.fill(); } if (stroke) { x.strokeStyle = stroke; x.lineWidth = 6; x.stroke(); } }

/** Cartel con título, texto y botones apilados. buttons: [{id, text, primary}] */
export class Panel {
  constructor(parent, { az = 0, el = 0, width = 36, title, body = '', buttons = [], cols = 1, r = 2 }) {
    this.g = new THREE.Group(); parent.add(this.g); this.buttons = []; this.titulo = title; this.r = r;
    const m = document.createElement('canvas').getContext('2d'), W = width * PX, pad = 1.6 * PX;
    m.font = `700 ${1.9 * PX}px ${FONT}`; const tl = title ? wrap(m, title, W - pad * 2) : [];
    m.font = `400 ${1.3 * PX}px ${FONT}`; const bl = body ? wrap(m, body, W - pad * 2) : [];
    const headH = (1.2 + tl.length * 2.3 + (bl.length ? 0.5 + bl.length * 1.75 : 0) + 0.8), rows = Math.ceil(buttons.length / cols), bh = 3.6, gap = 0.6;
    const H = headH + rows * (bh + gap) + (rows ? 0.9 : 0.2);
    this.g.add(board(az, el, width, H, r + 0.02, (x, w, h) => {
      rr(x, 0, 0, w, h, 26, COL.panel); x.textBaseline = 'top'; let y = 1.2 * PX;
      x.fillStyle = COL.ink; x.font = `700 ${1.9 * PX}px ${FONT}`; for (const l of tl) { x.fillText(l, pad, y); y += 2.3 * PX; }
      y += 0.5 * PX; x.fillStyle = COL.soft; x.font = `400 ${1.3 * PX}px ${FONT}`; for (const l of bl) { x.fillText(l, pad, y); y += 1.75 * PX; }
    }));
    const bw = (width - 3.2 - gap * (cols - 1)) / cols;
    buttons.forEach((b, i) => {
      const c = i % cols, row = Math.floor(i / cols);
      const ba = az - width / 2 + 1.6 + bw / 2 + c * (bw + gap), be = el + H / 2 - headH - bh / 2 - row * (bh + gap);
      const mk = (hover) => (x, w, h) => { rr(x, 4, 4, w - 8, h - 8, 18, b.primary ? COL.accion : '#d5e1e6', hover ? COL.ink : null); x.fillStyle = COL.ink; x.font = `700 ${1.45 * PX}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(b.text, w / 2, h / 2 + 2); };
      const mesh = board(ba, be, bw, bh, r - 0.02, mk(false)), hov = board(ba, be, bw, bh, r - 0.03, mk(true)); hov.visible = false;
      mesh.renderOrder = 2; hov.renderOrder = 3; this.g.add(mesh, hov); this.buttons.push({ ...b, mesh, hov });
    });
  }
  hit(ray) { const rc = new THREE.Raycaster(); rc.ray.copy(ray); for (const b of this.buttons) if (rc.intersectObject(b.mesh, false).length) return b; return null; }
  hover(ray) { const h = this.hit(ray); for (const b of this.buttons) b.hov.visible = b === h; return h; }
  dispose() { this.g.parent?.remove(this.g); this.g.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); }
}
