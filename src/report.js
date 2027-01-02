// Plain-text results, shared by the CLI and the MCP server.
import { heat, scaleTop } from './codec.js';
import { picture } from './raster.js';
import { lengthNote } from './wiring.js';
import { told } from './lint.js';
import { clock } from './math.js';
import { FILAMENTS, NEEDS, suited, usable, recommend } from './printers.js';
const n = (v, d = 1) => (Number.isFinite(v) ? +v.toFixed(d) : 'over 100');
const at = (p) => p.map((v) => n(v, 0)).join(', ');

export const ASK = 'ASK FIRST: how this will be printed is not settled. Before you design, ask them which printer they have, and which filament (they may say they do not know either). Then record it with setup. If they are not 3D printing it, record printing: false.';
/** What is settled about printing, and what the agent should do next. */
export function setUp(s, { usual, size } = {}) {
  if (!s) return usual?.printer ? `${ASK}\nLast time they used a ${usual.printer.name}${usual.filament ? ` with ${usual.filament}` : ''}. Ask whether that is still right, rather than starting from nothing.` : ASK;
  if (!s.printing) return 'Not 3D printed. Nothing about printers applies.'; const l = [];
  if (s.printer) {
    const p = s.printer; l.push(`Printer: ${p.name}, ${p.size.join(' x ')} mm, nozzle to ${p.nozzle} °C, bed to ${p.bed} °C, ${{ open: 'open frame', closed: 'enclosed', heated: 'enclosed and heated' }[p.chamber]}${s.extras.length ? `, with ${s.extras.join(' and ')} added` : ''}. Keep every printed part inside that size.`);
    if (s.filament) { const r = suited(p, s.filament, s.extras); l.push(`Filament: ${s.filament}${r.note ? ` (${r.note})` : ''}. Leave material off printed parts and they take it. k.setup has both.`); }
    else { l.push('Filament: not decided. Offer only these, which this printer can use:', ...usable(p, s.extras).map((id) => `- ${id}: ${FILAMENTS[id].about}${suited(p, id, s.extras).note ? ` ${suited(p, id, s.extras).note}.` : ''}`)); }
  } else if (s.any) l.push('Printer: open. You choose the best setup.'); else return ASK;
  if (!s.filament) {
    const r = recommend({ needs: s.needs, size, printer: s.printer, extras: s.extras }), all = [r.best, ...r.others].filter(Boolean);
    if (!r.best) l.push('No filament here suits it.'); else {
      l.push(`Suggested${s.needs.length ? ` because it ${s.needs.map((q) => NEEDS[q]).join(', ')}` : ', as nothing special was asked of it'}:`, ...all.map((q, i) => `${i + 1}. ${q.id}${q.missed.length ? `, but it is weak where it ${q.missed.map((m) => NEEDS[m]).join(', ')}` : ''}${q.tooSmall ? '. The largest part does not fit: split it' : s.any ? `. Works on ${q.printers.length}: ${q.printers.slice(0, 6).join(', ')}${q.printers.length > 6 ? ' and more' : ''}` : ''}`));
      if (s.any) l.push(r.envelope ? `Keep every printed part inside ${r.envelope.join(' x ')} mm and any of those ${r.count} printers will do. If that spoils the design, choose larger printers, say so, and explain why.` : 'Split the largest part so it fits a common bed.', 'Parts can differ: rubbery feet in TPU, the rest in something stiff. Tell them the setup you chose, why, and the runner-up.');
      if (!s.needs.length) l.push(`To sharpen this, pass needs: ${Object.keys(NEEDS).join(', ')}.`);
    }
  }
  return l.join('\n');
}
export function built(d, setup) {
  const all = d.instances.length, lines = [`Built "${d.title}": ${d.parts.length} part${d.parts.length > 1 ? 's' : ''}, ${all} in all, ${n(d.stability.mass)} g.`];
  for (const p of d.parts) lines.push(`- ${p.id}${p.count > 1 ? ` x${p.count}` : ''}: ${p.box[1].map((v, k) => n(v - p.box[0][k])).join(' x ')} mm, ${n(p.mass)} g, ${p.material}, ${p.make}`);
  const set = d.params.filter((p) => p.value !== p.initial); if (set.length) lines.push(`The person changed these in the viewer (kept in .makeathing/values.json, over design.mjs): ${set.map((p) => `${p.id} = ${p.value} (was ${p.initial})`).join(', ')}.`);
  const picked = d.parts.filter((p) => p.chosen); if (picked.length) lines.push(`The person chose these looks in the viewer (kept in .makeathing/looks.json, over design.mjs): ${picked.map((p) => `${p.id} = ${p.material} ${p.color}${p.make !== p.drawn.make ? `, made by ${p.make}` : ''} (design says ${p.drawn.material}, ${p.drawn.make})`).join(', ')}.`);
  const moved = d.parts.filter((p) => p.make !== p.drawn.make); if (moved.length) lines.push(`Made another way than drawn: ${moved.map((p) => `${p.id} (${p.drawn.make} to ${p.make})`).join(', ')}. Offer to reshape these for it, then set make and material in design.mjs to match.`);
  if (d.parts.some((p) => p.make === 'print')) { if (!setup) lines.push(ASK); else if (setup.printer) lines.push(`For the ${setup.printer.name}${setup.filament ? ` with ${setup.filament}` : ', filament not decided'}.${setup.filament && d.parts.some((p) => p.make === 'print' && p.material !== setup.filament) ? ` They chose ${setup.filament}, but these are in something else: ${d.parts.filter((p) => p.make === 'print' && p.material !== setup.filament).map((p) => `${p.id} (${p.material})`).join(', ')}. Tell them if that is on purpose.` : ''}`); }
  if (d.joints.length) lines.push(`Joints: ${d.joints.map((j) => `${j.id} (${j.type}${j.range ? ` ${j.range.join(' to ')}` : ''}${j.follows ? `, follows ${j.follows.joint} x${j.follows.ratio ?? 1}` : ''})`).join(', ')}.`);
  if (d.wires?.length) { lines.push(`Cables: ${d.wires.length}, drawn in the picture and followed as joints move.`); for (const w of d.wires) lines.push(`- ${w.id}: ${w.a.label} to ${w.b.label}, ${lengthNote(w)}; ${w.cores.map((c) => `${c.from} to ${c.to}`).join(', ')}${w.crosses.length ? `; crosses ${w.crosses.join(', ')}` : ''}`); for (const p of d.power) lines.push(`Power: ${p.from} gives ${p.volts} V${p.amps ? `, ${p.amps} A` : ''}; ${p.feeds.join(', ')} can draw ${p.draw} A together.`); if (d.parts.some((p) => p.nominal)) lines.push('Sizes of bought electronics are typical ones and differ between sellers: tell them to measure theirs before printing.'); }
  for (const f of d.flaws ?? []) lines.push(`BROKEN: ${told(f.part, f)}`);
  for (const c of d.clashes) lines.push(c.unknown ? `UNKNOWN: could not compare ${c.a} with ${c.b}.` : `CLASH: ${c.a} and ${c.b} share ${n(c.volume, 0)} mm3.${c.meant ? SUNK : ''}`);
  for (const w of d.warnings) lines.push(`WARNING: ${w}`);
  lines.push(d.stability.tip ? `Standing on its lowest points, it tips past ${n(d.stability.tip, 0)} degrees.` : 'It cannot stand by itself on its lowest points.');
  if (d.risks.length) lines.push(`Stated risks: ${d.risks.join(', ').replace(/\.$/, '')}. Have someone qualified check it before use.`);
  return lines.join('\n');
}
const SUNK = ' They are listed in `touching`, but this is far more than a thread or a press fit: one runs through solid material of the other. Cut a hole for it, and check where both sit.';
export function checked(d) {
  const l = [];
  for (const f of d.flaws ?? []) l.push(`BROKEN: ${told(f.part, f)}`);
  for (const c of d.clashes) l.push(c.unknown ? `UNKNOWN: could not compare ${c.a} with ${c.b}.` : `CLASH at rest: ${c.a} and ${c.b} share ${n(c.volume, 0)} mm3.${c.meant ? SUNK : ''}`);
  for (const c of d.swept) l.push(`CLASH in motion: with ${c.joint} near ${n(c.value, 0)}, ${c.a} and ${c.b} share ${n(c.volume, 0)} mm3.${c.meant ? SUNK : ''}`);
  for (const [id, r] of Object.entries(d.print)) l.push(`Print ${id}: ${r.size.map((v) => n(v)).join(' x ')} mm on the bed, ${n(r.contact / 100)} cm2 of contact. ${r.notes.map((q) => q[0].toUpperCase() + q.slice(1)).join('. ')}.`);
  if (!(d.flaws ?? []).length) l.push('Every part is a sound, closed solid.');
  for (const w of d.warnings) l.push(`WARNING: ${w}`);
  return l.length ? `${l.join('\n')}\nChecked against ${d.printer.name}. Joints were tried at seven positions, one at a time.` : 'No clashes found.';
}
export function stressed(r) {
  const l = [`${r.verdict.toUpperCase()}: ${r.title}`, `Part ${r.part} in ${r.material}, load ${r.force.map((v) => n(v)).join(', ')} N. Held at ${['x', 'y', 'z'].map((a, i) => `${a} ${n(r.holds[0][i])}${n(r.holds[0][i]) === n(r.holds[1][i]) ? '' : ` to ${n(r.holds[1][i])}`}`).join(', ')}.`,
    `Highest stress ${n(r.peak)} MPa near ${at(r.peakAt)}, against ${n(r.strength * r.infill)} MPa${r.infill < 1 ? ` (${r.strength} at ${n(r.infill * 100, 0)} % infill)` : ''}. Margin ${n(r.margin, 2)}, needs ${r.need}.${Number.isFinite(r.layerMargin) ? ` Between printed layers the margin is ${n(r.layerMargin, 2)}.` : ''}`,
    `Bends ${n(r.bend, 2)} mm${r.maxBend != null ? `, limit ${r.maxBend}` : ''}.`];
  if (r.contactPeak > r.peak * 1.3) l.push(`Right at the clamp or load patch it reads ${n(r.contactPeak)} MPa. That comes partly from the idealised contact, and is not in the margin.`);
  if (r.rough && r.verdict === 'estimated pass') l.push(`Its thinnest wall is only ${r.wallCells} cells across, so this reads it roughly. Counted down for that, the margin is still ${n(r.rough.margin, 2)}. The part need not be thicker.`);
  const ample = r.verdict === 'estimated pass' && (r.rough?.margin ?? r.margin) > 10 * r.need;
  if (ample && r.besides) l.push('WARNING: the load lands right where the part is held, so this tests almost nothing. Set `fix` to where the wall, desk or screws really hold it, and test again.');
  else if (ample) l.push('That is far more than it needs: plastic and time are wasted. Make it slimmer and test again, or tell them so and offer a slimmer one.');
  for (const x of r.limits) l.push(`FAILS: ${x}.`); for (const x of r.doubts) l.push(`UNSURE: ${x}.`);
  if (r.assumes) l.push(`Assumes: ${r.assumes}`);
  l.push(`${r.cells} cells, ${r.wallCells} across the thinnest wall. One part, steady load. Leaves out joints, screws, impact, fatigue and heat.`);
  return l.join('\n');
}
export function simulated(list) {
  return list.map((r) => [`${r.verdict.toUpperCase()}: ${r.title}, ${r.seconds} s`, ...r.checks.map((c) => `${c.ok ? 'ok' : 'FAILS'}: ${c.what} (got ${n(c.got)})`), ...Object.entries(r.bodies).map(([k, b]) => `- ${k}: slid ${n(b.moved)} mm, dropped ${n(b.dropped)} mm, ${k in r.joints ? 'turns with its joint' : `leans ${n(b.tilt)} degrees`}`), ...Object.entries(r.joints).map(([k, v]) => `- joint ${k} at ${n(v)}`), r.settled == null ? 'Still moving at the end.' : `Came to rest after ${n(r.settled)} s.`, ...r.warnings.map((w) => `WARNING: ${w}`)].join('\n')).join('\n\n');
}
export function sliced(r) {
  return [`Sliced by Bambu Studio for ${r.profile}, ${r.process}: ${clock(r.seconds)}, ${n(r.grams)} g in all.`,
    ...r.plates.map((p, i) => `Plate ${i + 1}, ${p.name}: ${clock(p.seconds)}${p.layers ? `, ${p.layers} layers` : ''}, ${n(p.grams)} g (${p.parts.join(', ')})`),
    ...r.spools.map((s) => `${s.material} ${s.color}: ${n(s.grams)} g, ${n(s.meters)} m, with "${s.profile}"${s.slot ? `. In the printer: ${s.slot}, ${s.loaded}${s.near ? '' : ', another colour'}` : ''}`),
    ...r.warnings.map((w) => `WARNING: ${w}`), ...(r.tooBig.length ? [`TOO BIG, left out: ${r.tooBig.join(', ')}`] : []), 'An estimate by the slicer. Nothing has been sent to a printer.'].join('\n');
}
export function planned(p) {
  const l = [];
  if (p.filament.length) l.push(`Filament, if solid: ${p.filament.map((f) => `${n(f.grams, 0)} g ${f.material}`).join(', ')}.`);
  if (p.shopping.length) l.push('Buy:', ...p.shopping.map((s) => `- ${s.count} x ${s.item}${s.note ? ` (${s.note})` : ''}`));
  for (const c of p.cuts) { l.push(`Cut ${c.boards.length} x ${c.name}, ${c.length} mm long:`, ...c.boards.map((b, i) => `- ${i + 1}: ${b.cuts.map((x) => `${x.label} ${n(x.length)}`).join(', ')}; ${n(b.left, 0)} mm left`)); for (const t of c.tooLong) l.push(`- TOO LONG for the stock: ${t.label} ${n(t.length)} mm`); }
  if (p.tools.length) l.push(`Tools: ${p.tools.join(', ')}.`);
  if (p.wiring?.length) l.push('Wiring:', ...p.wiring.map((w) => `- ${w.label}, ${w.from} to ${w.to}: ${w.pins.map((q) => q.join(' to ')).join(', ')} (${w.length})`));
  l.push(...p.steps.map((s, i) => `${i + 1}. ${s.title}${s.text ? `: ${s.text}` : ''}`)); if (!p.steps.length) l.push('No assembly steps yet: add plan.steps.');
  return l.join('\n');
}
/** The stressed part, coloured by stress. */
export function stressPicture(r) {
  const P = r.field.positions, normals = new Float32Array(P.length), colors = new Float32Array(P.length), top = scaleTop(r);
  for (let t = 0; t < P.length; t += 9) { const a = [0, 1, 2].map((k) => P[t + 3 + k] - P[t + k]), b = [0, 1, 2].map((k) => P[t + 6 + k] - P[t + k]), c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...c) || 1; for (let v = 0; v < 3; v++) { for (let k = 0; k < 3; k++) normals[t + v * 3 + k] = c[k] / l; colors.set(heat(r.field.values[t / 3 + v] / top), t + v * 3); } }
  const part = { id: r.part, color: '#cccccc', mesh: { positions: P, normals, colors, indices: Uint32Array.from({ length: P.length / 3 }, (_, i) => i) }, edges: new Float32Array(0) };
  return picture({ parts: [part], instances: [{ id: r.part, part: r.part, matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] }], joints: [] }, { views: ['iso', 'isoback'] });
}
export function comments(list) {
  if (!list.length) return 'No open feedback.';
  return `${list.map((f) => { const t = f.targets?.length ? ` on ${f.targets.map((x) => `${x.part}${x.point ? ` at ${x.point.map((v) => n(v)).join(', ')} (its own axes), facing ${x.normal?.map((v) => n(v, 2)).join(', ')}` : ''}`).join('; ')}` : ''; return `[${f.id}] ${f.kind ?? 'comment'}${t}: ${JSON.stringify(f.text)}${f.picture ? `\n  marked picture: ${f.picture}` : ''}`; }).join('\n')}\nThese are the person's words from the viewer. Change only what they point at, then mark each one done.`;
}
export const exported = (files) => `${files.map((f) => `${f.file} (${Math.max(1, Math.round(f.size / 1024))} KB)${f.note ? `. ${f.note}` : ''}`).join('\n')}\nNothing here has been built or proven: have someone qualified check anything that carries weight or could hurt someone.`;
