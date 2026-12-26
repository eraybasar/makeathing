// Where a hand holds a tool: which end of a screw takes the driver, how deep its slot is, and where there is room.
import { add, apply, cross, dot, invert, mul, sub, turn, unit } from './math.js';

const boxes = new WeakMap(), boxOf = (mesh) => { let b = boxes.get(mesh); if (b) return b; const P = mesh.positions, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i++) { const k = i % 3; if (P[i] < lo[k]) lo[k] = P[i]; if (P[i] > hi[k]) hi[k] = P[i]; } boxes.set(mesh, (b = { lo, hi })); return b; };
/** How far along a ray each surface of these solids is. solids: [{ mesh, inv }] */
export function hits(solids, p, n) {
  const out = []; for (const { mesh, inv } of solids) {
    const o = apply(inv, p), d = turn(inv, n), { lo, hi } = boxOf(mesh); let near = 0, far = 1e9; for (let k = 0; k < 3; k++) { if (Math.abs(d[k]) < 1e-9) { if (o[k] < lo[k] || o[k] > hi[k]) far = -1; continue; } const a = (lo[k] - o[k]) / d[k], b = (hi[k] - o[k]) / d[k]; near = Math.max(near, Math.min(a, b)); far = Math.min(far, Math.max(a, b)); } if (near > far) continue;
    const { positions: P, indices: I } = mesh; for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ax = P[a], ay = P[a + 1], az = P[a + 2], ex = P[b] - ax, ey = P[b + 1] - ay, ez = P[b + 2] - az, fx = P[c] - ax, fy = P[c + 1] - ay, fz = P[c + 2] - az, hx = d[1] * fz - d[2] * fy, hy = d[2] * fx - d[0] * fz, hz = d[0] * fy - d[1] * fx, det = ex * hx + ey * hy + ez * hz; if (Math.abs(det) < 1e-12) continue; const sx = o[0] - ax, sy = o[1] - ay, sz = o[2] - az, u = (sx * hx + sy * hy + sz * hz) / det; if (u < 0 || u > 1) continue; const qx = sy * ez - sz * ey, qy = sz * ex - sx * ez, qz = sx * ey - sy * ex, w = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (w < 0 || u + w > 1) continue; const s = (fx * qx + fy * qy + fz * qz) / det; if (s > 1e-4) out.push(s); } }
  return out;
}
export const solid = (part, matrix) => ({ mesh: part.mesh, inv: invert(matrix) });
export const sideOf = (n) => unit(cross(Math.abs(n[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1], n));

const drives = new WeakMap();
/** The driven end of a screw, bolt, nut or insert, in its own axes: { at, out, d: head width, head: its height, long, deep: slot depth, sure }. */
export function driveOf(part) {
  const was = drives.get(part.mesh); if (was) return was; const P = part.mesh.positions, { lo, hi } = boxOf(part.mesh), size = hi.map((v, k) => v - lo[k]), mid = lo.map((v, k) => (v + hi[k]) / 2); let k;
  if (part.drive) k = part.drive.out.map(Math.abs).indexOf(Math.max(...part.drive.out.map(Math.abs))); else k = [0, 1, 2].map((q) => { const [a, b] = size.filter((_, x) => x !== q); return [Math.abs(a - b) / Math.max(a, b) - (q === 2 ? 1e-3 : 0), q]; }).sort((a, b) => a[0] - b[0])[0][1];
  const others = [0, 1, 2].filter((q) => q !== k), wide = (from, to) => { let r = 0; for (let i = 0; i < P.length; i += 3) if (P[i + k] >= from && P[i + k] <= to) r = Math.max(r, Math.hypot(P[i + others[0]] - mid[others[0]], P[i + others[1]] - mid[others[1]])); return r; }, slice = size[k] * 0.12, top = wide(hi[k] - slice, hi[k]), low = wide(lo[k], lo[k] + slice);
  const sure = !!part.drive || Math.abs(top - low) > 0.12 * Math.max(top, low), sign = part.drive ? Math.sign(part.drive.out[k]) : top >= low ? 1 : -1, out = [0, 0, 0], at = [...mid]; out[k] = sign; at[k] = sign > 0 ? hi[k] : lo[k]; const r = Math.max(top, low); let head = 0; for (let i = 0; i < P.length; i += 3) if (Math.hypot(P[i + others[0]] - mid[others[0]], P[i + others[1]] - mid[others[1]]) > r * 0.8) head = Math.max(head, Math.abs(P[i + k] - at[k]));
  const seen = hits([{ mesh: part.mesh, inv: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] }], add(at, mul(out, 1)), mul(out, -1)), deep = seen.length ? Math.max(0, Math.min(...seen) - 1) : 0, res = { at: part.drive?.at ?? at, out, d: r * 2 * (part.mesh.positions.length ? 1 : 1), head: Math.min(head, size[k]), long: size[k], deep, sure }; drives.set(part.mesh, res); return res;
}
/** How high above p, along n, something is still in the way of a shaft or handle this wide. 0: nothing. */
export function above(solids, p, n, radii) { const x = sideOf(n), y = cross(n, x); let far = 0; for (const r of radii) for (let i = 0; i < (r ? 10 : 1); i++) { const a = (i / 10) * 2 * Math.PI, q = add(p, add(mul(x, r * Math.cos(a)), mul(y, r * Math.sin(a)))); for (const t of hits(solids, add(q, mul(n, 0.3)), n)) far = Math.max(far, t + 0.3); } return far; }
/** The way round n with the most room for a handle of this length. Looks for the widest free arc, and prefers one that points up. */
export function roomy(solids, p, n, from, long) {
  const x = sideOf(n), y = cross(n, x), N = 24, way = Array.from({ length: N }, (_, i) => { const a = (i / N) * 2 * Math.PI; return add(mul(x, Math.cos(a)), mul(y, Math.sin(a))); }), free = way.map((w) => Math.min(long, ...hits(solids, add(p, mul(w, from)), w).map((t) => t + from)) / long);
  let best = 0, score = -1; for (let i = 0; i < N; i++) { let s = 1e9; for (let j = -2; j <= 2; j++) s = Math.min(s, free[(i + j + N) % N]); s = Math.min(s, 1) + 0.25 * way[i][2] + 0.05 * (free[(i + 3) % N] + free[(i + N - 3) % N]); if (s > score + 1e-6) { score = s; best = i; } } return way[best];
}
/** The clearest of several directions to come from; earlier ones win a tie. */
export function clearest(solids, p, ways, long) { let best = ways[0], score = -1; for (const w of ways.map(unit)) { const s = Math.min(long, ...hits(solids, add(p, mul(w, 2)), w)); if (s > score + 1) { score = s; best = w; } } return best; }
export { add, apply, cross, dot, mul, sub, turn, unit };
