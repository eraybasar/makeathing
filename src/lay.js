// How a printed part should lie on the bed, what then hangs in the air, and the supports for that. Browser-safe.
// A part is read as columns: straight lines up through it, and where each goes in and out of the solid.
import { apply, bounds, placement, unit, IDENTITY } from './math.js';

const CELL = 0.75, LEDGE = 1.3, BRIDGE = 10, SLOPE = 0.88, LEAST = 1; // mm: between columns; plastic that may stick out; that may span between two sides; how steep is steep enough; lower than this needs nothing
const AIR = 0.2, WALL = 0.85, EVERY = 4, FOOT = 3, BEAM = 1.2; // supports: gap to the part, one 0.2 mm layer and no more: any wider and some undersides hang two layers up; wall, two lines wide, which every slicer prints cleanly; cells between lines at the top; width of the foot on the bed; height of a line that rests on the walls across it
const AROUND = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];

/** Columns through a mesh placed by m, `cell` apart, with a rim of empty ones, or only through the box `span`. of[c] = [in, out, in, out...], going up. */
export function columns(mesh, m = IDENTITY, cell = CELL, rim = 1, span) {
  const { positions: P, indices: I } = mesh, n = P.length / 3, X = new Float64Array(n), Y = new Float64Array(n), Z = new Float64Array(n); let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) { const p = apply(m, [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]); X[i] = p[0]; Y[i] = p[1]; Z[i] = p[2]; for (let k = 0; k < 3; k++) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; } }
  if (span) { lo = span[0]; hi = span[1]; }
  // A hair off centre, so that no column runs along an edge.
  const nx = Math.max(1, Math.ceil((hi[0] - lo[0]) / cell)) + 2 * rim, ny = Math.max(1, Math.ceil((hi[1] - lo[1]) / cell)) + 2 * rim, x0 = (lo[0] + hi[0] - (nx - 1) * cell) / 2 + 1.37e-4, y0 = (lo[1] + hi[1] - (ny - 1) * cell) / 2 + 2.11e-4, hits = new Array(nx * ny);
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2], det = (X[b] - X[a]) * (Y[c] - Y[a]) - (X[c] - X[a]) * (Y[b] - Y[a]); if (Math.abs(det) < 1e-12) continue;
    const i0 = Math.max(0, Math.ceil((Math.min(X[a], X[b], X[c]) - x0) / cell)), i1 = Math.min(nx - 1, Math.floor((Math.max(X[a], X[b], X[c]) - x0) / cell)), j0 = Math.max(0, Math.ceil((Math.min(Y[a], Y[b], Y[c]) - y0) / cell)), j1 = Math.min(ny - 1, Math.floor((Math.max(Y[a], Y[b], Y[c]) - y0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = x0 + i * cell, y = y0 + j * cell, v = ((x - X[a]) * (Y[c] - Y[a]) - (X[c] - X[a]) * (y - Y[a])) / det, w = ((X[b] - X[a]) * (y - Y[a]) - (x - X[a]) * (Y[b] - Y[a])) / det; if (v < 0 || w < 0 || v + w > 1) continue;
      (hits[j * nx + i] ??= []).push([Z[a] + v * (Z[b] - Z[a]) + w * (Z[c] - Z[a]), det < 0 ? 1 : -1]); // a face that looks down is the way in
    }
  }
  const of = new Array(nx * ny); for (let c = 0; c < of.length; c++) { const h = hits[c]; if (!h) continue; h.sort((a, b) => a[0] - b[0] || b[1] - a[1]); let deep = 0; const s = []; for (const [z, d] of h) { const was = deep; deep += d; if (was <= 0 && deep > 0) { if (s.length && z - s.at(-1) < 1e-3) s.pop(); else s.push(z); } else if (was > 0 && deep <= 0) s.push(z); } if (s.length % 2) s.pop(); if (s.length) of[c] = s; }
  return { nx, ny, x0, y0, cell, lo, hi, of };
}
const solid = (s, z) => { if (s) for (let k = 0; k < s.length; k += 2) if (z > s[k] && z < s[k + 1]) return true; return false; };

