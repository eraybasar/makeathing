// What a gallery shows: projects with their models, and the printer setups to pick from.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fork } from 'node:child_process';
import { gunzipSync } from 'node:zlib';
import { catalog, choose, drop, keep, lightModel, model, movement, projects, setups } from '../src/shelf.js';
import { IDENTITY, translation } from '../src/math.js';
import { Project } from '../src/project.js';

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'shelf-'))), kept = path.join(root, 'kept'), work = path.join(root, 'work'); process.env.MAKEATHING_HOME = kept;
test.after(() => fs.rmSync(root, { recursive: true, force: true }));
const fresh = () => fs.rmSync(kept, { recursive: true, force: true });
const write = (name, text) => { const dir = path.join(work, name); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'design.mjs'), text); return dir; };
const block = (title = 'Block') => `export default (_, k) => ({ title: '${title}', about: 'A test.', parts: { block: { shape: k.box(40, 20, 10), material: 'PLA', make: 'print', color: '#ff0000' }, lens: { shape: k.box(10, 10, 5), material: 'PETG', make: 'print', translucent: true, at: [0, 0, 10] } } });\n`;
/** The corners and triangles in a model's bytes. */
const read = (data, s) => ({ at: Array.from({ length: s.corners }, (_, i) => [0, 2, 4].map((o) => data.readInt16LE(i * 16 + o) / 32767)), alpha: Array.from({ length: s.corners }, (_, i) => data[i * 16 + 15]), color: Array.from({ length: s.corners }, (_, i) => [...data.subarray(i * 16 + 12, i * 16 + 15)]), index: Array.from({ length: s.solid + s.clear }, (_, i) => data.readUInt32LE(s.corners * 16 + i * 4)) });

test('a project is listed by its written title before it was ever built, with its facts and model after', async () => {
  fresh(); const dir = write('block', block()); write('.hidden', block()); fs.mkdirSync(path.join(work, 'notes'), { recursive: true });
  const [one, ...others] = projects({ root: work }); assert.deepEqual(others, []); assert.equal(one.name, 'Block'); assert.equal(one.model, 'none'); assert.equal(one.facts, null);
  const m = await model(dir); assert.equal(m.why, ''); assert.deepEqual(m.facts.size, [40, 20, 15]); assert.equal(m.facts.printed, 2);
  const data = gunzipSync(m.data), s = m.shape, { at, alpha, color, index } = read(data, s); assert.equal(data.length, s.corners * 16 + (s.solid + s.clear) * 4);
  assert.ok(index.every((i) => i < s.corners)); assert.ok(s.solid > 0 && s.clear > 0); assert.ok(index.slice(0, s.solid).every((i) => alpha[i] === 255) && index.slice(s.solid).every((i) => alpha[i] < 255), 'what is see-through comes last');
  assert.deepEqual(color[index[0]], [255, 0, 0]); const z = at.map((p) => p[2]), x = at.map((p) => p[0]); assert.ok(Math.abs(Math.min(...z)) < 0.001 && Math.abs(Math.max(...z) - 15 / 40) < 0.001, 'it stands on the ground'); assert.ok(Math.abs(Math.min(...x) + 0.5) < 0.001 && Math.abs(Math.max(...x) - 0.5) < 0.001, 'at the middle');
  assert.equal(projects({ root: work })[0].model, 'ready'); assert.equal(fs.existsSync(path.join(dir, '.makeathing', 'gallery')), false, 'nothing is kept in the project');
});
test('a changed design has an old model until it is made anew; a kept one is not made twice', async () => {
  fresh(); const dir = write('block', block()); await model(dir); const file = fs.readdirSync(path.join(kept, 'gallery')).map((f) => path.join(kept, 'gallery', f)).find((f) => f.endsWith('.mesh')), first = fs.statSync(file).mtimeMs;
  await model(dir); assert.equal(fs.statSync(file).mtimeMs, first); write('block', block('Another block')); assert.equal(projects({ root: work })[0].model, 'old'); assert.equal((await model(dir)).facts.title, 'Another block'); assert.equal(projects({ root: work })[0].name, 'Another block');
});
test('a design that does not build says why, and is tried again only when asked or changed', async () => {
  fresh(); const dir = write('block', `globalThis.tries = (globalThis.tries ?? 0) + 1;\nexport default () => { throw new Error('No thickness.'); };\n`); const m = await model(dir); assert.equal(m.data, null); assert.match(m.why, /No thickness/);
  const [p] = projects({ root: work }); assert.equal(p.model, 'failed'); assert.match(p.why, /No thickness/); assert.equal(p.name, 'block'); write('block', block()); assert.equal(projects({ root: work })[0].model, 'none'); assert.equal((await model(dir)).why, '');
});
test('projects elsewhere are listed too, each once, also through a link', () => {
  const dir = write('block', block()), far = path.join(root, 'far'); fs.cpSync(dir, far, { recursive: true }); const link = path.join(root, 'link'); fs.symlinkSync(far, link);
  const empty = path.join(work, 'empty'), begun = (list) => list.map((p) => p.begun); fs.mkdirSync(empty); assert.equal(projects({ root: work }).length, 1, 'an empty folder is no project'); assert.deepEqual(begun(projects({ root: work, folders: [empty] })).sort(), [false, true], 'one known from elsewhere is'); fs.rmdirSync(empty);
  assert.equal(projects({ root: work, folders: [far, link, dir, path.join(root, 'gone')] }).length, 2); assert.deepEqual(projects({ root: path.join(root, 'none') }), []);
});
test('a very fine mesh is made light, keeps its size and its colours', () => {
  const n = 500, P = [], N = [], I = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { P.push(i / 5, j / 5, Math.sin(i / 60) * 4); N.push(0, 0, 1); } for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j; I.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); }
  const part = { id: 'a', color: '#102030', mesh: { positions: new Float32Array(P), normals: new Float32Array(N), indices: new Uint32Array(I) } }, { shape: s, data } = lightModel({ parts: [part], joints: [], instances: [{ id: 'a', part: 'a', matrix: IDENTITY }] });
  assert.ok(I.length / 3 > 400000 && s.solid / 3 <= 150000 && s.solid / 3 > 30000, `${s.solid / 3} triangles`); const { at, color } = read(data, s); assert.ok(Math.max(...at.map((p) => p[0])) > 0.49); assert.deepEqual(color[7], [16, 32, 48]);
});
test('parts stand where the design puts them', () => {
  const tri = { positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), indices: new Uint32Array([0, 1, 2]) }, d = { parts: [{ id: 'a', color: '#ffffff', mesh: tri }], joints: [], instances: [{ id: 'a#1', part: 'a', matrix: IDENTITY }, { id: 'a#2', part: 'a', matrix: translation([0, 0, 10]) }] };
  const { shape, data } = lightModel(d); assert.equal(shape.corners, 6); assert.deepEqual(read(data, shape).at.map((p) => Math.round(p[2] * 10)), [0, 0, 0, 10, 10, 10]);
});

