// A project is a folder: design.mjs, its imports, and .makeathing/ for values, versions and feedback.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash, randomUUID } from 'node:crypto';
import { run, Warm } from './run.js';
import { Core } from './core.js';
import { settle } from './printers.js';
import { readSketch } from './sketch.js';
import { fitted, machine, slice, studio } from './studio.js';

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


export class Project extends Core {
  constructor(dir) { super(); this.dir = path.resolve(dir); this.home = kept(this.dir); }
  job(job, how) { return run(this.dir, job, how); }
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
  setLooks(change) { const all = Core.looked(this.looks, change); this.save('looks.json', all); return all; }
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
    const s = settle(this.setup, change); this.save('setup.json', s); if (!s.printing) return this.setup;
    if (s.printer) try { const home = process.env.MAKEATHING_HOME ?? kept(os.homedir()); fs.mkdirSync(home, { recursive: true }); fs.writeFileSync(path.join(home, 'setup.json'), JSON.stringify({ printer: s.printer, extras: s.extras, filament: s.filament }, null, 1)); } catch { /* only a convenience */ }
    return s;
  }
  /** Named sets of sizes the person kept: [{ name, values }]. */
  get presets() { return this.json('presets.json', []); }
  keepPreset(name, values) { const n = String(name ?? '').trim().slice(0, 40); if (!n) throw new Error('Give it a name.'); this.save('presets.json', [...this.presets.filter((p) => p.name !== n), { name: n, values }]); return n; }
  dropPreset(name) { this.save('presets.json', this.presets.filter((p) => p.name !== name)); }
  /** The nozzle and the filaments in their printer, as far as Makeathing Studio was told: { tip, loaded }. */
  atPrinter(printer) {
    const read = (f) => { try { return JSON.parse(fs.readFileSync(path.join(process.env.MAKEATHING_HOME ?? kept(os.homedir()), f), 'utf8')); } catch { return null; } }, k = read('printers.json'), own = (k?.list ?? []).filter((s) => s.printer?.name === printer.name), seen = read('loaded.json')?.[printer.name];
    return { tip: (own.find((s) => s.id === k.chosen) ?? own[0])?.tip ?? 0.4, loaded: seen && Date.now() - new Date(seen.at) < 864e5 ? seen.spools : [] };
  }
  fitted(list, printer, title) { return fitted(list, printer, { title, ...this.atPrinter(printer) }); }
  /** What slicing says: time, layers and grams by plate. Needs Bambu Studio on this computer. */
  async slice({ printer, supports, tip } = {}) { if (!studio()) await slice(); const d = await this.build(this.values, { fine: true }), on = printer ?? this.bed(d), at = this.atPrinter(on); return slice(d, on, { supports, ...at, tip: tip ?? at.tip }); }
  /** Whether that can be asked here for this printer. */
  slices(printer) { try { return !!studio() && !!machine(printer, this.atPrinter(printer).tip); } catch { return false; } }
  setValues(v) { this.save('values.json', v); }
  /** The same build from a process that stays running and remembers unchanged parts. quick: leave the overlap check for later. */
  rebuild({ quick = false } = {}) { return (this.warm ??= new Warm(this.dir)).run({ op: 'build', quick, values: this.values, looks: this.looks, setup: this.setup }); }
  rest() { this.warm?.stop(); }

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
