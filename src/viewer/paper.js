// Papers on the desk: a sketch of the very thing being built, with its real measurements, and sticky notes about it.
import * as THREE from 'three';
import { grain } from './grain.js';
const HAND = '"Bradley Hand", "Segoe Print", "Marker Felt", "Comic Sans MS", cursive', INK = '#26407c', LEAD = '#4a4d52', RED = '#c23b2c';
export const STICKY = ['#ffe066', '#ff9eb0', '#9fdcf2'];
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const fits = (g, text, width, px, weight = '') => { for (; px > 8; px *= 0.95) { g.font = `${weight} ${px}px ${HAND}`; if (g.measureText(text).width <= width) break; } return px; };

/** The design as a pencil drawing: only the edges you would see from there. Returns lines in a box w by h, middle at 0. */
export function drawn(design, view, w, h) {
  const n = Math.hypot(...view) || 1, f = view.map((v) => v / n), flat = Math.hypot(f[0], f[1]) || 1, r = [-f[1] / flat, f[0] / flat, 0], u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]], parts = Object.fromEntries(design.parts.map((p) => [p.id, p]));
  const turned = (P, m) => { const o = new Float32Array(P.length); for (let i = 0; i < P.length; i += 3) { const x = m[0] * P[i] + m[4] * P[i + 1] + m[8] * P[i + 2] + m[12], y = m[1] * P[i] + m[5] * P[i + 1] + m[9] * P[i + 2] + m[13], z = m[2] * P[i] + m[6] * P[i + 1] + m[10] * P[i + 2] + m[14]; o[i] = x * r[0] + y * r[1]; o[i + 1] = x * u[0] + y * u[1] + z * u[2]; o[i + 2] = x * f[0] + y * f[1] + z * f[2]; } return o; };
  const all = design.instances.map((i) => ({ P: turned(parts[i.part].mesh.positions, i.matrix), I: parts[i.part].mesh.indices, E: turned(parts[i.part].edges, i.matrix) })); let lo = [1e9, 1e9], hi = [-1e9, -1e9]; for (const { P } of all) for (let i = 0; i < P.length; i += 3) for (const k of [0, 1]) { lo[k] = Math.min(lo[k], P[i + k]); hi[k] = Math.max(hi[k], P[i + k]); }
  const size = Math.max(hi[0] - lo[0], hi[1] - lo[1]), s = Math.min(w / (hi[0] - lo[0]), h / (hi[1] - lo[1])), N = 360, q = (N - 4) / size, deep = new Float32Array(N * N).fill(-1e9), X = (v) => (v - lo[0]) * q + 2, Y = (v) => (v - lo[1]) * q + 2;
  for (const { P, I } of all) for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ax = X(P[a]), ay = Y(P[a + 1]), bx = X(P[b]), by = Y(P[b + 1]), cx = X(P[c]), cy = Y(P[c + 1]), area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (Math.abs(area) < 1e-6) continue;
    for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy))); y <= Math.min(N - 1, Math.max(ay, by, cy)); y++) for (let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); x <= Math.min(N - 1, Math.max(ax, bx, cx)); x++) { const v = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / area, k = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / area; if (v < 0 || k < 0 || v + k > 1) continue; const z = P[a + 2] + v * (P[b + 2] - P[a + 2]) + k * (P[c + 2] - P[a + 2]), at = y * N + x; if (z > deep[at]) deep[at] = z; }
  }
  const lines = [], slack = (3.2 / q), wob = (a, b) => (Math.sin(a * 0.045 + b * 0.021) + Math.sin(b * 0.06 - a * 0.013)) * 0.9, put = (x, y) => { const X1 = (x - (lo[0] + hi[0]) / 2) * s, Y1 = -(y - (lo[1] + hi[1]) / 2) * s; return [X1 + wob(X1, Y1), Y1 + wob(Y1 + 90, X1)]; };
  for (const { E } of all) for (let i = 0; i < E.length; i += 6) {
    const len = Math.hypot(E[i + 3] - E[i], E[i + 4] - E[i + 1]), steps = Math.max(1, Math.ceil((len * q) / 3)); if (len * s < 0.7) continue; let from = null;
    for (let k = 0; k <= steps; k++) { const t = k / steps, x = E[i] + t * (E[i + 3] - E[i]), y = E[i + 1] + t * (E[i + 4] - E[i + 1]), z = E[i + 2] + t * (E[i + 5] - E[i + 2]), cx = Math.round(X(x)), cy = Math.round(Y(y)); let seen = false; for (const [p, o] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const d = deep[Math.min(N - 1, Math.max(0, cy + o)) * N + Math.min(N - 1, Math.max(0, cx + p))]; if (z > d - slack) { seen = true; break; } } if (seen) { const now = put(x, y); if (from) lines.push([from, now]); from = now; } else from = null; }
  }
  return { lines, w: (hi[0] - lo[0]) * s, h: (hi[1] - lo[1]) * s };
}
/** Lines may be crossed out with ~~two waves~~, or start with [ ] or [x]. */
function write(g, text, x, y, width, px, color) {
  const cross = /^~~(.*)~~$/.exec(text), box = /^\[( |x)\]\s*(.*)$/i.exec(cross ? cross[1] : text), words = box ? box[2] : cross ? cross[1] : text, inset = box ? px * 1.15 : 0; g.fillStyle = g.strokeStyle = color; g.lineWidth = px * 0.07; g.lineCap = 'round';
  if (box) { g.strokeRect(x, y - px * 0.36, px * 0.7, px * 0.7); if (box[1] !== ' ') { g.strokeStyle = RED; g.lineWidth = px * 0.12; g.beginPath(); g.moveTo(x + px * 0.1, y - px * 0.05); g.lineTo(x + px * 0.32, y + px * 0.25); g.lineTo(x + px * 0.85, y - px * 0.6); g.stroke(); } }
  fits(g, words, width - inset, px); g.fillText(words, x + inset, y); if (cross) { const w = g.measureText(words).width; g.strokeStyle = RED; g.lineWidth = px * 0.08; g.beginPath(); g.moveTo(x + inset - 4, y + 3); g.bezierCurveTo(x + inset + w * 0.3, y - px * 0.16, x + inset + w * 0.6, y + px * 0.2, x + inset + w + 6, y - 3); g.stroke(); }
}
function sheet(w, d, c, { curl = 0, roughness = 0.9 } = {}) {
  const geo = new THREE.PlaneGeometry(w, d, 12, 12), p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const down = 0.5 - p.getY(i) / d, side = p.getX(i) / w + 0.5; p.setZ(i, curl * Math.pow(down, 3) * (0.75 + 0.5 * side)); } geo.computeVertexNormals();
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const m = new THREE.Mesh(geo, grain(new THREE.MeshStandardMaterial({ map, roughness, side: THREE.DoubleSide }), 'paper')); m.castShadow = m.receiveShadow = true; return m;
}
/** A page of squared paper, w by d mm. */
export function note(design, { lines = [], view, w = 176, d = 125, size }) {
  const k = 7, W = w * k, H = d * k, [c, g] = canvas(W, H); g.fillStyle = '#f7f3e6'; g.fillRect(0, 0, W, H); g.fillStyle = '#7ea6c433'; for (let v = 5 * k; v < W; v += 5 * k) g.fillRect(v, 0, 1.6, H); for (let v = 5 * k; v < H; v += 5 * k) g.fillRect(0, v, W, 1.6);
  g.textBaseline = 'middle'; g.fillStyle = INK; const title = design.title; fits(g, title, W * 0.88, 74, 'bold'); g.fillText(title, W * 0.05, H * 0.1); const tw = g.measureText(title).width; g.strokeStyle = INK; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(W * 0.05, H * 0.17); g.quadraticCurveTo(W * 0.05 + tw / 2, H * 0.155, W * 0.05 + tw, H * 0.172); g.stroke();
  const pic = drawn(design, view, W * 0.4, H * 0.56), cx = W * 0.28, cy = H * 0.51; g.save(); g.translate(cx, cy); g.strokeStyle = LEAD; g.lineWidth = 2.6; g.globalAlpha = 0.85; g.beginPath(); for (const [a, b] of pic.lines) { g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } g.stroke(); g.globalAlpha = 1;
  // What it really measures, right now.
  const under = pic.h / 2 + 34, half = Math.max(70, pic.w / 2); g.strokeStyle = RED; g.fillStyle = RED; g.lineWidth = 3.4; g.beginPath(); g.moveTo(-half, under); g.lineTo(half, under); for (const e of [-1, 1]) { g.moveTo(e * (half - 16), under - 9); g.lineTo(e * half, under); g.lineTo(e * (half - 16), under + 9); } g.stroke(); g.font = `40px ${HAND}`; g.textAlign = 'center'; g.fillText(`${size.map((v) => Math.round(v)).join(' × ')} mm`, 0, under + 36); g.restore(); g.textAlign = 'left';
  const gap = Math.min(92, (H * 0.68) / Math.max(1, lines.length)); lines.forEach((t, i) => { g.save(); g.translate(W * 0.54, H * 0.29 + i * gap); g.rotate(((i * 37) % 5 - 2) * 0.004); write(g, t, 0, 0, W * 0.42, 52, INK); g.restore(); });
  return sheet(w, d, c, { curl: 3 });
}
export function sticky(text, color, w = 76) {
  const [c, g] = canvas(532, 532), sun = g.createLinearGradient(0, 0, 0, 532); g.fillStyle = color; g.fillRect(0, 0, 532, 532); sun.addColorStop(0, '#0000001c'); sun.addColorStop(0.2, '#00000000'); sun.addColorStop(1, '#ffffff30'); g.fillStyle = sun; g.fillRect(0, 0, 532, 532);
  let px = 96, lines; for (; px > 22; px *= 0.94) { g.font = `bold ${px}px ${HAND}`; lines = ['']; for (const q of text.split(/\s+/)) { const next = `${lines.at(-1)} ${q}`.trim(); if (lines.at(-1) && g.measureText(next).width > 450) lines.push(q); else lines[lines.length - 1] = next; } if (lines.length * px * 1.1 < 430 && lines.every((l) => g.measureText(l).width <= 450)) break; }
  g.fillStyle = '#2b2d33'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.translate(266, 272); g.rotate(-0.03); lines.forEach((l, i) => g.fillText(l, 0, (i - (lines.length - 1) / 2) * px * 1.1)); return sheet(w, w, c, { curl: 9 });
}
/** Words in chalk on the ground, for places where nobody would lay a page. */
export function chalk(lines, w = 260, d = 200) {
  const [c, g] = canvas(1040, Math.round((1040 * d) / w)), H = c.height, gap = Math.min(280, (H * 0.94) / lines.length); g.textBaseline = 'middle'; lines.forEach((t, i) => write(g, t, 30, H * 0.05 + gap * (i + 0.5), 980, Math.min(190, gap * 0.8), '#fffdf4'));
  g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 26000; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.75})`; const r = 1 + Math.random() * 2.6; g.fillRect(Math.random() * 1040, Math.random() * H, r, r); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map, transparent: true, opacity: 0.92, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.receiveShadow = true; return m;
}
