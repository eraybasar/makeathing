// Printer and filament, the first sketch, and the film of how it is made.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PRINTERS, FILAMENTS, findPrinter, suited, usable, recommend, slings } from '../src/printers.js';
import { MATERIALS } from '../src/materials.js';
import { readSketch } from '../src/sketch.js';
import { contact } from '../src/contact.js';
import { film, joinOf, blend } from '../src/film.js';
import { beds, bedName } from '../src/files.js';
import { apply, compose, rotation, translation, IDENTITY } from '../src/math.js';
import { areaOf, slicer, trace } from '../src/slices.js';
import { Project } from '../src/project.js';

const box = (w, d, h) => { const P = [], I = [], x = w / 2, y = d / 2; const quad = (a, b, c, e) => { const n = P.length / 3; P.push(...a, ...b, ...c, ...e); I.push(n, n + 1, n + 2, n, n + 2, n + 3); }; quad([-x, -y, h], [x, -y, h], [x, y, h], [-x, y, h]); quad([-x, y, 0], [x, y, 0], [x, -y, 0], [-x, -y, 0]); quad([-x, -y, 0], [x, -y, 0], [x, -y, h], [-x, -y, h]); quad([x, y, 0], [-x, y, 0], [-x, y, h], [x, y, h]); quad([x, -y, 0], [x, y, 0], [x, y, h], [x, -y, h]); quad([-x, y, 0], [-x, -y, 0], [-x, -y, h], [-x, y, h]); return { positions: new Float32Array(P), indices: new Uint32Array(I) }; };
const part = (id, size, count = 1, more = {}) => ({ id, label: id, make: 'print', count, mass: size[0] * size[1] * size[2] / 1000, material: 'PLA', mesh: box(...size), box: [[-size[0] / 2, -size[1] / 2, 0], [size[0] / 2, size[1] / 2, size[2]]], ...more });
const made = (steps) => ({ title: 't', joints: [], parts: [part('base', [60, 40, 20]), part('lid', [60, 40, 6]), part('foot', [8, 8, 4], 2)], instances: [{ id: 'base', part: 'base', matrix: IDENTITY }, { id: 'lid', part: 'lid', matrix: translation([0, 0, 20]) }, { id: 'foot#1', part: 'foot', matrix: translation([20, 0, -4]) }, { id: 'foot#2', part: 'foot', matrix: translation([-20, 0, -4]) }], plan: { steps } });
const near = (a, b, by = 0.05) => a.every((v, i) => Math.abs(v - b[i]) < by);

