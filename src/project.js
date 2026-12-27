// A project is a folder: design.mjs, its imports, and .makeathing/ for values, versions and feedback.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash, randomUUID } from 'node:crypto';
import { run, Warm } from './run.js';
import { picture } from './raster.js';
import { printReport } from './checks.js';
import { cables, lengthNote, wireTools } from './wiring.js';
import { simulate, hulls, SCENE } from './sim.js';
import { MATERIALS, MAKES, PICKS, suits } from './materials.js';
import { stl, threemf, dxf, svg, chain, beds, bedName, cutList, COMMON } from './files.js';
import { film, joinOf, toolOf, TOOLS } from './film.js';
import { readSketch } from './sketch.js';
import { FILAMENTS, NEEDS, EXTRAS, findPrinter, ownPrinter, suited, usable, recommend } from './printers.js';

const STARTER = `// Millimetres, Z up. Params become sliders in the viewer.
export const params = {
  size: { value: 40, min: 20, max: 80, label: 'Size' },
};

export default ({ size }, k) => ({
  title: 'New design',
  parts: {
    block: { shape: k.box(size, size, size / 2, { round: 4 }), make: 'print' }, // no material: it takes the filament they chose
  },
});
`;
const SOURCE = /\.(mjs|json|step|stp|stl|ttf|otf|svg)$/i;
/** Where a folder's own data lies. Until December 2026 this was `.partwright`: moved over when met. */
function kept(dir) { const to = path.join(dir, '.makeathing'), old = path.join(dir, '.partwright'); try { if (!fs.existsSync(to) && fs.existsSync(old)) fs.renameSync(old, to); } catch { return old; } return to; }


