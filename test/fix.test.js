// Screws that can hold, and the holes for them, nuts, inserts and level shafts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadKernel } from '../src/kernel.js';
import { Project } from '../src/project.js';
import { supports } from '../src/lay.js';
import { flaws } from '../src/lint.js';

const { R, k } = await loadKernel(os.tmpdir()), volume = (s) => R.measureVolume(s), mesh = (s) => { const m = s.mesh({ tolerance: 0.05, angularTolerance: 0.2 }); return { positions: new Float32Array(m.vertices), indices: new Uint32Array(m.triangles) }; };
const shared = (a, b) => { try { return Math.abs(volume(a.clone().intersect(b.clone()))); } catch { return 0; } };
const told = async (lid, base, o = '{ tapping: true }', more = '') => { const d = await new Project(realpathSync(mkdtempSync(path.join(os.tmpdir(), 'makeathing-')))).create(`export default (p, k) => { const s = k.screw('M3x12', ${o}); return { parts: { lid: { shape: k.box(20, 20, 3, { at: [0, 0, -3] })${lid} }, base: { shape: k.box(20, 20, 20, { at: [0, 0, -23] })${base} }, screw: { ...s, placements: [{ at: [0, 0, 0] }] } }${more} }; };`).build(); return d.warnings.filter((w) => /bites/.test(w)).join('\n'); };

test('a screw that bites both parts, nothing, or too little is reported', async () => {
  assert.equal(await told('.cut(s.through())', '.cut(s.grip())'), ''); assert.equal(await told('.cut(s.through({ room: 0 }))', '', "{ tapping: true }"), '', 'no pilot hole is still a grip');
  assert.match(await told('.cut(s.grip())', '.cut(s.grip())'), /bites into both lid and base, so it can never pull them together\. lid, under its head, needs a clear hole.*3\.4 mm/);
  assert.match(await told('.cut(s.through())', '.cut(s.through())'), /bites into nothing/); assert.match(await told('.cut(s.through())', '.cut(k.cylinder(3.4, 7, { at: [0, 0, -10] }))'), /bites only 2\.0 mm into base/);
  assert.equal(await told('.cut(s.grip())', '.cut(s.grip())', '{}'), '', 'a screw for a nut bites nothing'); assert.equal(await told('.cut(s.grip())', '.cut(s.grip())', '{ tapping: true }', ", touching: [['screw', 'lid']]"), '', 'meant that way');
});
test('it sees a screw that lies on its side', async () => {
  const p = new Project(realpathSync(mkdtempSync(path.join(os.tmpdir(), 'makeathing-')))).create("export default (p, k) => { const s = k.screw('M4x16', { tapping: true }), turn = (t) => t.rotate(-90, [0, 0, 0], [1, 0, 0]); return { parts: { a: { shape: k.box(20, 4, 20, { at: [0, -2, -10] }).cut(turn(s.grip())) }, b: { shape: k.box(20, 20, 20, { at: [0, -14, -10] }).cut(turn(s.grip())) }, screw: { ...s, rotate: [-90, 0, 0] } } }; };");
  assert.match((await p.build()).warnings.join(), /4 x 16 screw \(screw\) bites into both a and b/);
});
test('nuts and inserts sit in their pockets without touching', () => {
  const block = () => k.box(24, 24, 10, { at: [0, 0, -10] });
  for (const square of [false, true]) for (const size of ['M2', 'M2.5', 'M3', 'M4', 'M5', 'M6', 'M8']) { const n = k.nut(size, { square }); for (const o of [{}, { any: true }]) { const b = k.box(30, 30, 12, { at: [0, 0, -2] }).cut(n.pocket(o)); assert.ok(shared(b, n.shape) < 1e-3, `${size} ${square}`); const jam = shared(b, n.shape.clone().rotate(square ? 45 : 30)) / volume(n.shape); assert.ok(jam > 0.005, `${size} cannot turn: ${jam}`); assert.deepEqual(flaws(mesh(b)), []); } }
  const i = k.insert({ hole: 4, length: 5.7 }), b = block().cut(i.pocket({ beyond: 3 })); assert.ok(shared(b, i.shape) < 1e-3); assert.ok(shared(b, k.cylinder(3, 9, { at: [0, 0, -9] })) < 1e-3, 'a longer screw has room'); assert.deepEqual(flaws(mesh(b)), []);
  assert.throws(() => k.insert({ size: 'M3' }), /data sheet/); assert.throws(() => k.nut('M7'), /knows M2/); assert.throws(() => k.nut('3 mm big'), /knows/);
});
test('a level hole with a roof needs no support, in any direction', () => {
  const r = 12, exact = (Math.PI * 0.75 * r * r + r * r) * 40; assert.ok(Math.abs(volume(k.teardrop(24, 40)) - exact) < 1);
  for (const axis of [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [1, 1, 0]]) { const u = axis.map((v) => v / Math.hypot(...axis)), t = k.teardrop(24, 40, { at: u.map((v, n) => v * -20 + (n === 2 ? 25 : 0)), axis }); assert.ok(shared(t, k.cylinder(23.8, 39, { at: u.map((v, n) => v * -19.5 + (n === 2 ? 25 : 0)), axis })) > Math.PI * 11.9 ** 2 * 39 * 0.999); assert.equal(supports(mesh(k.box(24, 24, 60, { at: [0, 0, 0] }).fuse(k.box(50, 50, 60)).cut(t))), null); }
  assert.ok(supports(mesh(k.box(50, 30, 60).cut(k.cylinder(24, 40, { at: [0, -20, 25], axis: [0, 1, 0] }))))); assert.throws(() => k.teardrop(5, 5, { axis: [0, 0, 1] }), /level/);
});
