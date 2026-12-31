// Bambu Studio, if it is on this computer: which printers it knows, a print with all its settings in it, and what slicing
// says a print really takes. It runs as a program of its own, in a folder that is thrown away. Node only.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { unzipSync, strFromU8 } from 'fflate';
import { bambuFile, READS, plates, spool, spools } from './bambu.js';

const HOMES = { darwin: ['/Applications/BambuStudio.app', path.join(os.homedir(), 'Applications/BambuStudio.app')].map((d) => `${d}/Contents/MacOS/BambuStudio`), win32: ['C:\\Program Files\\Bambu Studio\\bambu-studio.exe'], linux: ['/usr/bin/bambu-studio', '/usr/local/bin/bambu-studio', '/opt/bambu-studio/bin/bambu-studio'] };
/** { program, profiles }, or null. MAKEATHING_BAMBU names the program where it lies elsewhere. */
export function studio() {
  for (const program of process.env.MAKEATHING_BAMBU ? [process.env.MAKEATHING_BAMBU] : HOMES[process.platform] ?? []) { const at = path.dirname(program), profiles = ['../Resources', 'resources', '../resources', '../share/BambuStudio'].map((d) => path.join(at, d, 'profiles')).find((d) => fs.existsSync(d)); if (fs.existsSync(program) && profiles) return { program, profiles }; }
  return null;
}
const need = () => { const s = studio(); if (!s) throw new Error('Slicing here needs Bambu Studio on this computer (bambulab.com/download/studio). If it is somewhere unusual, set MAKEATHING_BAMBU to the program.'); return s; };

/** One maker's profiles of a kind (machine, process, filament), by name. */
const shelves = new Map();
function shelf(dir, maker, kind) {
  const at = path.join(dir, maker, kind); let all = shelves.get(at); if (all) return all; all = new Map();
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) if (e.isDirectory()) walk(path.join(d, e.name)); else if (e.name.endsWith('.json')) try { const p = JSON.parse(fs.readFileSync(path.join(d, e.name), 'utf8')); if (p.name) all.set(p.name, p); } catch { /* not one of theirs */ } };
  if (fs.existsSync(at)) walk(at); shelves.set(at, all); return all;
}
/** A profile with all it takes from others: what it inherits, then what it includes, then its own. */
function whole(all, name, seen = []) {
  const p = all.get(name); if (!p || seen.includes(name)) return {}; const under = [p.inherits, ...(p.include ?? [])].filter(Boolean).map((n) => whole(all, n, [...seen, name])), out = Object.assign({}, ...under, p); delete out.inherits; delete out.include; return out;
}
const one = (v) => (Array.isArray(v) ? v[0] : v), offered = (p) => p.instantiation === 'true';

