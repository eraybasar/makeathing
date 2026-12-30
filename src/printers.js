// Which printers there are, what each filament asks of one, and so which filaments a given printer can really use.
// Browser-safe. Limits are the makers' published ones; where sources disagree, the smaller is used.
const p = (maker, name, size, nozzle, bed, chamber, more = {}) => ({ name: `${maker} ${name}`, maker, short: name, size, nozzle, bed, chamber, hard: false, ...more });
/** chamber: open, closed (keeps its own warmth) or heated. hard: comes with a hardened nozzle. bowden: long, soft path for filament. */
export const PRINTERS = [
  p('Bambu Lab', 'A1 mini', [180, 180, 180], 300, 80, 'open'), p('Bambu Lab', 'A1', [256, 256, 256], 300, 100, 'open'), p('Bambu Lab', 'A2L', [330, 320, 325], 300, 80, 'open'),
  p('Bambu Lab', 'P1P', [256, 256, 256], 300, 100, 'open'), p('Bambu Lab', 'P1S', [256, 256, 256], 300, 100, 'closed'), p('Bambu Lab', 'P2S', [256, 256, 256], 300, 110, 'closed', { hard: true }),
  p('Bambu Lab', 'X1 Carbon', [256, 256, 256], 300, 110, 'closed', { hard: true }), p('Bambu Lab', 'X2D', [235, 256, 256], 300, 120, 'heated', { hard: true }),
  p('Bambu Lab', 'H2S', [325, 320, 325], 350, 120, 'heated', { hard: true }), p('Bambu Lab', 'H2D', [325, 320, 325], 350, 120, 'heated', { hard: true }), p('Bambu Lab', 'H2C', [300, 320, 320], 350, 120, 'heated', { hard: true }),
  p('Prusa', 'MINI+', [180, 180, 180], 280, 100, 'open', { bowden: true }), p('Prusa', 'MK4S', [250, 210, 220], 290, 120, 'open'), p('Prusa', 'CORE One', [250, 220, 270], 290, 120, 'closed'), p('Prusa', 'CORE One L', [300, 300, 330], 290, 120, 'closed'), p('Prusa', 'XL', [360, 360, 360], 290, 120, 'open'),
  p('Creality', 'Ender-3', [220, 220, 250], 250, 100, 'open', { bowden: true }), p('Creality', 'Ender-3 V3 SE', [220, 220, 250], 260, 100, 'open'), p('Creality', 'K1C', [220, 220, 250], 300, 100, 'closed', { hard: true }), p('Creality', 'K1 Max', [300, 300, 300], 300, 120, 'closed'), p('Creality', 'K2 Plus', [350, 350, 350], 350, 120, 'heated', { hard: true }),
  p('Elegoo', 'Neptune 4 Pro', [225, 225, 265], 300, 110, 'open'), p('Elegoo', 'Centauri Carbon', [256, 256, 256], 300, 110, 'closed', { hard: true }),
  p('Anycubic', 'Kobra 3', [250, 250, 260], 300, 100, 'open'), p('Anycubic', 'Kobra S1', [250, 250, 250], 300, 120, 'closed'), p('Voron', '2.4 350', [350, 350, 330], 300, 110, 'closed'),
];
/** The dozen most people have, at the end of 2026: the current models of the makers that sell nearly all of them. By maker, small to large. */
export const POPULAR = ['Bambu Lab A1 mini', 'Bambu Lab A1', 'Bambu Lab P1S', 'Bambu Lab P2S', 'Bambu Lab H2D', 'Creality Ender-3 V3 SE', 'Creality K1C', 'Elegoo Centauri Carbon', 'Anycubic Kobra 3', 'Anycubic Kobra S1', 'Prusa MK4S', 'Prusa CORE One'];
/** Whether the bed carries the parts to and fro under a crossbar that only rises, as on an A1. Closed ones, the P1P and the Prusa XL move the head both ways. */
export const slings = (printer) => (!printer?.chamber || printer.chamber === 'open') && !/\b(P1P|XL)\b/.test(printer?.name ?? '');
/** What a filament needs: nozzle and bed heat, a warm chamber, a hardened nozzle. `for` says what it is good at. */
export const FILAMENTS = {
  PLA: { label: 'PLA', nozzle: 220, bed: 60, about: 'Crisp and easy. Softens in a hot car.', for: ['easy', 'stiff', 'looks'] },
  PETG: { label: 'PETG', nozzle: 250, bed: 75, about: 'Tougher than PLA and takes more heat.', for: ['tough', 'damp', 'warm', 'easy'] },
  TPU: { label: 'TPU 95A', nozzle: 235, bed: 45, soft: true, about: 'Rubbery: feet, grips, bumpers.', for: ['flex', 'tough'] },
  ABS: { label: 'ABS', nozzle: 260, bed: 95, warm: true, about: 'Tough and takes heat. Needs fresh air.', for: ['hot', 'warm', 'tough'] },
  ASA: { label: 'ASA', nozzle: 260, bed: 95, warm: true, about: 'Like ABS, and stands up to sun and rain.', for: ['sun', 'hot', 'warm', 'tough', 'damp'] },
  PC: { label: 'Polycarbonate', nozzle: 280, bed: 100, warm: true, dry: true, about: 'Strong and heat resistant. Tricky to print.', for: ['hot', 'warm', 'tough', 'stiff'] },
  PA12: { label: 'Nylon', nozzle: 270, bed: 90, warm: true, dry: true, about: 'Slippery and hard wearing: gears, hinges.', for: ['wear', 'tough', 'hot', 'warm'] },
  'PLA-CF': { label: 'PLA-CF', nozzle: 230, bed: 60, hard: true, about: 'Matt and stiff, with carbon fibre.', for: ['stiff', 'looks'] },
  'PETG-CF': { label: 'PETG-CF', nozzle: 255, bed: 75, hard: true, about: 'Matt, stiff and tougher than PLA-CF.', for: ['stiff', 'warm', 'damp', 'looks'] },
  'PA-CF': { label: 'Nylon-CF', nozzle: 290, bed: 100, warm: true, hard: true, dry: true, about: 'The stiffest and strongest here.', for: ['stiff', 'hot', 'warm', 'wear'] },
};
export const NEEDS = { sun: 'lives outdoors', damp: 'gets wet', warm: 'gets warm, up to about 60 °C', hot: 'gets hot, up to about 85 °C', flex: 'must bend', tough: 'takes knocks', stiff: 'must not flex', wear: 'rubs or turns a lot', easy: 'first print', looks: 'looks matter most' };
/** Things people add to a printer that change what it can use. */
export const EXTRAS = { enclosure: 'Enclosure added', hardened: 'Hardened nozzle fitted' };

