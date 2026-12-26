// How a thing comes apart: which way each part can slide free, in what order, and how far to go to be clear of the rest.
// Each part is drawn as nearest and farthest depth along X, Y and Z. A part is stuck in a direction when anything lies ahead of it.

const SIDES = [0, 1, 2].flatMap((k) => [[k, 1], [k, -1]]);

function shadow(P, I, k, lo, cell, W, H) {
  const u = (k + 1) % 3, v = (k + 2) % 3, n = P.length / 3; let a = W, b = H, c = 0, d = 0;
  for (let i = 0; i < n; i++) { const x = Math.floor((P[i * 3 + u] - lo[u]) / cell), y = Math.floor((P[i * 3 + v] - lo[v]) / cell); if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; }
  a = Math.max(0, a); b = Math.max(0, b); c = Math.min(W - 1, c); d = Math.min(H - 1, d);
  const w = c - a + 1, h = d - b + 1, min = new Float32Array(w * h).fill(Infinity), max = new Float32Array(w * h).fill(-Infinity);
  const put = (x, y, z) => { if (x < a || y < b || x > c || y > d) return; const o = (y - b) * w + x - a; if (z < min[o]) min[o] = z; if (z > max[o]) max[o] = z; };
  for (let t = 0; t < I.length; t += 3) {
    const [A, B, C] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], x0 = (P[A + u] - lo[u]) / cell - 0.5, y0 = (P[A + v] - lo[v]) / cell - 0.5, x1 = (P[B + u] - lo[u]) / cell - 0.5, y1 = (P[B + v] - lo[v]) / cell - 0.5, x2 = (P[C + u] - lo[u]) / cell - 0.5, y2 = (P[C + v] - lo[v]) / cell - 0.5;
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(area) < 1e-9) continue;
    for (let y = Math.max(b, Math.ceil(Math.min(y0, y1, y2))); y <= Math.min(d, Math.max(y0, y1, y2)); y++) for (let x = Math.max(a, Math.ceil(Math.min(x0, x1, x2))); x <= Math.min(c, Math.max(x0, x1, x2)); x++) {
      const p = ((x1 - x) * (y2 - y) - (x2 - x) * (y1 - y)) / area, q = ((x2 - x) * (y0 - y) - (x0 - x) * (y2 - y)) / area, r = 1 - p - q;
      if (p >= -1e-6 && q >= -1e-6 && r >= -1e-6) put(x, y, p * P[A + k] + q * P[B + k] + r * P[C + k]);
    }
  }
  let count = 0; for (const m of min) if (m < Infinity) count++;
  return { a, b, c, d, w, min, max, count };
}

/** Share of the smaller silhouette where B lies ahead of A, for A moving up and down axis k. */
function ahead(A, B, tol) {
  const a = Math.max(A.a, B.a), b = Math.max(A.b, B.b), c = Math.min(A.c, B.c), d = Math.min(A.d, B.d); let up = 0, down = 0;
  for (let y = b; y <= d; y++) for (let x = a; x <= c; x++) { const i = (y - A.b) * A.w + x - A.a, j = (y - B.b) * B.w + x - B.a; if (A.min[i] === Infinity || B.min[j] === Infinity) continue; if (B.max[j] > A.min[i] + tol) up++; if (B.min[j] < A.max[i] - tol) down++; }
  const n = Math.max(1, Math.min(A.count, B.count)); return [up / n, down / n];
}

/** How far B reaches along k, looking only at the patch A covers. */
function reach(A, B, k, s) {
  const X = A.sil[k], Y = B.sil[k], a = Math.max(X.a - 2, Y.a), b = Math.max(X.b - 2, Y.b), c = Math.min(X.c + 2, Y.c), d = Math.min(X.d + 2, Y.d); let far = -Infinity;
  for (let y = b; y <= d; y++) for (let x = a; x <= c; x++) { const j = (y - Y.b) * Y.w + x - Y.a; if (Y.min[j] !== Infinity) far = Math.max(far, s > 0 ? Y.max[j] : -Y.min[j]); }
  return far === -Infinity ? null : far * s;
}

/**
 * items: [{ id, mesh, matrix, mass }]. Returns { id: { dir, move, depth, clear, order, low } }:
 * `move` pulls it apart fully, `dir` and `clear` lift it out on its own, `depth` counts steps out from the part everything sits on.
 */
