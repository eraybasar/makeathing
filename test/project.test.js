import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, existsSync, readFileSync, realpathSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { Project } from '../src/project.js';
import { serve, share } from '../src/server.js';
import { cutList, chain } from '../src/files.js';

const make = (source) => new Project(realpathSync(mkdtempSync(path.join(os.tmpdir(), 'makeathing-')))).create(source);
const one = (shape, more = '') => `export default (p, k) => ({ title: 'T', parts: { a: { shape: ${shape}${more} } } });`;
const near = (a, b, t, what) => assert.ok(Math.abs(a - b) <= t, `${what}: ${a}, expected ${b}`);

test('volume, mass and placement are exact', { concurrency: true }, async () => {
  const d = await make(one("k.box(10, 20, 30), material: 'PLA', rotate: [0, 90, 0], at: [5, 0, 0]")).build();
  near(d.parts[0].volume, 6000, 0.01, 'volume'); near(d.parts[0].mass, 7.44, 0.001, 'mass');
  const m = d.instances[0].matrix; near(m[0] * 0 + m[8] * 30 + m[12], 35, 1e-9, 'top of the box points along x');
});

test('clashes are found at rest and through a joint', async () => {
  const p = make(`export default (p, k) => ({ parts: { a: { shape: k.box(10, 10, 10) }, b: { shape: k.box(10, 10, 10), at: [9, 0, 0] }, c: { shape: k.box(4, 4, 30), at: [40, 0, 0] } },
    joints: { s: { type: 'slide', moves: 'c', axis: [-1, 0, 0], range: [0, 40] } } });`);
  const d = await p.check(); near(d.clashes[0].volume, 100, 0.01, 'overlap'); assert.ok(d.swept.some((c) => c.joint === 's' && c.b === 'c'));
});

test('design code cannot reach files, programs, the network or other modules', async () => {
  const secret = path.join(mkdtempSync(path.join(os.tmpdir(), 'secret-')), 's.txt'); writeFileSync(secret, 'hidden');
  const fails = [`import fs from 'node:fs'; ${one('k.box(1,1,1)')}`, `const f = await import('node:fs'); ${one('k.box(1,1,1)')}`, `import x from '${secret}'; ${one('k.box(1,1,1)')}`, `await fetch('http://127.0.0.1:1'); ${one('k.box(1,1,1)')}`, `process.exit(0); ${one('k.box(1,1,1)')}`, one("await k.stl('../x.stl')").replace('(p, k)', 'async (p, k)')];
  await Promise.all(fails.map((s) => assert.rejects(make(s).build(), undefined, s.slice(0, 40))));
});

test('an endless loop is stopped', async () => { const { run } = await import('../src/run.js'); await assert.rejects(run(make(`export default () => { for (;;); };`).dir, { op: 'build' }, { timeout: 1500 }), /Stopped/); });

test('errors say what went wrong and where', async () => {
  await assert.rejects(make(`export default (p, k) => {\n  const a = k.box(1, 1, 1);\n  return a.nothing();\n};`).build(), /line 3/);
  await assert.rejects(make(one("k.box(10,10,10), material: 'Cheese'")).build(), /Unknown material/);
});

test('exports hold the right geometry', async () => {
  const p = make(`export default (p, k) => ({ parts: { a: { shape: k.box(40, 20, 5).cut(k.cylinder(6, 9, { at: [0, 0, -2] })), make: 'print' }, l: { shape: k.box(30, 30, 3), make: 'laser' } } });`);
  const [step, stl, mf, dxf] = await Promise.all(['step', 'stl', '3mf', 'dxf'].map((f) => p.export(f)));
  assert.match(Buffer.from(step[0].data).toString().slice(0, 20), /ISO-10303-21/);
  const v = new DataView(stl[0].data.buffer), n = v.getUint32(80, true); let volume = 0;
  for (let i = 0; i < n; i++) { const c = Array.from({ length: 9 }, (_, k) => v.getFloat32(84 + i * 50 + 12 + k * 4, true)); volume += (c[0] * (c[4] * c[8] - c[5] * c[7]) - c[1] * (c[3] * c[8] - c[5] * c[6]) + c[2] * (c[3] * c[7] - c[4] * c[6])) / 6; }
  near(volume, 4000 - Math.PI * 9 * 5, 3, 'STL volume');
  const model = strFromU8(unzipSync(mf[0].data)['3D/3dmodel.model']); assert.match(model, /unit="millimeter"/);
  const edges = {}; for (const [, a, b, c] of model.matchAll(/v1="(\d+)" v2="(\d+)" v3="(\d+)"/g)) for (const [x, y] of [[a, b], [b, c], [c, a]]) edges[`${x},${y}`] = (edges[`${x},${y}`] ?? 0) + 1;
  for (const e of Object.keys(edges)) assert.equal(edges[e.split(',').reverse().join()], 1, '3MF surface is closed');
  assert.equal((Buffer.from(dxf[0].data).toString().match(/\nLINE\n/g) ?? []).length, 4);
});