/** Can this printer use this filament? { ok, why, note }: why not, or what to watch. */
export function suited(printer, id, extras = []) {
  const f = FILAMENTS[id]; if (!f) return { ok: false, why: 'not a filament' }; const no = [], note = [];
  if (f.nozzle > printer.nozzle) no.push(`needs ${f.nozzle} °C at the nozzle, this one stops at ${printer.nozzle}`);
  if (f.bed > printer.bed) no.push(`needs a ${f.bed} °C bed, this one stops at ${printer.bed}`);
  if (f.warm && printer.chamber === 'open' && !extras.includes('enclosure')) no.push('warps and splits without an enclosure');
  if (f.hard && !printer.hard && !extras.includes('hardened')) no.push('wears out a nozzle that is not hardened');
  if (f.soft && printer.bowden) note.push('print slowly: soft filament buckles in this feed');
  if (['PLA', 'PLA-CF'].includes(id) && printer.chamber !== 'open') note.push('leave the door or lid open');
  if (f.dry) note.push('dry it first'); if (['ABS', 'ASA'].includes(id)) note.push('air the room');
  return { ok: !no.length, why: no.join('; '), note: note.join('; ') };
}
export const usable = (printer, extras) => Object.keys(FILAMENTS).filter((id) => suited(printer, id, extras).ok);

