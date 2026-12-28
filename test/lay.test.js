// How parts lie on the bed, and the supports they get. Each support is checked as a printer would meet it.
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import { loadKernel } from '../src/kernel.js';
import { columns, hanging, supports, lie, better } from '../src/lay.js';
import { placement, bounds } from '../src/math.js';

const { k } = await loadKernel(os.tmpdir()), mesh = (s) => { const m = s.mesh({ tolerance: 0.08, angularTolerance: 0.25 }); return { positions: new Float32Array(m.vertices), indices: new Uint32Array(m.triangles) }; };
const flat = (r) => r.map((v) => Math.abs(Math.round(v)) % 360).join();
const shapes = {
  shelf: k.box(10, 40, 40, { at: [-20, 0, 0] }).fuse(k.box(50, 40, 4, { at: [0, 0, 36] })), upsideCup: k.box(50, 50, 40).cut(k.box(44, 44, 37)), ball: k.sphere(40), cone: k.lathe([[0, 0], [10, 0], [45, 20], [0, 20]]), arch: k.box(60, 30, 60).cut(k.cylinder(40, 40, { at: [0, -20, 30], axis: [0, 1, 0] })),
  overItself: k.box(60, 30, 8).fuse(k.box(8, 30, 40, { at: [-26, 0, 0] })).fuse(k.box(60, 30, 4, { at: [0, 0, 36] })), peg: k.box(8, 8, 40).fuse(k.box(30, 4, 4, { at: [15, 0, 36] })), slanted: k.box(10, 30, 50).fuse(k.box(40, 30, 6, { at: [20, 0, 40] }).rotate(-20, [0, 0, 43], [0, 1, 0])),
};

test('a part lies the way that needs least support, and stays as drawn when that is as good', () => {
  assert.equal(lie(mesh(k.box(40, 30, 20))).asDrawn, true); assert.equal(flat(lie(mesh(shapes.upsideCup)).rotate), '180,0,0');
  for (const n of ['shelf', 'upsideCup', 'cone', 'arch']) { const m = mesh(shapes[n]), l = lie(m); assert.equal(supports(m, placement({ rotate: l.rotate })), null, n); }
  // A way to lie that does not fit the bed is no use.
  const tall = mesh(k.box(20, 20, 200)), l = lie(tall, [250, 250, 100]); assert.ok(bounds(tall.positions, placement({ rotate: l.rotate })).size[2] <= 20.1);
  // What the design asks for is kept, and a much better way is offered.
  assert.equal(flat(better(mesh(shapes.upsideCup), [0, 0, 0]).rotate), '180,0,0'); assert.equal(better(mesh(shapes.upsideCup), [180, 0, 0]), null);
  // A slope that no axis would find.
  const wedge = mesh(k.plate([[0, 0], [60, 0], [60, 5], [20, 35]], 30, { plane: 'XZ' }).rotate(33, [0, 0, 0], [1, 1, 0])), w = lie(wedge); assert.equal(w.asDrawn, false); assert.ok(w.touch > 400); assert.equal(supports(wedge, placement({ rotate: w.rotate })), null);
});

test('what prints well by itself gets no supports', () => {
  for (const [n, s] of Object.entries({ box: k.box(40, 30, 20), cup: k.box(50, 50, 40).cut(k.box(44, 44, 40, { at: [0, 0, 3] })), hole: k.box(30, 30, 30).cut(k.cylinder(8, 40, { at: [0, -20, 15], axis: [0, 1, 0] })), slope: k.lathe([[0, 0], [10, 0], [30, 20], [0, 20]]), lip: k.box(30, 30, 20).fuse(k.box(32, 32, 5, { at: [0, 0, 20] })), bridge: k.box(8, 20, 20, { at: [-9, 0, 0] }).fuse(k.box(8, 20, 20, { at: [9, 0, 0] })).fuse(k.box(26, 20, 4, { at: [0, 0, 20] })), thread: k.thread(20, 20), rounded: k.box(30, 30, 10, { round: { all: 1.5 } }) })) assert.equal(supports(mesh(s)), null, n);
});

for (const [name, shape] of Object.entries(shapes)) test(`supports hold the ${name}, touch it nowhere, and can be printed`, () => {
  const part = mesh(shape), s = supports(part); assert.ok(s, 'it gets some');
  // Closed walls: every edge is shared by two triangles, one each way.
  const edges = new Map(), I = s.mesh.indices; for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) { const a = I[t + e], b = I[t + ((e + 1) % 3)]; edges.set(`${a},${b}`, (edges.get(`${a},${b}`) ?? 0) + 1); } for (const [q, n] of edges) { const [a, b] = q.split(','); assert.equal(n, 1); assert.equal(edges.get(`${b},${a}`), 1); }
  // Read both on one fine grid, as layers would be.
  const lo = bounds(part.positions).min, cell = 0.23, P = columns(part, undefined, cell, 60), S = columns(s.mesh, undefined, cell, 0), at = (C, x, y) => C.of[Math.round((y - C.y0) / C.cell) * C.nx + Math.round((x - C.x0) / C.cell)]; let near = Infinity, tops = [];
  for (let j = 0; j < S.ny; j++) for (let i = 0; i < S.nx; i++) { const q = S.of[j * S.nx + i]; if (!q) continue; const x = S.x0 + i * cell, y = S.y0 + j * cell, p = at(P, x, y); assert.ok(q[0] > lo[2] - 0.01, 'nothing under the bed'); tops.push([x, y, q]); if (p) for (let a = 0; a < q.length; a += 2) for (let b = 0; b < p.length; b += 2) near = Math.min(near, Math.max(p[b] - q[a + 1], q[a] - p[b + 1])); }
  assert.ok(near > 0.02, `clear of the part, ${near.toFixed(2)} mm at the closest`);
  // Every spot that hangs has a support close under it.
  const C = columns(part), bad = [], spots = hanging(C).flatMap((f) => f.spots); for (const p of spots) { const x = C.x0 + p.i * C.cell, y = C.y0 + p.j * C.cell; if (!tops.some(([a, b, q]) => Math.hypot(a - x, b - y) < 3 && q.some((z, k) => k % 2 && p.z - z > 0 && p.z - z < 2.4))) bad.push([x, y, p.z]); } assert.ok(bad.length < spots.length * 0.02, `${bad.length} of ${spots.length} spots hang free, such as ${bad[0]}`);
  // The supports need none themselves.
  const U = columns(s.mesh, undefined, cell, 1), loose = hanging(U).filter((f) => f.area > 1.5 && !f.spots.some((p) => { const q = at(P, U.x0 + p.i * cell, U.y0 + p.j * cell); return q?.some((z) => p.z - z > 0 && p.z - z < 0.5); })); assert.ok(loose.length === 0, `${loose.length} pieces of support start in the air, such as ${JSON.stringify(loose[0]?.spots[0])}`);
});
