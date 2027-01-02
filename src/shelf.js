// What a gallery shows: the projects on this computer, each with a light 3D model and its key facts, and the printer setups someone keeps to pick from.
// It only reads the projects. Models and setups are kept in ~/.makeathing, beside the setup used last. Run by itself (with an IPC channel) it answers another program.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { gzipSync } from 'node:zlib';
import { createHash, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Project } from './project.js';
import { apply, bounds, pose, turn, IDENTITY } from './math.js';
import { wireMeshes } from './wiring.js';
import { link, links, nearby, picture, unlink } from './link.js';
import { PRINTERS, POPULAR, FILAMENTS, EXTRAS, findPrinter, ownPrinter, slings, suited, usable } from './printers.js';

const MADE = 2; // raise it when models are made differently, so that they are all made again
const MOST = 150000; // triangles in a model: it is looked at from a distance, a few at a time
const home = () => process.env.MAKEATHING_HOME ?? path.join(os.homedir(), '.makeathing');
const read = (file, fallback = null) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } };
const write = (file, data) => { fs.mkdirSync(path.dirname(file), { recursive: true }); const tmp = `${file}.${process.pid}.tmp`; fs.writeFileSync(tmp, data); fs.renameSync(tmp, file); };
const short = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16);

/** Where designs are kept unless someone picks another folder. */
export const usualRoot = () => path.join(os.homedir(), 'Makeathing');
const modelOf = (dir) => path.join(home(), 'gallery', short(fs.realpathSync(dir)));
/** When it last changed and a stamp of all that decides how it looks. Sizes and times only: an imported mesh can be large. */
function state(p) {
  const seen = [[`made ${MADE}`]]; let changed = 0;
  for (const f of [...p.sources().map((s) => path.join(p.dir, s)), ...['values.json', 'looks.json', 'setup.json'].map((n) => p.file(n))]) try { const s = fs.statSync(f); seen.push([f, s.size, s.mtimeMs]); changed = Math.max(changed, s.mtimeMs); } catch { /* not there */ }
  return { changed, stamp: short(JSON.stringify(seen)) };
}
/** Its title as written, for before it was built as it is now. */
const titleIn = (dir) => { const s = fs.readFileSync(path.join(dir, 'design.mjs'), 'utf8'), m = s.slice(Math.max(0, s.indexOf('export default'))).match(/\btitle:\s*(['"`])((?:\\.|(?!\1).)*)\1/); return m && !m[2].includes('${') ? m[2].replace(/\\(.)/g, '$1') : null; };
const printing = (s) => (!s ? null : { printer: s.printer?.name ?? null, any: !!s.any, filament: s.filament ?? null, extras: s.extras ?? [], printing: s.printing !== false });

/** Every project in `root` and in `folders`, the one changed last first. model: ready, old (it changed since), failed (with why) or none. */
export function projects({ root = usualRoot(), folders = [] } = {}) {
  let inside = []; try { inside = fs.readdirSync(root).filter((n) => !n.startsWith('.')).map((n) => path.join(root, n)); } catch { /* no such folder yet */ }
  const seen = new Set(), out = [];
  for (const dir of [...inside, ...folders]) try {
    const real = fs.realpathSync(dir); const begun = fs.existsSync(path.join(real, 'design.mjs')); if (seen.has(real) || (!begun && !folders.includes(dir))) continue; seen.add(real);
    if (!begun) { out.push({ folder: real, begun, name: path.basename(real), changed: fs.statSync(real).mtimeMs, stamp: '', versions: 0, setup: null, facts: null, model: 'none', why: '' }); continue; } // known from elsewhere, nothing written yet
    const p = new Project(real), { changed, stamp } = state(p), kept = read(`${modelOf(real)}.json`), fresh = kept?.stamp === stamp, made = kept?.facts && fs.existsSync(`${modelOf(real)}.mesh`);
    out.push({ folder: real, begun, name: (fresh && kept.facts?.title) || titleIn(real) || kept?.facts?.title || path.basename(real), changed, stamp, versions: p.versions().length, setup: printing(p.setup), facts: kept?.facts ?? null, model: fresh && kept.why ? 'failed' : made ? (fresh ? 'ready' : 'old') : 'none', why: fresh ? kept.why ?? '' : '' });
  } catch { /* a folder that cannot be read is no project */ }
  return out.sort((a, b) => b.changed - a.changed || a.name.localeCompare(b.name));
}

/** The colour that says most about it: strong colours count more than greys, large parts more than small ones. */
function tintOf(d) {
  const sum = [0, 0, 0]; let all = 0;
  for (const p of d.parts) { const c = [1, 3, 5].map((k) => parseInt(p.color.slice(k, k + 2), 16)), w = (0.04 + (Math.max(...c) - Math.min(...c)) / 255) * Math.cbrt(Math.max(p.mass, 0.01) * p.count); all += w; c.forEach((v, k) => { sum[k] += v * w; }); }
  return `#${sum.map((v) => Math.round(v / (all || 1)).toString(16).padStart(2, '0')).join('')}`;
}
function factsOf(d) {
  const at = pose(d, {}), lo = [Infinity, Infinity, Infinity], hi = lo.map((v) => -v);
  for (const i of d.instances) { const b = bounds(d.parts.find((p) => p.id === i.part).mesh.positions, at[i.id]); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], b.min[k]); hi[k] = Math.max(hi[k], b.max[k]); } }
  const print = d.parts.filter((p) => p.make === 'print'), count = (l) => l.reduce((n, p) => n + p.count, 0);
  return { title: d.title, about: d.about ?? '', size: hi.map((v, k) => Math.round(v - lo[k])), pieces: count(d.parts), printed: count(print), grams: Math.round(print.reduce((n, p) => n + p.mass * p.count, 0)), tint: tintOf(d) };
}
const FRAMES = 96, GROUPS = 63; // the page's graphics hold this many moving groups for certain
/** A short show of what moves, from rest to rest: each joint a little way, one after another, a spring as if someone gave it a nudge. of: the moving group of each instance (none: it stands still). frames: for every moment, what happens to each group. */
export function movement(d, most) {
  const of = {}, groups = []; for (const i of d.instances) { if (!i.joint && !i.stretch) continue; const key = i.stretch ? `stretch ${i.id}` : i.joint; let n = groups.findIndex((g) => g.key === key); if (n < 0) n = groups.push({ key, id: key, part: i.part, joint: i.joint ?? null, stretch: i.stretch, matrix: IDENTITY }) - 1; of[i.id] = n + 1; }
  if (!groups.length || groups.length > GROUPS) return { of: {}, groups: 0, frames: [] };
  const led = d.joints.filter((j) => !j.follows), gear = (id, seen = []) => Math.max(1, ...d.joints.filter((j) => j.follows?.joint === id && !seen.includes(j.id)).map((j) => Math.abs(j.follows.ratio ?? 1) * gear(j.id, [...seen, id])));
  const value = (j, n, t) => {
    const small = j.type === 'slide' ? most * 0.12 : 28, free = (j.type === 'slide' ? small : 160) / gear(j.id), [lo, hi] = j.range ? j.range.map((v) => Math.sign(v) * Math.min(Math.abs(v) * (j.spring ? 0.9 : 0.7), small)) : [0, free], low = Math.min(lo, 0), high = Math.max(hi, 0);
    if (j.spring) { const s = Math.sin(Math.PI * (8 + (n % 2)) * t) * Math.exp(-1.5 * t) * (1 - t); return s > 0 ? s * high : -s * low; }
    const wait = led.length > 1 ? (n / (led.length - 1)) * 0.4 : 0, u = Math.max(0, Math.min(1, led.length > 1 ? (t - wait) / 0.6 : t)), e = u * u * (3 - 2 * u), s = low && high ? Math.sin(2 * Math.PI * e) : Math.sin(Math.PI * e) * (high ? 1 : -1); return s > 0 ? s * high : -s * low;
  };
  const frames = Array.from({ length: FRAMES }, (_, f) => { const at = pose({ joints: d.joints, instances: groups }, Object.fromEntries(led.map((j, n) => [j.id, f === FRAMES - 1 ? 0 : value(j, n, f / (FRAMES - 1))]))); return groups.map((g) => at[g.id]); });
  return { of, groups: groups.length, frames };
}
/** The whole design as one mesh, light enough to show many: standing on z = 0 at the middle, 16 bytes a corner (place, the two groups it moves with, normal, how much of the second, colour), what is see-through last, then its movement. */
export function lightModel(d) {
  const at = pose(d, {}), part = (i) => d.parts.find((p) => p.id === i.part), all = d.instances.map((i) => ({ part: part(i), m: at[i.id], id: i.id })), seen = (e) => !e.inst || at[e.inst];
  for (const c of wireMeshes((d.wires ?? []).filter((w) => seen(w.a) && seen(w.b) && w.via.every((v) => !v.on || at[v.on])), at)) all.push({ part: { mesh: c.mesh, color: c.color }, m: IDENTITY, wire: c.id });
  const lo = [Infinity, Infinity, Infinity], hi = lo.map((v) => -v); for (const { part: { mesh }, m } of all) { const b = bounds(mesh.positions, m); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], b.min[k]); hi[k] = Math.max(hi[k], b.max[k]); } }
  const size = hi.map((v, k) => v - lo[k]), most = Math.max(...size) || 1, foot = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]], moves = movement(d, most), count = all.reduce((n, i) => n + i.part.mesh.indices.length / 3, 0);
  // A cable goes along with what each of its ends is on, in between with a share of both.
  const ends = {}; for (const { wire, part: { mesh: { positions: P } } } of all) if (wire && !ends[wire]) { const w = d.wires.find((q) => q.id === wire); ends[wire] = { a: P.slice(0, 3), b: P.slice(-3), on: [w.a, w.b].map((e) => moves.of[e.inst] ?? 0) }; }
  const goes = (id, wire, w) => { if (!wire) return [moves.of[id] ?? 0, 0, 0]; const e = ends[wire], [a, b] = [e.a, e.b].map((q) => Math.hypot(w[0] - q[0], w[1] - q[1], w[2] - q[2])); return [...e.on, Math.round((a / (a + b || 1)) * 255)]; };
  // Corners close together become one, never those of two parts or of two sides of an edge. Coarser until there are few enough.
  for (let cells = count > MOST ? 400 : 0; ; cells *= 0.75) {
    const corners = [], solid = [], clear = [];
    all.forEach(({ id, wire, part: { mesh: { positions: P, normals: N, indices: I, colors }, color, translucent }, m }) => {
      const base = [1, 3, 5].map((k) => parseInt(color.slice(k, k + 2), 16)), near = new Map(), mine = new Uint32Array(P.length / 3), to = translucent ? clear : solid;
      for (let v = 0; v < mine.length; v++) {
        const w = apply(m, [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]), n = turn(m, [N[v * 3], N[v * 3 + 1], N[v * 3 + 2]]), c = colors ? [colors[v * 3], colors[v * 3 + 1], colors[v * 3 + 2]] : base;
        const key = cells ? w.reduce((q, x, k) => q * 512 + Math.floor(((x - lo[k]) / most) * cells), 0) * 27 + n.reduce((q, x) => q * 3 + (x > 0.5 ? 2 : x < -0.5 ? 0 : 1), 0) : v; let i = near.get(key);
        if (i === undefined) { near.set(key, (i = corners.length)); corners.push([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, translucent ? 1 : 0, ...goes(id, wire, w)]); }
        const s = corners[i]; for (let k = 0; k < 3; k++) { s[k] += w[k]; s[k + 3] += n[k]; s[k + 6] += c[k]; } s[9]++; mine[v] = i;
      }
      for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [mine[I[t]], mine[I[t + 1]], mine[I[t + 2]]]; if (a !== b && b !== c && a !== c) to.push(a, b, c); }
    });
    if (cells && solid.length + clear.length > MOST * 3) continue;
    const data = Buffer.alloc(corners.length * 16 + (solid.length + clear.length) * 4 + moves.groups * moves.frames.length * 48);
    corners.forEach((s, i) => { const o = i * 16, l = Math.hypot(s[3], s[4], s[5]) || 1; for (let k = 0; k < 3; k++) { data.writeInt16LE(Math.round(((s[k] / s[9] - foot[k]) / most) * 32767), o + k * 2); data.writeInt8(Math.round((s[k + 3] / l) * 127), o + 8 + k); data[o + 12 + k] = Math.min(255, s[k + 6] / s[9]); } data[o + 15] = s[10] ? 200 : 255; data[o + 6] = s[11]; data[o + 7] = s[12]; data[o + 11] = s[13]; });
    let o = corners.length * 16; for (const list of [solid, clear]) for (const i of list) { data.writeUInt32LE(i, o); o += 4; }
    for (const frame of moves.frames) for (const m of frame) { const t = apply(m, foot); for (let r = 0; r < 3; r++) for (const v of [m[r], m[4 + r], m[8 + r], (t[r] - foot[r]) / most]) { data.writeFloatLE(v, o); o += 4; } } // by rows, in the model's own measure
    const [x, y] = d.view ?? [1, -1.3]; return { shape: { corners: corners.length, solid: solid.length, clear: clear.length, size: size.map((v) => v / most), face: -Math.atan2(x, -y), groups: moves.groups, frames: moves.groups ? moves.frames.length : 0 }, data };
  }
}
const making = new Map(); let line = Promise.resolve();
/** The model of the project in `folder`, made if there is none of how it is now, then kept (gzip). One at a time: each build loads the CAD kernel. again: also if it failed before. */
export function model(folder, { again = false } = {}) {
  const dir = fs.realpathSync(folder), key = `${dir}|${again}`; if (making.has(key)) return making.get(key);
  const job = (async () => {
    const file = modelOf(dir), p = new Project(dir), now = () => { const kept = read(`${file}.json`); if (kept?.stamp !== state(p).stamp || (again && kept.why)) return null; try { return { facts: kept.facts, why: kept.why ?? '', shape: kept.why ? null : kept.shape, data: kept.why ? null : fs.readFileSync(`${file}.mesh`) }; } catch { return null; } };
    const ready = now(); if (ready) return ready;
    const mine = line.then(async () => {
      const done = now(); if (done) return done; const { stamp } = state(p);
      try { const d = await p.build(), facts = factsOf(d), { shape, data } = lightModel(d), packed = gzipSync(data); write(`${file}.mesh`, packed); write(`${file}.json`, JSON.stringify({ stamp, facts, shape })); return { facts, why: '', shape, data: packed }; }
      catch (e) { const why = String(e?.message ?? e).slice(0, 400); write(`${file}.json`, JSON.stringify({ stamp, facts: read(`${file}.json`)?.facts ?? null, why })); return { facts: null, why, shape: null, data: null }; }
    });
    line = mine.catch(() => {}); return mine;
  })().finally(() => making.delete(key));
  making.set(key, job); return job;
}

