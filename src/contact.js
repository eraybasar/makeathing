// Where one part will touch the others as it arrives: the places that want glue.
import { apply, cross, dot, sub, unit } from './math.js';

/** Both surfaces seen along the way in, on a grid. h is height above the joint, measured against the travel. */
function heights(items, frame, box, pick) {
  const { u, v, w } = frame, { a0, b0, cell, W, H } = box;
  for (const { mesh, matrix } of items) {
    const P = mesh.positions, I = mesh.indices, Q = new Float64Array(P.length);
    for (let i = 0; i < P.length; i += 3) { const p = apply(matrix, [P[i], P[i + 1], P[i + 2]]); Q[i] = (dot(p, u) - a0) / cell; Q[i + 1] = (dot(p, v) - b0) / cell; Q[i + 2] = dot(p, w); }
    for (let t = 0; t < I.length; t += 3) {
      const A = I[t] * 3, B = I[t + 1] * 3, C = I[t + 2] * 3, x0 = Q[A], y0 = Q[A + 1], x1 = Q[B], y1 = Q[B + 1], x2 = Q[C], y2 = Q[C + 1], area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
      if (Math.abs(area) < 1e-9) continue; const xa = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - 0.5)), xb = Math.min(W - 1, Math.floor(Math.max(x0, x1, x2) - 0.5)), ya = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5)), yb = Math.min(H - 1, Math.floor(Math.max(y0, y1, y2) - 0.5));
      for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
        const px = x + 0.5, py = y + 0.5, p = ((x1 - px) * (y2 - py) - (x2 - px) * (y1 - py)) / area, q = ((x2 - px) * (y0 - py) - (x0 - px) * (y2 - py)) / area, r = 1 - p - q;
        if (p >= -1e-6 && q >= -1e-6 && r >= -1e-6) pick(y * W + x, p * Q[A + 2] + q * Q[B + 2] + r * Q[C + 2], area > 0);
      }
    }
  }
}

/** part and fixed: { mesh, matrix } as they end up. travel: the way the part moves in. Returns { paths, normal }, each path a run of points on the fixed side. */
export function contact(part, fixed, travel, { fine = 64, tolerance = 0.6 } = {}) {
  const w = unit(travel.map((q) => -q)), u = unit(cross(Math.abs(w[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1], w)), v = cross(w, u), P = part.mesh.positions; let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
  for (let i = 0; i < P.length; i += 3) { const p = apply(part.matrix, [P[i], P[i + 1], P[i + 2]]), a = dot(p, u), b = dot(p, v); a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
  const cell = Math.max(a1 - a0, b1 - b0, 0.5) / fine, W = Math.max(1, Math.ceil((a1 - a0) / cell)), H = Math.max(1, Math.ceil((b1 - b0) / cell)), box = { a0, b0, cell, W, H }, frame = { u, v, w };
  const under = Array.from({ length: W * H }, () => []), gap = new Float64Array(W * H).fill(Infinity), at = new Float64Array(W * H);
  heights([part], frame, box, (o, h, up) => { if (!up) under[o].push(h); }); // faces that lead the way in
  heights(fixed, frame, box, (o, h, up) => { if (!up) return; for (const q of under[o]) { const d = q - h; if (d > -0.4 && d < gap[o]) { gap[o] = d; at[o] = h; } } }); // faces that meet them
  let least = Infinity; for (const g of gap) least = Math.min(least, g); if (least > 12) return { paths: [], normal: w }; // nothing underneath: it only touches at the sides
  // A round or sloping part only grazes the other: widen the band until there is something to glue along.
  const seen = under.reduce((s, q) => s + (q.length > 0), 0); let limit = Math.max(tolerance, least + 0.3), on; for (;;) { on = Uint8Array.from(gap, (g) => +(g <= limit)); if (on.reduce((s, q) => s + q, 0) > seen * 0.3 || limit > least + 2) break; limit += 0.25; }
  const far = new Int32Array(W * H), get = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : far[y * W + x]);
  far.set(on); for (let n = 1, more = true; more && n < 5; n++) { more = false; const next = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (far[y * W + x] === n && [get(x - 1, y), get(x + 1, y), get(x, y - 1), get(x, y + 1)].every((q) => q >= n)) next.push(y * W + x); for (const o of next) { far[o] = n + 1; more = true; } }
  // A line set in a little from the edge; where the joint is narrower than that, along its middle.
  const depth = 3, left = new Set(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const q = far[y * W + x]; if (q === depth || (q && q < depth && ![get(x - 1, y), get(x + 1, y), get(x, y - 1), get(x, y + 1), get(x - 1, y - 1), get(x + 1, y + 1), get(x - 1, y + 1), get(x + 1, y - 1)].some((z) => z > q))) left.add(y * W + x); }
  const paths = [], point = (o) => { const x = a0 + ((o % W) + 0.5) * cell, y = b0 + (Math.floor(o / W) + 0.5) * cell, h = at[o]; return [0, 1, 2].map((k) => u[k] * x + v[k] * y + w[k] * h); };
  let from = left.values().next().value; while (left.size) {
    const run = [from]; left.delete(from);
    for (;;) { const cx = from % W, cy = Math.floor(from / W); let best = null, close = 3.7; for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const x = cx + dx, y = cy + dy, o = y * W + x; if (x < 0 || y < 0 || x >= W || y >= H || !left.has(o)) continue; const d = Math.hypot(dx, dy); if (d < close) { close = d; best = o; } } if (best == null) break; left.delete(best); run.push(best); from = best; }
    if (run.length > 3 || !left.size && !paths.length || on.reduce((s, q) => s + q, 0) < 30) paths.push(run.map(point)); from = left.values().next().value;
  }
  return { paths, normal: w };
}
export const lengthOf = (path) => path.slice(1).reduce((s, p, i) => s + Math.hypot(...sub(p, path[i])), 0);
