import test from 'node:test';
import assert from 'node:assert/strict';
import { hull, clear, spot } from '../src/viewer/spots.js';
const square = hull([[300, 200], [500, 200], [500, 500], [300, 500], [400, 300]]), room = { x0: 10, y0: 76, x1: 790, y1: 640 };
const base = { from: [480, 260], size: [90, 30], round: [square], room };
test('an outline keeps only the outer points', () => { assert.equal(square.length, 4); });
test('a box knows whether it is clear of an outline', () => { assert.ok(!clear({ x: 400, y: 300, w: 20, h: 20 }, square)); assert.ok(clear({ x: 600, y: 300, w: 90, h: 30 }, square, 20)); assert.ok(!clear({ x: 560, y: 300, w: 90, h: 30 }, square, 20)); });
test('a label stands clear of the work, in the window, on the near side', () => { const q = spot(base); assert.ok(clear(q.box, square, 30)); assert.ok(q.box.x > 500 || q.box.y < 200); assert.ok(q.box.x + 45 <= room.x1 && q.box.y - 15 >= room.y0); });
test('a second label keeps off the first', () => { const a = spot(base), b = spot({ ...base, taken: [{ box: a.box, line: [base.from, [a.box.x, a.box.y]] }] }); assert.ok(Math.abs(a.box.x - b.box.x) >= 90 || Math.abs(a.box.y - b.box.y) >= 30); });
test('with no clear space it still stays in the window', () => { const q = spot({ ...base, round: [hull([[-50, -50], [900, -50], [900, 900], [-50, 900]])] }); assert.ok(q.box.x - 45 >= room.x0 && q.box.x + 45 <= room.x1 && q.box.y - 15 >= room.y0 && q.box.y + 15 <= room.y1); });
test('wide work is not a reason for a long line: there is room between its parts', () => {
  const box = (a, b, c, d) => hull([[a, b], [c, b], [c, d], [a, d]]), parts = [box(20, 90, 780, 110), box(380, 110, 420, 630)], o = { from: [420, 330], size: [80, 30], round: [hull(parts.flat())], room };
  const far = spot(o), near = spot({ ...o, parts }), away = (q) => Math.hypot(q.box.x - 420, q.box.y - 330); assert.ok(away(near) < 140 && away(near) <= away(far)); assert.ok(parts.every((p) => clear(near.box, p, 7)));
});