/** Find one printer from however someone writes it. More than one match is an error that lists them. */
export function findPrinter(text) {
  const flat = (s) => s.toLowerCase().replace(/\bcarbon\b/g, 'c').replace(/[^a-z0-9+]/g, ''), want = flat(String(text)), names = PRINTERS.map((q) => [q, flat(q.name), flat(q.short)]);
  const exact = names.filter(([, n, s]) => n === want || s === want || s === want.replace(/^(bambulab|bambu|prusa|original|creality|elegoo|anycubic|voron)+/, '')); if (exact.length === 1) return exact[0][0];
  const near = want ? names.filter(([, n]) => n.includes(want)) : []; if (near.length === 1) return near[0][0];
  throw new Error(near.length ? `"${text}" could be ${near.map(([q]) => q.name).join(', ')}. Ask which one.` : `Unknown printer "${text}". Known: ${PRINTERS.map((q) => q.name).join('; ')}. For another, give printer: { name, size: [x, y, z], nozzle, bed, chamber: "open" | "closed" | "heated", hard }.`);
}
export function ownPrinter(o) {
  if (!o?.name || !Array.isArray(o.size) || o.size.length !== 3 || !o.size.every((v) => Number.isFinite(v) && v > 20 && v < 3000)) throw new Error('A printer of your own needs name and size: [x, y, z] in mm.');
  if (o.chamber && !['open', 'closed', 'heated'].includes(o.chamber)) throw new Error('chamber is open, closed or heated.');
  return { name: String(o.name).slice(0, 60), maker: 'Other', short: String(o.name).slice(0, 60), size: o.size, nozzle: +o.nozzle || 260, bed: +o.bed || 80, chamber: o.chamber ?? 'open', hard: !!o.hard, own: true };
}
const holds = (q, s) => !s || (s[2] <= q.size[2] && ((s[0] <= q.size[0] && s[1] <= q.size[1]) || (s[1] <= q.size[0] && s[0] <= q.size[1])));

/** Rank filaments for a job, and say which printers can do it. Give a printer to stay within it. */
export function recommend({ needs = [], size, printer, extras = [] } = {}) {
  for (const n of needs) if (!NEEDS[n]) throw new Error(`Unknown need "${n}". Use ${Object.keys(NEEDS).join(', ')}.`);
  const pool = printer ? [printer] : PRINTERS, open = Object.keys(FILAMENTS);
  const list = open.map((id) => { const f = FILAMENTS[id], met = needs.filter((n) => f.for.includes(n)), on = pool.filter((q) => suited(q, id, extras).ok), fit = on.filter((q) => holds(q, size)); return { id, label: f.label, met, missed: needs.filter((n) => !met.includes(n)), printers: fit.map((q) => q.name), tooSmall: on.length > 0 && !fit.length, ease: open.indexOf(id) }; })
    .filter((r) => r.printers.length || r.tooSmall).sort((a, b) => a.missed.length - b.missed.length || (a.id === 'TPU') - (b.id === 'TPU') || a.ease - b.ease);
  const best = list[0] ?? null, on = best ? pool.filter((q) => best.printers.includes(q.name)) : [];
  // Design inside what every one of those printers can hold, so any of them will do.
  const share = on.length ? [0, 1, 2].map((k) => Math.min(...on.map((q) => q.size[k]))) : null;
  return { best, others: list.slice(1, 4), envelope: share, count: on.length };
}

/** What they will print with after a change, checked. Give what changed; the rest stays. */
export function settle(old, change) {
  const s = { printer: null, any: false, filament: null, extras: [], needs: [], printing: true, ...old };
  if (change.printing === false) return { ...s, printing: false }; s.printing = true;
  if (change.extras) { for (const e of change.extras) if (!EXTRAS[e]) throw new Error(`Unknown extra "${e}". Use ${Object.keys(EXTRAS).join(', ')}.`); s.extras = [...new Set(change.extras)]; }
  if (change.needs) { for (const n of change.needs) if (!NEEDS[n]) throw new Error(`Unknown need "${n}". Use ${Object.keys(NEEDS).join(', ')}.`); s.needs = [...new Set(change.needs)]; }
  if (change.printer) { const any = change.printer === 'any', next = any ? null : typeof change.printer === 'object' ? ownPrinter(change.printer) : findPrinter(change.printer); if (next && next.name !== s.printer?.name && !change.extras) s.extras = []; s.any = any; s.printer = next; }
  if (change.filament) {
    const id = change.filament === 'undecided' ? null : Object.keys(FILAMENTS).find((k) => [k, FILAMENTS[k].label].some((n) => n.toLowerCase() === String(change.filament).toLowerCase())); if (id === undefined) throw new Error(`Unknown filament "${change.filament}". Use ${Object.keys(FILAMENTS).join(', ')} or undecided.`);
    if (id && s.printer) { const r = suited(s.printer, id, s.extras); if (!r.ok) throw new Error(`The ${s.printer.name} cannot use ${id}: ${r.why}. It can use ${usable(s.printer, s.extras).join(', ')}.`); } s.filament = id;
  } else if (s.filament && s.printer && !suited(s.printer, s.filament, s.extras).ok) s.filament = null; // the new printer cannot take it: open again
  return s;
}
