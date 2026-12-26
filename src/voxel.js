/** Fill a closed mesh with equal cells. The grid fits the bounding box exactly on every axis. */
export function voxelize(mesh, target = 20000, volume) {
  const { positions: P, indices: I } = mesh;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i++) { const k = i % 3; if (P[i] < min[k]) min[k] = P[i]; if (P[i] > max[k]) max[k] = P[i]; }
  const L = max.map((v, k) => v - min[k]);
  const h = Math.cbrt((volume ?? L[0] * L[1] * L[2]) / target);
  const n = L.map((l) => Math.max(1, Math.min(600, Math.round(l / h))));
  const d = L.map((l, k) => l / n[k]);
  const fill = new Uint8Array(n[0] * n[1] * n[2]);
  const hits = Array.from({ length: n[0] * n[1] }, () => []);
  // Nudge the rays so they never run exactly along a shared triangle edge.
  const jx = d[0] * 1.37e-4, jy = d[1] * 2.11e-4;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const ax = P[a], ay = P[a + 1], bx = P[b], by = P[b + 1], cx = P[c], cy = P[c + 1];
    const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(det) < 1e-14) continue;
    const x0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - min[0]) / d[0] - 1)), x1 = Math.min(n[0] - 1, Math.ceil((Math.max(ax, bx, cx) - min[0]) / d[0]));
    const y0 = Math.max(0, Math.floor((Math.min(ay, by, cy) - min[1]) / d[1] - 1)), y1 = Math.min(n[1] - 1, Math.ceil((Math.max(ay, by, cy) - min[1]) / d[1]));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = min[0] + (x + 0.5) * d[0] + jx, py = min[1] + (y + 0.5) * d[1] + jy;
      const u = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / det, v = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / det;
      if (u < 0 || v < 0 || u + v > 1) continue;
      hits[y * n[0] + x].push(u * P[a + 2] + v * P[b + 2] + (1 - u - v) * P[c + 2]);
    }
  }
  let count = 0, odd = 0;
  for (let y = 0; y < n[1]; y++) for (let x = 0; x < n[0]; x++) {
    const z = hits[y * n[0] + x].sort((p, q) => p - q);
    if (z.length % 2) odd++;
    for (let i = 0; i + 1 < z.length; i += 2) {
      const from = Math.max(0, Math.ceil((z[i] - min[2]) / d[2] - 0.5 - 1e-6)), to = Math.min(n[2] - 1, Math.floor((z[i + 1] - min[2]) / d[2] - 0.5 + 1e-6));
      for (let k = from; k <= to; k++) { const id = (k * n[1] + y) * n[0] + x; if (!fill[id]) { fill[id] = 1; count++; } }
    }
  }
  return { n, d, min, max, fill, count, leaky: odd / hits.length > 0.01 };
}
