// File writers that need only the mesh. Browser-safe: the viewer uses them too.
import { zipSync, strToU8 } from 'fflate';
import { PRINTERS } from './printers.js';
import { apply, bounds, placement, compose, invert, translation, IDENTITY } from './math.js';
import { supportsFor } from './lay.js';

export function stl(items) {
  const count = items.reduce((s, i) => s + i.mesh.indices.length / 3, 0), out = new DataView(new ArrayBuffer(84 + count * 50)); let o = 84;
  out.setUint32(80, count, true);
  for (const { mesh, matrix = IDENTITY } of items) for (let t = 0; t < mesh.indices.length; t += 3) {
    const v = [0, 1, 2].map((k) => { const i = mesh.indices[t + k] * 3; return apply(matrix, [mesh.positions[i], mesh.positions[i + 1], mesh.positions[i + 2]]); });
    const a = v[1].map((x, k) => x - v[0][k]), b = v[2].map((x, k) => x - v[0][k]), n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...n) || 1;
    for (const x of [...n.map((q) => q / l), ...v.flat()]) { out.setFloat32(o, x, true); o += 4; } o += 2;
  }
  return new Uint8Array(out.buffer);
}

/** Join vertices that share a place, so slicers see one closed surface. */
export function weld(mesh) {
  const seen = new Map(), points = [], map = [];
  for (let i = 0; i < mesh.positions.length; i += 3) { const p = [0, 1, 2].map((k) => mesh.positions[i + k]), key = p.map((v) => Math.round(v * 1e4)).join(); let n = seen.get(key); if (n === undefined) { seen.set(key, (n = points.length)); points.push(p); } map.push(n); }
  const triangles = [];
  for (let t = 0; t < mesh.indices.length; t += 3) { const q = [0, 1, 2].map((k) => map[mesh.indices[t + k]]); if (q[0] !== q[1] && q[1] !== q[2] && q[0] !== q[2]) triangles.push(q); }
  return { points, triangles };
}
const xml = (s) => String(s).replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** One mesh out of several: [{ mesh, matrix }]. */
export function joined(items) {
  const positions = new Float32Array(items.reduce((s, i) => s + i.mesh.positions.length, 0)), indices = new Uint32Array(items.reduce((s, i) => s + i.mesh.indices.length, 0)); let p = 0, n = 0;
  for (const { mesh, matrix = IDENTITY } of items) { const base = p / 3; for (const i of mesh.indices) indices[n++] = base + i; for (let i = 0; i < mesh.positions.length; i += 3, p += 3) positions.set(apply(matrix, [mesh.positions[i], mesh.positions[i + 1], mesh.positions[i + 2]]), p); }
  return { positions, indices };
}