const bench = () => path.join(home(), 'printers.json'), last = () => path.join(home(), 'setup.json');
const TIPS = [0.2, 0.4, 0.6, 0.8];
const kept = () => { const k = read(bench(), {}); return { chosen: k.chosen ?? null, list: Array.isArray(k.list) ? k.list : [] }; };
const same = (a, b) => a.printer.name === b.printer.name && a.filament === b.filament && [...a.extras].sort().join() === [...b.extras].sort().join();
/** The setups kept to pick from, and which one is in use. One used last but never kept comes first, without a name of its own. */
export function setups() {
  const { chosen, list } = kept(), usual = read(last()), now = usual?.printer && { printer: usual.printer, extras: usual.extras ?? [], filament: usual.filament ?? null };
  const used = now && (list.find((s) => s.id === chosen && same(s, now)) ?? list.find((s) => same(s, now)));
  const all = [...(now && !used ? [{ id: 'last', name: '', tip: 0.4, ...now, kept: false }] : []), ...list.map((s) => ({ ...s, kept: true }))];
  return { chosen: used?.id ?? (now ? 'last' : null), list: all.map((s) => ({ ...s, printer: { ...s.printer, slings: slings(s.printer) } })) };
}
/** Keep a setup: a new one, or a change to the one with this id. printer: a name, or one of your own { name, size, … }. */
export function keep({ id, name = '', printer, tip = 0.4, extras = [], filament = null }) {
  const p = typeof printer === 'object' ? ownPrinter(printer) : findPrinter(printer), k = kept(), old = k.list.find((s) => s.id === id);
  if (!TIPS.includes(tip)) throw new Error(`The nozzle is one of ${TIPS.join(', ')} mm.`);
  for (const e of extras) if (!Object.hasOwn(EXTRAS, e)) throw new Error(`Unknown extra "${e}". Use ${Object.keys(EXTRAS).join(', ')}.`);
  if (filament != null) { if (!Object.hasOwn(FILAMENTS, filament)) throw new Error(`Unknown filament "${filament}". Use ${Object.keys(FILAMENTS).join(', ')}.`); const r = suited(p, filament, extras); if (!r.ok) throw new Error(`The ${p.name} cannot use ${filament}: ${r.why}. It can use ${usable(p, extras).join(', ')}.`); }
  const s = { id: old?.id ?? randomUUID().slice(0, 8), name: String(name).trim().slice(0, 60), printer: p, tip, extras: [...new Set(extras)], filament }, inUse = setups().chosen === (id ?? 'none');
  write(bench(), JSON.stringify({ chosen: k.chosen, list: old ? k.list.map((q) => (q === old ? s : q)) : [...k.list, s] }, null, 1)); if (inUse) { write(last(), JSON.stringify({ printer: p, extras: s.extras, filament }, null, 1)); choose(s.id); } return s.id; // first: else its old self counts as one used but never kept
}
/** Forget a kept setup. Projects set up with it stay as they are. */
export function drop(id) { const k = kept(); write(bench(), JSON.stringify({ chosen: k.chosen === id ? null : k.chosen, list: k.list.filter((s) => s.id !== id) }, null, 1)); }
/** Use a setup from now on; with a folder, for the project in it as well. The one used until now is kept, so that it can be picked again. */
export function choose(id, folder) {
  const { list } = setups(), s = list.find((q) => q.id === id); if (!s) throw new Error('This setup is not here any more.'); const { slings: _, ...printer } = s.printer;
  const until = list.find((q) => !q.kept); if (until && until !== s) { const { kept: __, printer: { slings: ___, ...was }, ...rest } = until, k = kept(); write(bench(), JSON.stringify({ ...k, list: [...k.list, { ...rest, id: randomUUID().slice(0, 8), printer: was }] }, null, 1)); }
  if (folder) new Project(folder).setUp({ printer: printer.own ? printer : printer.name, extras: s.extras, filament: s.filament ?? 'undecided' });
  write(last(), JSON.stringify({ printer, extras: s.extras, filament: s.filament }, null, 1)); write(bench(), JSON.stringify({ ...kept(), chosen: id }, null, 1));
}
/** Every known printer with what it can use for each set of extras, so that a page can offer only what works. */
export function catalog() {
  const sets = [[], ...Object.keys(EXTRAS).map((e) => [e]), Object.keys(EXTRAS)], ids = Object.keys(FILAMENTS);
  return { printers: PRINTERS.map((p) => ({ ...p, slings: slings(p), fits: Object.fromEntries(sets.map((x) => [[...x].sort().join(), Object.fromEntries(ids.map((id) => [id, suited(p, id, x)]))])) })), popular: POPULAR, filaments: ids.map((id) => ({ id, label: FILAMENTS[id].label, about: FILAMENTS[id].about })), extras: Object.entries(EXTRAS).map(([id, label]) => ({ id, label })), tips: TIPS };
}

if (process.send && process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const does = { projects, setups, catalog, keep, drop: ({ id }) => drop(id), choose: ({ id, folder }) => choose(id, folder), links, nearby, link, unlink: ({ serial }) => unlink(serial), picture: async ({ serial }) => (await picture(serial)).toString('base64'), model: async ({ folder, again }) => { const m = await model(folder, { again }); return { ...m, data: m.data && m.data.toString('base64') }; } };
  process.on('disconnect', () => process.exit());
  process.on('message', async ({ n, ask, args }) => { try { if (!Object.hasOwn(does, ask)) throw new Error(`No "${ask}" here.`); process.send({ n, answer: (await does[ask](args ?? {})) ?? null }); } catch (e) { process.send({ n, failed: String(e?.message ?? e) }); } });
}