test('STEP goes out and comes back the same', async () => {
  const p = make(one('k.box(20, 20, 10).fillet(2)')), [f] = await p.export('step'), before = (await p.build()).parts[0].volume; writeFileSync(path.join(p.dir, 'in.step'), f.data);
  writeFileSync(path.join(p.dir, 'design.mjs'), one("await k.step('in.step')").replace('(p, k)', 'async (p, k)')); near((await p.build()).parts[0].volume, before, 0.01, 'volume');
});

test('physics: a broad block stands, a leaning one falls, a joint obeys its range', async () => {
  const stand = make(one('k.box(40, 40, 40)')), fall = make(one('k.box(10, 10, 60).cut(k.box(8, 20, 20, { at: [3, 0, 0] })).fuse(k.box(40, 10, 10, { at: [15, 0, 50] }))'));
  const lid = make(`export default (p, k) => ({ parts: { a: { shape: k.box(60, 60, 20) }, l: { shape: k.box(10, 40, 4), at: [0, 0, 22] } }, joints: { h: { type: 'hinge', moves: 'l', at: [0, -20, 24], axis: [1, 0, 0], range: [0, 50] } }, scenes: { o: { drive: { h: { to: 200 } }, expect: [{ joint: 'h', min: 45, max: 55 }], seconds: 3 } } });`);
  const [a, b, c] = await Promise.all([stand, fall, lid].map((p) => p.simulate())); assert.equal(a[0].verdict, 'estimated pass'); assert.equal(b[0].verdict, 'fail'); assert.equal(c[0].verdict, 'estimated pass', JSON.stringify(c[0].checks));
});

test('versions restore files and sizes, and keep what was there', async () => {
  const p = make(); p.commit('one'); p.setValues({ size: 60 }); p.commit('two'); assert.equal(p.commit().unchanged, true);
  writeFileSync(path.join(p.dir, 'extra.mjs'), 'export const a = 1;'); p.restore(1);
  assert.deepEqual(p.values, {}); assert.ok(!existsSync(path.join(p.dir, 'extra.mjs'))); p.restore(3); assert.ok(existsSync(path.join(p.dir, 'extra.mjs'))); assert.equal(p.values.size, 60);
});

test('the viewer answers only its own page', async (t) => {
  const p = make(), s = await serve(p, { port: 4990 }); t.after(() => s.close()); const port = new URL(s.url).port;
  const ask = (method, headers, at = '/api/feedback') => new Promise((ok) => { const r = http.request({ port, host: '127.0.0.1', method, path: at, headers }, (q) => { q.resume(); ok(q.statusCode); }); r.end(method === 'POST' ? '{"text":"hi"}' : undefined); });
  assert.equal(await ask('GET', { host: 'evil.example' }, '/api/state'), 403); assert.equal(await ask('POST', { origin: 'http://evil.example', 'x-makeathing': '1' }), 403); assert.equal(await ask('POST', { origin: s.url }), 403);
  assert.equal(await ask('POST', { origin: s.url, 'x-makeathing': '1' }), 200); assert.equal(p.feedback()[0].text, 'hi'); assert.equal(await ask('GET', {}, '/../package.json'), 404);
});

test('the shared page is one file and cannot be broken out of', async () => {
  const page = await share(make(`export default (p, k) => ({ title: '</script><script>alert(1)</script>', parts: { a: { shape: k.box(9, 9, 9) } } });`));
  assert.ok(!page.includes('</script><script>alert')); assert.ok(!/<(script|link)[^>]+(src|href)=/.test(page.slice(0, 3000)));
});

