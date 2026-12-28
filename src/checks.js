import { apply, bounds, cross, dot, len, sub, unit, turn, placement } from './math.js';
import { better, supports, supportsFor } from './lay.js';

const tri = (mesh, t) => [0, 1, 2].map((k) => { const i = mesh.indices[t + k] * 3; return [mesh.positions[i], mesh.positions[i + 1], mesh.positions[i + 2]]; });

/** Wall thickness, sampled by shooting rays inwards from the surface. */
export function thinnest(mesh, samples = 500) {
  const count = mesh.indices.length / 3, tris = [], area = []; let total = 0;
  for (let t = 0; t < count; t++) { const v = tri(mesh, t * 3), n = cross(sub(v[1], v[0]), sub(v[2], v[0])), a = len(n) / 2; tris.push({ v, n: unit(n), e1: sub(v[1], v[0]), e2: sub(v[2], v[0]) }); total += a; area.push(total); }
  const found = []; let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let s = 0; s < samples; s++) {
    const pick = ((s + 0.5) / samples) * total; let lo = 0, hi = count - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (area[m] < pick) lo = m + 1; else hi = m; }
    const T = tris[lo]; let a = random(), b = random(); if (a + b > 1) { a = 1 - a; b = 1 - b; }
    const o = T.v[0].map((v, k) => v + a * T.e1[k] + b * T.e2[k] - T.n[k] * 1e-4), d = T.n.map((v) => -v);
    let best = Infinity, facing = 0;
    for (const Q of tris) {
      const h = cross(d, Q.e2), det = dot(Q.e1, h); if (Math.abs(det) < 1e-9) continue;
      const w = sub(o, Q.v[0]), u = dot(w, h) / det; if (u < 0 || u > 1) continue;
      const q = cross(w, Q.e1), v = dot(d, q) / det; if (v < 0 || u + v > 1) continue;
      const t = dot(Q.e2, q) / det; if (t > 1e-3 && t < best) { best = t; facing = dot(Q.n, d); }
    }
    // Only count walls: the far side must face roughly away, or sharp edges would look thin.
    if (best < Infinity && facing > 0.8) found.push({ t: best, at: o });
  }
  return found.sort((a, b) => a.t - b.t)[0] ?? null;
}

/** Thickness if the part is one flat sheet with straight sides, so it could be laser cut. Otherwise null. */
export function sheet({ mesh, box: [lo, hi] }) {
  const near = 0.02; for (const k of [0, 1, 2].sort((a, b) => hi[a] - lo[a] - (hi[b] - lo[b]))) {
    let ok = hi[k] - lo[k] <= 12; for (let t = 0; ok && t < mesh.indices.length; t += 3) { const v = tri(mesh, t), n = cross(sub(v[1], v[0]), sub(v[2], v[0])), a = len(n); if (a < 1e-6) continue; const up = Math.abs(n[k] / a); ok = up < 0.02 || (up > 0.999 && v.every((p) => Math.min(Math.abs(p[k] - lo[k]), Math.abs(p[k] - hi[k])) < near)); }
    if (ok) return hi[k] - lo[k];
  }
  return null;
}

const way = (r) => `printRotate: [${r.map((v) => +v.toFixed(1) || 0).join(', ')}]`;
/** How a part prints: the way it lies, what it needs under it, and what to look out for. */
export function printReport(part, printer) {
  const m = placement({ rotate: part.printRotate ?? [0, 0, 0] }), b = bounds(part.mesh.positions, m), notes = []; let contact = 0;
  for (let t = 0; t < part.mesh.indices.length; t += 3) {
    const v = tri(part.mesh, t).map((p) => apply(m, p)), n = cross(sub(v[1], v[0]), sub(v[2], v[0])), a = len(n) / 2; if (!a) continue;
    if (n[2] / (2 * a) < -0.99 && Math.max(v[0][2], v[1][2], v[2][2]) - b.min[2] < 0.05) contact += a;
  }
  const s = part.support === false ? supports(part.mesh, m) : supportsFor(part, m), held = s && part.support !== false, best = part.lies === 'asked' ? better(part.mesh, part.printRotate, printer?.size) : null;
  notes.push(part.lies === 'turned' ? `turned for printing (${way(part.printRotate)}), which needs less support than the way it is drawn` : part.lies === 'asked' ? 'lies the way the design asks' : 'lies the way it is drawn');
  if (held) notes.push(`needs support under ${(s.area / 100).toFixed(1)} cm2, so break-away supports are in the print files: ${((s.volume * part.density) / 1000).toFixed(1)} g${s.onPart ? '. Some stand on the part itself, so check a hand or pliers can reach them' : ''}. To do without, slope that underside 45 degrees or split the part there`);
  else if (s) notes.push(`${(s.area / 100).toFixed(1)} cm2 would hang in the air, and support: false leaves it so`); else notes.push('needs no support');
  if (best) notes.push(`${way(best.rotate)} would print better${best.area < best.now * 0.7 ? `: ${(best.area / 100).toFixed(1)} instead of ${(best.now / 100).toFixed(1)} cm2 to support` : ', standing lower or on a larger base'}. Keep this one only if strength or looks need it`);
  const fits = printer && b.size[2] <= printer.size[2] && ((b.size[0] <= printer.size[0] && b.size[1] <= printer.size[1]) || (b.size[1] <= printer.size[0] && b.size[0] <= printer.size[1]));
  if (printer && !fits) notes.push(`does not fit ${printer.name} (${printer.size.join(' x ')} mm)`);
  if (contact < 20) notes.push(`only ${contact.toFixed(0)} mm2 touches the bed: give it a flat face, or add a brim`);
  else if (b.size[2] > 6 * Math.sqrt(contact)) notes.push('tall on a small base: may wobble loose while printing, so add a brim');
  return { size: b.size, contact, support: held ? { area: s.area, volume: s.volume, onPart: s.onPart } : null, notes };
}

function hull2(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]), turnOf = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => { const h = []; for (const q of list) { while (h.length > 1 && turnOf(h.at(-2), h.at(-1), q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  return [...half(p), ...half(p.reverse())];
}

/** How far the whole object can lean before it falls, standing on its lowest points. */
export function stability(design) {
  let mass = 0, c = [0, 0, 0], low = Infinity;
  const all = [];
  for (const i of design.instances) {
    const p = design.parts.find((q) => q.id === i.part), g = apply(i.matrix, p.centre);
    mass += p.mass; c = c.map((v, k) => v + g[k] * p.mass);
    for (let v = 0; v < p.mesh.positions.length; v += 3) { const w = apply(i.matrix, [p.mesh.positions[v], p.mesh.positions[v + 1], p.mesh.positions[v + 2]]); all.push(w); if (w[2] < low) low = w[2]; }
  }
  c = c.map((v) => v / mass);
  const base = hull2(all.filter((p) => p[2] < low + 0.2));
  if (base.length < 3) return { mass, centre: c, tip: 0 };
  let edge = Infinity;
  base.forEach((a, i) => { const b = base[(i + 1) % base.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > 1e-6) edge = Math.min(edge, ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / l); });
  return { mass, centre: c, tip: edge <= 0 ? 0 : (Math.atan2(edge, c[2] - low) * 180) / Math.PI };
}
