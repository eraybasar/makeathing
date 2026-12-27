import test from 'node:test';
import assert from 'node:assert/strict';
import { Pace, STEPS, LOW } from '../src/viewer/pace.js';

/** Run for some seconds at a frame rate that may depend on the step. */
const drive = (pace, clock, seconds, fps, on = true) => { const end = clock.t + seconds * 1000; while (clock.t < end) { clock.t += 1000 / fps(pace.level); pace.see(clock.t, on); } };
const make = () => { const set = [], clock = { t: 0 }; return { set, clock, pace: new Pace((s) => set.push(STEPS.indexOf(s))) }; };

test('a smooth picture is left alone', () => { for (const fps of [LOW + 2, 60, 120]) { const { pace, clock, set } = make(); drive(pace, clock, 60, () => fps); assert.deepEqual(set, []); } });
test('a slow one is lightened a step at a time, only as far as it needs, and comes back outside Try it', () => {
  const { pace, clock, set } = make(); drive(pace, clock, 30, (n) => [25, 38, 55, 70][n]); assert.deepEqual(set, [1, 2]);
  drive(pace, clock, 1, () => 60, false); assert.deepEqual(set, [1, 2, 0]); assert.equal(pace.level, 0);
});
test('a held back browser keeps the full picture, since giving it up gains nothing', () => { const { pace, clock, set } = make(); drive(pace, clock, 60, () => 30); assert.deepEqual(set, [1, 2, 3, 0]); });
test('one busy moment, or a hidden tab, changes nothing', () => {
  const { pace, clock, set } = make(); drive(pace, clock, 5, () => 60); drive(pace, clock, 1, () => 20); drive(pace, clock, 5, () => 60); clock.t += 60000; drive(pace, clock, 10, () => 60); assert.deepEqual(set, []);
});
test('outside Try it nothing is touched, however slow', () => { const { pace, clock, set } = make(); drive(pace, clock, 30, () => 10, false); assert.deepEqual(set, []); });
