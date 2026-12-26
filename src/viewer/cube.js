// A small cube that turns with the view. Click a face to look from there.
import { h } from './ui.js';
const FACES = [['Front', [0, -1, 0], [1, 0, 0], [0, 0, 1]], ['Back', [0, 1, 0], [-1, 0, 0], [0, 0, 1]], ['Right', [1, 0, 0], [0, 1, 0], [0, 0, 1]], ['Left', [-1, 0, 0], [0, -1, 0], [0, 0, 1]], ['Top', [0, 0, 1], [1, 0, 0], [0, 1, 0]], ['Under', [0, 0, -1], [1, 0, 0], [0, -1, 0]]];
export function cube(go) {
  const faces = FACES.map(([name, n, u, w]) => ({ n, u, w, b: h('button', { 'aria-label': `Look from ${name === 'Under' ? 'underneath' : name.toLowerCase()}`, onclick: () => go(n) }, name) })), box = h('div', { class: 'cube' }, faces.map((f) => f.b)), R = 21;
  box.turn = (camera) => { const m = camera.matrixWorldInverse.elements, view = (v) => [m[0] * v[0] + m[4] * v[1] + m[8] * v[2], -(m[1] * v[0] + m[5] * v[1] + m[9] * v[2]), m[2] * v[0] + m[6] * v[1] + m[10] * v[2]]; for (const f of faces) { const n = view(f.n), u = view(f.u), d = view(f.w.map((v) => -v)), facing = n[2] > 0.02; f.b.style.visibility = facing ? '' : 'hidden'; f.b.style.setProperty('--lit', (0.25 + 0.75 * n[2]).toFixed(3)); if (facing) f.b.style.transform = `matrix3d(${[...u, 0, ...d, 0, ...n, 0, ...n.map((v) => v * R), 1].map((v) => v.toFixed(5)).join()})`; } };
  return box;
}
