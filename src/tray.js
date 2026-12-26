// Every part laid out on mats, one mat for each way of getting it.
import { apply, compose, placement, rotation, translation } from './math.js';

export const WAYS = { print: ['3D print', '#9fb4bb'], order: ['Order', '#bdb2cd'], laser: ['Laser cut', '#cbb88e'], saw: ['Saw', '#d9c3a5'], machine: ['Machine', '#aeb2c9'], hand: ['Cut by hand', '#d5d0bd'], buy: ['Buy', '#a9c0a3'] };

const boxOf = (part, m) => { const [a, b] = part.box, q = Array.from({ length: 8 }, (_, n) => apply(m, [0, 1, 2].map((k) => ((n >> k) & 1 ? b : a)[k]))); const lo = [0, 1, 2].map((k) => Math.min(...q.map((p) => p[k]))), hi = [0, 1, 2].map((k) => Math.max(...q.map((p) => p[k]))); return { lo, hi, size: hi.map((v, k) => v - lo[k]) }; };

/** items: [{ id, part, rest }]. Gives each a matrix, and each group its mat, standing on z. */
export function tray(items, z = 0) {
  const groups = Object.entries(WAYS).map(([make, [label, tint]]) => ({ make, label, tint, list: items.filter((i) => i.part.make === make) })).filter((g) => g.list.length), at = {}; let x0 = 0, tall = 1, deep = 1;
  const lying = groups.flatMap((g) => (g.list = g.list.map((i) => { let m = i.part.make === 'print' ? placement({ rotate: i.part.printRotate ?? [0, 0, 0] }) : [...i.rest.slice(0, 12), 0, 0, 0, 1], b = boxOf(i.part, m); if (b.size[1] > b.size[0]) { m = compose(rotation([0, 0, 1], 90), m); b = boxOf(i.part, m); } return { i, m, b }; }))), big = Math.max(...lying.map((l) => l.b.size[0])), gap = Math.max(3, big * 0.05), pad = gap * 1.8;
  for (const g of groups) {
    // Rows about as wide as the whole is deep; like parts stay together.
    g.list.sort((a, b) => b.b.size[1] - a.b.size[1] || a.i.part.id.localeCompare(b.i.part.id)); const area = g.list.reduce((s, l) => s + (l.b.size[0] + gap) * (l.b.size[1] + gap), 0), wide = Math.max(Math.sqrt(area * 1.5), ...g.list.map((l) => l.b.size[0])), rows = [];
    for (const l of g.list) { let r = rows.find((q) => q.w + l.b.size[0] <= wide && l.b.size[1] > q.d * 0.45); if (!r) rows.push((r = { w: 0, d: l.b.size[1], list: [] })); r.list.push([l, r.w]); r.w += l.b.size[0] + gap; }
    const w = Math.max(...rows.map((r) => r.w - gap)) + pad * 2, d = rows.reduce((s, r) => s + r.d + gap, -gap) + pad * 2; let y = d - pad;
    for (const r of rows) { for (const [l, x] of r.list) at[l.i.id] = compose(translation([x0 + pad + x - l.b.lo[0], y - r.d / 2 - (l.b.lo[1] + l.b.hi[1]) / 2, z - l.b.lo[2]]), l.m); y -= r.d + gap; }
    tall = Math.max(tall, ...g.list.map((l) => l.b.size[2])); deep = Math.max(deep, d); g.mat = { x: x0 + w / 2, y: d / 2, w, d, tint: g.tint }; g.tag = [x0 + w / 2, 0, z]; g.ids = g.list.map((l) => l.i.id); delete g.list; x0 += w + gap * 1.5;
  }
  const lo = [0, 0, z], hi = [x0 - gap * 1.5, deep, z + tall]; return { groups, at, box: { lo, hi, mid: lo.map((v, k) => (v + hi[k]) / 2), size: hi.map((v, k) => v - lo[k]) } };
}
