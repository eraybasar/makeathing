import test from 'node:test';
import assert from 'node:assert/strict';
import { stressTest } from '../src/stress.js';

const box = (x, y, z) => ({
  positions: new Float32Array([0, 0, 0, x, 0, 0, x, y, 0, 0, y, 0, 0, 0, z, x, 0, z, x, y, z, 0, y, z]),
  indices: new Uint32Array([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]),
});
const steel = { E: 200000, nu: 0.3 };
const near = (got, want, tolerance, what) => assert.ok(Math.abs(got / want - 1) < tolerance, `${what}: got ${got}, textbook ${want}`);

test('cantilever bends as beam theory says', () => {
  const [L, b, h, F] = [100, 10, 10, 100], r = stressTest({ mesh: box(L, b, h), volume: L * b * h, material: steel, fix: '-x', loads: [{ at: '+x', force: [0, 0, -F] }], cells: 8000 });
  const I = (b * h ** 3) / 12, A = b * h, G = 200000 / 2.6;
  near(r.sag, (F * L ** 3) / (3 * 200000 * I) + (F * L) / ((5 / 6) * G * A), 0.03, 'deflection');
  near(r.peak, (F * L * h) / 2 / I, 0.1, 'peak stress');
});
test('thin cantilever does not lock', () => {
  const [L, b, h, F] = [80, 10, 2, 5], r = stressTest({ mesh: box(L, b, h), volume: L * b * h, material: steel, fix: '-x', loads: [{ at: '+x', force: [0, 0, -F] }], cells: 1500 });
  near(r.sag, (F * L ** 3) / (3 * 200000 * ((b * h ** 3) / 12)), 0.06, 'deflection');
});
test('bar in tension carries F / A, and the layer stress follows the print direction', () => {
  const r = stressTest({ mesh: box(10, 10, 50), volume: 5000, material: steel, fix: '-z', loads: [{ at: '+z', force: [0, 0, 1000] }], printUp: [0, 0, 1], cells: 5000 });
  near(r.layer, 10, 0.12, 'layer stress');
  near(r.sag, (1000 * 50) / (200000 * 100), 0.05, 'stretch');
});
