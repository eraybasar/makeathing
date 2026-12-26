// Where a label can stand on screen: clear of the work, of the panels and of the other labels, and never far from its part.
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
/** The outline round a set of points. */
export function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (list) => { const out = []; for (const q of list) { while (out.length > 1 && cross(out.at(-2), out.at(-1), q) <= 0) out.pop(); out.push(q); } out.pop(); return out; };
  return p.length < 3 ? p : [...half(p), ...half(p.reverse())];
}
/** Whether a box { x, y, w, h } about its middle keeps a gap from an outline. */
export function clear(b, line, gap = 0) {
  const w = b.w / 2 + gap, h = b.h / 2 + gap, apart = (nx, ny) => { let lo = Infinity, hi = -Infinity; for (const [x, y] of line) { const v = x * nx + y * ny; if (v < lo) lo = v; if (v > hi) hi = v; } const m = b.x * nx + b.y * ny, r = Math.abs(nx) * w + Math.abs(ny) * h; return m + r <= lo || m - r >= hi; };
  if (!line.length || apart(1, 0) || apart(0, 1)) return true;
  return line.some(([x, y], n) => { const [u, v] = line[(n + 1) % line.length]; return apart(y - v, u - x); });
}
const hits = (a, b, gap) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + gap && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + gap;
const cuts = (a, b, c, d) => cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;
const WAYS = 24;
/**
 * The best place for one label. from: where its line leaves the part; lean: which way that line already heads; size: [w, h].
 * round: outlines to stay clear of, parts: the same part by part; taken: { box, line } of labels already placed; room: { x0, y0, x1, y1 }; was: the way it went last time.
 */
export function spot(o) { let best = null; for (const gap of [36, 20, 8]) { const q = place({ ...o, gap }); q.cost += (36 - gap) * 6; if (!best || q.cost < best.cost) best = q; if (best.cost < 220) break; }
  // Wide work, such as spread wings, leaves room between its parts that the outline round everything hides.
  if (best.cost > 200 && o.parts) for (const gap of [20, 8]) { const q = place({ ...o, round: o.parts, gap }); q.cost += 50 + (20 - gap) * 4; if (q.cost < best.cost) best = q; }
  return best;
}
function place({ from, lean = [0, 0], size: [w, h], round, taken = [], blocks = [], room, was = null, gap = 36, sunk = () => false }) {
  let best = null; const long = Math.hypot(room.x1 - room.x0, room.y1 - room.y0), l = Math.hypot(...lean);
  for (let n = 0; n < WAYS; n++) {
    const a = (n / WAYS) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); let cost = null, box = null;
    for (let t = 34; t < long; t += 6) {
      const b = { x: from[0] + c * (t + Math.abs(c) * w / 2), y: from[1] + s * (t + Math.abs(s) * h / 2), w, h }; if (b.x - w / 2 < room.x0 || b.x + w / 2 > room.x1 || b.y - h / 2 < room.y0 || b.y + h / 2 > room.y1) break;
      if (blocks.some((q) => hits(b, q, 8)) || taken.some((q) => hits(b, q.box, 10)) || !round.every((q) => clear(b, q, gap))) continue; box = b; cost = t; break;
    }
    if (!box) continue; cost += 80 * (1 - (l > 6 ? (c * lean[0] + s * lean[1]) / l : 0)) + (s > 0.1 ? 150 * s : 0) + (sunk([box.x, box.y]) ? 500 : 0) - (was === n ? 45 : 0); for (const q of taken) if (cuts(from, [box.x, box.y], q.line[0], q.line[1])) cost += 220;
    if (!best || cost < best.cost) best = { cost, box, way: n, c, s };
  }
  if (best) return best;
  // No clear space, as when zoomed right in: stay close, above and inside the window, off the other labels.
  const b = { x: Math.max(room.x0 + w / 2, Math.min(room.x1 - w / 2, from[0])), y: Math.max(room.y0 + h / 2, Math.min(room.y1 - h / 2, from[1] - 60)), w, h }; for (let n = 0; n < 8 && taken.some((q) => hits(b, q.box, 6)); n++) b.y = b.y + h + 8 > room.y1 - h / 2 ? room.y0 + h / 2 : b.y + h + 8;
  return { cost: Infinity, box: b, way: null, c: 0, s: -1 };
}