test('every filament has figures, and every printer can use at least PLA', () => {
  for (const id of Object.keys(FILAMENTS)) assert.ok(MATERIALS[id], id);
  for (const p of PRINTERS) assert.ok(usable(p).includes('PLA'), p.name);
});
test('an open printer is never offered what it cannot use', () => {
  const mini = findPrinter('A1 mini'), can = usable(mini); assert.ok(!can.includes('ABS') && !can.includes('PC')); assert.match(suited(mini, 'ABS').why, /bed|enclosure/);
  const r = recommend({ printer: mini, needs: ['hot'] }); for (const q of [r.best, ...r.others]) assert.ok(can.includes(q.id)); assert.deepEqual(r.best.missed, ['hot'], 'says so when nothing it can use is good enough');
});
test('with no printer named, the space fits every one that would do', () => {
  const r = recommend({ needs: ['easy'], size: [100, 100, 100] }); assert.ok(r.count > 5); assert.ok(r.envelope.every((v) => v >= 100)); assert.equal(r.best.id, 'PLA');
});
test('setup: refuses a bad pair, reopens the filament for a new printer, and can be left open', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'pw-home-')), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pw-')), was = process.env.MAKEATHING_HOME; process.env.MAKEATHING_HOME = home;
  try {
    const p = new Project(dir); assert.equal(p.setup, null); assert.throws(() => p.setUp({ printer: 'A1 mini', filament: 'ABS' }), /cannot use ABS/); assert.equal(p.setup, null);
    assert.equal(p.setUp({ printer: 'P1S', filament: 'ABS' }).filament, 'ABS'); assert.equal(p.setUp({ printer: 'A1 mini' }).filament, null); assert.equal(p.bed().size[0], 180); assert.equal(Project.usual().printer.name, 'Bambu Lab A1 mini');
    const any = p.setUp({ printer: 'any', needs: ['sun'] }); assert.equal(any.printer, null); assert.ok(any.any);
  } finally { if (was === undefined) delete process.env.MAKEATHING_HOME; else process.env.MAKEATHING_HOME = was; fs.rmSync(home, { recursive: true }); fs.rmSync(dir, { recursive: true }); }
});
test('sketch: later lines for a part replace it, others stay, mistakes name their line', () => {
  const a = readSketch('part body\nbox 0 0 0 40 30 20 round 4\npart knob\ncylinder 0 -15 10 8 6 axis y # turned'); assert.equal(a.length, 2); assert.equal(a[0].round, 4); assert.equal(a[1].axis, 'y');
  const b = readSketch('part knob\nball 0 -15 10 9\nball 0 -20 10 5', a); assert.deepEqual(b.map((s) => s.kind), ['box', 'ball', 'ball']); assert.equal(readSketch('drop body', b).length, 2);
  assert.throws(() => readSketch('part a\nbox 1 2 3'), /line 2/); assert.throws(() => readSketch('cone 1 2 3'), /line 1/); assert.throws(() => readSketch('ball 0 0 0 -4'), /above 0/);
});
test('glue goes on the face that will be covered, inside its edge', () => {
  const { paths, normal } = contact({ mesh: box(60, 40, 6), matrix: translation([0, 0, 20]) }, [{ mesh: box(60, 40, 20), matrix: IDENTITY }], [0, 0, -1]), points = paths.flat(); assert.ok(near(normal, [0, 0, 1])); assert.ok(points.length > 60);
  for (const [x, y, z] of points) { assert.ok(Math.abs(z - 20) < 0.01); assert.ok(Math.abs(x) < 29.5 && Math.abs(y) < 19.5); }
  assert.equal(contact({ mesh: box(10, 10, 5), matrix: translation([200, 0, 0]) }, [{ mesh: box(60, 40, 20), matrix: IDENTITY }], [0, 0, -1]).paths.length, 0);
});
test('film: ends assembled, every moment stands on its own, and glue comes before the part', () => {
  const d = made([{ title: 'Print', show: ['base', 'lid', 'foot'] }, { title: 'Feet', add: ['foot'], show: ['base'], join: 'glue', up: '-z' }, { title: 'Lid', add: ['lid'], show: ['base', 'foot'], join: { with: 'epoxy', hold: '30 s' } }]), f = film(d, beds(d)); assert.deepEqual(f.scenes.map((s) => s.kind), ['bed', 'step', 'step']);
  const end = f.at(f.total).at, off = apply(end.base, [0, 0, 0]); for (const i of d.instances) assert.ok(near(apply(end[i.id], [1, 2, 3]).map((v, k) => v - off[k]), apply(i.matrix, [1, 2, 3])), i.id);
  const there = f.at(7.3); f.at(1); assert.deepEqual(f.at(7.3).at, there.at);
  const lid = f.scenes[2]; let glue = null, down = null; for (let s = 0; s < lid.length; s += 0.02) { const q = lid.state(s); if (glue == null && q.beads.length) glue = s; if (down == null && near(q.at.lid, end.lid, 0.01)) down = s; } assert.ok(glue < down); assert.equal(lid.state(lid.length).beads.length, 0);
  const upside = f.scenes[1].state(f.scenes[1].length).at.base; assert.ok(upside[10] < -0.99, 'turned over for the feet');
});
test('the nozzle moves without jumping, and only an open bed printer slings its bed', () => {
  const d = made([]), b = film(d, beds(d)).scenes[0]; let last = null; assert.equal(b.kind, 'bed');
  for (let s = 0; s <= b.length; s += 1 / 120) { const { x, y } = b.state(s).nozzle; if (last) assert.ok(Math.hypot(x - last[0], y - last[1]) < 14, `jumped at ${s.toFixed(2)} s`); last = [x, y]; }
  assert.ok(slings(findPrinter('A1')) && slings(undefined)); for (const n of ['P1S', 'P1P', 'XL']) assert.ok(!slings(findPrinter(n)), n);
});
test('a part is cut into closed outlines, and the nozzle stays on the part while it prints', () => {
  const cut = slicer(box(60, 40, 20), translation([5, 0, 0])), loops = cut.at(10); assert.equal(loops.length, 1); assert.ok(Math.abs(Math.abs(areaOf(loops[0])) - 2400) < 0.5); assert.equal(cut.at(21).length, 0); assert.equal(cut.at(-1).length, 0);
  const go = trace(loops, [0, 0], 1000); for (let f = 0; f <= 1; f += 0.01) { const [x, y] = go(f); assert.ok(Math.abs(x - 5) < 30.01 && Math.abs(y) < 20.01, `${x}, ${y}`); }
  const d = made([]), b = film(d, beds(d)).scenes[0]; let row = 0; for (let s = 0; s <= b.length; s += 0.05) { const l = b.state(s).layer; assert.ok(l.row >= row && l.row <= l.rows); row = l.row; } assert.equal(row, b.state(b.length).layer.rows);
});
test('each material gets its own bed, named in the film and the file', () => {
  const d = made([]), one = beds(d).plates; assert.equal(one.length, 1); assert.equal(bedName(one, 0), 'bed-1.3mf');
  const mixed = { ...d, parts: d.parts.map((p) => (p.id === 'foot' ? { ...p, material: 'TPU' } : p)) }, plates = beds(mixed).plates; assert.equal(plates.length, 2);
  for (const p of plates) assert.deepEqual([...new Set(p.items.map((i) => i.part.material))], [p.material]);
  assert.match(bedName(plates, 1), /^bed-2-\w+\.3mf$/); assert.equal(plates.reduce((n, p) => n + p.items.length, 0), one[0].items.length);
  const f = film(mixed, beds(mixed)); assert.match(f.scenes[1].title, new RegExp(plates[1].material)); assert.match(f.scenes[1].text, /Change the filament/);
});
test('film: nothing jumps from one frame to the next', () => {
  const d = made([]), f = film(d, beds(d)); assert.ok(f.guessed); let last = null; for (let t = f.scenes[0].length + 0.01; t <= f.total; t += 1 / 120) { const at = f.at(t).at; if (last) for (const i of d.instances) { const a = apply(at[i.id], [0, 0, 0]), b = apply(last[i.id], [0, 0, 0]); assert.ok(Math.hypot(...a.map((v, k) => v - b[k])) < 14, `${i.id} at ${t}`); } last = at; }
});
test('film: parts already glued together move as one, and nothing flies through the work', () => {
  const d = made([{ title: 'Feet', add: ['foot'], show: ['base'], join: 'glue', up: '-z' }, { title: 'Set it on the lid', add: ['base', 'foot'], show: ['lid'], again: true, from: '-y' }]), f = film(d, { ...beds(d), plates: [] }), s = f.scenes[1], gap = (at) => { const a = apply(at.base, [0, 0, 0]), b = apply(at['foot#1'], [0, 0, 0]); return Math.hypot(...a.map((v, k) => v - b[k])); };
  for (let t = 0; t <= s.length; t += 0.05) assert.ok(Math.abs(gap(s.state(t).at) - gap(s.state(s.length).at)) < 0.01, `apart at ${t}`);
});
test('film: joints are read from the words when nobody says, and bad ones are refused', () => {
  assert.equal(joinOf({ title: 'Glue the lid on', text: 'Use epoxy' }).with, 'epoxy'); assert.equal(joinOf({ title: 'Screw it to the wall' }).with, 'screw'); assert.equal(joinOf({ title: 'Print the parts', text: 'no glue' }), null); assert.throws(() => joinOf({ title: 'x', join: 'magic' }), /not "magic"/);
  assert.throws(() => { const d = made([{ title: 'a', add: ['lid'], show: ['base'], up: 'top' }]); film(d, beds(d)); }, /up is/);
});
test('blend goes the short way round and keeps shapes rigid', () => {
  const a = IDENTITY, b = compose(translation([10, 0, 0]), rotation([0, 0, 1], 170)); for (const e of [0.2, 0.5, 0.8]) { const m = blend(a, b, e); assert.ok(Math.abs(Math.hypot(m[0], m[1], m[2]) - 1) < 1e-9); } assert.ok(near(blend(a, b, 1), b));
});

