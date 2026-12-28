// Do the screws hold? One that bites both parts turns them together and never pulls the joint tight. Browser-safe.
import { apply, compose, invert } from './math.js';

const AROUND = 8, SHORT = 1; // lines along the shank; mm of bite that count

/** How much of a shank of diameter d and length l, head on z = 0 and pointing down, runs in solid. m: from the mesh to the screw. Null when it only passes through. */
export function bite(mesh, m, { d, l }) {
  const { positions: P, indices: I } = mesh, r = d * 0.455, at = Array.from({ length: AROUND }, (_, k) => [r * Math.cos((k + 0.37) * 2 * Math.PI / AROUND), r * Math.sin((k + 0.37) * 2 * Math.PI / AROUND)]), hits = at.map(() => []), V = new Float64Array(P.length);
  for (let i = 0; i < P.length; i += 3) { const p = apply(m, [P[i], P[i + 1], P[i + 2]]); V[i] = p[0]; V[i + 1] = p[1]; V[i + 2] = p[2]; }
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3; if (Math.min(V[a], V[b], V[c]) > r || Math.max(V[a], V[b], V[c]) < -r || Math.min(V[a + 1], V[b + 1], V[c + 1]) > r || Math.max(V[a + 1], V[b + 1], V[c + 1]) < -r) continue;
    const det = (V[b] - V[a]) * (V[c + 1] - V[a + 1]) - (V[c] - V[a]) * (V[b + 1] - V[a + 1]); if (Math.abs(det) < 1e-12) continue;
    at.forEach(([x, y], k) => { const v = ((x - V[a]) * (V[c + 1] - V[a + 1]) - (V[c] - V[a]) * (y - V[a + 1])) / det, w = ((V[b] - V[a]) * (y - V[a + 1]) - (x - V[a]) * (V[b + 1] - V[a + 1])) / det; if (v >= 0 && w >= 0 && v + w <= 1) hits[k].push(V[a + 2] + v * (V[b + 2] - V[a + 2]) + w * (V[c + 2] - V[a + 2])); });
  }
  const held = hits.map((h) => { h.sort((p, q) => p - q); let long = 0, top = -Infinity; for (let k = 0; k + 1 < h.length; k += 2) { const lo = Math.max(h[k], -l), hi = Math.min(h[k + 1], 0); if (hi > lo) { long += hi - lo; top = Math.max(top, hi); } } return { long, top }; }).filter((q) => q.long >= SHORT);
  return held.length > AROUND / 2 ? { long: held.reduce((s, q) => s + q.long, 0) / held.length, top: Math.max(...held.map((q) => q.top)) } : null;
}

/** What is wrong with the self-tapping screws of a design, in words. free: pairs the design says may overlap. */
export function loose(design, free = []) {
  const said = new Set(), part = (i) => design.parts.find((p) => p.id === i.part), is = (n, i) => n === i.id || n === i.part;
  for (const i of design.instances) {
    const s = part(i); if (!s.bites || !s.shank) continue; const { d, l } = s.shank, to = invert(i.matrix), into = [];
    for (const o of design.instances) { const p = part(o); if (o === i || p.bites) continue; const b = bite(p.mesh, compose(to, o.matrix), s.shank); if (b) into.push({ p, o, ...b }); }
    if (!into.length) { said.add(`${s.label} (${s.id}) bites into nothing: every hole it goes through is wider than it is. Cut its .grip() from the part it holds on to.`); continue; }
    // Holes in bought parts are drawn as sellers list them, so only parts made here are judged.
    const ours = into.filter((q) => q.p.make !== 'buy' && !free.some(([a, b]) => (is(a, i) && is(b, q.o)) || (is(b, i) && is(a, q.o)))).sort((a, b) => b.top - a.top), names = [...new Set(ours.map((q) => q.p.label))];
    if (names.length > 1) said.add(`${s.label} (${s.id}) bites into both ${names.slice(0, -1).join(', ')} and ${names.at(-1)}, so it can never pull them together. ${ours[0].p.label}, under its head, needs a clear hole: cut its .through() there (${+(d + 0.4).toFixed(1)} mm wide), and .grip() from the other.`);
    else if (names.length && ours[0].long < d * 1.5) said.add(`${s.label} (${s.id}) bites only ${ours[0].long.toFixed(1)} mm into ${names[0]}. Plastic wants at least ${(d * 2).toFixed(0)} mm: use a longer screw than ${l} mm, or bring the parts closer.`);
  }
  return [...said];
}
