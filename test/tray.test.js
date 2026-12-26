// Every part laid out on mats.
import test from 'node:test';
import assert from 'node:assert/strict';
import { tray } from '../src/tray.js';
import { apply, IDENTITY } from '../src/math.js';

test('parts lie on the mat for the way they are made, and none overlap', () => {
  const items = Array.from({ length: 23 }, (_, n) => ({ id: `p${n}`, rest: IDENTITY, part: { id: `p${n % 7}`, make: ['print', 'buy', 'saw'][n % 3], box: [[-5 - n, -4, -2], [5 + n, 4 + n / 2, 6]] } })), t = tray(items, 3), spans = {};
  for (const i of items) { const q = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => apply(t.at[i.id], [0, 1, 2].map((k) => i.part.box[(n >> k) & 1][k]))), lo = [0, 1, 2].map((k) => Math.min(...q.map((p) => p[k]))), hi = [0, 1, 2].map((k) => Math.max(...q.map((p) => p[k]))); assert.ok(Math.abs(lo[2] - 3) < 1e-9); const g = t.groups.find((x) => x.make === i.part.make), m = g.mat; assert.ok(g.ids.includes(i.id)); assert.ok(lo[0] > m.x - m.w / 2 && hi[0] < m.x + m.w / 2 && lo[1] > m.y - m.d / 2 && hi[1] < m.y + m.d / 2); spans[i.id] = [lo, hi]; }
  const all = Object.values(spans); all.forEach(([a, b], n) => all.slice(n + 1).forEach(([c, d]) => assert.ok(b[0] <= c[0] || d[0] <= a[0] || b[1] <= c[1] || d[1] <= a[1])));
});
