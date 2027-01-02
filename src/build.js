// Turns what a design returns into the finished design: parts, joints, cables, and what is wrong with them.
// No files and no process here, so it runs wherever the kernel does: Node, or a browser.
import { SETTINGS, THINGS, MOST } from './settings.js';
import { material, suits, MATERIALS, MAKES, PICKS } from './materials.js';
import { placement, pose, compose, invert, unit, apply, dot } from './math.js';
import { suited, usable } from './printers.js';
import { stressTest, paint } from './stress.js';
import { sheet, stability, thinnest } from './checks.js';
import { lie } from './lay.js';
import { sunk } from './overlap.js';
import { missed } from './several.js';
import { flaws } from './lint.js';
import { loose } from './fix.js';
import { audit, buried, forgotten, readParts, readWires } from './wiring.js';

const PROCESSES = Object.keys(MAKES);

const sprung = (j, id) => {
  if (j.spring == null) return null; const s = typeof j.spring === 'number' ? { rate: j.spring } : j.spring, { rate, damping = 0.03 } = s;
  if (!(Number.isFinite(rate) && rate > 0 && Number.isFinite(damping) && damping >= 0)) throw new Error(`${id}: spring is its rate above 0, in ${j.type === 'hinge' ? 'N·mm per degree' : 'N per mm'}, or { rate, damping }.`);
  if (j.follows) throw new Error(`${id}: a joint cannot both follow another and have a spring.`); return { rate, damping };
};
const drag = (v, id) => { if (!Number.isFinite(v) || v < 0) throw new Error(`${id}: friction is 0 (spins freely), 1 (normal) or more (stiffer).`); return v; };
/** What lies on the desk about this design: { books: [[title, author]], note: [lines], stickies: [texts], things: [name or [name, colour]] }. */
const said = (v, most) => (typeof v === 'string' ? v.trim().slice(0, most) : '');
const desk = (v) => { const o = v && typeof v === 'object' ? v : {}, many = (q) => (Array.isArray(q) ? q : q ? [q] : []); return { books: many(o.books).slice(0, 12).map((q) => (Array.isArray(q) ? q : [q]).slice(0, 2).map((t) => said(t, 70))).filter((q) => q[0]).map(([t, by = '']) => [t, by]), note: many(o.note).map((t) => said(t, 60)).filter(Boolean).slice(0, 6), stickies: many(o.stickies).map((t) => said(t, 60)).filter(Boolean).slice(0, 3), things: many(o.things).map((q) => (typeof q === 'string' ? [q] : Array.isArray(q) ? q : [])).filter(([n]) => { if (n != null && !Object.hasOwn(THINGS, n)) throw new Error(`desk: there is no "${n}" to lay out. There is ${Object.keys(THINGS).join(', ')}.`); return n != null; }).slice(0, MOST).map(([n, c]) => (/^#[0-9a-f]{6}$/i.test(c ?? '') ? [n, c] : [n])) }; };
const place = (v, what) => { if (v != null && !SETTINGS.includes(v)) throw new Error(`${what} is one of ${SETTINGS.join(', ')}, got ${JSON.stringify(v)}.`); return v ?? null; };
const list = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
const vec = (v, what) => { if (!Array.isArray(v) || v.length !== 3 || !v.every(Number.isFinite)) throw new Error(`${what} must be three numbers, got ${JSON.stringify(v)}.`); return v; };

/** How full a part is printed, 0 to 1. Nothing: as the slicer usually does. */
const full = (v, id) => { if (v == null) return null; if (typeof v !== 'number' || !(v >= 0 && v <= 1)) throw new Error(`${id}: infill is a share from 0 to 1, where 1 is solid.`); return v; };
/** The design's own named sets of sizes, only those that fit its sliders. */
const presetsOf = (source, params) => Object.entries(source.presets ?? {}).map(([name, set]) => {
  if (!set || typeof set !== 'object') throw new Error(`Preset "${name}" should be sizes by name, like { width: 40 }.`);
  for (const id of Object.keys(set)) if (!params.some((p) => p.id === id)) throw new Error(`Preset "${name}" sets "${id}", which is not in params.`);
  return { name, values: { ...set } };
});
/** Asks the design for its parts. source: the design's module. */
async function evaluate({ values, setup }, { k, source }) {
  if (typeof source.default !== 'function') throw new Error('design.mjs must `export default` a function (params, k) => ({ parts, ... }).');
  const params = Object.entries(source.params ?? {}).map(([id, p]) => {
    const spec = typeof p === 'object' ? p : { value: p }, set = values?.[id];
    const value = set === undefined || typeof set !== typeof spec.value ? spec.value : set;
    return { id, label: spec.label ?? id, unit: spec.unit ?? (typeof spec.value === 'number' ? 'mm' : ''), min: spec.min, max: spec.max, step: spec.step, options: spec.options, initial: spec.value, value: typeof value === 'number' ? Math.min(spec.max ?? Infinity, Math.max(spec.min ?? -Infinity, value)) : value };
  });
  k.setup = { printer: setup?.printer ? { name: setup.printer.name, size: [...setup.printer.size] } : null, filament: setup?.filament ?? null };
  const made = await source.default(Object.fromEntries(params.map((p) => [p.id, p.value])), k);
  if (!made?.parts || !Object.keys(made.parts).length) throw new Error('The design returned no parts.');
  return { made, params, presets: presetsOf(source, params) };
}

/** Made another way than it was drawn for: what about the shape no longer suits. */
function refit(p, parts, instances) {
  if (p.make === p.drawn.make) return []; const out = [], how = MAKES[p.make], hard = !['PA12', 'TPU', 'Acrylic', ...MAKES.print.from].includes(p.material);
  if (p.make === 'laser' && !p.flat) out.push('It is not a flat sheet, so it cannot be laser cut.');
  if (how.wall) { const w = thinnest(p.mesh, 300); if (w && w.t < how.wall) out.push(`Its thinnest wall is about ${w.t.toFixed(1)} mm. Many shops want at least ${how.wall} mm.`); }
  if (p.make === 'machine') out.push('Inside corners need to be round, and every pocket open to a cutter.');
  if (hard) { // screws that cut their own thread in plastic
    const mine = instances.filter((i) => i.part === p.id).map((i) => invert(i.matrix)), into = parts.filter((q) => q.bites && instances.some((i) => i.part === q.id && mine.some((m) => { const to = compose(m, i.matrix); for (let v = 0; v < q.mesh.positions.length; v += 9) { const w = apply(to, [q.mesh.positions[v], q.mesh.positions[v + 1], q.mesh.positions[v + 2]]); if (w.every((x, k) => x > p.box[0][k] + 0.2 && x < p.box[1][k] - 0.2)) return true; } return false; })));
    if (into.length) out.push(`Screws here cut their own thread in plastic (${[...new Set(into.map((q) => q.label))].join(', ')}). Metal and wood need threaded or through holes.`);
  }
  return out;
}

/** One job on a design: build, check, stress or export. memory: solids remembered from the run before, if any. */
export async function build(job, { R, k, source, memory = null }) {
  volumeOf = R.measureVolume; missed.length = 0; const { made, params, presets } = await evaluate(job, { k, source });
  for (const p of Object.values(made.parts)) if (p && !p.mesh && p.material == null && (p.make ?? 'print') === 'print') p.material = job.setup?.filament ?? 'PLA';
  const look = (id) => { const own = made.parts[id], l = { ...job.looks?.[id] }; if (own.make === 'buy') delete l.material; /* a bought part is what the shop sells */ const drawn = own.make ?? 'print', make = drawn !== 'buy' && PICKS.includes(l.make) ? l.make : drawn, from = make === 'print' ? [job.setup?.filament ?? 'PLA'] : MAKES[make].from; return { make, material: Object.hasOwn(MATERIALS, l.material) ? l.material : make !== drawn && !suits(make, material(own.material).name) ? from[0] : own.material, color: /^#[\da-f]{6}$/i.test(l.color) ? l.color : Object.hasOwn(MATERIALS, l.material) ? undefined : own.color, chosen: !!(l.material || l.color || make !== drawn) }; };
  const warnings = [...new Set(missed)].slice(0, 4).map((w) => `${w} Move the tool so that it goes through, or leave it out. Check each \`at\`: for a box it is the middle of the base, not a corner.`), odd = [], shapes = {}, instances = [], parts = [];
  for (const [id, p] of Object.entries(made.parts)) {
    if (!/^[\w-]+$/.test(id)) throw new Error(`Part name "${id}" may only use letters, digits, _ and -.`);
    const shape = await (p.shape ?? p);
    if (!shape?.mesh) throw new Error(`Part "${id}" has no solid shape. Did you forget to extrude a sketch?`);
    shapes[id] = shape;
    const chose = look(id), mat = material(chose.material), make = chose.make, drawn = material(p.material);
    if (chose.chosen && !suits(make, mat.name)) odd.push([make, `${p.label ?? id} (${mat.name})`]);
    if (!PROCESSES.includes(make)) throw new Error(`Part "${id}": make must be one of ${PROCESSES.join(', ')}.`);
    const tolerance = job.fine ? 0.02 : 0.08, key = memory ? `${memory.name(shape)}${job.fine ? 'f' : ''}` : undefined;
    const measure = () => {
      const m = shape.mesh({ tolerance, angularTolerance: job.fine ? 0.1 : 0.25 }), e = shape.meshEdges({ tolerance, angularTolerance: 0.25 }), props = R.measureShapeVolumeProperties(shape), [lo, hi] = shape.boundingBox.bounds;
      return { volume: props.volume, centre: [...props.centerOfMass], pieces: apartness(R, shape), box: [[...lo], [...hi]], mesh: { positions: new Float32Array(m.vertices), normals: new Float32Array(m.normals), indices: new Uint32Array(m.triangles) }, edges: new Float32Array(e.lines) };
    };
    const { volume, centre, pieces: { count: pieces, where }, box, mesh, edges } = memory ? memory.fact(key, measure) : measure();
    // How it lies on the bed: as the design says, or the way that needs least support. Always worked out from the same mesh, so the picture and the file agree.
    const bed = job.setup?.printer?.size, rough = () => { if (!job.fine) return mesh; const m = shape.mesh({ tolerance: 0.08, angularTolerance: 0.25 }); return { positions: new Float32Array(m.vertices), indices: new Uint32Array(m.triangles) }; }, choose = () => lie(rough(), bed), best = make !== 'print' || p.printRotate ? null : memory ? memory.fact(`${memory.name(shape)}|lie|${bed}`, choose) : choose();
    if (!(volume > 0)) throw new Error(`Part "${id}" has no volume.`);
    if (pieces > 1) warnings.push(`${id} is ${pieces} separate pieces${where}. Join them by making each run at least 1 mm into the next, or make them separate parts. Check each \`at\`: for a box it is the middle of the base, not a corner.`);
    const spots = p.placements ?? [{ at: p.at, rotate: p.rotate }];
    spots.forEach((s, i) => instances.push({ id: spots.length > 1 ? `${id}#${i + 1}` : id, part: id, matrix: placement({ at: vec(s.at ?? [0, 0, 0], `${id}: at`), rotate: vec(s.rotate ?? [0, 0, 0], `${id}: rotate`) }), joint: null }));
    parts.push({ id, key, label: p.label ?? id.replace(/[_-]/g, ' '), count: spots.length, material: mat.name, density: mat.density, color: chose.color ?? mat.color, chosen: chose.chosen, drawn: { make: p.make ?? 'print', material: drawn.name, color: p.color ?? drawn.color }, make, stock: p.stock, buy: p.buy, note: p.note, printRotate: p.printRotate ?? best?.rotate, lies: p.printRotate ? 'asked' : best && !best.asDrawn ? 'turned' : 'drawn', support: p.support, infill: full(p.infill, id), loose: !!p.loose, stretch: p.stretch ?? null, translucent: !!p.translucent, pieces, volume, mass: (volume * mat.density) / 1000, centre, box, mesh, edges, flaws: make === 'buy' ? [] : memory ? memory.fact(`${key}|flaws`, () => flaws(mesh)) : flaws(mesh), flat: make === 'buy' ? null : sheet({ mesh, box }) });
  }
  // A part can sit `on` another: its at and rotate are then in that part's own axes.
  for (const i of instances) i.on = made.parts[i.part].on ?? null; const settle = (i, seen = []) => { if (!i.on) return i.matrix; if (seen.includes(i.id)) throw new Error(`"${i.id}" is on itself.`); const base = instances.find((q) => q.id === i.on) ?? instances.find((q) => q.part === i.on); if (!base) throw new Error(`Part "${i.part}" is on "${i.on}", which is not a part.`); const m = settle(base, [...seen, i.id]); i.on = null; return (i.matrix = compose(m, i.matrix)); };
  for (const i of instances) settle(i); for (const i of instances) delete i.on; readParts(made, parts);
  for (const make of new Set(odd.map((o) => o[0]))) warnings.push(`Material picked in the viewer cannot be ${MAKES[make].label.replace(/^[A-Z](?![A-Z])/, (c) => c.toLowerCase())}: ${odd.filter((o) => o[0] === make).map((o) => o[1]).join(', ')}. Change the material, or how it is made.`);
  const on = job.setup?.printer; if (on) for (const id of new Set(parts.filter((p) => p.make === 'print' && suits('print', p.material) && p.material !== 'Generic').map((p) => p.material))) { const r = suited(on, id, job.setup.extras); if (!r.ok && r.why !== 'not a filament') warnings.push(`${parts.filter((p) => p.make === 'print' && p.material === id).map((p) => p.label).join(', ')}: the ${on.name} cannot use ${id} (${r.why}). It can use ${usable(on, job.setup.extras).join(', ')}.`); }
  for (const p of parts) { p.fit = refit(p, parts, instances); if (p.fit.length) warnings.push(`${p.label} is now ${MAKES[p.make].label.replace(/^[A-Z]/, (c) => c.toLowerCase())} in ${p.material}, but was drawn to be ${MAKES[p.drawn.make].label.replace(/^[A-Z]/, (c) => c.toLowerCase())}: ${p.fit.join(' ')}`); }
  const names = new Set([...instances.map((i) => i.id), ...parts.map((p) => p.id)]);
  const joints = Object.entries(made.joints ?? {}).map(([id, j]) => {
    if (!['hinge', 'slide'].includes(j.type)) throw new Error(`Joint "${id}": type must be hinge or slide.`);
    if (j.on && !made.joints[j.on]) throw new Error(`Joint "${id}" is on "${j.on}", which is not a joint.`);
    if (j.follows && !made.joints[j.follows.joint]) throw new Error(`Joint "${id}" follows "${j.follows.joint}", which is not a joint.`);
    for (const n of list(j.moves)) {
      if (!names.has(n)) throw new Error(`Joint "${id}" moves "${n}", which is not a part.`);
      for (const i of instances) if (i.id === n || i.part === n) { if (i.joint && i.joint !== id) throw new Error(`"${i.id}" is moved by two joints.`); i.joint = id; }
    }
    return { id, label: j.label ?? id, type: j.type, at: vec(j.at ?? [0, 0, 0], `${id}: at`), axis: unit(vec(j.axis, `${id}: axis`)), range: j.range ?? null, friction: drag(j.friction ?? 1, id), spring: sprung(j, id), on: j.on ?? null, follows: j.follows ?? null };
  });
  // A part that stretches with a joint, such as a coil: one end stays, the other goes along.
  for (const p of parts) if (p.stretch) {
    const j = joints.find((q) => q.id === p.stretch); if (j?.type !== 'slide') throw new Error(`Part "${p.id}" stretches with "${p.stretch}", which is not a slide joint.`);
    for (const i of instances.filter((q) => q.part === p.id)) {
      if (i.joint) throw new Error(`"${i.id}" cannot both stretch with a joint and be moved by one.`);
      let lo = Infinity, hi = -Infinity; const P = p.mesh.positions; for (let v = 0; v < P.length; v += 3) { const h = dot(apply(i.matrix, [P[v], P[v + 1], P[v + 2]]), j.axis); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      i.stretch = { joint: j.id, from: lo, length: hi - lo };
    }
  }
  const { wires, guides } = readWires(made, parts, instances, joints);
  const broken = parts.flatMap((p) => { const f = p.flaws; delete p.flaws; return f.map((q) => ({ part: p.id, level: 'error', ...q })); });
  const design = { title: made.title ?? 'Untitled', about: made.about ?? '', desk: desk(made.desk), setting: place(made.setting, 'setting'), params, presets, parts, instances, joints, scenes: made.scenes ?? {}, tests: made.tests ?? {}, plan: made.plan ?? {}, risks: list(made.risks), view: made.view ? vec(made.view, 'view') : null, wires, guides, warnings, flaws: broken };
  for (const [id, q] of Object.entries(design.scenes)) place(q?.setting, `scene "${id}": setting`);
  { const a = audit(design), f = forgotten(design); design.power = a.power; warnings.push(...a.notes); if (f.length) warnings.push(`The steps never mention ${f.join(', ')}. Every part needs a step that puts it in.`); }
  warnings.push(...loose(design, made.touching));
  for (const [id, t] of Object.entries(design.tests)) if (!made.parts[t.part]) throw new Error(`Stress test "${id}" names part "${t.part}", which does not exist.`);

  if (job.op === 'build') {
    design.clashes = job.quick ? null : clashes(design, shapes, {}, made.touching);
    design.stability = stability(design); if (!job.quick) for (const b of buried(design)) warnings.push(runs(b));
    return design;
  }
  if (job.op === 'check') {
    for (const p of parts) p.thinnest = thinnest(p.mesh);
    const swept = [];
    for (const j of joints.filter((q) => !q.follows)) {
      const [a, b] = j.range ?? (j.type === 'hinge' ? [0, 360] : [0, 0]);
      for (let s = 0; s <= 6; s++) { const v = a + ((b - a) * s) / 6; for (const c of clashes(design, shapes, { [j.id]: v }, made.touching)) { const old = swept.find((o) => o.joint === j.id && o.a === c.a && o.b === c.b); if (!old) swept.push({ joint: j.id, value: v, ...c }); else if (c.volume > old.volume) Object.assign(old, c, { value: v }); } }
    }
    const held = new Set(); for (const b of buried(design)) { held.add(b.wire + b.part); warnings.push(runs(b)); }
    if (wires.length) for (const j of joints.filter((q) => !q.follows && q.range)) for (const v of j.range) for (const b of buried(design, { [j.id]: v })) if (!held.has(b.wire + b.part)) { held.add(b.wire + b.part); warnings.push(`${runs(b)} This is with ${j.id} at ${v}.`); }
    const rest = clashes(design, shapes, {}, made.touching), still = new Set(rest.map((c) => c.a + c.b));
    return { ...design, clashes: rest, swept: swept.filter((c) => !still.has(c.a + c.b)), stability: stability(design) };
  }
  if (job.op === 'stress') {
    const t = design.tests[job.test];
    if (!t) throw new Error(`No stress test called "${job.test}". This design has: ${Object.keys(design.tests).join(', ') || 'none'}.`);
    const p = parts.find((q) => q.id === t.part), mat = material(look(t.part).material);
    if (!t.fix || !t.loads?.length) throw new Error(`Stress test "${job.test}" needs fix and loads.`);
    const inv = invert(placement({ rotate: p.printRotate ?? [0, 0, 0] })), printed = p.make === 'print';
    const loads = t.loads.map((l) => ({ at: l.at, force: vec(l.force ?? (l.kg != null ? [0, 0, -9.81 * l.kg] : null), 'force') }));
    const wall = thinnest(p.mesh, 300)?.t ?? Infinity, infill = printed ? (t.infill ?? 1) : 1, need = t.margin ?? 2;
    const weigh = (cells) => {
      const r = stressTest({ mesh: p.mesh, volume: p.volume, material: mat, fix: t.fix, loads, printUp: printed ? [inv[8], inv[9], inv[10]] : null, cells });
      const across = wall / Math.max(...r.grid.d), body = (mat.strength * infill) / r.peak, layers = printed && mat.layer && r.layer > 0 ? (mat.strength * mat.layer * infill) / r.layer : Infinity;
      const margin = Math.min(body, layers), sag = r.sag / infill, limits = [], doubts = [];
      if (margin < need) limits.push(`margin ${margin.toFixed(2)} is below ${need}`);
      if (t.maxBend != null && sag > t.maxBend) limits.push(`bends ${sag.toFixed(2)} mm, more than ${t.maxBend}`);
      // A wall is drawn in whole cells, so up to one too thick. Stress goes with the square of that and bending with the cube:
      // count both for the worst, and only what is then still in question is a doubt.
      const fat = (across + 1) / across, rough = across < 2.5 ? { margin: margin / fat ** 2, bend: sag * fat ** 3 } : null;
      if (!r.converged) doubts.push('the solver did not settle');
      if (rough && (across < 0.5 || rough.margin < need || (t.maxBend != null && rough.bend > t.maxBend))) doubts.push(`the thinnest wall is only ${across.toFixed(1)} cells across, too coarse to be sure. That is a limit of this test, not a fault in the part: do not thicken the part for it, tell them it is unsure`);
      if (r.grid.leaky) doubts.push('the surface is not watertight');
      if (mat.soft || sag > 0.1 * Math.max(...r.grid.max.map((v, i) => v - r.grid.min[i]))) doubts.push('it bends too far for a small-deflection test');
      return { r, across, body, layers, margin, sag, limits, doubts, rough };
    };
    let w = weigh(job.cells); if (!job.cells && w.rough && (w.limits.length || w.doubts.length)) w = weigh(40000); // once more, finer, before anyone changes the part
    const { r, across, body, layers, margin, sag, limits, doubts, rough } = w;
    return { id: job.test, title: t.title ?? job.test, part: p.id, material: mat.name, strength: mat.strength, infill, allowed: (mat.strength * infill) / need, need, margin, rough, bodyMargin: body, layerMargin: layers, peak: r.peak, peakAt: r.peakAt, contactPeak: r.contact, bend: sag, maxBend: t.maxBend ?? null, force: r.total, holds: r.holds, besides: r.apart < 2 * Math.max(...r.grid.d), cells: r.cells, wallCells: +across.toFixed(1), limits, doubts, verdict: limits.length ? 'fail' : doubts.length ? 'unsure' : 'estimated pass', assumes: t.assumes ?? '', field: job.field ? paint(p.mesh, r) : undefined };
  }
  if (job.op === 'export') {
    const bytes = async (b) => new Uint8Array(await b.arrayBuffer());
    if (job.format === 'step') {
      const only = job.part ? [job.part] : null;
      if (only && !shapes[job.part]) throw new Error(`No part called "${job.part}".`);
      const items = only ? [{ shape: shapes[job.part].clone(), name: job.part, color: parts.find((p) => p.id === job.part).color }] : instances.map((i) => ({ shape: rigid(shapes[i.part], i.matrix), name: i.id, color: parts.find((p) => p.id === i.part).color }));
      return bytes(R.exportSTEP(items, { unit: 'MM', modelUnit: 'MM' }));
    }
    if (job.format === 'outline') { // flat parts for laser or knife: the outline of the largest flat face
      const s = shapes[job.part]; if (!s) throw new Error(`No part called "${job.part}".`);
      const flat = s.faces.filter((f) => f.geomType === 'PLANE').sort((a, b) => R.measureArea(b) - R.measureArea(a))[0];
      if (!flat) throw new Error(`"${job.part}" has no flat face to cut from.`);
      const n = flat.normalAt(), c = flat.center, z = unit([n.x, n.y, n.z]), x = Math.abs(z[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0];
      const ux = unit(x.map((v, k) => v - z[k] * (x[0] * z[0] + x[1] * z[1] + x[2] * z[2]))), uy = [z[1] * ux[2] - z[2] * ux[1], z[2] * ux[0] - z[0] * ux[2], z[0] * ux[1] - z[1] * ux[0]];
      const loops = flat.clone().innerWires().concat(flat.clone().outerWire()).map((w) => w.edges.map((e) => {
        const steps = e.geomType === 'LINE' ? 1 : Math.max(8, Math.ceil(e.length / 0.6)), pts = [];
        for (let i = 0; i <= steps; i++) { const q = e.pointAt(i / steps), v = [q.x - c.x, q.y - c.y, q.z - c.z]; pts.push([v[0] * ux[0] + v[1] * ux[1] + v[2] * ux[2], v[0] * uy[0] + v[1] * uy[1] + v[2] * uy[2]]); }
        return pts;
      }));
      return { part: job.part, loops };
    }
  }
  throw new Error(`Unknown job ${job.op}`);
}

const runs = (b) => `CABLE THROUGH A PART: ${b.wire} runs through ${b.part} near ${b.at.map((v) => v.toFixed(0)).join(', ')}. Send it round with via points, or cut a hole for it.`;
/** Volume shared by each pair of instances, after moving the joints. */
function clashes(design, shapes, values, touching = []) {
  const at = pose(design, values), cache = design.instances.map((i) => {
    const p = design.parts.find((q) => q.id === i.part), m = at[i.id], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let c = 0; c < 8; c++) { const v = [0, 1, 2].map((a) => p.box[(c >> a) & 1][a]); for (let r = 0; r < 3; r++) { const q = m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r]; lo[r] = Math.min(lo[r], q); hi[r] = Math.max(hi[r], q); } }
    return { i, m, lo, hi };
  });
  const bites = (i) => design.parts.find((p) => p.id === i.part)?.bites, out = [], meant = (a, b) => touching.some(([x, y]) => [[a, b], [b, a]].some(([p, q]) => (x === p.id || x === p.part) && (y === q.id || y === q.part)));
  for (let a = 0; a < cache.length; a++) for (let b = a + 1; b < cache.length; b++) {
    const A = cache[a], B = cache[b];
    if ([0, 1, 2].some((k) => A.lo[k] > B.hi[k] - 0.02 || B.lo[k] > A.hi[k] - 0.02) || bites(A.i) || bites(B.i)) continue;
    if (meant(A.i, B.i)) { // a graze is what they asked for, a forgotten hole is not
      const mesh = (q) => design.parts.find((p) => p.id === q.i.part).mesh, v = sunk(mesh(A), A.m, mesh(B), B.m, A.lo.map((u, k) => Math.max(u, B.lo[k])), A.hi.map((u, k) => Math.min(u, B.hi[k])));
      if (v) out.push({ a: A.i.id, b: B.i.id, volume: v, meant: true }); continue;
    }
    try {
      const hit = shapes[A.i.part].clone().intersect(rigid(shapes[B.i.part], compose(invert(A.m), B.m)), { simplify: false });
      let v = 0; try { v = Math.abs(volumeOf(hit)); } catch { /* empty */ }
      if (v > 0.5) out.push({ a: A.i.id, b: B.i.id, volume: v });
    } catch { out.push({ a: A.i.id, b: B.i.id, volume: 0, unknown: true }); }
  }
  return out;
}
/** How many solids a shape is, and, if it should have been one, where each lies and how far the smaller ones are from the biggest. */
function apartness(R, shape) {
  const all = [...R.iterTopo(shape.wrapped, 'solid')], count = all.length; if (count < 2 || count > 6) return { count, where: '' };
  try {
    const mm = (v) => +v.toFixed(1) || 0, solids = all.map((s) => { const q = new R.Solid(s); return { q, size: R.measureVolume(q), box: q.boundingBox.bounds }; }).sort((a, b) => b.size - a.size);
    const spans = ({ box: [lo, hi] }) => ['x', 'y', 'z'].map((n, k) => `${n} ${mm(lo[k])} to ${mm(hi[k])}`).join(', ');
    return { count, where: `: the biggest spans ${spans(solids[0])}; ${solids.slice(1).map((s) => { const gap = R.measureDistanceBetween(solids[0].q, s.q); return `another spans ${spans(s)}, ${gap < 0.01 ? 'only touching it' : `${gap < 0.1 ? 'under 0.1' : mm(gap)} mm away from it`}`; }).join('; ')}` };
  } catch { return { count, where: '' }; }
}
let volumeOf; // replicad's, set with each job: this file must not load the kernel itself
/** What to say when the kernel fails with a bare number instead of a reason. */
export const fault = (e) => `OpenCascade error ${e}: usually a fillet, chamfer or shell too large for its edges, or a boolean between shapes that only touch.`;

function rigid(shape, m) { // any rigid matrix as one turn about an axis, then a move
  const c = Math.max(-1, Math.min(1, (m[0] + m[5] + m[10] - 1) / 2)), angle = Math.acos(c);
  let axis = [m[6] - m[9], m[8] - m[2], m[1] - m[4]];
  if (angle < 1e-7) axis = null;
  else if (Math.PI - angle < 1e-4) { const d = [m[0], m[5], m[10]].map((v) => Math.sqrt(Math.max(0, (v + 1) / 2))), k = d.indexOf(Math.max(...d)); axis = [0, 1, 2].map((i) => (i === k ? d[k] : (m[i * 4 + k] + m[k * 4 + i]) / (4 * d[k]))); }
  let s = shape.clone();
  if (axis) s = s.rotate((angle * 180) / Math.PI, [0, 0, 0], unit(axis));
  return s.translate([m[12], m[13], m[14]]);
}