export class Project {
  constructor(dir) { this.dir = path.resolve(dir); this.home = kept(this.dir); }
  get exists() { return fs.existsSync(path.join(this.dir, 'design.mjs')); }
  file(...p) { return path.join(this.home, ...p); }
  json(name, fallback) { try { return JSON.parse(fs.readFileSync(this.file(name), 'utf8')); } catch { return fallback; } }
  save(name, data) { fs.mkdirSync(this.home, { recursive: true }); const tmp = this.file(`${name}.${process.pid}.tmp`); fs.writeFileSync(tmp, JSON.stringify(data, null, 1)); fs.renameSync(tmp, this.file(name)); }
  create(source = STARTER) {
    if (this.exists) throw new Error(`${this.dir} already has a design.mjs.`);
    fs.mkdirSync(this.dir, { recursive: true }); fs.writeFileSync(path.join(this.dir, 'design.mjs'), source); this.save('values.json', {}); return this;
  }
  get values() { return this.json('values.json', {}); }
  /** What the person picked by hand: { part: { make, material, color } }. */
  get looks() { return this.json('looks.json', {}); }
  setLooks(change) {
    const all = this.looks;
    for (const [id, l] of Object.entries(change)) {
      if (!/^[\w-]+$/.test(id) || id === '__proto__') throw new Error(`"${id}" is not a part name.`);
      const next = { ...(l && all[id]), ...l };
      if (next.material != null && !Object.hasOwn(MATERIALS, next.material)) throw new Error(`Unknown material "${next.material}".`);
      if (next.make != null && !PICKS.includes(next.make)) throw new Error(`Made by is one of ${PICKS.join(', ')}, not "${next.make}".`);
      if (next.color != null && !/^#[\da-f]{6}$/i.test(next.color)) throw new Error('Colours look like #1a2b3c.');
      for (const k of Object.keys(next)) if (next[k] == null || !['make', 'material', 'color'].includes(k)) delete next[k];
      if (Object.keys(next).length) all[id] = next; else delete all[id];
    }
    this.save('looks.json', all); return all;
  }
  /** Tools, plus whatever the steps join with and nobody listed. */
  kit(d, shopping) { const tools = [...(d.plan.tools ?? [])], said = () => [...tools, ...shopping.map((s) => s.item)].join(' ').toLowerCase(), want = (word, name) => { if (!said().includes(word)) tools.push(name); }; for (const s of d.plan.steps ?? []) { const t = toolOf(joinOf(s), s); if (t && TOOLS[t].list) want(TOOLS[t].word, TOOLS[t].list); } for (const t of wireTools(d)) want(t.split(' ').at(-1).toLowerCase() === 'solder' ? 'solder' : t.toLowerCase(), t); return tools; }
  /** The rough idea on show: { shapes, doing, part, at, over }. over: drawn on a design that already exists. */
  get drawn() { return this.json('sketch.json', null); }
  sketch({ text, doing, part } = {}) {
    const old = this.drawn, real = this.exists && fs.readFileSync(path.join(this.dir, 'design.mjs'), 'utf8') !== STARTER;
    const s = { shapes: text == null ? old?.shapes ?? [] : readSketch(text, old?.shapes), doing: doing ?? old?.doing ?? '', part: part ?? (doing ? null : old?.part ?? null), at: new Date().toISOString(), over: old?.over ?? real, print: this.exists ? this.sourcePrint() : '' };
    this.save('sketch.json', s); return s;
  }
  clearSketch() { try { fs.rmSync(this.file('sketch.json')); } catch { /* none */ } }
  sourcePrint() { const h = createHash('sha256'); for (const f of this.sources()) h.update(f).update(fs.readFileSync(path.join(this.dir, f))); return h.digest('hex').slice(0, 16); }
  /** What they will print with: { printer, any, filament, extras, needs, printing }. Null until someone has said. */
  get setup() { return this.json('setup.json', null); }
  /** The answer from last time, on any project: something to confirm, not to assume. */
  static usual() { try { return JSON.parse(fs.readFileSync(path.join(process.env.MAKEATHING_HOME ?? kept(os.homedir()), 'setup.json'), 'utf8')); } catch { return null; } }
  /** Change what is given and keep the rest. printer: a name, 'any', or your own { name, size, … }. filament: a name, or 'undecided'. */
  setUp(change) {
    const s = { printer: null, any: false, filament: null, extras: [], needs: [], printing: true, ...this.setup };
    if (change.printing === false) { this.save('setup.json', { ...s, printing: false }); return this.setup; } s.printing = true;
    if (change.extras) { for (const e of change.extras) if (!EXTRAS[e]) throw new Error(`Unknown extra "${e}". Use ${Object.keys(EXTRAS).join(', ')}.`); s.extras = [...new Set(change.extras)]; }
    if (change.needs) { for (const n of change.needs) if (!NEEDS[n]) throw new Error(`Unknown need "${n}". Use ${Object.keys(NEEDS).join(', ')}.`); s.needs = [...new Set(change.needs)]; }
    if (change.printer) { const any = change.printer === 'any', next = any ? null : typeof change.printer === 'object' ? ownPrinter(change.printer) : findPrinter(change.printer); if (next && next.name !== s.printer?.name && !change.extras) s.extras = []; s.any = any; s.printer = next; }
    if (change.filament) {
      const id = change.filament === 'undecided' ? null : Object.keys(FILAMENTS).find((k) => [k, FILAMENTS[k].label].some((n) => n.toLowerCase() === String(change.filament).toLowerCase())); if (id === undefined) throw new Error(`Unknown filament "${change.filament}". Use ${Object.keys(FILAMENTS).join(', ')} or undecided.`);
      if (id && s.printer) { const r = suited(s.printer, id, s.extras); if (!r.ok) throw new Error(`The ${s.printer.name} cannot use ${id}: ${r.why}. It can use ${usable(s.printer, s.extras).join(', ')}.`); } s.filament = id;
    } else if (s.filament && s.printer && !suited(s.printer, s.filament, s.extras).ok) s.filament = null; // the new printer cannot take it: open again
    this.save('setup.json', s);
    if (s.printer) try { const home = process.env.MAKEATHING_HOME ?? kept(os.homedir()); fs.mkdirSync(home, { recursive: true }); fs.writeFileSync(path.join(home, 'setup.json'), JSON.stringify({ printer: s.printer, extras: s.extras, filament: s.filament }, null, 1)); } catch { /* only a convenience */ }
    return s;
  }
  /** The bed to lay parts out on. With no particular printer: what every suitable one has room for. */
  bed(design) {
    const s = this.setup; if (s?.printer) return s.printer; if (!s?.any) return COMMON;
    const size = design && [0, 1, 2].map((k) => Math.max(1, ...design.parts.filter((p) => p.make === 'print').map((p) => p.box[1][k] - p.box[0][k]))), r = recommend({ needs: s.needs, size, extras: s.extras });
    return r.envelope ? { name: `Any of ${r.count} printers`, short: 'Any', maker: '', size: r.envelope, any: true } : COMMON;
  }
  setValues(v) { this.save('values.json', v); }
  build(values = this.values, more = {}) { return run(this.dir, { op: 'build', values, looks: this.looks, setup: this.setup, ...more }); }
  /** The same build from a process that stays running and remembers unchanged parts. quick: leave the overlap check for later. */
  rebuild({ quick = false } = {}) { return (this.warm ??= new Warm(this.dir)).run({ op: 'build', quick, values: this.values, looks: this.looks, setup: this.setup }); }
  rest() { this.warm?.stop(); }
  look(design, options) { return picture(design, options); }

  async check(printer) {
    const d = await run(this.dir, { op: 'check', values: this.values, looks: this.looks, setup: this.setup }), print = {}; printer ??= this.bed(d);
    for (const p of d.parts) if (p.make === 'print') print[p.id] = printReport(p, printer);
    let stuck = [], idle = []; try { ({ stuck, idle } = film(d, beds(d, this.bed(d)), this.plan(d).steps)); } catch (e) { d.warnings.push(e.message); }
    for (const title of idle) d.warnings.push(`Step "${title}" adds only parts that are already in place, so nothing moves in it. Leave them out of its "show", or drop the step.`);
    for (const q of stuck) d.warnings.push(`Step "${q.step}": something is in the way of the ${TOOLS[q.tool].word.toLowerCase()} on "${q.part}". Put it in earlier, or leave a hole to reach it.`);
    return { ...d, print, printer };
  }
  stress(test, more = {}) { return run(this.dir, { op: 'stress', test, values: this.values, looks: this.looks, setup: this.setup, ...more }, { timeout: 180000 }); }
  async simulate(id) {
    const d = await this.build(), RAPIER = (await import('@dimforge/rapier3d-compat')).default; await RAPIER.init();
    const scenes = Object.keys(d.scenes).length ? d.scenes : { default: SCENE }, pick = id ? [id] : Object.keys(scenes);
    return pick.map((k) => { if (!scenes[k]) throw new Error(`No scene called "${k}". This design has: ${Object.keys(scenes).join(', ')}.`); return simulate(RAPIER, d, scenes[k], k); });
  }
  /** Returns [{ name, data }]. */
  async export(format, { part, make, printer } = {}) {
    if (make && !Object.hasOwn(MAKES, make)) throw new Error(`make is one of ${Object.keys(MAKES).join(', ')}.`);
    const values = this.values, job = (more) => run(this.dir, { op: 'export', values, looks: this.looks, setup: this.setup, ...more });
    if (format === 'step' && !make) return [{ name: `${part ?? 'design'}.step`, data: await job({ format, part }) }];
    const d = await this.build(values, { fine: true }), chosen = d.parts.filter((p) => (!part || p.id === part) && (!make || p.make === make)), named = (p, end) => `${p.id}${make && p.count > 1 ? `-x${p.count}` : ''}.${end}`;
    printer ??= this.bed(d); if (!chosen.length) throw new Error(make ? `No part is marked make: "${make}".` : `No part called "${part}". Parts: ${d.parts.map((p) => p.id).join(', ')}.`);
    if (format === 'step') return Promise.all(chosen.map(async (p) => ({ name: named(p, 'step'), data: await job({ format, part: p.id }), note: p.count > 1 ? `Make ${p.count}` : '' })));
    if (format === 'stl') return chosen.filter((p) => part || p.make !== 'buy').map((p) => ({ name: named(p, 'stl'), data: stl([{ mesh: p.mesh }]) }));
    if (format === '3mf') { const r = beds({ ...d, parts: chosen.map((p) => (part ? { ...p, make: 'print' } : p)) }, printer); if (!r.plates.length) throw new Error(r.tooBig.length ? `Too big for ${printer.name}: ${r.tooBig.join(', ')}.` : 'No part is marked make: "print".'); return r.plates.map((p, i) => ({ name: r.plates.length > 1 ? bedName(r.plates, i) : `${part ?? 'print'}.3mf`, data: threemf(p.items, d.title), note: r.tooBig.length ? `Left out, too big: ${r.tooBig.join(', ')}` : '' })); }
    if (format === 'dxf' || format === 'svg') { const flat = chosen.filter((p) => part || ['laser', 'hand'].includes(p.make)); if (!flat.length) throw new Error('No part is marked make: "laser" or "hand". Name one with part.'); return Promise.all(flat.map(async (p) => { const loops = chain((await job({ format: 'outline', part: p.id })).loops.flat()); return { name: named(p, format), data: (format === 'dxf' ? dxf : svg)(loops), note: p.count > 1 ? `Cut ${p.count}` : '' }; })); }
    throw new Error('Format must be step, stl, 3mf, dxf or svg.');
  }
  /** Convex pieces for the physics, by part. */
  async hulls(d) { const RAPIER = (await import('@dimforge/rapier3d-compat')).default; await RAPIER.init(); const out = {}; this.shells ??= new Map();
    for (const p of d.parts) {
      if (!p.hulls) { p.hulls = (p.key && this.shells.get(p.key)) || hulls(RAPIER, p); if (p.key) { this.shells.set(p.key, p.hulls); if (this.shells.size > 100) this.shells.delete(this.shells.keys().next().value); } await new Promise((r) => setImmediate(r)); } // let other requests in between parts
      out[p.id] = p.hulls;
    }
    return out;
  }
  plan(d) {
    const same = {}, merge = (l) => l.filter((q) => { const k = `${q.item}|${q.note}`; if (same[k]) { same[k].count += q.count; return false; } same[k] = q; return true; });
    const shopping = merge(d.parts.filter((p) => p.make === 'buy' && !p.comes).map((p) => ({ item: p.buy ?? p.label, count: p.count, note: p.note ?? '' })).concat((d.plan.supplies ?? []).map((s) => (typeof s === 'string' ? { item: s, count: 1, note: '' } : { count: 1, note: '', ...s }))).concat(cables(d)));
    return { shopping, cuts: cutList(d, d.plan.kerf), tools: this.kit(d, shopping), steps: d.plan.steps ?? [], wiring: (d.wires ?? []).map((w) => ({ id: w.id, label: w.label, from: w.a.label, to: w.b.label, pins: w.cores.map((c) => [c.from, c.to]), length: lengthNote(w) })), power: d.power ?? [], filament: Object.entries(d.parts.filter((p) => p.make === 'print' && suits('print', p.material)).reduce((m, p) => ({ ...m, [p.material]: (m[p.material] ?? 0) + p.mass * p.count }), {})).map(([material, grams]) => ({ material, grams })) };
  }

  sources() {
    const out = [];
    const walk = (dir, rel = '') => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { if (e.name.startsWith('.') || ['node_modules', 'exports'].includes(e.name)) continue; const r = path.join(rel, e.name); if (e.isDirectory()) walk(path.join(dir, e.name), r); else if (e.isFile() && SOURCE.test(e.name)) out.push(r); } };
    walk(this.dir); return out.sort();
  }
  fingerprint() { const h = createHash('sha256'); for (const f of this.sources()) h.update(f).update('\0').update(fs.readFileSync(path.join(this.dir, f))); const l = this.looks; if (Object.keys(l).length) h.update(JSON.stringify(l)); return h.update(JSON.stringify(this.values)).digest('hex').slice(0, 16); }
  versions() { return this.json('versions.json', []); }
  commit(title = '', reason = '') {
    const list = this.versions(), print = this.fingerprint();
    if (list.at(-1)?.print === print) return { ...list.at(-1), unchanged: true };
    const n = (list.at(-1)?.n ?? 0) + 1, files = this.sources();
    for (const f of files) { const to = this.file('versions', String(n), f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(this.dir, f), to); }
    const v = { n, title: title || (n === 1 ? 'First version' : 'Edited'), reason, at: new Date().toISOString(), print, files, values: this.values, looks: this.looks };
    this.save('versions.json', [...list, v]); return v;
  }
  restore(n) {
    const v = this.versions().find((q) => q.n === +n); if (!v) throw new Error(`There is no version ${n}.`);
    if (!v.files.every((f) => fs.existsSync(this.file('versions', String(v.n), f)))) throw new Error(`Version ${n} is missing files, so nothing was changed.`);
    this.commit(`Before going back to v${v.n}`);
    for (const f of this.sources()) if (!v.files.includes(f)) fs.rmSync(path.join(this.dir, f)); // kept in the version just saved
    for (const f of v.files) { const to = path.join(this.dir, f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(this.file('versions', String(v.n), f), to); }
    this.setValues(v.values); this.save('looks.json', v.looks ?? {}); return this.commit(`Back to v${v.n}`);
  }

  feedback() { return this.json('feedback.json', []); }
  addFeedback(note, image) {
    const id = randomUUID().slice(0, 8), item = { id, at: new Date().toISOString(), status: 'open', ...note };
    if (image) { const f = this.file('feedback', `${id}.png`); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, image); item.picture = f; }
    this.save('feedback.json', [...this.feedback(), item]); return item;
  }
  resolve(ids, reply = '') { this.save('feedback.json', this.feedback().map((f) => (ids.includes(f.id) ? { ...f, status: 'done', reply } : f))); }
  async waitForFeedback(seconds = 0) {
    const end = Date.now() + seconds * 1000;
    for (;;) { const open = this.feedback().filter((f) => f.status === 'open'); if (open.length || Date.now() >= end) return open; await new Promise((r) => setTimeout(r, 400)); }
  }
}
