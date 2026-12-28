// The validator: every kind of broken geometry it should name, and sound shapes it should leave alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import { loadKernel } from '../src/kernel.js';
import { flaws, lint, told } from '../src/lint.js';
import { supports } from '../src/lay.js';

const { k } = await loadKernel(os.tmpdir()), solid = (s) => { const m = s.mesh({ tolerance: 0.08, angularTolerance: 0.25 }); return { positions: new Float32Array(m.vertices), indices: new Uint32Array(m.triangles) }; };
const box = (x = 0, y = 0, z = 0, w = 10, d = 10, h = 10) => ({ positions: [0, 1, 2, 3, 4, 5, 6, 7].flatMap((c) => [x + (c & 1 ? w : 0), y + (c & 2 ? d : 0), z + (c & 4 ? h : 0)]), indices: [0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5] });
const join = (...m) => { const positions = [], indices = []; for (const q of m) { const n = positions.length / 3; positions.push(...q.positions); indices.push(...q.indices.map((i) => i + n)); } return { positions, indices }; }, mesh = (m) => ({ positions: new Float32Array(m.positions), indices: new Uint32Array(m.indices) }), kinds = (m) => flaws(mesh(m)).map((f) => f.kind);

test('sound shapes have no flaws, and nor do supports', () => {
  for (const [n, s] of Object.entries({ box: k.box(10, 20, 30), ball: k.sphere(20), pipe: k.cylinder(20, 30).cut(k.cylinder(14, 40, { at: [0, 0, -5] })), round: k.box(30, 30, 10, { round: { all: 2 } }), thread: k.thread(12, 15), word: k.box(40, 12, 3) })) assert.deepEqual(flaws(solid(s)), [], n);
  assert.deepEqual(kinds(box()), []); assert.deepEqual(flaws(supports(solid(k.sphere(40))).mesh).filter((f) => f.kind !== 'shared' && f.kind !== 'crumbs'), []);
  // A hollow with no way out is closed too: its inner shell counts against the outer.
  assert.deepEqual(flaws(solid(k.box(20, 20, 20).cut(k.box(10, 10, 10, { at: [0, 0, 5] })))), []);
});
test('it names zero width, gaps, touching lines, wrong faces and crumbs, and says where', () => {
  assert.ok(kinds({ positions: [0, 0, 0, 10, 0, 0, 0, 10, 0], indices: [0, 1, 2, 0, 2, 1] }).includes('zero')); // a sheet with two sides and nothing between
  assert.deepEqual(kinds(box(0, 0, 0, 10, 10, 0.01)), ['zero']);
  const fin = join(box(), { positions: [10, 0, 0, 20, 0, 0, 10, 0, 10], indices: [0, 1, 2, 0, 2, 1] }); assert.ok(kinds(fin).includes('zero')); // a fin on a good part
  const gap = box(); gap.indices.splice(0, 3); assert.deepEqual(kinds(gap), ['open']); assert.deepEqual(kinds(join(box(), box(10, 10, 0))), ['shared']);
  const wrong = box(); wrong.indices.splice(0, 3, 0, 1, 2); assert.deepEqual(kinds(wrong), ['turned']);
  const out = box(); for (let i = 0; i < out.indices.length; i += 3) [out.indices[i], out.indices[i + 1]] = [out.indices[i + 1], out.indices[i]]; assert.deepEqual(kinds(out), ['inside']);
  assert.deepEqual(kinds(join(box(), box(30, 0, 0, 0.5, 0.5, 0.5))), ['crumbs']); assert.deepEqual(kinds({ positions: [NaN, 0, 0], indices: [] }), ['numbers']); assert.deepEqual(kinds({ positions: [0, 0, 0], indices: [] }), ['empty']);
  const f = flaws(mesh(join(box(), box(10, 10, 0))))[0]; assert.match(told('lid', f), /^lid touches itself along a line with no width\. .*\(near 10, 10, 5\)\.$/);
});
test('walls too thin to print are errors, thin ones are warnings, and only for printed parts', () => {
  const part = (t, make = 'print') => ({ make, mesh: solid(k.box(30, 30, 20).cut(k.box(30 - 2 * t, 30 - 2 * t, 20, { at: [0, 0, 2] }))) }), of = (p) => lint(p).map((f) => `${f.level} ${f.kind}`);
  assert.deepEqual(of(part(0.2)), ['error thin']); assert.deepEqual(of(part(0.6)), ['warning thin']); assert.deepEqual(of(part(1.2)), []); assert.deepEqual(of(part(0.2, 'buy')), []);
});
