import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Project } from '../src/project.js';
import { MAKES, MATERIALS, PICKS, suits } from '../src/materials.js';
import { beds } from '../src/files.js';
import { film } from '../src/film.js';
import { tray } from '../src/tray.js';
import { built } from '../src/report.js';

const make = (source) => new Project(realpathSync(mkdtempSync(path.join(os.tmpdir(), 'makeathing-')))).create(source);
const BOX = `export default (p, k) => ({ title: 'Bracket', parts: {
  plate: { shape: k.box(60, 40, 4).cut(k.cylinder(6, 20, { at: [15, 0, -5] })), make: 'print', color: '#cc3300' },
  block: { shape: k.box(20, 20, 20, { round: 3 }).cut(k.cylinder(2.5, 30, { at: [0, 0, 8] })), at: [0, 0, 4], make: 'print' },
  thin: { shape: k.box(20, 10, 10).cut(k.box(19, 9, 20, { at: [0, 0, 1] })), at: [0, 40, 0], make: 'print' },
  screw: { ...k.screw('M3x10', { tapping: true }), at: [0, 0, 24] },
} });`;
const part = (d, id) => d.parts.find((p) => p.id === id);

test('every way of making offers only materials that exist and suit it', () => {
  for (const [k, m] of Object.entries(MAKES)) for (const n of m.from) assert.ok(MATERIALS[n] && suits(k, n), `${k} ${n}`);
  assert.ok(!suits('print', 'Aluminium') && !suits('machine', 'PLA') && !suits('order', 'Oak')); assert.ok(PICKS.every((k) => MAKES[k]));
});

test('only straight-sided sheet counts as flat', async () => {
  const d = await make(BOX).build(); assert.ok(Math.abs(part(d, 'plate').flat - 4) < 0.01); assert.equal(part(d, 'block').flat, null); assert.equal(part(d, 'thin').flat, null); assert.equal(part(d, 'screw').flat, null);
});

test('a part made another way leaves the print beds, gets a file to send, and says what no longer suits', async () => {
  const p = make(BOX), before = await p.build(); assert.deepEqual(part(before, 'block').fit, []);
  p.setLooks({ block: { make: 'machine' }, thin: { make: 'order', material: 'PA12' }, plate: { make: 'laser', material: 'Plywood' } }); const d = await p.build(), b = part(d, 'block');
  assert.equal(b.material, 'Aluminium'); assert.equal(b.drawn.make, 'print'); assert.ok(b.mass > part(before, 'block').mass * 2); assert.match(b.fit.join(), /cut their own thread/);
  assert.match(part(d, 'thin').fit.join(), /thinnest wall/); assert.doesNotMatch(part(d, 'plate').fit.join(), /not a flat sheet/); assert.match(built(d), /block \(print to machine\)/);
  assert.equal(beds(d, p.bed(d)).plates.length, 0); assert.equal(p.plan(d).filament.length, 0); assert.ok(film(d, beds(d, p.bed(d))).scenes.length);
  assert.deepEqual(tray(d.instances.map((i) => ({ id: i.id, part: part(d, i.part), rest: i.matrix }))).groups.map((g) => g.make), ['order', 'laser', 'machine', 'buy']);
  assert.deepEqual((await p.export('step', { make: 'machine' })).map((f) => f.name), ['block.step']); assert.deepEqual((await p.export('dxf', { make: 'laser' })).map((f) => f.name), ['plate.dxf']);
  await assert.rejects(p.export('step', { make: 'saw' }), /No part/); await assert.rejects(p.export('step', { make: 'magic' }), /make is one of/);
  p.setLooks({ block: null }); const back = part(await p.build(), 'block'); assert.equal(back.make, 'print'); assert.equal(back.material, part(before, 'block').material);
});

test('a solid block cannot be laser cut, and bought parts stay as the shop sells them', async () => {
  const p = make(BOX), was = part(await p.build(), 'screw'); p.setLooks({ block: { make: 'laser' }, screw: { make: 'machine', material: 'Brass' } }); const d = await p.build();
  assert.match(part(d, 'block').fit.join(), /not a flat sheet/); assert.equal(part(d, 'screw').make, 'buy'); assert.equal(part(d, 'screw').material, was.material); assert.equal(part(d, 'screw').chosen, false);
  p.setLooks({ block: null, plate: { make: 'laser' } }); const clean = await p.build(); assert.deepEqual(part(clean, 'plate').fit, []); assert.ok(!clean.warnings.some((w) => /drawn to be/.test(w)));
  assert.throws(() => p.setLooks({ block: { make: 'buy' } }), /Made by/);
});
