// The files people print from, opened again and looked at the way a slicer would.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';
import { Project } from '../src/project.js';
import { flaws } from '../src/lint.js';
import { built, checked } from '../src/report.js';
import { beds } from '../src/files.js';
import { film } from '../src/film.js';

const make = (source) => new Project(realpathSync(mkdtempSync(path.join(os.tmpdir(), 'makeathing-')))).create(source);
const read = (data) => { const v = new DataView(data.buffer, data.byteOffset), n = v.getUint32(80, true), positions = new Float32Array(n * 9); for (let t = 0; t < n; t++) for (let k = 0; k < 9; k++) positions[t * 9 + k] = v.getFloat32(84 + t * 50 + 12 + k * 4, true); return { positions, indices: Uint32Array.from({ length: n * 3 }, (_, i) => i) }; };
const size = (m) => [0, 1, 2].map((k) => { const v = m.positions.filter((_, i) => i % 3 === k); return [v.reduce((a, b) => Math.min(a, b)), v.reduce((a, b) => Math.max(a, b))]; });
const cup = 'k.box(50, 50, 30).cut(k.box(44, 44, 27))', ball = 'k.sphere(40)';
const p = make(`export default (p, k) => ({ title: 'T', parts: { cup: { shape: ${cup} }, ball: { shape: ${ball}, at: [100, 0, 0], placements: [{ at: [100, 0, 0] }, { at: [160, 0, 0] }] }, bare: { shape: ${ball}, support: false, at: [0, 100, 0] }, sent: { shape: ${cup}, make: 'order', material: 'PA12', at: [0, 200, 0] } } });`);

test('an STL lies the way it prints, on the bed, with its supports', async () => {
  const f = Object.fromEntries((await p.export('stl')).map((q) => [q.name, { ...q, mesh: read(q.data) }])), plain = Object.fromEntries((await p.export('stl', { supports: false })).map((q) => [q.name, read(q.data)]));
  const c = f['cup.stl']; assert.ok(Math.abs(size(c.mesh)[2][0]) < 1e-3); let floor = 0; for (let t = 0; t < c.mesh.positions.length; t += 9) { const q = c.mesh.positions.subarray(t, t + 9); if (q[2] < 0.01 && q[5] < 0.01 && q[8] < 0.01) floor += Math.abs((q[3] - q[0]) * (q[7] - q[1]) - (q[6] - q[0]) * (q[4] - q[1])) / 2; } assert.ok(Math.abs(floor - 2500) < 1, `its closed end is down: ${floor}`);
  assert.equal(c.mesh.indices.length, plain['cup.stl'].indices.length); assert.ok(f['ball.stl'].mesh.indices.length > plain['ball.stl'].indices.length); assert.match(f['ball.stl'].note, /supports to break off/); assert.equal(f['bare.stl'].mesh.indices.length, plain['bare.stl'].indices.length);
  assert.ok(Math.abs(size(f['sent.stl'].mesh)[1][0] - -25) < 0.01 && !f['sent.stl'].note, 'a part someone else prints is left as drawn'); assert.deepEqual(flaws(plain['ball.stl']), []);
});
test('a 3MF holds each part and its supports as one mesh, and a picture', async () => {
  const [f] = await p.export('3mf'), z = unzipSync(f.data), x = strFromU8(z['3D/3dmodel.model']), png = z['Metadata/thumbnail.png']; assert.match(f.note, /supports to break off: ball$/);
  assert.match(strFromU8(z['_rels/.rels']), /Target="\/Metadata\/thumbnail\.png"[^>]*metadata\/thumbnail"/); assert.match(strFromU8(z['[Content_Types].xml']), /Extension="png" ContentType="image\/png"/);
  assert.deepEqual([...png.subarray(1, 4)], [80, 78, 71]); const v = new DataView(png.buffer, png.byteOffset); assert.deepEqual([v.getUint32(16), v.getUint32(20), png[25]], [512, 512, 6]);
  const ids = [...x.matchAll(/<object id="(\d+)"/g)].map((m) => m[1]); assert.equal(new Set(ids).size, ids.length); for (const m of x.matchAll(/objectid="(\d+)"/g)) assert.ok(ids.includes(m[1])); assert.doesNotMatch(x, /component/, 'slicers split those into two things'); assert.equal(ids.length, 3); assert.equal([...x.matchAll(/<item /g)].length, 4);
  const bare = strFromU8(unzipSync((await p.export('3mf', { supports: false }))[0].data)['3D/3dmodel.model']); assert.ok([...bare.matchAll(/<triangle /g)].length < [...x.matchAll(/<triangle /g)].length);
});
test('beds keep supports apart, and the film shows them', async () => {
  const d = await p.build(), r = beds(d), items = r.plates.flatMap((q) => q.items); assert.equal(items.filter((i) => i.support).length, 2); const span = (i) => { const m = size(i.support.mesh); return [0, 1].map((k) => m[k].map((v) => v + i.support.matrix[12 + k])); }, [a, b] = items.filter((i) => i.support).map(span); assert.ok([0, 1].some((k) => a[k][1] < b[k][0] || b[k][1] < a[k][0]));
  const s = film(d, r).scenes[0]; assert.equal(s.state(1).stands.length, 2); assert.match(s.text, /snap them off/);
});
test('the reports say how it lies, what holds it up, and what is broken', async () => {
  const text = checked(await p.check()); assert.match(text, /Print cup: .*Turned for printing.*Needs no support\./); assert.match(text, /Print ball: .*break-away supports are in the print files/); assert.match(text, /Print bare: .*would hang in the air/); assert.match(text, /sound, closed solid/);
  const bad = make('export default (p, k) => ({ parts: { twins: { shape: k.box(10, 10, 10).fuse(k.box(10, 10, 10, { at: [10, 10, 0] })) }, vase: { shape: k.box(30, 30, 20).cut(k.box(29.6, 29.6, 20, { at: [0, 0, 2] })), at: [50, 0, 0] } } });');
  assert.match(built(await bad.build(), null), /BROKEN: twins touches itself along a line with no width/); assert.match(checked(await bad.check()), /BROKEN: vase has a wall about 0\.20 mm thick/); assert.match((await bad.export('stl')).find((f) => f.name === 'twins.stl').note, /BROKEN, fix before making it/);
});
