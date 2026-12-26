import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadKernel } from '../src/kernel.js';
import { Project } from '../src/project.js';

const { R, k } = await loadKernel(os.tmpdir());
const near = (a, b, t, what) => assert.ok(Math.abs(a - b) <= t, `${what}: ${a}, expected ${b}`);
const volume = (s) => R.measureVolume(s);

/** Area of a slice through the thread, summed in thin rings: the same at every height, so volume = area x length. */
function area(d, pitch, gap) {
  const depth = pitch * 0.28, core = d / 2 - depth + gap / 2, half = Math.min(pitch * 0.42 + gap / 4, pitch * 0.455), n = 2000;
  let a = Math.PI * core * core;
  for (let i = 0; i < n; i++) { const t = ((i + 0.5) / n) * depth; a += 2 * Math.PI * (core + t) * (depth / n) * ((2 * (half - 1.12 * t)) / pitch); }
  return a;
}

const sizes = [[3, 1.5, 7], [6, 2, 10], [8, 1.25, 8], [12, 3, 25], [16, 6, 14], [20, 4, 37.5], [33.3, 3.7, 11.3], [60, 5, 12], [100, 1.5, 6]];

test('rods and tapped holes have the exact volume, in many sizes', () => {
  near(volume(k.thread(16, 12, { pitch: 3, fit: 0.4 })), area(16, 3, -0.4) * 12, 0.5, 'thinned rod');
  for (const [d, pitch, length] of sizes) {
    const name = `${d} x ${pitch}, ${length} long`, side = d + 10, ridge = (area(d, pitch, 0) - Math.PI * (d / 2 - pitch * 0.28) ** 2) * length;
    near(volume(k.thread(d, length, { pitch })), area(d, pitch, 0) * length, ridge * 0.01, `rod ${name}`);
    const nut = k.box(side, side, length).cut(k.threadHole(d, length, { pitch, fit: 0.3 }));
    near(side * side * length - volume(nut), area(d, pitch, 0.3) * length, ridge * 0.01, `cut from nut ${name}`);
  }
});

test('threads are right-handed, start in line and stand on z = 0', () => {
  const at = [5, -7, 3], pitch = 3, length = 11;
  for (const [s, crest] of [[k.thread(12, length, { pitch, at }), 6], [k.threadHole(12, length, { pitch, fit: 0.4, at }), 6.2]]) {
    const [lo, hi] = s.boundingBox.bounds; near(lo[2], 3, 0.01, 'bottom'); near(hi[2], 3 + length, 0.01, 'top');
    const v = s.mesh({ tolerance: 0.02, angularTolerance: 0.1 }).vertices; let seen = 0;
    for (let i = 0; i < v.length; i += 3) {
      const x = v[i] - at[0], y = v[i + 1] - at[1], z = v[i + 2] - at[2], r = Math.hypot(x, y);
      assert.ok(r < crest + 0.01, `radius ${r}`); if (r < crest - 0.01) continue;
      const turn = z / pitch - Math.atan2(y, x) / (2 * Math.PI); seen++;
      assert.ok(Math.abs(turn - Math.round(turn)) < 0.16, `crest is ${turn} turns off`);
    }
    assert.ok(seen > 50, 'crest was found');
  }
});

test('a screw fits its tapped hole without overlap, and jams when out of line', () => {
  for (const [d, options, length] of [[6, { pitch: 2 }, 6], [12, { pitch: 3 }, 9], [20, {}, 10]]) {
    const nut = k.box(d + 8, d + 8, length).cut(k.threadHole(d, length, options)), rod = k.thread(d, length, options);
    near(volume(rod.clone().intersect(nut.clone())), 0, 0.01, `overlap at ${d}`);
    assert.ok(volume(rod.rotate(180).intersect(nut)) > d, `half a turn off must clash at ${d}`);
  }
});

test('a design can use both, with a head on the screw', async () => {
  const p = new Project(realpathSync(mkdtempSync(path.join(os.tmpdir(), 'makeathing-')))).create(`export default (p, k) => ({ parts: {
    bolt: { shape: k.cylinder(26, 6).fuse(k.thread(16, 25.1, { at: [0, 0, 5.9] })) },
    nut: { shape: k.box(26, 26, 12).cut(k.threadHole(16, 18, { at: [0, 0, -3] })), at: [0, 0, 14.9] } }, touching: [['bolt', 'nut']] });`);
  const d = await p.build(), [bolt, nut] = d.parts;
  near(bolt.volume, Math.PI * 169 * 6 + area(16, 3, 0) * 25, 3, 'bolt'); near(nut.volume, 26 * 26 * 12 - area(16, 3, 0.35) * 12, 3, 'nut');
  assert.deepEqual([bolt.pieces, nut.pieces, d.clashes.length], [1, 1, 0]);
});

test('bad input is refused with a reason', () => {
  for (const name of ['thread', 'threadHole']) {
    const bad = (args, reason) => assert.throws(() => k[name](...args), (e) => e.message.startsWith(`k.${name} needs `) && reason.test(e.message));
    for (const d of [0, -4, NaN, Infinity, '12', undefined]) bad([d, 10], /diameter above 0/);
    for (const l of [0, -1, NaN, '10', undefined]) bad([12, l], /length above 0/);
    for (const pitch of [0, -1, NaN, '2', null]) bad([12, 10, { pitch }], /pitch above 0/);
    bad([12, 10, { pitch: 7 }], /at most half the diameter \(6\)/);
    bad([12, 110, { pitch: 3 }], /at most 35 turns \(a length up to 105/);
    for (const fit of [-0.1, NaN, '0.2']) bad([12, 10, { fit }], /fit of 0 or more/);
    bad([12, 10, { pitch: 1, fit: 0.6 }], /coarser pitch/);
  }
});
