import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Project } from '../src/project.js';
import { film, toolOf, TOOLS } from '../src/film.js';
import { course, lit } from '../src/wiring.js';
import { pose } from '../src/math.js';

const NONE = { printer: { size: [256, 256, 256] }, plates: [] }, make = async (body) => { const dir = mkdtempSync(path.join(os.tmpdir(), 'wire-')); writeFileSync(path.join(dir, 'design.mjs'), `export default (p, k) => (${body});`); const project = new Project(dir); return { project, d: await project.build() }; };
const box = `shape: k.box(20, 20, 10), make: 'buy'`, port = (x, pins, more = '') => `{ at: [${x}, 0, 5], out: [${Math.sign(x)}, 0, 0], pins: ${JSON.stringify(pins)}${more} }`;
const pair = ({ volts = 5, amps = 1, need = '[4.5, 6]', draw = 0.5, wires = `w: { from: 'cell.out', to: 'lamp.in' }`, more = '' } = {}) => `{ parts: { cell: { ${box}, ports: { out: ${port(10, ['GND', 'V+'])} }, gives: { 'V+': { volts: ${volts}, amps: ${amps} } } }, lamp: { ${box}, at: [80, 0, 0], ports: { in: ${port(-10, ['GND', 'V+'])} }, takes: { 'V+': { volts: ${need}, amps: ${draw} } } } }, wires: { ${wires} } ${more} }`;

