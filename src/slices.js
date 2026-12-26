// Cutting a mesh into flat layers, as a slicer does. Browser-safe: the film uses it for the nozzle's path, the viewer to draw each layer.
/** A cutter for one mesh, placed by a matrix. at(z) answers closed loops of [x, y] at that height. */
export function slicer({ positions: P, indices: I }, m) {
  // Faces come with their own corners, so points in the same place are joined first. Then every crossing lies on an edge that two triangles share.
  const ids = new Map(), of = new Uint32Array(P.length / 3), X = [], Y = [], Z = [];
  for (let i = 0; i < of.length; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], key = `${Math.round(x * 500)},${Math.round(y * 500)},${Math.round(z * 500)}`; let id = ids.get(key); if (id == null) { ids.set(key, (id = X.length)); X.push(m[0] * x + m[4] * y + m[8] * z + m[12]); Y.push(m[1] * x + m[5] * y + m[9] * z + m[13]); Z.push(m[2] * x + m[6] * y + m[10] * z + m[14]); } of[i] = id; }
  const T = Uint32Array.from(I, (i) => of[i]), n = X.length; let lo = Infinity, hi = -Infinity; for (const z of Z) { if (z < lo) lo = z; if (z > hi) hi = z; } const kept = new Map();
  const cut = (z) => {
    z += 1.37e-4; const next = new Map(), spot = new Map();
    const cross = (a, b) => { const key = a < b ? a * n + b : b * n + a; if (!spot.has(key)) { const t = (z - Z[a]) / (Z[b] - Z[a]); spot.set(key, [X[a] + (X[b] - X[a]) * t, Y[a] + (Y[b] - Y[a]) * t]); } return key; };
    for (let i = 0; i < T.length; i += 3) { const v = [T[i], T[i + 1], T[i + 2]], up = v.map((k) => Z[k] > z); if (up[0] === up[1] && up[1] === up[2]) continue; let from, to; for (let k = 0; k < 3; k++) { const j = (k + 1) % 3; if (up[k] === up[j]) continue; if (up[k]) from = cross(v[k], v[j]); else to = cross(v[k], v[j]); } next.set(from, to); }
    const loops = []; while (next.size) { const first = next.keys().next().value, loop = []; let k = first; while (next.has(k)) { loop.push(spot.get(k)); const j = next.get(k); next.delete(k); k = j; } if (k === first && loop.length > 2) loops.push(loop); } return loops;
  };
  return { lo, hi, at(z) { if (z <= lo || z >= hi) return []; const key = Math.round(z * 1000); let r = kept.get(key); if (!r) { if (kept.size > 12) kept.delete(kept.keys().next().value); kept.set(key, (r = cut(z))); } return r; } };
}
export const areaOf = (loop) => { let a = 0; loop.forEach(([x, y], i) => { const [p, q] = loop[(i + 1) % loop.length]; a += x * q - p * y; }); return a / 2; };
/** Where the nozzle goes on one layer: once round the outside, starting close to `from`, then to and fro across the inside. No longer than `most` mm. */
export function trace(loops, from, most) {
  if (!loops.length) return null; const outer = loops.reduce((a, b) => (Math.abs(areaOf(b)) > Math.abs(areaOf(a)) ? b : a)); let s = 0, d = Infinity; outer.forEach(([x, y], i) => { const q = Math.hypot(x - from[0], y - from[1]); if (q < d) { d = q; s = i; } });
  const way = [...outer.slice(s), ...outer.slice(0, s + 1)], w = Math.SQRT1_2, long = lengthOfWay(way);
  if (long < most) { // Lines at 45 degrees: u runs along them, v across.
    const turned = loops.map((l) => l.map(([x, y]) => [(x + y) * w, (y - x) * w])); let lo = Infinity, hi = -Infinity; for (const [, v] of turned.flat()) { if (v < lo) lo = v; if (v > hi) hi = v; }
    const rows = Math.max(2, Math.min(16, Math.round((hi - lo) / 5))); let flip = false; for (let r = 0; r < rows; r++) { const v = lo + ((r + 0.5) / rows) * (hi - lo), hit = []; for (const l of turned) l.forEach(([u0, v0], i) => { const [u1, v1] = l[(i + 1) % l.length]; if (v0 > v !== v1 > v) hit.push(u0 + ((v - v0) / (v1 - v0)) * (u1 - u0)); }); if (hit.length < 2) continue; hit.sort((a, b) => a - b); let ends = [hit[0], hit.at(-1)]; if (flip) ends.reverse(); flip = !flip; for (const u of ends) way.push([(u - v) * w, (u + v) * w]); }
  }
  const sum = [0]; for (let i = 1; i < way.length; i++) sum.push(sum[i - 1] + Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1])); const end = Math.min(most, sum.at(-1));
  return (f) => { const at = f * end; let a = 0, b = sum.length - 1; while (b - a > 1) { const c = (a + b) >> 1; if (sum[c] <= at) a = c; else b = c; } const t = (at - sum[a]) / Math.max(1e-9, sum[b] - sum[a]); return way[a].map((v, i) => v + (way[b][i] - v) * Math.min(1, t)); };
}
const lengthOfWay = (w) => w.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - w[i - 1][0], p[1] - w[i - 1][1]) : 0), 0);