test('what moves on joints is shown a little way, from rest to rest, followers and springs too', async () => {
  fresh(); const dir = write('moving', `export default (_, k) => { const box = (x) => ({ shape: k.box(10, 10, 10, { at: [x, 0, 0] }), material: 'PLA', make: 'print' }); return { title: 'Moving', parts: { base: box(0), arm: box(20), gear: box(40), lid: box(60), coil: { ...box(80), stretch: 'press' }, top: box(100) }, joints: { swing: { type: 'hinge', moves: 'arm', at: [20, 0, 0], axis: [0, 0, 1], range: [-90, 60] }, gear: { type: 'hinge', moves: 'gear', at: [40, 0, 0], axis: [0, 0, 1], follows: { joint: 'swing', ratio: -2 } }, lid: { type: 'hinge', moves: 'lid', at: [60, 0, 0], axis: [1, 0, 0], range: [0, 100] }, press: { type: 'slide', moves: 'top', axis: [0, 0, 1], range: [-5, 5], spring: { rate: 1 } } } }; };`);
  const m = await model(dir); assert.equal(m.why, ''); const s = m.shape, data = gunzipSync(m.data); assert.equal(s.groups, 5); assert.equal(data.length, s.corners * 16 + (s.solid + s.clear) * 4 + s.groups * s.frames * 48);
  assert.deepEqual([...new Set(Array.from({ length: s.corners }, (_, i) => data[i * 16 + 6]))].sort(), [0, 1, 2, 3, 4, 5]);
  const d = await new Project(dir).build(), { of, frames } = movement(d, 110), angle = (g, f) => (Math.atan2(frames[f][g - 1][1], frames[f][g - 1][0]) * 180) / Math.PI, most = (g) => Math.max(...frames.map((_, f) => Math.abs(angle(g, f))));
  for (const g of frames.at(-1).concat(frames[0])) g.forEach((v, k) => assert.ok(Math.abs(v - IDENTITY[k]) < 1e-9)); assert.ok(most(of.arm) > 20 && most(of.arm) <= 28.01); assert.ok(frames.every((_, f) => Math.abs(angle(of.gear, f) + 2 * angle(of.arm, f)) < 1e-6));
  assert.ok(frames.every((f) => f[of.lid - 1][6] >= -1e-9), 'a lid never goes past shut'); assert.ok(frames.some((f) => f[of.coil - 1][10] < 0.9) && frames.every((f) => Math.abs(f[of.top - 1][14]) <= 4.5 + 1e-9), 'the coil is pressed with it');
});
test('a setup is kept, changed, used and removed; the one used before stays to be picked again', () => {
  fresh(); assert.deepEqual(setups(), { chosen: null, list: [] }); fs.mkdirSync(kept, { recursive: true }); fs.writeFileSync(path.join(kept, 'setup.json'), JSON.stringify({ printer: { name: 'Bambu Lab A1', size: [256, 256, 256], chamber: 'open' }, extras: [], filament: 'PLA' }));
  assert.equal(setups().chosen, 'last'); assert.equal(setups().list[0].kept, false); const id = keep({ name: ' Workshop ', printer: 'X1 Carbon', tip: 0.6, extras: ['hardened'], filament: 'PETG' });
  assert.equal(setups().list.length, 2); assert.equal(setups().chosen, 'last'); choose(id); const now = setups(); assert.equal(now.chosen, id); assert.deepEqual(now.list.map((s) => s.kept), [true, true]); assert.ok(now.list.some((s) => /A1$/.test(s.printer.name)), 'the A1 is still there'); assert.equal(now.list.find((s) => s.id === id).name, 'Workshop');
  assert.equal(JSON.parse(fs.readFileSync(path.join(kept, 'setup.json'))).filament, 'PETG', 'new designs start with it'); keep({ id, name: 'Workshop', printer: 'X1 Carbon', filament: 'ABS' }); assert.equal(setups().chosen, id); assert.equal(JSON.parse(fs.readFileSync(path.join(kept, 'setup.json'))).filament, 'ABS');
  const other = now.list.find((s) => s.id !== id).id; drop(other); assert.deepEqual(setups().list.map((s) => s.id), [id]); assert.throws(() => choose(other), /not here/);
});
test('a setup can be used for one project; what cannot work is refused', () => {
  fresh(); const dir = write('block', block()), id = keep({ printer: 'A1 mini', filament: 'PETG' }); choose(id, dir); assert.match(new Project(dir).setup.printer.name, /A1 mini/); assert.equal(projects({ root: work })[0].setup.filament, 'PETG');
  assert.throws(() => keep({ printer: 'A1 mini', filament: 'ABS' }), /cannot use ABS/); assert.throws(() => keep({ printer: 'A1', tip: 1 }), /nozzle/); assert.throws(() => keep({ printer: 'A1', extras: ['wheels'] }), /Unknown extra/); assert.equal(setups().list.length, 1);
});
test('the catalog says what each printer can use with which extras', () => {
  const { printers, filaments } = catalog(), mini = printers.find((p) => /A1 mini/.test(p.name)); assert.ok(filaments.some((f) => f.id === 'PLA')); assert.equal(mini.fits[''].PLA.ok, true); assert.equal(mini.fits[''].ABS.ok, false); assert.ok(mini.fits[''].ABS.why); assert.ok('enclosure,hardened' in mini.fits);
});
test('run by itself it answers another program, and ends with it', async () => {
  fresh(); const child = fork(path.join(import.meta.dirname, '../src/shelf.js'), [], { env: { ...process.env, HOME: root }, stdio: ['ignore', 'ignore', 'inherit', 'ipc'] }), said = (m) => new Promise((ok) => { child.once('message', ok); child.send(m); });
  assert.deepEqual(await said({ n: 1, ask: 'setups' }), { n: 1, answer: { chosen: null, list: [] } }); assert.match((await said({ n: 2, ask: 'constructor' })).failed, /No "constructor"/); assert.match((await said({ n: 3, ask: 'choose', args: { id: 'x' } })).failed, /not here/); assert.deepEqual(await said({ n: 4, ask: 'projects' }), { n: 4, answer: [] });
  const end = new Promise((ok) => child.once('exit', ok)); child.disconnect(); await end;
});