test('a complete circuit has nothing to say, and each fault is named', async () => {
  const [ok, high, weak, open, flip] = await Promise.all([pair(), pair({ volts: 12 }), pair({ draw: 3 }), pair({ wires: '' }), pair({ wires: `w: { from: 'cell.out', to: 'lamp.in', pins: { 'V+': 'V+' } }` })].map(make)), said = (r) => r.d.warnings.join('\n');
  assert.equal(said(ok), ''); assert.match(said(high), /WRONG VOLTAGE.*12 V/); assert.match(said(weak), /TOO MUCH CURRENT/); assert.match(said(open), /NOT CONNECTED: cell\.out/); assert.match(said(flip), /NO COMMON GROUND/); assert.equal(ok.d.power[0].draw, 0.5);
});
test('a servo without ports is noticed, and a wrong name is an error', async () => {
  assert.match((await make(`{ parts: { m: { ${box}, label: 'Servo motor' } } }`)).d.warnings.join(), /looks electrical/);
  await assert.rejects(make(pair({ wires: `w: { from: 'cell.nope', to: 'lamp.in' }` })), /no port "nope"/); await assert.rejects(make(pair({ wires: `w: { from: 'cell.out', to: 'lamp.in', via: ['gone'] }` })), /not a guide/);
});
test('a cable meets both plugs, and has slack for its joint', async () => {
  const { d } = await make(pair({ more: `, joints: { slide: { type: 'slide', moves: 'lamp', axis: [1, 0, 0], range: [0, 60] } }` })), w = d.wires[0]; assert.deepEqual(w.crosses, ['slide']);
  for (const slide of [0, 60]) { const c = course(w, pose(d, { slide })), a = c.points[0], b = c.points.at(-1); assert.ok(Math.abs(a[0] - 24) < 0.01 && Math.abs(b[0] - (56 + slide)) < 0.01, `${a} ${b}`); assert.equal(c.points.length, c.sides.length); assert.ok(c.points.every((p) => p.every(Number.isFinite))); if (!slide) assert.ok(c.length > 90, `slack: ${c.length}`); }
});
test('a cable through a wall is found', async () => { assert.match((await make(pair().replace('lamp: {', `wall: { shape: k.box(4, 60, 60), at: [40, 0, -20], make: 'print' }, lamp: {`))).d.warnings.join(), /CABLE THROUGH A PART: w runs through wall/); });
test('shopping lists cables, and wires in no step still get shown', async () => {
  const { project, d } = await make(pair()), plan = project.plan(d); assert.ok(plan.shopping.some((s) => /Jumper wires/.test(s.item) && s.count === 2)); assert.equal(plan.wiring[0].pins.length, 2);
  const f = film(d, NONE, plan.steps), s = f.scenes.find((q) => q.wires?.length); assert.ok(s); const mid = f.at(s.t0 + s.length / 2), end = f.at(s.t0 + s.length); assert.ok(mid.wires.w); { const { e, a, b } = end.wires.w; assert.deepEqual({ e, a, b }, { e: 1, a: 0, b: 0 }); };
});
test('a joining step picks the tool its words or joint call for', () => {
  assert.equal(toolOf({ with: 'screw' }, {}), 'screwdriver'); assert.equal(toolOf({ with: 'screw' }, { text: 'Use the hex key' }), 'hex'); assert.equal(toolOf({ with: 'press', tool: 'mallet' }), 'mallet'); assert.equal(toolOf({ with: 'glue' }), 'glue'); assert.equal(toolOf(null), null); assert.throws(() => toolOf({ with: 'screw', tool: 'spoon' }), /tool is/); assert.ok(Object.values(TOOLS).every((t) => t.list));
});
test('the robot arm is complete', async () => {
  const d = await new Project(new URL('../examples/robot-arm', import.meta.url).pathname).build(); assert.deepEqual(d.warnings, []); assert.deepEqual(d.clashes, []); assert.equal(d.wires.length, 11);
  const p = new Project(new URL('../examples/robot-arm', import.meta.url).pathname), f = film(d, NONE, p.plan(d).steps), seen = new Set(); for (let t = 0; t < f.total; t += 0.15) { const q = f.at(t); if (q.tool) seen.add(q.tool.kind); for (const m of Object.values(q.at)) assert.ok(m.every(Number.isFinite)); } for (const k of ['screwdriver', 'wrench', 'iron', 'flat', 'crimper', 'cutters']) assert.ok(seen.has(k), `${k} is never shown`); assert.equal(Object.keys(f.at(f.total).wires).length, 11);
});
test('a lamp shines only in a closed circuit with the right voltage', async () => {
  const lamp = (cells, wires) => make(`{ parts: { cells: k.batteryBox({ cells: ${cells} }), sw: { ...k.rocker(), at: [80, 0, 0] }, led: { ...k.led(), at: [0, 90, 0] } }, wires: { a: { from: 'cells.lead', to: 'sw.in', pins: { '+': 'IN' } }, b: { from: 'sw.out', to: 'led.lead', pins: { OUT: '+' } }${wires} } }`), back = `, c: { from: 'cells.lead', to: 'led.lead', pins: { '-': '-' } }`;
  const [ok, weak, open] = (await Promise.all([lamp(3, back), lamp(1, back), lamp(3, '')])).map((r) => r.d);
  assert.deepEqual([...lit(ok)], ['led']); assert.deepEqual([...lit(ok, new Set(['sw']))], []); assert.deepEqual([...lit(weak)], []); assert.deepEqual([...lit(open)], []);
});
test('a free cable point goes along when the whole thing is moved', async () => {
  const { d } = await make(pair({ wires: `w: { from: 'cell.out', to: 'lamp.in', via: [{ at: [40, 0, 60], out: [0, 0, 1] }] }` })), rest = pose(d), by = Object.fromEntries(Object.entries(rest).map(([id, m]) => [id, [...m.slice(0, 13), m[13] + 100, ...m.slice(14)]]));
  const a = course(d.wires[0], rest).points, b = course(d.wires[0], by).points; assert.equal(a.length, b.length); a.forEach((p, i) => assert.ok(Math.abs(b[i][1] - p[1] - 100) < 0.01 && Math.abs(b[i][2] - p[2]) < 0.01));
});
test('the retro robot is complete, and its lights come on', async () => {
  const d = await new Project(new URL('../examples/retro-robot', import.meta.url).pathname).build(); assert.deepEqual(d.warnings, []); assert.deepEqual(d.clashes, []); assert.deepEqual([...lit(d)].sort(), ['eye#1', 'eye#2', 'heart']); assert.equal(lit(d, new Set(['power'])).size, 0);
});