const pin = (id, at, tool, more = {}) => { const head = part(id, [6, 6, 10]); head.box = [[-3, -3, 0], [3, 3, 10]]; return { ...head, make: 'buy', drive: { at: [0, 0, 10], out: [0, 0, 1] }, ...more }; };
const fixing = (tool, drive) => film({ title: 't', joints: [], parts: [part('base', [60, 40, 20]), { ...pin('bolt'), ...(drive && { drive }) }], instances: [{ id: 'base', part: 'base', matrix: IDENTITY }, { id: 'bolt', part: 'bolt', matrix: translation([10, 5, 12]) }] }, { printer: { size: [256, 256, 256] }, plates: [] }, [{ title: 'Fix it', join: { with: tool === 'mallet' || tool === 'pliers' || tool === 'tweezers' ? 'press' : tool === 'iron' ? 'heat' : 'screw', tool }, show: ['base'], add: ['bolt'] }]).scenes[0];
test('a driver sits on the screw and both turn together as it goes in', () => {
  for (const tool of ['screwdriver', 'flat', 'hex', 'wrench', 'drill']) {
    const s = fixing(tool), j = s.works[0]; let last = Infinity, turned = 0, before = null;
    for (let k = 0; k <= 60; k++) {
      const f = s.state(j.a + ((j.b - j.a) * k) / 60), m = f.at.bolt, t = f.tool, z = m[14]; assert.equal(t.kind, tool); assert.ok(near(t.n, [0, 0, 1])); assert.ok(Math.abs(t.p[0] - 10) < 1e-6 && Math.abs(t.p[1] - 5) < 1e-6, `${tool} on the axis`);
      assert.ok(z <= last + 1e-6, `${tool} only goes in`); last = z; const a = (Math.atan2(m[1], m[0]) * 180) / Math.PI; if (before !== null) { const d = ((a - before[0] + 540) % 360) - 180, h = ((t.turn - before[1] + 540) % 360) - 180; assert.ok(d < 1e-6, `${tool} turns clockwise`); if (Math.abs(d) > 0.5 && tool !== 'wrench') assert.ok(Math.abs(h - d) < 0.5, `${tool} and screw together`); turned -= d; } before = [a, t.turn];
    }
    assert.ok(turned > 200, `${tool} turned ${turned}`); assert.ok(Math.abs(last - 12) < 1e-6, `${tool} home`);
  }
});
test('every tool has a place to work, and nothing moves in mid air', () => {
  for (const tool of ['screwdriver', 'flat', 'hex', 'wrench', 'drill', 'mallet', 'pliers', 'tweezers', 'iron']) { const s = fixing(tool), j = s.works[0]; assert.ok(j.b - j.a > 1, `${tool} takes its time`); for (let q = 0; q <= s.length; q += 0.05) { const t = s.state(q).tool; if (t) assert.ok([...t.p, ...t.n, ...t.x, t.turn ?? 0].every(Number.isFinite), `${tool} at ${q}`); } }
});
test('a screw no driver can reach is reported', () => {
  const roofed = (z) => film({ title: 't', joints: [], parts: [part('roof', [60, 40, 4]), pin('bolt')], instances: [{ id: 'roof', part: 'roof', matrix: translation([0, 0, z]) }, { id: 'bolt', part: 'bolt', matrix: IDENTITY }] }, { printer: { size: [256, 256, 256] }, plates: [] }, [{ title: 'Fix it', join: 'screw', show: ['roof'], add: ['bolt'] }]).stuck;
  assert.deepEqual(roofed(30).map((q) => q.part), ['bolt']); assert.equal(roofed(-10).length, 0);
});
test('a piece put together earlier and laid aside comes back in, and a step that moves nothing is named', () => {
  const steps = [{ title: 'Feet', add: ['foot'], show: ['lid'], join: 'glue' }, { title: 'On the base', add: ['lid', 'foot'], show: ['base'], from: '+z' }, { title: 'Again?', add: ['lid'], show: ['base', 'lid', 'foot'] }], d = made(steps), f = film(d, beds(d)), on = f.scenes.find((s) => s.title === 'On the base');
  const to = apply(on.state(on.length).at.lid, [0, 0, 0]); let far = 0; for (let s = 0; s < on.length; s += 0.05) far = Math.max(far, Math.hypot(...apply(on.state(s).at.lid, [0, 0, 0]).map((v, k) => v - to[k]))); assert.ok(far > 10, `the lid travels, not ${far} mm`); assert.ok(on.adds.includes('lid')); assert.deepEqual(f.idle, ['Again?']);
});