/** What Bambu Studio calls them, where that is not the name used here. */
const ALSO = { 'Prusa MINI+': 'Prusa MINI' };
/** Its profile for this printer with a nozzle of `tip` mm: { maker, name, settings, area, high }, or null if it has none. */
export function machine(printer, tip = 0.4, { profiles } = need()) {
  const model = ALSO[printer.name] ?? printer.name;
  for (const maker of ['BBL', ...fs.readdirSync(profiles).filter((m) => m !== 'BBL' && fs.existsSync(path.join(profiles, m, 'machine')))]) {
    const all = shelf(profiles, maker, 'machine'); for (const [name, p] of all) {
      if (!offered(p) || p.printer_model !== model) continue; const settings = whole(all, name); if (+one(settings.nozzle_diameter) !== tip) continue;
      const corners = settings.printable_area.map((c) => c.split('x').map(Number)), side = (k, f) => f(...corners.map((c) => c[k]));
      return { maker, name, settings, area: [side(0, Math.min), side(1, Math.min), side(0, Math.max), side(1, Math.max)], high: +settings.printable_height };
    }
  }
  return null;
}
const works = (p, m) => !p.compatible_printers?.length || p.compatible_printers.includes(m.name);
const CALLED = { PA12: 'PA' };
/** Its profile for a filament on that machine. id: the maker's own number for the spool, as a printer reports it. */
function filament(all, m, material, id) {
  const fits = [...all.keys()].filter((n) => offered(all.get(n))).map((n) => [n, whole(all, n)]).filter(([, p]) => works(p, m)), usual = one(m.settings.default_filament_profile), called = CALLED[material] ?? material;
  const found = (id && fits.find(([, p]) => p.filament_id === id)) ?? (material === 'PLA' && fits.find(([n]) => n === usual)) ?? null;
  return found || fits.find(([n]) => n.split(' @')[0] === `Generic ${called}`) || fits.find(([, p]) => one(p.filament_type) === called) || null;
}
/** What says something of a profile rather than of a print. */
const OWN = ['type', 'setting_id', 'filament_id', 'instantiation', 'description', 'compatible_printers', 'compatible_printers_condition', 'compatible_prints', 'compatible_prints_condition', 'upward_compatible_machine', 'default_filament_profile', 'default_print_profile', 'printer_model_id'];
/** Everything it needs to print these spools on this printer. */
function settings({ profiles }, m, used) {
  const processes = shelf(profiles, m.maker, 'process'), usual = m.settings.default_print_profile, name = processes.has(usual) ? usual : [...processes.keys()].find((n) => offered(processes.get(n)) && works(whole(processes, n), m));
  if (!name) throw new Error(`Bambu Studio has no print settings for the ${m.name}.`);
  const all = shelf(profiles, m.maker, 'filament'), picked = used.map((s) => { const f = filament(all, m, s.material, s.id); if (!f) throw new Error(`Bambu Studio has no ${s.material} settings for the ${m.name}.`); return { name: f[0], settings: { ...f[1], name: f[0], from: 'system', filament_colour: [s.color] } }; });
  const process = { ...whole(processes, name), name, from: 'system', curr_bed_type: 'Textured PEI Plate' }, each = {};
  // A project holds them all in one: a filament's values lie side by side, spool by spool.
  for (const k of new Set(picked.flatMap((f) => Object.keys(f.settings)))) if (picked.some((f) => Array.isArray(f.settings[k]))) each[k] = picked.flatMap((f) => f.settings[k] ?? picked.find((q) => q.settings[k]).settings[k]);
  each.filament_self_index = picked.flatMap((f, i) => (f.settings.filament_extruder_variant ?? ['']).map(() => String(i + 1))); // whose values they are: a spool has several where a printer has several kinds of nozzle
  const all_ = { ...m.settings, ...process, ...each }; for (const k of OWN) delete all_[k];
  return { machine: { ...m.settings, from: 'system' }, process, filaments: picked, project: { ...all_, name: 'project_settings', from: 'project', version: READS, printer_settings_id: m.name, print_settings_id: name, filament_settings_id: picked.map((f) => f.name), filament_ids: picked.map((f) => f.settings.filament_id ?? '') } };
}

const run = (program, args, ms) => new Promise((ok) => execFile(program, args, { cwd: path.dirname(args.at(-1)), timeout: ms, maxBuffer: 1 << 27 }, (e, out, err) => ok({ failed: e, text: `${out ?? ''}${err ?? ''}` })));

