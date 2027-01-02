// What a design can be asked for, wherever it is kept: a folder on disk, or a browser's memory.
// Whoever extends this says where values, looks and setup live, and how a job reaches the kernel.
import { picture } from './raster.js';
import { printReport } from './checks.js';
import { cables, lengthNote, wireTools } from './wiring.js';
import { simulate, hulls, SCENE } from './sim.js';
import { MATERIALS, MAKES, PICKS, suits } from './materials.js';
import { lie, supportsFor } from './lay.js';
import { placement } from './math.js';
import { dxf, svg, chain, beds, bedName, cutList, COMMON } from './files.js';
import { bedFile, partFile } from './plate.js';
import { bambuFile, plates } from './bambu.js';
import { flaws, lint, told } from './lint.js';
import { film, joinOf, toolOf, TOOLS } from './film.js';
import { FILAMENTS, suited, recommend } from './printers.js';

export class Core {
  /** Runs one job on the design. Overridden: a locked-down process in Node, the page's own worker in a browser. */
  job() { throw new Error('This design has nowhere to be built.'); }
  /** The person's choices after a change, checked: { part: { make, material, color } }. */
  static looked(old, change) {
    const all = { ...old };
    for (const [id, l] of Object.entries(change)) {
      if (!/^[\w-]+$/.test(id) || id === '__proto__') throw new Error(`"${id}" is not a part name.`);
      const next = { ...(l && all[id]), ...l };
      if (next.material != null && !Object.hasOwn(MATERIALS, next.material)) throw new Error(`Unknown material "${next.material}".`);
      if (next.make != null && !PICKS.includes(next.make)) throw new Error(`Made by is one of ${PICKS.join(', ')}, not "${next.make}".`);
      if (next.color != null && !/^#[\da-f]{6}$/i.test(next.color)) throw new Error('Colours look like #1a2b3c.');
      for (const k of Object.keys(next)) if (next[k] == null || !['make', 'material', 'color'].includes(k)) delete next[k];
      if (Object.keys(next).length) all[id] = next; else delete all[id];
    }
    return all;
  }
  /** Tools, plus whatever the steps join with and nobody listed. */
  kit(d, shopping) { const tools = [...(d.plan.tools ?? [])], said = () => [...tools, ...shopping.map((s) => s.item)].join(' ').toLowerCase(), want = (word, name) => { if (!said().includes(word)) tools.push(name); }; for (const s of d.plan.steps ?? []) { const t = toolOf(joinOf(s), s); if (t && TOOLS[t].list) want(TOOLS[t].word, TOOLS[t].list); } for (const t of wireTools(d)) want(t.split(' ').at(-1).toLowerCase() === 'solder' ? 'solder' : t.toLowerCase(), t); return tools; }
  /** The bed to lay parts out on. With no particular printer: what every suitable one has room for. */
  bed(design) {
    const s = this.setup; if (s?.printer) return s.printer; if (!s?.any) return COMMON;
    const size = design && [0, 1, 2].map((k) => Math.max(1, ...design.parts.filter((p) => p.make === 'print').map((p) => p.box[1][k] - p.box[0][k]))), r = recommend({ needs: s.needs, size, extras: s.extras });
    return r.envelope ? { name: `Any of ${r.count} printers`, short: 'Any', maker: '', size: r.envelope, any: true } : COMMON;
  }
  build(values = this.values, more = {}) { return this.job({ op: 'build', values, looks: this.looks, setup: this.setup, ...more }); }
  look(design, options) { return picture(design, options); }

  async check(printer) {
    const d = await this.job({ op: 'check', values: this.values, looks: this.looks, setup: this.setup }), print = {}; printer ??= this.bed(d);
    for (const p of d.parts) { if (p.make === 'print') print[p.id] = printReport(p, printer); if (p.make !== 'buy') for (const f of lint(p)) if (f.kind === 'thin') (f.level === 'error' ? d.flaws : d.warnings).push(f.level === 'error' ? { part: p.id, ...f } : told(p.id, f)); }
    let stuck = [], idle = []; try { ({ stuck, idle } = film(d, beds(d, this.bed(d)), this.plan(d).steps)); } catch (e) { d.warnings.push(e.message); }
    for (const title of idle) d.warnings.push(`Step "${title}" adds only parts that are already in place, so nothing moves in it. Leave them out of its "show", or drop the step.`);
    for (const q of stuck) d.warnings.push(`Step "${q.step}": something is in the way of the ${TOOLS[q.tool].word.toLowerCase()} on "${q.part}". Put it in earlier, or leave a hole to reach it.`);
    return { ...d, print, printer };
  }
  stress(test, more = {}) { return this.job({ op: 'stress', test, values: this.values, looks: this.looks, setup: this.setup, ...more }, { timeout: 180000 }); }
  async simulate(id) {
    const d = await this.build(), RAPIER = (await import('@dimforge/rapier3d-compat')).default; await RAPIER.init();
    const scenes = Object.keys(d.scenes).length ? d.scenes : { default: SCENE }, pick = id ? [id] : Object.keys(scenes);
    return pick.map((k) => { if (!scenes[k]) throw new Error(`No scene called "${k}". This design has: ${Object.keys(scenes).join(', ')}.`); return simulate(RAPIER, d, scenes[k], k); });
  }
  /** Every setting Bambu Studio has for these beds: { settings, area }. Overridden on a computer, which may have it. */
  async fitted() { throw new Error('A Bambu Studio project needs Makeathing and Bambu Studio on a computer. The 3MF works everywhere.'); }
  /** Returns [{ name, data }]. */
  async export(format, { part, make, printer, supports = true } = {}) {
    if (make && !Object.hasOwn(MAKES, make)) throw new Error(`make is one of ${Object.keys(MAKES).join(', ')}.`);
    const values = this.values, job = (more) => this.job({ op: 'export', values, looks: this.looks, setup: this.setup, ...more });
    if (format === 'step' && !make) return [{ name: `${part ?? 'design'}.step`, data: await job({ format, part }) }];
    const d = await this.build(values, { fine: true }), chosen = d.parts.filter((p) => (!part || p.id === part) && (!make || p.make === make)), named = (p, end) => `${p.id}${make && p.count > 1 ? `-x${p.count}` : ''}.${end}`;
    printer ??= this.bed(d); if (!chosen.length) throw new Error(make ? `No part is marked make: "${make}".` : `No part called "${part}". Parts: ${d.parts.map((p) => p.id).join(', ')}.`);
    // The files are made from a finer surface than the picture, so that one is looked at again.
    const broken = (p) => { const f = [...flaws(p.mesh)]; return f.length ? `BROKEN, fix before making it: ${f.map((q) => told(p.id, q)).join(' ')}` : ''; };
    if (format === 'step') return Promise.all(chosen.map(async (p) => ({ name: named(p, 'step'), data: await job({ format, part: p.id }), note: p.count > 1 ? `Make ${p.count}` : '' })));
    if (format === 'stl') return chosen.filter((p) => part || p.make !== 'buy').map((p) => ({ name: named(p, 'stl'), data: partFile(p, { supports, print: p.make === 'print', bed: printer.size }), note: [supports && p.make === 'print' && supportsFor(p, placement({ rotate: p.printRotate })) ? 'With supports to break off' : '', broken(p)].filter(Boolean).join('. ') }));
    if (format === '3mf') { const r = beds({ ...d, parts: chosen.map((p) => (part ? { ...p, make: 'print', printRotate: p.printRotate ?? lie(p.mesh, printer.size).rotate } : p)) }, printer, { supports }); if (!r.plates.length) throw new Error(r.tooBig.length ? `Too big for ${printer.name}: ${r.tooBig.join(', ')}.` : 'No part is marked make: "print".'); return r.plates.map((p, i) => ({ name: r.plates.length > 1 ? bedName(r.plates, i) : `${part ?? 'print'}.3mf`, data: bedFile(p, d.title), note: [r.tooBig.length ? `Left out, too big: ${r.tooBig.join(', ')}` : '', p.items.some((i) => i.support) ? `With supports to break off: ${[...new Set(p.items.filter((i) => i.support).map((i) => i.part.id))].join(', ')}` : '', ...new Set(p.items.map((i) => i.part))].map((q) => (typeof q === 'string' ? q : broken(q))).filter(Boolean).join('. ') })); }
    if (format === 'bambu') {
      const r = plates({ ...d, parts: chosen }, printer, { supports }); if (!r.plates.length) throw new Error(r.tooBig.length ? `Too big for ${printer.name}: ${r.tooBig.join(', ')}.` : 'No part is marked make: "print".');
      const fit = await this.fitted(r.plates, printer, d.title); // all its settings: a project without them is not one Bambu Studio can be trusted to open
      return [{ name: `${part ?? 'print'}-bambu.3mf`, data: bambuFile(r.plates, printer, { title: d.title, ...fit }), note: [`${r.plates.length} plate${r.plates.length > 1 ? 's' : ''}, one filament each, set up for the ${printer.name}`, r.tooBig.length ? `Left out, too big: ${r.tooBig.join(', ')}` : '', ...[...new Set(r.plates.flatMap((p) => p.items.map((i) => i.part)))].map(broken)].filter(Boolean).join('. ') }];
    }
    if (format === 'dxf' || format === 'svg') { const flat = chosen.filter((p) => part || ['laser', 'hand'].includes(p.make)); if (!flat.length) throw new Error('No part is marked make: "laser" or "hand". Name one with part.'); return Promise.all(flat.map(async (p) => { const loops = chain((await job({ format: 'outline', part: p.id })).loops.flat()); return { name: named(p, format), data: (format === 'dxf' ? dxf : svg)(loops), note: p.count > 1 ? `Cut ${p.count}` : '' }; })); }
    throw new Error('Format must be step, stl, 3mf, bambu, dxf or svg.');
  }
  /** Convex pieces for the physics, by part. */
  async hulls(d) { const RAPIER = (await import('@dimforge/rapier3d-compat')).default; await RAPIER.init(); const out = {}; this.shells ??= new Map();
    for (const p of d.parts) {
      if (!p.hulls) { p.hulls = (p.key && this.shells.get(p.key)) || hulls(RAPIER, p); if (p.key) { this.shells.set(p.key, p.hulls); if (this.shells.size > 100) this.shells.delete(this.shells.keys().next().value); } await new Promise((r) => setTimeout(r)); } // let other requests in between parts
      out[p.id] = p.hulls;
    }
    return out;
  }
  plan(d) {
    const same = {}, merge = (l) => l.filter((q) => { const k = `${q.item}|${q.note}`; if (same[k]) { same[k].count += q.count; return false; } same[k] = q; return true; });
    const shopping = merge(d.parts.filter((p) => p.make === 'buy' && !p.comes).map((p) => ({ item: p.buy ?? p.label, count: p.count, note: p.note ?? '' })).concat((d.plan.supplies ?? []).map((s) => (typeof s === 'string' ? { item: s, count: 1, note: '' } : { count: 1, note: '', ...s }))).concat(cables(d)));
    return { shopping, cuts: cutList(d, d.plan.kerf), tools: this.kit(d, shopping), steps: d.plan.steps ?? [], wiring: (d.wires ?? []).map((w) => ({ id: w.id, label: w.label, from: w.a.label, to: w.b.label, pins: w.cores.map((c) => [c.from, c.to]), length: lengthNote(w) })), power: d.power ?? [], filament: Object.entries(d.parts.filter((p) => p.make === 'print' && suits('print', p.material)).reduce((m, p) => ({ ...m, [p.material]: (m[p.material] ?? 0) + p.mass * p.count }), {})).map(([material, grams]) => ({ material, grams })) };
  }
  /** For each printer, only the filaments it can use. */
  shelf(design) { const s = this.setup, extras = s?.extras ?? []; return { setup: s, bed: this.bed(design), filaments: Object.fromEntries(Object.entries(FILAMENTS).filter(([id]) => !s?.printer || suited(s.printer, id, extras).ok).map(([id, f]) => [id, { label: f.label, about: f.about, nozzle: f.nozzle, bed: f.bed, dry: f.dry, note: s?.printer ? suited(s.printer, id, extras).note : '' }])), cannot: s?.printer ? Object.keys(FILAMENTS).map((id) => [FILAMENTS[id].label, suited(s.printer, id, extras)]).filter(([, r]) => !r.ok).map(([label, r]) => ({ label, why: r.why })) : [] }; }
}
