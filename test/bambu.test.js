// The project for Bambu Studio, what it is asked, and named sizes. The last test runs the real program where it is installed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';
process.env.MAKEATHING_HOME = mkdtempSync(path.join(os.tmpdir(), 'makeathing-'));
const { Project } = await import('../src/project.js'), { bambuFile, plates, spools } = await import('../src/bambu.js'), { apart, matched, slice, studio } = await import('../src/studio.js'), { findPrinter } = await import('../src/printers.js'), { sliced } = await import('../src/report.js');

const make = (source) => new Project(realpathSync(mkdtempSync(path.join(os.tmpdir(), 'makeathing-')))).create(source);
const p = make(`export const params = { w: { value: 40, min: 20, max: 80 } }; export const presets = { Wide: { w: 70 } };
export default ({ w }, k) => ({ title: 'T & "co"', parts: { base: { label: 'Base <1>', shape: k.box(w, 40, 10), color: '#112233', make: 'print' }, pin: { shape: k.cylinder(4, 20), infill: 1, color: '#112233', make: 'print', placements: [{ at: [60, 0, 0] }, { at: [80, 0, 0] }] }, ball: { shape: k.sphere(40), color: '#ff0000', make: 'print', at: [0, 80, 0] } } });`);
const a1 = findPrinter('a1');

test('every bed is a named plate, every part an object with its own filament', async () => {
  const d = await p.build(), r = plates(d, a1); assert.equal(r.plates.length, 2, 'one colour to a bed'); assert.deepEqual(spools(r.plates).map((s) => s.color), ['#112233', '#FF0000']);
  const z = unzipSync(bambuFile(r.plates, a1, { title: d.title, settings: { from: 'project' } })), root = strFromU8(z['3D/3dmodel.model']), set = strFromU8(z['Metadata/model_settings.config']);
  assert.match(root, /name="Application">BambuStudio-/); assert.match(root, /T &#38; &#34;co&#34;/); const items = [...root.matchAll(/<item objectid="(\d+)"[^>]*transform="1 0 0 0 1 0 0 0 1 ([\d.-]+) ([\d.-]+) 0"/g)]; assert.equal(items.length, 4); assert.equal([...root.matchAll(/<object /g)].length, 3, 'a part made twice is one object, there twice');
  assert.equal(items.filter((i) => +i[2] < 256).length, 3); assert.ok(items.some((i) => +i[2] > 256 * 1.2 && +i[2] < 256 * 2.2), 'the second bed stands beside the first');
  assert.deepEqual([...set.matchAll(/plater_name" value="([^"]+)"/g)].map((m) => m[1]), ['PLA #112233', 'PLA #FF0000']); assert.match(set, /value="Base &#60;1&#62;"/);
  const thing = (name) => set.split('<object ').find((q) => q.includes(`value="${name}"`)); assert.match(thing('pin'), /sparse_infill_density" value="100%"/); assert.doesNotMatch(thing('Base &#60;1&#62;'), /infill/); assert.match(thing('ball'), /extruder" value="2"/); assert.match(thing('ball'), /enable_support" value="0"/, 'it brings its own');
  for (const m of root.matchAll(/p:path="\/([^"]+)"/g)) assert.ok(z[m[1]], m[1]); assert.ok(z['Metadata/plate_2.png'] && z['Metadata/project_settings.config']);
});
test('the loaded spool nearest in colour is picked, never another material', () => {
  const loaded = [{ slot: 'A1', material: 'PLA', color: '#101010', id: 'x' }, { slot: 'A2', material: 'PLA', color: '#F0F0F0', id: 'y' }, { slot: 'A3', material: 'PETG', color: '#FFFFFF', id: 'z' }];
  assert.deepEqual(matched({ material: 'PLA', color: '#FFFFFF' }, loaded), { slot: 'A2', id: 'y', loaded: '#F0F0F0', near: true }); assert.equal(matched({ material: 'PLA', color: '#FF0000' }, loaded).near, false); assert.deepEqual(matched({ material: 'ABS', color: '#FFFFFF' }, loaded), {}); assert.equal(apart('#123456', '#123456'), 0);
});
test('named sizes: the design\'s own and the person\'s', async () => {
  assert.deepEqual((await p.build()).presets, [{ name: 'Wide', values: { w: 70 } }]); p.keepPreset(' Small ', { w: 25 }); p.keepPreset('Small', { w: 22 }); assert.deepEqual(p.presets, [{ name: 'Small', values: { w: 22 } }]); p.dropPreset('Small'); assert.deepEqual(p.presets, []); assert.throws(() => p.keepPreset(' ', {}), /name/);
  await assert.rejects(make('export const presets = { A: { nope: 1 } }; export default (p, k) => ({ parts: { a: { shape: k.box(9, 9, 9) } } });').build(), /"nope", which is not in params/); await assert.rejects(make('export default (p, k) => ({ parts: { a: { shape: k.box(9, 9, 9), infill: 40 } } });').build(), /share from 0 to 1/);
});
test('without Bambu Studio it says what is missing', async () => {
  const was = process.env.MAKEATHING_BAMBU; process.env.MAKEATHING_BAMBU = '/nowhere/bambu'; try { assert.equal(p.slices(a1), false); await assert.rejects(p.slice({ printer: a1 }), /needs Bambu Studio on this computer/); await assert.rejects(p.export('bambu', { printer: a1 }), /needs Bambu Studio/); } finally { if (was == null) delete process.env.MAKEATHING_BAMBU; else process.env.MAKEATHING_BAMBU = was; }
});
test('Bambu Studio slices it, also from the exported project', { skip: !studio() && 'Bambu Studio is not installed' }, async () => {
  const r = await p.slice({ printer: a1 }); assert.equal(r.plates.length, 2); assert.ok(r.seconds > 600 && r.grams > 5 && r.plates.every((q) => q.layers > 20 && q.meters > 0)); assert.match(sliced(r), /Plate 2, PLA #FF0000: .* layers/);
  const [f] = await p.export('bambu', { printer: a1 }), all = JSON.parse(strFromU8(unzipSync(f.data)['Metadata/project_settings.config'])); assert.equal(all.printer_settings_id, 'Bambu Lab A1 0.4 nozzle'); assert.deepEqual(all.filament_colour.map((c) => c.toUpperCase()), ['#112233', '#FF0000']);
  await assert.rejects(slice(await p.build(), findPrinter('mk4s')), /no profile for the Prusa MK4S/);
});
