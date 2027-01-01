// A design kept in memory and built on the spot: what the folder, the build process and the local viewer's server are
// together on a computer. The hosted viewer runs this in a worker, beside the page. A test can run it in Node.
import { zipSync } from 'fflate';
import { Core } from '../core.js';
import { build, fault } from '../build.js';
import { MATERIALS, KINDS } from '../materials.js';
import * as say from '../report.js';

const ALONE = 'A design here is one file, so it cannot import others. The CAD toolbox is the function\'s second argument.';
export const ALSO = ['check', 'plan', 'simulate', 'stress'];
/** What a design gets when it asks for a file: here it has none. */
export const alone = (file) => { throw new Error(`"${file}": a design here is one file, with none beside it. Lettering, STEP and STL files need Makeathing on a computer.`); };

class Kept extends Core {
  constructor(kernel, load) { super(); Object.assign(this, { kernel, load, code: '', made: null, values: {}, looks: {}, setup: null }); }
  /** The design's module, read again only when its text changes. */
  module() { return (this.made ??= (async () => { if (/(^|[\n;])\s*import\s*["'{*\w]|\bimport\s*\(/.test(this.code)) throw new Error(ALONE); return this.load(this.code); })()); }
  async job(job) {
    try { return await build(job, { ...this.kernel, source: await this.module() }); }
    catch (e) { const line = String(e?.stack ?? '').match(/(?:blob|data):[^\s)]*?:(\d+):\d+/)?.[1]; throw new Error(`${e?.message ?? fault(e)}${line ? ` (line ${line})` : ''}`); }
  }
}

/** kernel: { R, k }. load(code): the design's module. tell(event, data): news for the page, as the local viewer sends it. */
export function backend(kernel, load, tell = () => {}) {
  const p = new Kept(kernel, load); let state = null, turn = 0, settle, line = Promise.resolve();
  // One thing at a time: the kernel is shared, and a design may wait on something halfway through.
  const queued = (fn) => (line = line.then(fn, fn)), whole = () => ({ ...state, ...extras() });
  const extras = () => ({ versions: [], feedback: [], status: null, ...p.shelf(state?.design), sketch: null, materials: MATERIALS, kinds: KINDS, dir: 'Makeathing' });
  /** quick: show the new shape at once, and look for overlaps when the changes stop. */
  const rebuild = async ({ quick = false, by } = {}) => {
    clearTimeout(settle); tell('building', { by });
    try { const d = await p.build(p.values, { quick }); if (quick) d.clashes = state?.design?.clashes ?? []; state = { design: d, plan: p.plan(d), error: null, rough: quick }; }
    catch (e) { state = { ...(state ?? { design: null, plan: null }), error: e.message, rough: quick }; }
    state.turn = ++turn; tell('state', { by, turn }); if (quick) settle = setTimeout(() => queued(finish), 350);
    return whole();
  };
  const finish = async () => {
    clearTimeout(settle); if (!state?.rough) return; if (state.error) { await rebuild(); return; }
    try { const d = await p.build(); state.design.clashes = d.clashes; state.rough = false; tell('checked', { clashes: d.clashes, turn: state.turn }); } catch { /* the next build says */ }
  };
  // The reports name files that a folder would have. Here there are none.
  const plain = (text) => text.replace(/ \(kept in \.makeathing\/\w+\.json, over design\.mjs\)/g, '').replaceAll('design.mjs', 'the design');
  /** What the agent would have been told by the same tool on a computer: { text, pictures, failed }. */
  const reports = {
    async build(view = {}) { await finish(); if (!state) await rebuild(); if (!state.design || state.error) return { failed: true, text: `${state.design ? 'The last change did not build' : 'This design does not build yet'}.\n${state.error}` }; let shot, note = '';
      // A picture that cannot be taken as asked is no reason to lose the build: take the usual one, and say so.
      try { shot = p.look(state.design, view); } catch (e) { shot = p.look(state.design, {}); note = `\nThe picture is the usual one, because: ${e.message}`; }
      return { text: plain(say.built(state.design, p.setup)) + note, pictures: [shot.toString('base64')] }; },
    async check() { return { text: plain(say.checked(await p.check())) }; },
    async plan() { return { text: say.planned(p.plan(state.design)) }; },
    async simulate() { const r = await p.simulate(); return { text: say.simulated(r), failed: r.some((q) => q.verdict === 'fail') }; },
    async stress() {
      const tests = Object.keys(state.design.tests), text = [], pictures = []; if (!tests.length) return { text: 'This design has no stress tests.' };
      for (const t of tests) { const r = await p.stress(t, { field: true }); text.push(say.stressed(r)); if (pictures.length < 2) pictures.push(say.stressPicture(r).toString('base64')); }
      return { text: text.join('\n\n'), pictures };
    },
  };
  const routes = {
    'GET /api/state': () => (state ? whole() : rebuild()),
    'GET /api/extras': () => extras(),
    'GET /api/hulls': () => (state?.design ? p.hulls(state.design) : {}),
    'POST /api/values': (q, v) => { p.values = v; return rebuild({ quick: true, by: q.get('by') }); },
    'POST /api/looks': async (q, v) => { p.looks = Core.looked(p.looks, v); await rebuild({ quick: true }); return {}; },
    'POST /api/stress': (q, v) => p.stress(v.test, { field: true }),
    'POST /api/check': async () => { const c = await p.check(); return { clashes: c.clashes, swept: c.swept, print: c.print }; },
    'GET /api/export': async (q) => { const format = q.get('format'), files = await p.export(format, { part: q.get('part') ?? undefined, make: q.get('make') ?? undefined, supports: q.get('supports') !== 'no' }); return { file: files.length === 1 ? files[0] : { name: `${format}-files.zip`, data: zipSync(Object.fromEntries(files.map((f) => [f.name, typeof f.data === 'string' ? new TextEncoder().encode(f.data) : f.data]))) } }; },
  };
  return {
    /** A design to show: its text, and the printer and filament that were settled. */
    set: ({ code, setup = null }) => queued(() => { if (code !== p.code) Object.assign(p, { code: String(code ?? ''), made: null }); p.setup = setup; return rebuild(); }),
    /** One of the viewer's own requests, as its page would send it to the local server. */
    ask: ({ method = 'GET', path, body }) => queued(() => { const u = new URL(path, 'http://x'), route = routes[`${method} ${u.pathname}`]; if (!route) throw new Error('This viewer cannot do that. It can with Makeathing on a computer.'); return route(u.searchParams, body ? JSON.parse(body) : null); }),
    report: (kind, view) => queued(() => { if (!Object.hasOwn(reports, kind)) throw new Error(`There is no "${kind}" to report. There is build, ${ALSO.join(', ')}.`); if (kind !== 'build' && (!state?.design || state.error)) return { failed: true, text: 'It has to build first.' }; return reports[kind](view); }),
  };
}