test('boards are cut without waste or overlap, and outlines close', () => {
  const part = (id, l, count) => ({ id, label: id, make: 'saw', material: 'Pine', count, box: [[0, 0, 0], [l, 70, 18]] }), [g] = cutList({ parts: [part('a', 1000, 3), part('b', 380, 2), part('c', 3000, 1)] });
  assert.equal(g.boards.length, 2); assert.equal(g.tooLong.length, 1); for (const b of g.boards) assert.ok(b.cuts.reduce((s, c) => s + c.length + 3, 0) <= 2403);
  assert.equal(chain([[[0, 0], [1, 0]], [[1, 1], [1, 0]], [[1, 1], [0, 0]]]).length, 1);
});

test('any MCP client can design something', async (t) => {
  const dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'makeathing-mcp-'))), c = new Client({ name: 'test', version: '1' }); t.after(() => c.close());
  await c.connect(new StdioClientTransport({ command: process.execPath, args: [new URL('../bin/makeathing.js', import.meta.url).pathname, 'mcp'], stderr: 'ignore' }));
  const call = (name, args = {}) => c.callTool({ name, arguments: args });
  assert.match((await call('guide')).content[0].text, /design\.mjs/); assert.match((await call('open', { dir })).content[0].text, /http:\/\/127/);
  await call('write', { content: one("k.box(30, 30, 10), material: 'Oak', make: 'saw'") }); const b = await call('build');
  assert.match(b.content[0].text, /30 x 30 x 10 mm/); assert.equal(b.content[1].type, 'image'); assert.equal(Buffer.from(b.content[1].data, 'base64').toString('latin1', 1, 4), 'PNG');
  assert.equal((await call('write', { file: '../x.mjs', content: '' })).isError, true); const e = await call('export', { format: 'stl' }); assert.ok(existsSync(e.content[0].text.split(' (')[0])); assert.match((await call('version', { action: 'save', title: 'x' })).content[0].text, /v1/);
});

test('examples still work with every size at its limits', async () => {
  await Promise.all(['coat-hook', 'windmill', 'side-table'].flatMap((n) => ['min', 'max'].map(async (end) => {
    const { run } = await import('../src/run.js'), dir = new URL(`../examples/${n}`, import.meta.url).pathname, { params } = await run(dir, { op: 'build' });
    const d = await run(dir, { op: 'check', values: Object.fromEntries(params.map((p) => [p.id, p[end]])) }); assert.deepEqual([d.clashes, d.swept, d.warnings], [[], [], []], `${n} at ${end}`);
  })));
});

test('every example builds without clashes or warnings, and passes its own tests', async () => {
  await Promise.all(['coat-hook', 'windmill', 'side-table'].map(async (n) => {
    const p = new Project(new URL(`../examples/${n}`, import.meta.url).pathname), d = await p.check(); assert.deepEqual([d.clashes, d.swept, d.warnings], [[], [], []], n);
    for (const s of await p.simulate()) assert.equal(s.verdict, 'estimated pass', `${n}: ${s.title}`); for (const t of Object.keys(d.tests)) assert.equal((await p.stress(t)).verdict, 'estimated pass', `${n}: ${t}`);
  }));
});

test('a design from when this was called Partwright keeps its values', async () => {
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path'), { Project } = await import('../src/project.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'makeathing-old-')); fs.mkdirSync(path.join(dir, '.partwright')); fs.writeFileSync(path.join(dir, '.partwright', 'values.json'), '{"wide":7}');
  const p = new Project(dir); assert.equal(fs.readFileSync(path.join(p.home, 'values.json'), 'utf8'), '{"wide":7}'); assert.equal(path.basename(p.home), '.makeathing'); assert.ok(!fs.existsSync(path.join(dir, '.partwright')));
});

test('new starts from an example, and says which there are', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'makeathing-from-')), cli = (...a) => spawnSync(process.execPath, [path.resolve('bin/makeathing.js'), 'new', path.join(dir, 'a'), ...a], { encoding: 'utf8' });
  const no = cli('--from', '../src'); assert.equal(no.status, 1); assert.match(no.stderr, /windmill/); assert.equal(existsSync(path.join(dir, 'a', 'design.mjs')), false);
  assert.equal(cli('--from', 'windmill').status, 0); assert.equal(readFileSync(path.join(dir, 'a', 'design.mjs'), 'utf8'), readFileSync('examples/windmill/design.mjs', 'utf8'));
  rmSync(dir, { recursive: true, force: true });
});