/** Runs it on these beds, in a folder that is gone afterwards. slicing: false only has it fill in every setting. */
async function engine(list, printer, { title, tip, loaded = [], slicing = true, timeout = 900000 }) {
  const app = need(), m = machine(printer, tip, app); if (!m) throw new Error(`Bambu Studio has no profile for the ${printer.name}${tip === 0.4 ? '' : ` with a ${tip} mm nozzle`}. Export a 3MF and slice it in the program that came with the printer.`);
  const used = spools(list).map((s) => ({ ...s, ...matched(s, loaded) })), set = settings(app, m, used), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'makeathing-slice-')), at = (f) => path.join(dir, f), out = at('out');
  try {
    const put = (f, data) => { fs.writeFileSync(at(f), data instanceof Uint8Array ? data : JSON.stringify(data)); return at(f); }; fs.mkdirSync(out);
    const from = put('in.3mf', bambuFile(list, printer, { title, area: m.area, settings: set.project })), profiles = [put('machine.json', set.machine), put('process.json', set.process)].join(';'), filaments = set.filaments.map((f, i) => put(`filament-${i + 1}.json`, f.settings)).join(';');
    const { text, failed } = await run(app.program, ['--datadir', at('data'), '--load-settings', profiles, '--load-filaments', filaments, ...(slicing ? ['--slice', '0'] : []), '--outputdir', out, '--export-3mf', 'out.3mf', from], timeout);
    let said = {}; try { said = JSON.parse(fs.readFileSync(path.join(out, 'result.json'), 'utf8')); } catch { /* it ended before it could say, or had nothing to */ }
    if (said.return_code || !fs.existsSync(path.join(out, 'out.3mf'))) throw new Error(`Bambu Studio could not ${slicing ? 'slice' : 'prepare'} it: ${failed?.killed ? 'it took too long' : [said.error_string, ...(said.sliced_plates ?? []).map((p) => p.warning_message)].filter((t) => t && t !== 'Success.').join(' ') || text.trim().split('\n').slice(-2).join(' ').slice(0, 400) || 'it gave no reason'}`);
    const kept = unzipSync(fs.readFileSync(path.join(out, 'out.3mf')), { filter: (f) => /^Metadata\/(project_settings|slice_info)\.config$/.test(f.name) }), read = (f) => (kept[`Metadata/${f}`] ? strFromU8(kept[`Metadata/${f}`]) : '');
    return { said, used, set, m, settings: JSON.parse(read('project_settings.config')), info: read('slice_info.config') };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

/** For a project file: { settings, area } of this printer and these beds. */
export async function fitted(list, printer, { title, tip = 0.4, loaded } = {}) {
  const { settings: all, m } = await engine(list, printer, { title, tip, loaded, slicing: false }); return { settings: all, area: m.area };
}
/**
 * Slices the printed parts of a design, built fine. loaded: what is in the printer, [{ slot, material, color, id }].
 * Gives { printer, profile, process, plates: [{ name, seconds, layers, grams, meters, parts }], seconds, grams, spools: [{ material, color, grams, meters, profile, slot, near }], warnings, tooBig }.
 */
export async function slice(design, printer, { supports = true, tip = 0.4, loaded = [], timeout } = {}) {
  need();
  const r = plates(design, printer, { supports }); if (!r.plates.length) throw new Error(r.tooBig.length ? `Too big for ${printer.name}: ${r.tooBig.join(', ')}.` : 'No part is marked make: "print".');
  const { said, used, set, m, info } = await engine(r.plates, printer, { title: design.title, tip, loaded, timeout }), told = info.split('<plate>').slice(1), round = (v, d = 1) => +v.toFixed(d);
  const list = said.sliced_plates.map((p, k) => { const { part } = r.plates[k].items[0], n = Object.fromEntries([...(told[k] ?? '').matchAll(/<filament id="(\d+)"[^>]*? used_m="([\d.]+)"/g)].map((q) => [q[1], +q[2]])), top = Math.max(...[...(told[k] ?? '').matchAll(/layer_ranges="([\d ]+)"/g)].flatMap((q) => q[1].split(' ').map(Number)), -1) + 1, grams = p.filaments.reduce((q, f) => q + f.total_used_g, 0); return { name: spool(part), spool: used.findIndex((s) => s.material === part.material && s.color === part.color.toUpperCase()), seconds: Math.round(p.total_predication), layers: top || null, grams: round(grams), meters: round(Object.values(n).reduce((a, b) => a + b, 0), 2), parts: [...new Set(r.plates[k].items.map((i) => i.part.id))], warning: p.warning_message || '' }; });
  const total = (key, of = list) => of.reduce((n, p) => n + p[key], 0), each = used.map((s, i) => { const mine = list.filter((p) => p.spool === i); return { ...s, profile: set.filaments[i].name, grams: round(total('grams', mine)), meters: round(total('meters', mine), 2) }; });
  return { printer: printer.name, profile: m.name, process: set.process.name, plates: list, seconds: total('seconds'), grams: round(total('grams')), spools: each, warnings: list.flatMap((p, i) => (p.warning ? [`Plate ${i + 1}: ${p.warning}`] : [])), tooBig: r.tooBig };
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** How unlike two colours look, 0 to about 765. */
export function apart(a, b) { const [p, q] = [rgb(a), rgb(b)], r = (p[0] + q[0]) / 2, d = p.map((v, k) => v - q[k]); return Math.sqrt((2 + r / 256) * d[0] ** 2 + 4 * d[1] ** 2 + (2 + (255 - r) / 256) * d[2] ** 2); }
/** The loaded spool to print a part from: the same material, nearest in colour. { slot, id, loaded, near } or nothing. near: few would see the difference. */
export function matched(want, loaded = []) {
  const same = loaded.filter((t) => t.color && t.material && (CALLED[want.material] ?? want.material).toUpperCase() === (CALLED[t.material] ?? t.material).toUpperCase()).map((t) => [apart(want.color, t.color), t]).sort((a, b) => a[0] - b[0])[0];
  return same ? { slot: same[1].slot, id: same[1].id, loaded: same[1].color.toUpperCase(), near: same[0] < 90 } : {};
}
