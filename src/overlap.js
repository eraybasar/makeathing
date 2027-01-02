// How deep two parts that are meant to touch really run into each other. Browser-safe.
// Comparing two threads exactly can take minutes, so this looks at points a little apart instead: where a screw and
// its nut only graze, no ball fits inside both of them; where the hole was forgotten, one does.
import { columns } from './lay.js';

const DEEP = 0.8, FINE = 0.2, MOST = 400000; // mm: a ball this big in both is no thread; between points; points at most

/** Volume two placed meshes share, in mm3, or 0 when they only graze. lo, hi: the box both of them reach into. */
export function sunk(a, ma, b, mb, lo, hi) {
  const size = hi.map((v, k) => v - lo[k]); if (size.some((v) => v < DEEP)) return 0; // flatter than that, it only grazes
  const cell = Math.max(FINE, Math.cbrt((size[0] * size[1] * size[2]) / MOST)), A = columns(a, ma, cell, 1, [lo, hi]), B = columns(b, mb, cell, 1, [lo, hi]), { nx, ny } = A, nz = Math.ceil(size[2] / cell), on = new Uint8Array(nx * ny * nz); let volume = 0;
  for (let c = 0; c < nx * ny; c++) {
    const p = A.of[c], q = B.of[c]; if (!p || !q) continue;
    for (let i = 0, j = 0; i < p.length && j < q.length;) {
      const from = Math.max(p[i], q[j], lo[2]), to = Math.min(p[i + 1], q[j + 1], hi[2]);
      if (to > from) { volume += (to - from) * cell ** 2; for (let k = Math.max(0, Math.ceil((from - lo[2]) / cell - 0.5)); k < nz && (k + 0.5) * cell + lo[2] < to; k++) on[c + k * nx * ny] = 1; }
      if (p[i + 1] < q[j + 1]) i += 2; else j += 2;
    }
  }
  const r = Math.max(DEEP, cell * 1.01), n = Math.floor(r / cell), ball = []; for (let z = -n; z <= n; z++) for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) if ((x * x + y * y + z * z) * cell ** 2 <= r * r) ball.push([x, y, z, Math.hypot(x, y, z)]);
  ball.sort((p, q) => q[3] - p[3]); // the far ones first: they are the first to fall outside
  for (let z = n; z < nz - n; z++) for (let y = n; y < ny - n; y++) for (let x = n; x < nx - n; x++) { const at = x + nx * (y + ny * z); if (on[at] && ball.every(([i, j, k]) => on[at + i + nx * (j + ny * k)])) return volume; }
  return 0;
}