/** Undersides that would be printed on air: [{ spots: [{ i, j, z, floor }], area, island }], and how much room is under them. */
export function hanging(C) {
  const { nx, ny, cell, of, lo } = C, at = new Array(of.length), all = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const s = of[j * nx + i]; if (!s) continue;
    for (let k = 0; k < s.length; k += 2) {
      const z = s[k], floor = k ? s[k - 1] : lo[2]; let held = z - lo[2] < 0.3 || z - floor < AIR * 2; for (const [a, b] of AROUND) { const q = i + a < 0 || i + a >= nx || j + b < 0 || j + b >= ny ? null : of[(j + b) * nx + i + a], d = cell * (a && b ? Math.SQRT2 : 1); if (solid(q, z - SLOPE * d)) held = true; }
      const spot = { i, j, z, floor, held, far: held ? 0 : Infinity, on: !!k }; all.push(spot); (at[j * nx + i] ??= []).push(spot);
    }
  }
  const next = (p, a, b) => (p.i + a < 0 || p.i + a >= nx || p.j + b < 0 || p.j + b >= ny ? null : at[(p.j + b) * nx + p.i + a]?.find((q) => Math.abs(q.z - p.z) <= cell * (a && b ? Math.SQRT2 : 1) * 1.05));
  // How far each is from something that holds, going along the underside.
  let edge = all.filter((p) => p.held); for (let d = 1; edge.length; d++) { const on = []; for (const p of edge) for (const [a, b] of AROUND.slice(0, 4)) { const q = next(p, a, b); if (q && q.far > p.far + 1) { q.far = p.far + 1; on.push(q); } } edge = on; if (d > nx + ny) break; }
  /** Held at both ends of a line short enough to span. */
  const spans = (p) => AROUND.filter((_, n) => n < 2 || n === 4 || n === 5).some(([a, b]) => { const d = cell * (a && b ? Math.SQRT2 : 1); let long = d; for (const e of [1, -1]) { let q = p; while (!q.held) { q = next(q, a * e, b * e); long += d; if (!q || long > BRIDGE) return false; } } return true; });
  const loose = new Set(all.filter((p) => !p.held && p.far * cell > LEDGE && !spans(p))), out = [];
  while (loose.size) {
    const first = loose.values().next().value, spots = [first]; loose.delete(first); for (const p of spots) for (const [a, b] of AROUND) { const q = next(p, a, b); if (q && loose.delete(q)) spots.push(q); }
    const area = spots.length * cell ** 2, island = spots.every((p) => p.far === Infinity), high = Math.max(...[spots.reduce((m, p) => Math.max(m, p.z - p.floor), 0)]);
    if (!island && (area < 3 || high < LEAST || (area < 15 && spots.every((p) => p.far * cell <= 3.1)))) continue; // a hair of plastic at the top of a hole, or a small knob, comes out well enough
     out.push({ spots, area, island, room: spots.reduce((s, p) => s + (p.z - p.floor), 0) * cell ** 2 });
  }
  return out;
}