/** items: [{ part, matrix, support }]. A part and its support are one mesh: slicers take two for two things, and would move them apart. picture: a PNG to show for the file. */
export function threemf(items, title = 'Makeathing', picture) {
  const parts = [...new Map(items.map((i) => [i.part.id, i.part])).values()], id = (p) => parts.indexOf(p) + 2, held = new Map(items.filter((i) => i.support).map((i) => [i.part.id, i])), numbers = (m) => [0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14].map((k) => +m[k].toFixed(6)).join(' ');
  const solid = (p, n) => { const h = held.get(p.id), w = weld(h ? joined([{ mesh: p.mesh, matrix: compose(invert(h.support.matrix), h.matrix) }, { mesh: h.support.mesh }]) : p.mesh); return `<object id="${id(p)}" type="model" name="${xml(p.label)}" pid="1" pindex="${n}"><mesh><vertices>${w.points.map((v) => `<vertex x="${+v[0].toFixed(4)}" y="${+v[1].toFixed(4)}" z="${+v[2].toFixed(4)}"/>`).join('')}</vertices><triangles>${w.triangles.map((t) => `<triangle v1="${t[0]}" v2="${t[1]}" v3="${t[2]}"/>`).join('')}</triangles></mesh></object>`; };
  const model = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><metadata name="Title">${xml(title)}</metadata><metadata name="Application">Makeathing</metadata><resources><basematerials id="1">${parts.map((p) => `<base name="${xml(p.material)}" displaycolor="${p.color.toUpperCase()}FF"/>`).join('')}</basematerials>${parts.map(solid).join('')}</resources><build>${items.map((i) => `<item objectid="${id(i.part)}" transform="${numbers(i.support ? i.support.matrix : i.matrix ?? IDENTITY)}"/>`).join('')}</build></model>`;
  return zipSync({
    '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>' + (picture ? '<Default Extension="png" ContentType="image/png"/>' : '') + '</Types>'),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>' + (picture ? '<Relationship Target="/Metadata/thumbnail.png" Id="rel1" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/thumbnail"/>' : '') + '</Relationships>'),
    '3D/3dmodel.model': strToU8(model), ...(picture && { 'Metadata/thumbnail.png': [new Uint8Array(picture), { level: 0 }] }),
  });
}

/** What to assume until someone says: the bed size most people have. */
export const COMMON = PRINTERS.find((p) => p.short === 'A1');

/** Lay the printed parts out on as few beds as a simple shelf packing manages. One material to a bed: they want different heat, and most do not stick to each other. by: what else has to be the same on a bed. */
export function beds(design, printer = COMMON, { gap = 6, supports = true, by = (part) => part.material } = {}) {
  const [W, D, H] = printer.size, items = [], tooBig = [];
  for (const part of design.parts.filter((p) => p.make === 'print')) {
    let turned = placement({ rotate: part.printRotate ?? [0, 0, 0] }), b = bounds(part.mesh.positions, turned);
    if (b.size[1] > b.size[0]) { turned = compose(placement({ rotate: [0, 0, 90] }), turned); b = bounds(part.mesh.positions, turned); }
    const support = supports ? supportsFor(part, turned) : null; if (support) { const s = bounds(support.mesh.positions), lo = b.min.map((v, k) => Math.min(v, s.min[k])), hi = b.max.map((v, k) => Math.max(v, s.max[k])), size = hi.map((v, k) => v - lo[k]); if (size[0] <= W && size[1] <= D) b = { min: lo, max: hi, size }; }
    if (b.size[0] > W || b.size[1] > D || b.size[2] > H) { tooBig.push(part.id); continue; }
    for (let i = 0; i < part.count; i++) items.push({ part, turned, b, support });
  }
  const order = [...new Set(items.map((i) => by(i.part)))]; items.sort((a, b) => order.indexOf(by(a.part)) - order.indexOf(by(b.part)) || b.b.size[1] - a.b.size[1]);
  const plates = [];
  for (const it of items) {
    const [w, d] = it.b.size; let spot = null;
    for (const p of plates) {
      if (p.by !== by(it.part)) continue; const row = p.rows.find((r) => r.x + w <= W && d <= r.depth);
      if (row) { spot = [p, row.x, row.y]; row.x += w + gap; break; }
      if (p.y + d <= D) { p.rows.push({ x: w + gap, y: p.y, depth: d }); spot = [p, 0, p.y]; p.y += d + gap; break; }
    }
    if (!spot) { const p = { rows: [{ x: w + gap, y: 0, depth: d }], y: d + gap, items: [], material: it.part.material, by: by(it.part) }; plates.push(p); spot = [p, 0, 0]; }
    spot[0].items.push({ part: it.part, x: spot[1], y: spot[2], ...it });
  }
  for (const p of plates) {
    const w = Math.max(...p.items.map((i) => i.x + i.b.size[0])), d = Math.max(...p.items.map((i) => i.y + i.b.size[1]));
    p.items = p.items.map((i) => { const to = translation([i.x - i.b.min[0] + (W - w) / 2, i.y - i.b.min[1] + (D - d) / 2, -i.b.min[2]]); return { part: i.part, matrix: compose(to, i.turned), ...(i.support && { support: { ...i.support, matrix: to } }) }; }); delete p.rows; delete p.y; delete p.by;
  }
  return { printer, plates, tooBig };
}
/** What to call each bed's file. */
export const bedName = (plates, i) => `bed-${i + 1}${new Set(plates.map((p) => p.material)).size > 1 ? `-${String(plates[i].material).replace(/[^\w-]+/g, '-')}` : ''}.3mf`;

/** Which stock to buy and where to cut it: longest pieces first, saw width included. */
export function cutList(design, kerf = 3) {
  const groups = {};
  for (const p of design.parts.filter((q) => q.make === 'saw')) {
    const s = p.box[1].map((v, k) => v - p.box[0][k]).sort((a, b) => b - a), stock = p.stock ?? {}, name = stock.name ?? `${p.material} ${s[2].toFixed(0)} x ${s[1].toFixed(0)} mm`;
    const g = (groups[name] ??= { name, length: stock.length ?? 2400, price: stock.price, pieces: [] });
    for (let i = 0; i < p.count; i++) g.pieces.push({ part: p.id, label: p.label, length: s[0], width: s[1], thickness: s[2] });
  }
  return Object.values(groups).map((g) => {
    const boards = [], tooLong = [];
    for (const c of g.pieces.sort((a, b) => b.length - a.length)) { if (c.length > g.length) { tooLong.push(c); continue; } let b = boards.find((q) => q.left >= c.length); if (!b) boards.push((b = { left: g.length, cuts: [] })); b.cuts.push(c); b.left -= c.length + kerf; }
    return { ...g, kerf, boards, tooLong };
  });
}

export function dxf(loops, name = 'CUT') {
  const o = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1015', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES'];
  for (const l of loops) for (let i = 0; i + 1 < l.length; i++) o.push('0', 'LINE', '8', name, '10', l[i][0].toFixed(4), '20', l[i][1].toFixed(4), '30', '0', '11', l[i + 1][0].toFixed(4), '21', l[i + 1][1].toFixed(4), '31', '0');
  return strToU8([...o, '0', 'ENDSEC', '0', 'EOF', ''].join('\n'));
}
/** Chain edges end to end into closed loops. */
export function chain(edges) {
  const left = edges.map((e) => [...e]), out = [], close = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01;
  while (left.length) {
    let run = left.shift();
    for (let hit = true; hit;) { hit = false; for (let i = 0; i < left.length; i++) { const e = left[i]; if (close(run.at(-1), e[0])) run = run.concat(e.slice(1)); else if (close(run.at(-1), e.at(-1))) run = run.concat(e.reverse().slice(1)); else continue; left.splice(i, 1); hit = true; break; } }
    out.push(run);
  }
  return out;
}
export function svg(loops) {
  const all = loops.flat(), x = all.map((p) => p[0]), y = all.map((p) => p[1]), a = Math.min(...x), b = Math.max(...x), c = Math.min(...y), d = Math.max(...y), w = b - a, h = d - c;
  return strToU8(`<svg xmlns="http://www.w3.org/2000/svg" width="${w.toFixed(3)}mm" height="${h.toFixed(3)}mm" viewBox="0 0 ${w.toFixed(3)} ${h.toFixed(3)}"><g fill="none" stroke="#f00" stroke-width="0.1">${loops.map((l) => `<path d="M${l.map((p) => `${(p[0] - a).toFixed(3)} ${(d - p[1]).toFixed(3)}`).join('L')}Z"/>`).join('')}</g></svg>`);
}
