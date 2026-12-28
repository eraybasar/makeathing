// Looks for geometry that is broken, or that no printer can make: what a slicer would refuse, repair in its own way, or silently leave out. Browser-safe.
import { weld } from './files.js';
import { thinnest } from './checks.js';

const LINE = 0.4, WALLS = 0.8; // mm: what a common nozzle can lay down at all; a wall that holds
const spot = (p) => `near ${p.map((v) => +v.toFixed(1) || 0).join(', ')}`;

/** Problems of a mesh by itself: [{ kind, count, at, text }]. A sound one has none. */
export function flaws(mesh) {
  const out = [], { positions: P, indices: I } = mesh, say = (kind, count, at, text) => out.push({ kind, count, at, text });
  for (let i = 0; i < P.length; i++) if (!Number.isFinite(P[i])) { say('numbers', 1, null, 'has points that are not numbers'); return out; }
  if (!I.length) { say('empty', 1, null, 'has no surface'); return out; }
  const { points, triangles: T } = weld(mesh), edges = new Map(), faces = new Map(), mid = (...v) => [0, 1, 2].map((k) => v.reduce((s, n) => s + points[n][k], 0) / v.length);
  T.forEach((t, n) => { const key = [...t].sort((a, b) => a - b).join(); if (faces.has(key)) faces.get(key).push(n); else faces.set(key, [n]); for (let e = 0; e < 3; e++) { const a = t[e], b = t[(e + 1) % 3], k = a < b ? `${a},${b}` : `${b},${a}`, f = edges.get(k) ?? { on: 0, back: 0, a, b, of: [] }; if (a < b) f.on++; else f.back++; f.of.push(n); edges.set(k, f); } });
  // Two faces on the same three corners have nothing between them.
  const flat = [...faces.values()].filter((f) => f.length > 1), folded = new Set(flat.flat()); if (flat.length) say('zero', flat.length, mid(...T[flat[0][0]]), 'has a wall with no thickness: two faces lie on each other. Give it a thickness, or remove it');
  const kinds = { open: [], turned: [], shared: [] }; for (const e of edges.values()) { if (e.of.some((n) => folded.has(n))) continue; const n = e.on + e.back; if (n === 1) kinds.open.push(e); else if (n > 2) kinds.shared.push(e); else if (e.on !== 1) kinds.turned.push(e); }
  const long = (l) => l.reduce((m, e) => (dist(e) > dist(m) ? e : m)), dist = (e) => Math.hypot(...points[e.a].map((v, k) => v - points[e.b][k]));
  if (kinds.open.length) { const e = long(kinds.open); say('open', kinds.open.length, mid(e.a, e.b), 'is not closed: its surface has a gap, so there is no inside to fill. Close the shape, or build it as a solid'); }
  if (kinds.shared.length) { const e = long(kinds.shared); say('shared', kinds.shared.length, mid(e.a, e.b), 'touches itself along a line with no width. Overlap the two pieces by at least 0.4 mm, or keep them apart'); }
  if (kinds.turned.length) { const e = long(kinds.turned); say('turned', kinds.turned.length, mid(e.a, e.b), 'has faces that point the wrong way'); }
  // Loose crumbs, often left over from a cut, and pieces that are inside out.
  const root = T.map((_, n) => n), top = (n) => { while (root[n] !== n) n = root[n] = root[root[n]]; return n; }; for (const e of edges.values()) for (const n of e.of) root[top(n)] = top(e.of[0]);
  const shells = new Map(); T.forEach((t, n) => { const r = top(n), s = shells.get(r) ?? { volume: 0, at: points[t[0]], lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] }, [a, b, c] = t.map((v) => points[v]); s.volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; for (const p of [a, b, c]) for (let k = 0; k < 3; k++) { s.lo[k] = Math.min(s.lo[k], p[k]); s.hi[k] = Math.max(s.hi[k], p[k]); } shells.set(r, s); });
  const all = [...shells.values()], total = all.reduce((s, q) => s + q.volume, 0), crumbs = all.filter((s) => Math.abs(s.volume) < 1 && Math.abs(s.volume) < Math.abs(total) * 0.01);
  if (!kinds.open.length && total <= 0) say(Math.abs(total) < 1e-6 ? 'zero' : 'inside', 1, all[0].at, Math.abs(total) < 1e-6 ? 'has no volume' : 'is inside out');
  if (crumbs.length) say('crumbs', crumbs.length, crumbs[0].at, `has ${crumbs.length === 1 ? 'a stray crumb' : `${crumbs.length} stray crumbs`} smaller than 1 mm3, usually left by a cut that stops just short. Let the cutting shape reach past the edge`);
  const thin = all.find((s) => !crumbs.includes(s) && Math.min(...s.hi.map((v, k) => v - s.lo[k])) < 0.02); if (thin && !out.some((f) => f.kind === 'zero')) say('zero', 1, thin.at, 'is flat: it has no thickness');
  return out;
}

/** Everything wrong with a part, worst first: [{ level: 'error' | 'warning', kind, at, text }]. thin: a wall already measured. */
export function lint(part, { thin = part.thinnest } = {}) {
  const own = flaws(part.mesh), out = own.map((f) => ({ level: 'error', ...f })); if (own.some((f) => ['numbers', 'empty'].includes(f.kind))) return out;
  const wall = thin === undefined ? thinnest(part.mesh) : thin;
  if (part.make === 'print' && wall && wall.t < WALLS) out.push(wall.t < LINE ? { level: 'error', kind: 'thin', count: 1, at: wall.at, text: `has a wall about ${wall.t.toFixed(2)} mm thick, thinner than the ${LINE} mm line a common nozzle lays, so the slicer leaves it out. Make it at least ${WALLS} mm` } : { level: 'warning', kind: 'thin', count: 1, at: wall.at, text: `has a wall about ${wall.t.toFixed(2)} mm thick: thinner than two 0.4 mm lines. Make it at least ${WALLS} mm where it has to hold` });
  return out;
}
export const told = (id, f) => `${id} ${f.text}${f.at ? ` (${spot(f.at)}${f.count > 1 ? `, ${f.count} places` : ''})` : ''}.`;