/** Break-away supports, for a part placed by m and standing on its lowest point: walls two lines wide that stop a layer short of the part. Lines at the top are 3 mm apart and rest on fewer walls below. Null when it needs none. */
export function supports(mesh, m = IDENTITY) {
  const size = bounds(mesh.positions, m).size, cell = Math.max(CELL, Math.sqrt((size[0] * size[1]) / 90000)), high = size[2], rim = Math.ceil(Math.max(6, high / 8) / 2 / cell) + 2, C = columns(mesh, m, cell, rim), { nx, ny, x0, y0, of, lo } = C, found = hanging(C); if (!found.length) return null;
  const positions = [], indices = []; let volume = 0, area = 0, onPart = false;
  /** One upright wall as a closed solid: line = [[along, low, high]], `side` where it stands, going along x or y. */
  const wall = (line, side, alongX, wide) => {
    const keep = line.filter((p, k) => { if (!k || k === line.length - 1) return true; const a = line[k - 1], b = line[k + 1], t = (p[0] - a[0]) / (b[0] - a[0]); return Math.abs(a[1] + (b[1] - a[1]) * t - p[1]) > 2e-3 || Math.abs(a[2] + (b[2] - a[2]) * t - p[2]) > 2e-3; }), base = positions.length / 3, w = wide / 2, quad = (a, b, c, d) => (alongX ? indices.push(base + a, base + b, base + c, base + a, base + c, base + d) : indices.push(base + a, base + c, base + b, base + a, base + d, base + c));
    for (const [t, l, h] of keep) for (const [s, z] of [[-w, l], [w, l], [w, h], [-w, h]]) positions.push(...(alongX ? [t, side + s, z] : [side + s, t, z]));
    for (let k = 0; k + 1 < keep.length; k++) { const a = k * 4, b = a + 4; for (let e = 0; e < 4; e++) quad(a + e, a + ((e + 1) % 4), b + ((e + 1) % 4), b + e); volume += ((keep[k][2] - keep[k][1] + keep[k + 1][2] - keep[k + 1][1]) / 2) * (keep[k + 1][0] - keep[k][0]) * wide; }
    const z = (keep.length - 1) * 4; quad(3, 2, 1, 0); quad(z, z + 1, z + 2, z + 3);
  };
  for (const f of found) {
    const top = new Map(), put = (i, j, z) => { const c = j * nx + i; if (!(top.get(c) <= z)) top.set(c, z); }; let i0 = Infinity, i1 = -Infinity, j0 = Infinity, j1 = -Infinity; for (const p of f.spots) { put(p.i, p.j, p.z); i0 = Math.min(i0, p.i); i1 = Math.max(i1, p.i); j0 = Math.min(j0, p.j); j1 = Math.max(j1, p.j); }
    // Something small and high gets a wider stand than itself.
    const tall = Math.max(...[f.spots.reduce((s, p) => Math.max(s, p.z - p.floor), 0)]), least = Math.max(6, tall / 8), slim = Math.min(i1 - i0, j1 - j0) * cell; for (let grow = Math.min(rim - 2, Math.ceil((least - slim) / 2 / cell)); grow > 0; grow--) for (const [c, z] of [...top]) for (const [a, b] of AROUND.slice(0, 4)) { const i = (c % nx) + a, j = Math.floor(c / nx) + b; if (i > 0 && j > 0 && i < nx - 1 && j < ny - 1 && !top.has(j * nx + i)) put(i, j, z); }
    // What is free under it, a cell away from the part all round.
    const free = new Map(); for (const [c, z] of top) {
      let low = lo[2], up = z; const mine = of[c]; if (mine) for (let k = 0; k < mine.length; k += 2) { if (mine[k] >= z - 1e-6) break; if (mine[k + 1] < z - 1e-6) low = Math.max(low, mine[k + 1]); else up = -Infinity; } const rest = low;
      const i = c % nx, j = Math.floor(c / nx); for (const [a, b] of AROUND) { const s = of[(j + b) * nx + i + a]; if (s) for (let k = 0; k < s.length; k += 2) { const [p, q] = [s[k], s[k + 1]]; if (q <= low || p >= up) continue; if (Math.abs(p - z) <= cell * 1.5) up = Math.min(up, z - 0.42 * Math.max(0, z - p)); else if (q < up) low = Math.max(low, q - rest <= cell * 1.5 ? rest + 0.42 * (q - rest) : q); else up = p > low ? Math.min(up, p) : -Infinity; } }
      const stands = low > lo[2] + 1e-6, l = stands ? low + AIR : low, h = up - AIR; if (h - l > AIR * 2) { free.set(c, [l, h]); if (stands) onPart = true; }
    }
    const big = Math.min(i1 - i0, j1 - j0) > EVERY * 2, pi = big ? 0 : Math.round((i0 + i1) / 2) % EVERY, pj = big ? 0 : Math.round((j0 + j1) / 2) % EVERY, before = volume;
    /** The part stands on the bed close by, so a wide foot would grow onto it. */
    const close = (i, j) => { const n = Math.ceil((FOOT / 2 + 0.35) / cell); for (let b = -n; b <= n; b++) for (let a = -n; a <= n; a++) { const s = of[(j + b) * nx + i + a]; if (s && s[0] < lo[2] + 0.6) return true; } return false; };
    for (const alongX of [true, false]) for (let s = alongX ? pj : pi, n = 0; s < (alongX ? ny : nx); s += big && !alongX ? EVERY * 2 : EVERY, n++) {
      const beam = big && alongX && n % 4 > 0, rests = (t) => t % (EVERY * 2) === 0 && (free.has((s + 1) * nx + t) || free.has((s - 1) * nx + t));
      let run = [], from = 0; const long = alongX ? nx : ny, at0 = alongX ? x0 : y0, side = (alongX ? y0 : x0) + s * cell, end = () => {
        // A line that rests on the walls across it, and reaches out past the last of them no faster than 45 degrees.
        if (beam && run.length > 1) { const on = run.map((_, k) => k).filter((k) => rests(from + k)); if (on.length) { const stops = [0, ...on, run.length - 1], under = run.map(([, , h]) => h); // between two walls it is level, as a bridge has to be
          for (let q = 0; q + 1 < stops.length; q++) { const [a, b] = [stops[q], stops[q + 1]]; if (q && q < stops.length - 2) { const least = Math.min(...run.slice(a, b + 1).map((p) => p[2])); for (let k = a; k <= b; k++) under[k] = Math.min(under[k], least); } else for (let k = a; k <= b; k++) { const far = q ? b - k : k - a, end = run[q ? b : a][2]; under[k] = Math.min(under[k], end - far * cell); } }
          run = run.map(([x, l, h], k) => [x, Math.max(l, under[k] - BEAM), h]); } }
        if (run.length) { const e = cell * (alongX ? 0.31 : 0.37), thick = alongX ? WALL : WALL + 0.02, line = run.length > 1 ? run.map((p, k) => (k ? (k === run.length - 1 ? [p[0] + e, p[1], p[2]] : p) : [p[0] - e, p[1], p[2]])) : [[run[0][0] - e, run[0][1], run[0][2]], [run[0][0] + e, run[0][1], run[0][2]]];
          const meets = run.some((_, k) => { const t = from + k, step = big && alongX ? EVERY * 2 : EVERY; return t % step === (alongX ? pi : pj) && [-1, 1].some((d) => free.has(alongX ? (s + d) * nx + t : t * nx + s + d)); }); // a stub by itself would only fall over
          if (run.length > 3 || (run.length > 1 && meets)) { wall(line, side, alongX, thick); let foot = []; for (const [k, p] of [...line, null].entries()) { if (p && p[1] <= lo[2] + 1e-6 && p[2] > lo[2] + 1 && !close(alongX ? from + k : s, alongX ? s : from + k)) foot.push([p[0], lo[2], lo[2] + 0.3 + (alongX ? 0 : 0.01)]); else { if (foot.length > 1) wall(foot, side, alongX, alongX ? FOOT : FOOT + 0.03); foot = []; } } } } run = []; };
      for (let t = 0; t < long; t++) { const q = free.get(alongX ? s * nx + t : t * nx + s), last = run.at(-1); if (!q || (last && (q[0] >= last[2] - 0.05 || q[1] <= last[1] + 0.05))) end(); if (q && !run.length) from = t; if (q) run.push([at0 + t * cell, q[0], q[1]]); } end();
    }
    if (volume > before) area += f.area;
  }
  return positions.length ? { mesh: { positions: new Float32Array(positions), indices: new Uint32Array(indices) }, volume, area, onPart } : null;
}

