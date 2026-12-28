// The files a print starts from: each bed as a 3MF with its picture, each part as an STL the way it lies. Browser-safe.
import { stl, threemf } from './files.js';
import { picture } from './raster.js';
import { compose, placement, translation, bounds } from './math.js';
import { lie, supportsFor } from './lay.js';

/** Flat shading for a mesh that brings no normals of its own. */
export function faceted({ positions: P, indices: I }) {
  const positions = new Float32Array(I.length * 3), normals = new Float32Array(I.length * 3), indices = new Uint32Array(I.length);
  for (let t = 0; t < I.length; t += 3) { const v = [0, 1, 2].map((k) => P.subarray(I[t + k] * 3, I[t + k] * 3 + 3)), a = [0, 1, 2].map((k) => v[1][k] - v[0][k]), b = [0, 1, 2].map((k) => v[2][k] - v[0][k]), n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...n) || 1; for (let k = 0; k < 3; k++) { positions.set(v[k], (t + k) * 3); normals.set(n.map((q) => q / l), (t + k) * 3); indices[t + k] = t + k; } }
  return { positions, normals, indices };
}
/** The colour supports are drawn in: the part's own, washed out. */
export const pale = (hex) => `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.45 + 205 * 0.55).toString(16).padStart(2, '0')).join('')}`;

/** What is on a bed, as a PNG. Slicers and file browsers show it. */
export function portrait(items, size = 512) {
  const parts = [], instances = []; items.forEach((i, n) => { parts.push({ ...i.part, id: `p${n}` }); instances.push({ id: `p${n}`, part: `p${n}`, matrix: i.matrix, joint: null }); if (i.support) { parts.push({ id: `s${n}`, color: pale(i.part.color), mesh: faceted(i.support.mesh), edges: new Float32Array(0) }); instances.push({ id: `s${n}`, part: `s${n}`, matrix: i.support.matrix, joint: null }); } });
  return picture({ parts, instances, joints: [], wires: [] }, { views: ['iso'], size, plain: true });
}
export const bedFile = (plate, title) => threemf(plate.items, title, portrait(plate.items));

/** One part as an STL. A printed one lies the way it should be printed, with its supports. */
export function partFile(part, { supports = true, print = part.make === 'print', bed } = {}) {
  if (!print) return stl([{ mesh: part.mesh }]);
  const turned = placement({ rotate: part.printRotate ?? lie(part.mesh, bed).rotate }), b = bounds(part.mesh.positions, turned), down = translation([-(b.min[0] + b.max[0]) / 2, -(b.min[1] + b.max[1]) / 2, -b.min[2]]), s = supports ? supportsFor(part, turned) : null;
  return stl([{ mesh: part.mesh, matrix: compose(down, turned) }, ...(s ? [{ mesh: s.mesh, matrix: down }] : [])]);
}