export function explosion(items) {
  const n = items.length, out = {}; if (!n) return out;
  const parts = items.map((it) => {
    const src = it.mesh.positions, P = new Float32Array(src.length), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], m = it.matrix;
    for (let i = 0; i < src.length; i += 3) for (let r = 0; r < 3; r++) { const v = m[r] * src[i] + m[4 + r] * src[i + 1] + m[8 + r] * src[i + 2] + m[12 + r]; P[i + r] = v; if (v < lo[r]) lo[r] = v; if (v > hi[r]) hi[r] = v; }
    return { it, P, I: it.mesh.indices, lo, hi, mid: lo.map((v, k) => (v + hi[k]) / 2), at: [0, 0, 0] };
  });
  const lo = [0, 1, 2].map((k) => Math.min(...parts.map((p) => p.lo[k]))), hi = [0, 1, 2].map((k) => Math.max(...parts.map((p) => p.hi[k]))), size = hi.map((v, k) => v - lo[k]), whole = Math.hypot(...size);
  const cell = Math.max(...size) / (n > 120 ? 72 : 144), tol = Math.max(0.35, cell * 0.3), grid = size.map((s) => Math.ceil(s / cell) + 1);
  for (const p of parts) p.sil = [0, 1, 2].map((k) => shadow(p.P, p.I, k, lo, cell, grid[(k + 1) % 3], grid[(k + 2) % 3]));
  const near = (A, B, by = Math.max(0.6, whole * 0.004)) => [0, 1, 2].every((k) => A.lo[k] <= B.hi[k] + by && B.lo[k] <= A.hi[k] + by);
  const block = parts.map((A, i) => parts.map((B, j) => (i === j ? null : [0, 1, 2].flatMap((k) => ahead(A.sil[k], B.sil[k], tol)))));
  const touch = parts.map((A, i) => parts.map((B, j) => i !== j && near(A, B)));
  const root = parts.reduce((best, p, i) => ((p.it.mass ?? 1) > (parts[best].it.mass ?? 1) * 1.001 ? i : best), 0);

  // Take parts off one at a time, always the one that leaves most easily.
  const left = new Set(parts.keys()), removed = [];
  while (left.size > 1) {
    let best = null;
    for (const i of left) {
      if (i === root) continue; const A = parts[i], others = [...left].filter((j) => j !== i), held = others.filter((j) => touch[i][j]), by = held.length ? held : [root];
      SIDES.forEach(([k, s], side) => {
        const stuck = Math.max(0, ...others.map((j) => block[i][j][side])), free = stuck < 0.06;
        const clear = Math.max(0, ...by.map((j) => { const r = reach(A, parts[j], k, s); return r === null ? 0 : s > 0 ? r - A.lo[k] : A.hi[k] - r; })), out = ((A.mid[k] - parts[root].mid[k]) * s) / whole;
        const cost = (free ? 0 : 10 + stuck * 10) + clear / whole - out * 0.35 - (k === 2 && s > 0 ? 0.02 : 0);
        if (!best || cost < best.cost - 1e-9) best = { i, k, s, cost, clear, by, free };
      });
    }
    left.delete(best.i); removed.push(best);
  }
  // Put them back in reverse, each a little beyond what it sits on.
  Object.assign(parts[root], { depth: 0, k: 2, s: 1, clear: 0 }); const placed = [root];
  for (const r of removed.reverse()) {
    const A = parts[r.i], { k, s } = r, parent = r.by.reduce((a, j) => { const share = (q) => { const X = A.sil[k], Y = parts[q].sil[k]; return Math.max(0, Math.min(X.c, Y.c) - Math.max(X.a, Y.a) + 1) * Math.max(0, Math.min(X.d, Y.d) - Math.max(X.b, Y.b) + 1); }; return share(j) > share(a) || (share(j) === share(a) && parts[j].depth > parts[a].depth) ? j : a; });
    A.at = [...parts[parent].at]; A.depth = parts[parent].depth + 1; A.k = k; A.s = s; A.clear = r.clear; A.free = r.free;
    const gap = Math.min(whole * 0.11, Math.max(whole * 0.05, (A.hi[k] - A.lo[k]) * 0.45)), over = (B) => [0, 1, 2].every((q) => q === k || (A.lo[q] + A.at[q] < B.hi[q] + B.at[q] - 0.01 && B.lo[q] + B.at[q] < A.hi[q] + A.at[q] - 0.01));
    const past = (B) => { const e = reach(A, B, k, s) ?? (s > 0 ? B.lo[k] : B.hi[k]); return (s > 0 ? e + B.at[k] - A.lo[k] : A.hi[k] - e - B.at[k]) + gap; };
    let far = Math.max(A.at[k] * s + gap, r.clear + A.at[k] * s + gap, ...r.by.filter((j) => over(parts[j])).map((j) => past(parts[j])));
    for (let again = 0; again < n; again++) { const hit = placed.find((j) => { const B = parts[j]; return j !== root && over(B) && A.lo[k] + far * s < B.hi[k] + B.at[k] + gap * 0.4 && B.lo[k] + B.at[k] < A.hi[k] + far * s + gap * 0.4; }); if (hit === undefined) break; far = Math.max(far + 1e-3, past(parts[hit])); }
    A.at[k] = far * s; placed.push(r.i);
  }
  const deepest = Math.max(1, ...parts.map((p) => p.depth));
  for (const p of parts) { const dir = [0, 0, 0]; dir[p.k] = p.s; out[p.it.id] = { dir, move: p.at, depth: p.depth, order: 1 - p.depth / deepest, clear: p.clear, free: p.free !== false, low: p.lo[2] - lo[2] }; }
  return out;
}
/** Offsets by id when the whole is `amount` apart, 0 to 1. Outer parts leave first, and nothing sinks through the table. */
export function apart(plan, amount) {
  const out = {}; let sink = 0;
  for (const [id, p] of Object.entries(plan)) { const t = Math.max(0, Math.min(1, (amount - p.order * 0.35) / 0.65)), e = t * t * (3 - 2 * t); out[id] = p.move.map((v) => v * e); sink = Math.min(sink, p.low + out[id][2]); }
  for (const v of Object.values(out)) v[2] -= sink;
  return out;
}
export const instancesOf = (design, at = {}) => design.instances.map((i) => { const p = design.parts.find((q) => q.id === i.part); return { id: i.id, mesh: p.mesh, matrix: at[i.id] ?? i.matrix, mass: p.mass }; });