/** The turn that lays the side facing `n` on the bed, as printRotate takes it. */
const down = (n) => { const r = Math.hypot(n[1], n[2]), deg = (v) => +((v * 180) / Math.PI).toFixed(3) || 0; return [r < 1e-9 ? 0 : deg(Math.atan2(-n[1], -n[2])), deg(Math.atan2(n[0], r)), 0]; };
/** What lying this way costs, in mm3 of plastic or its worth in risk. */
function cost(mesh, rotate, bed) {
  const m = placement({ rotate }), { positions: P, indices: I } = mesh, b = bounds(P, m), [w, d, h] = b.size; let touch = 0, solidity = 0;
  for (let t = 0; t < I.length; t += 3) { const [p, q, r] = [0, 1, 2].map((k) => apply(m, P.subarray(I[t + k] * 3, I[t + k] * 3 + 3))), a = ((q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1])) / 2; solidity += (a * (p[2] + q[2] + r[2])) / 3; if (a < 0 && Math.max(p[2], q[2], r[2]) - b.min[2] < 0.05) touch -= a; }
  const cell = Math.min(3, Math.max(CELL, Math.sqrt((w * d) / 3000))), air = hanging(columns(mesh, m, cell)), area = air.reduce((s, f) => s + f.area, 0), room = air.reduce((s, f) => s + f.room, 0), skin = Math.abs(solidity) ** (2 / 3), lean = h / Math.sqrt(Math.max(touch, 1));
  const fits = !bed || (h <= bed[2] && ((w <= bed[0] && d <= bed[1]) || (d <= bed[0] && w <= bed[1])));
  return { rotate, area, touch, worth: 0.36 * room + 1.5 * area + 2 * h + Math.max(0, lean - 4) * skin * 0.3 + (touch < 20 ? skin * 3 : 0) + (fits ? 0 : 1e9) };
}
/** The best way for a part to lie: { rotate, area, asDrawn }. It stays as it was drawn unless another way is clearly better. */
export function lie(mesh, bed) {
  const { positions: P, indices: I } = mesh, faces = new Map(); let total = 0;
  for (let t = 0; t < I.length; t += 3) { const [p, q, r] = [0, 1, 2].map((k) => I[t + k] * 3), u = [0, 1, 2].map((k) => P[q + k] - P[p + k]), v = [0, 1, 2].map((k) => P[r + k] - P[p + k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], a = Math.hypot(...n) / 2; if (a < 1e-9) continue; total += a; const key = unit(n).map((x) => Math.round(x * 50)).join(), f = faces.get(key) ?? { a: 0, n: [0, 0, 0] }; f.a += a; for (let k = 0; k < 3; k++) f.n[k] += n[k]; faces.set(key, f); }
  const ways = new Map([[0, 0, -1], [0, 0, 1], [0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], ...[...faces.values()].filter((f) => f.a > total * 0.02).sort((a, b) => b.a - a.a).slice(0, 10).map((f) => unit(f.n))].map((n) => { const r = down(n); return [r.map((x) => Math.round(x)).join(), r]; }));
  const all = [...ways.values()].map((r) => cost(mesh, r, bed)), drawn = all[0], best = all.reduce((a, b) => (b.worth < a.worth ? b : a)); return best.worth < drawn.worth * 0.8 - 5 ? { ...best, asDrawn: false } : { ...drawn, asDrawn: true };
}
/** A way to lie that is clearly better than the one the design asks for, or null. */
export function better(mesh, rotate, bed) { const now = cost(mesh, rotate, bed), best = lie(mesh, bed); return best.worth < now.worth * 0.7 - 20 ? { ...best, now: now.area } : null; }

const kept = new WeakMap();
/** Supports for a part lying this way, worked out once. */
export function supportsFor(part, turned) { if (part.support === false) return null; let own = kept.get(part.mesh); if (!own) kept.set(part.mesh, (own = new Map())); const key = turned.map((v) => v.toFixed(4)).join(); if (!own.has(key)) own.set(key, supports(part.mesh, turned)); return own.get(key); }
