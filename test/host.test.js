import { gunzipSync } from 'node:zlib';
// The hosted side: a server that runs no design code, and the backend the viewer carries with it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import os from 'node:os';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { loadKernel } from '../src/kernel.js';
import { backend, alone, ALSO } from '../src/web/backend.js';
import { toolbox } from '../src/toolbox.js';
import { startHost } from '../src/host.js';
import { Shown, ALSO as OURS } from '../src/hosted.js';
import { Buffer as Small, deflateSync } from '../src/web/node.js';

const example = (name) => readFileSync(new URL(`../examples/${name}/design.mjs`, import.meta.url), 'utf8');
const one = (shape, more = '') => `export default (p, k) => ({ title: 'T', parts: { a: { shape: ${shape}${more} } } });`;
// A browser reads the design from a blob. Here its text goes in the address.
const load = (code) => import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
const kernel = await loadKernel(os.tmpdir());

test('the viewer builds a design by itself and says what an agent needs to hear', async () => {
  const news = [], b = backend(kernel, load, (event) => news.push(event)), first = await b.set({ code: example('coat-hook'), setup: null });
  assert.equal(first.error, null); assert.equal(first.design.title, 'Coat hook'); assert.equal(first.rough, false); assert.deepEqual(first.design.clashes, []); assert.ok(first.plan.steps.length); assert.ok(first.bed.size);
  const r = await b.report('build'); assert.match(r.text, /^Built "Coat hook": 2 parts/); assert.doesNotMatch(r.text, /\.makeathing|design\.mjs/); assert.equal(Buffer.from(r.pictures[0], 'base64').toString('latin1', 1, 4), 'PNG');
  // A size dragged in the viewer: shown at once, checked when the hand rests, and told to the agent.
  const p = first.design.params[0], moved = await b.ask({ method: 'POST', path: '/api/values?by=me', body: JSON.stringify({ [p.id]: p.max }) }); assert.equal(moved.rough, true); assert.equal(moved.design.params[0].value, p.max);
  const again = await b.report('build'); assert.match(again.text, new RegExp(`The person changed these in the viewer: ${p.id} = ${p.max} \\(was ${p.value}\\)`)); assert.ok(news.includes('checked')); assert.equal((await b.ask({ path: '/api/state' })).rough, false);
  assert.match((await b.report('check')).text, /^Print hook/); assert.match((await b.report('plan')).text, /Filament/); const s = await b.report('stress'); assert.match(s.text, /Heavy winter coat/); assert.equal(s.pictures.length, 1);
  assert.match((await b.report('simulate')).text, /Drop a ball on it/); await assert.rejects(b.report('polish'), /no "polish"/);
  const step = await b.ask({ path: '/api/export?format=step' }); assert.equal(step.file.name, 'design.step'); assert.match(Buffer.from(step.file.data).toString('latin1', 0, 20), /ISO-10303-21/);
  assert.ok(Object.keys(await b.ask({ path: '/api/hulls' })).includes('hook')); assert.deepEqual(await b.ask({ method: 'POST', path: '/api/looks', body: JSON.stringify({ hook: { color: '#112233' } }) }), {});
  await assert.rejects(b.ask({ method: 'POST', path: '/api/save', body: '{}' }), /cannot do that/); await assert.rejects(b.ask({ method: 'POST', path: '/api/looks', body: JSON.stringify({ hook: { material: 'Cheese' } }) }), /Unknown material/);
});

test('every example builds in the viewer as it does on a computer', async () => {
  for (const name of readdirSync(new URL('../examples', import.meta.url)).filter((n) => !n.startsWith('.'))) { const s = await backend(kernel, load).set({ code: example(name) }); assert.equal(s.error, null, name); assert.deepEqual([s.design.clashes, s.design.warnings], [[], []], name); }
});

test('a hosted design is one file, and its mistakes are said plainly', async () => {
  const b = backend(kernel, load);
  for (const code of ["import fs from 'node:fs';\nexport default () => ({ parts: {} })", "export default async (p, k) => { await import('node:fs'); return { parts: { a: { shape: k.box(1, 1, 1) } } }; }"]) { const s = await b.set({ code }); assert.match(s.error, /one file/); assert.equal(s.design, null); }
  const bare = backend(toolbox(kernel.R, alone), load); assert.match((await bare.set({ code: one("await k.text('Hi', { font: 'x.ttf' })").replace('(p, k)', 'async (p, k)') })).error, /one file, with none beside it/); assert.match((await bare.set({ code: one("await k.step('a.step')").replace('(p, k)', 'async (p, k)') })).error, /need Makeathing on a computer/);
  const bad = await b.set({ code: one('k.box(10, 10, 10).fillet(40)') }); assert.match(bad.error, /OpenCascade error/); const told = await b.report('build'); assert.equal(told.failed, true); assert.match(told.text, /does not build yet/); assert.equal((await b.report('check')).failed, true);
  // The next design is none the worse for it, and a mistake after a good build keeps the good one on show.
  const good = await b.set({ code: one('k.box(30, 20, 10)'), setup: { printer: null, any: true, filament: 'PETG', extras: [], needs: [], printing: true } }); assert.equal(good.error, null); assert.equal(good.design.parts[0].material, 'PETG');
  const worse = await b.set({ code: 'export default () => ({ parts: {} })' }); assert.match(worse.error, /no parts/); assert.equal(worse.design.title, 'T'); assert.match((await b.report('build')).text, /last change did not build/);
});

test('the server shows designs, keeps what their viewers found, and runs none of it', async (t) => {
  if (!existsSync(new URL('../dist/widget.js', import.meta.url))) return t.skip('npm run build first');
  const host = await startHost({ version: '9.9.9', port: 0 }), c = new Client({ name: 'test', version: '1' }); t.after(async () => { await c.close(); await host.close(); });
  await c.connect(new StreamableHTTPClientTransport(new URL(host.mcp))); const call = (name, args = {}) => c.callTool({ name, arguments: args });
  const tools = Object.fromEntries((await c.listTools()).tools.map((q) => [q.name, q])); assert.deepEqual(Object.keys(tools), ['guide', 'setup', 'build', 'result', 'report']);
  // The viewer is found the way the standard says, and the way older apps look for it. Its own tool is kept from the agent.
  const uri = tools.build._meta.ui.resourceUri; assert.match(uri, /^ui:\/\/makeathing\/viewer-9\.9\.9-[0-9a-f]{8}\.html$/); assert.equal(tools.build._meta['openai/outputTemplate'], uri); assert.deepEqual(tools.report._meta.ui.visibility, ['app']); assert.equal(tools.guide._meta, undefined);
  const page = (await c.readResource({ uri })).contents[0]; assert.equal(page.mimeType, 'text/html;profile=mcp-app'); assert.deepEqual(page._meta.ui.csp, { connectDomains: [host.url], resourceDomains: [host.url] }); assert.match(page.text, new RegExp(`data-assets="${host.url}/assets" data-v="9\\.9\\.9-[0-9a-f]{8}"`)); assert.equal(page._meta['openai/ui'].preferredDisplayMode, 'fullscreen'); assert.ok(page.text.length < 4e5); assert.equal(page.text.match(/<\/script/g).length, 1); assert.equal((await c.readResource({ uri: 'ui://makeathing/viewer-0.0.1.html' })).contents[0].text, page.text);
  assert.match((await call('guide')).content[0].text, /^# Makeathing, hosted[\s\S]*# The guide[\s\S]*export const params/); assert.match((await call('setup')).content[0].text, /^ASK FIRST/);
  assert.match((await call('setup', { printer: 'a1', filament: 'petg' })).content[0].text, /Bambu Lab A1, 256 x 256 x 256/); const no = await call('setup', { printer: 'a1', filament: 'pc' }); assert.equal(no.isError, true); assert.match(no.content[0].text, /cannot use PC/);
  // build answers at once, with the design's text for the viewer alone.
  const code = example('coat-hook'), b = await call('build', { code, printer: 'a1', filament: 'petg', also: ['check', 'plan'] }), { id } = b.structuredContent; assert.match(b.content[0].text, new RegExp(`design ${id}`)); assert.equal(b._meta.makeathing.code, code); assert.equal(b.structuredContent.code, undefined); assert.equal(b.structuredContent.setup.printer.name, 'Bambu Lab A1'); assert.deepEqual(b.structuredContent.also, ['check', 'plan']);
  assert.match((await call('result', { id, wait: 0 })).content[0].text, /has not answered yet/); assert.equal((await call('result', { id: 'nope' })).isError, true); assert.equal((await call('build', { code, filament: 'cheese' })).isError, true);
  // The viewer reports while the agent waits: it hears the build as soon as it is in, and the rest when it asks again.
  setTimeout(() => call('report', { id, kind: 'build', text: 'Built "Coat hook"', pictures: ['aGk='] }), 300); const began = Date.now(), r = await host.shown.heard(id, 20, 0.5); assert.ok(Date.now() - began < 5000); assert.deepEqual(r.said.map(([k]) => k), ['build']); assert.deepEqual(r.missing, ['check', 'plan']);
  const again = Date.now(); await host.shown.heard(id, 1.5, 0); assert.ok(Date.now() - again > 1400, 'asking again waits'); // or it would ask over and over
  await call('report', { id, kind: 'plan', text: 'Buy: screws' }); await call('report', { id, kind: 'check', text: 'No concerns found.' }); const all = (await call('result', { id })).content; assert.deepEqual(all.map((q) => q.type), ['text', 'image', 'text', 'text']); assert.match(all[2].text, /No concerns/); assert.match(all[3].text, /screws/);
  // A build that failed ends the wait: nothing else will come.
  const f = (await call('build', { code: 'x', also: ['stress'] })).structuredContent.id; await call('report', { id: f, kind: 'build', text: 'It does not build yet.', failed: true }); { const q = (await call('result', { id: f, wait: 30 })).content.map((w) => w.text); assert.equal(q.length, 2); assert.equal(q[0], 'It does not build yet.'); assert.match(q[1], /^Not finished/); }
  // Files for the viewer, to any origin: the frame an app gives it has an address of its own.
  const wasm = await fetch(`${host.url}/assets/replicad_single.wasm?v=1`); assert.equal(wasm.headers.get('content-type'), 'application/wasm'); assert.equal(wasm.headers.get('access-control-allow-origin'), '*'); assert.ok(+wasm.headers.get('x-size') > 2e7); assert.match(wasm.headers.get('cache-control'), /immutable/); await wasm.body.cancel();
  for (const name of ['widget.js', 'worker.js', 'app.css', 'replicad_single.js']) assert.equal((await fetch(`${host.url}/assets/${name}`, { method: 'HEAD' })).status, 200); for (const bad of ['/assets/app.js', '/assets/..%2fpackage.json', '/assets/index.html', '/src/host.js']) assert.equal((await fetch(host.url + bad)).status, 404);
  // The same files through the app, in pieces, for a frame that may not reach this computer. The kernel is still the published one, byte for byte.
  for (const [name, dir] of [['worker.js', '../dist/'], ['replicad_single.wasm', '../node_modules/replicad-opencascadejs/dist/']]) { const got = []; for (let n = 0, of = 1; n < of; n++) { const q = (await c.readResource({ uri: `makeathing://files/9.9.9/${name}/${n}` })).contents[0]; of = q._meta.makeathing.pieces; assert.ok(q.blob.length < 2.1e6); got.push(Buffer.from(q.blob, 'base64')); } assert.ok(gunzipSync(Buffer.concat(got)).equals(readFileSync(new URL(dir + name, import.meta.url)))); }
  for (const bad of ['app.js/0', 'worker.js/99', 'worker.js/-1', 'worker.js/x', '..%2Fpackage.json/0']) await assert.rejects(c.readResource({ uri: `makeathing://files/9.9.9/${bad}` }));
  assert.equal((await fetch(host.mcp)).status, 405); assert.doesNotMatch(readFileSync(new URL('../dist/worker.js', import.meta.url), 'utf8').slice(0, 4e6), /OpenCASCADE|opencascade\.js/); // the kernel stays out of our files
});

test('a picture that cannot be taken as asked does not cost the build', async () => {
  const b = backend(kernel, load); await b.set({ code: one('k.box(20, 20, 20)') });
  for (const view of [{ views: ['isometric'] }, { only: ['nothing'] }]) { const r = await b.report('build', view); assert.ok(!r.failed); assert.match(r.text, /^Built "T"[\s\S]*The picture is the usual one, because: /); assert.equal(r.pictures.length, 1); }
  assert.doesNotMatch((await b.report('build', { views: ['front'] })).text, /usual one/);
});

test('a part in pieces is told where it comes apart', async () => {
  const b = backend(kernel, load), says = async (shape) => { await b.set({ code: one(shape) }); return (await b.report('build')).text; };
  assert.match(await says('k.box(40, 20, 10).fuse(k.box(10, 10, 10, { at: [0, 0, 13] }))'), /WARNING: a is 2 separate pieces: the biggest spans x -20 to 20, y -10 to 10, z 0 to 10; another spans x -5 to 5, y -5 to 5, z 13 to 23, 3 mm away from it\. Join them.*middle of the base, not a corner/);
  assert.match(await says('k.box(40, 20, 10).fuse(k.box(10, 10, 10, { at: [25, 15, 10] }))'), /only touching it/); assert.doesNotMatch(await says('k.box(40, 20, 10)'), /separate pieces/);
});

test('a forgotten hole is found between parts that are meant to touch, and a graze is not', async () => {
  const b = backend(kernel, load), says = async (jaw, screw, at = '[0, 0, -5]', joint = '') => { await b.set({ code: `export default (p, k) => ({ title: 'C', parts: { jaw: { shape: ${jaw} }, screw: { shape: ${screw}, at: ${at} } }, touching: [['jaw', 'screw']]${joint} });` }); return (await b.report('build')).text; };
  const said = await says('k.box(30, 30, 10)', 'k.cylinder(6, 24)'), mm3 = +said.match(/CLASH: jaw and screw share (\d+) mm3\. They are listed in `touching`.*Cut a hole/)[1]; assert.ok(Math.abs(mm3 - Math.PI * 90) < 12, `${mm3}`);
  assert.match(await says('k.box(30, 30, 10)', 'k.cylinder(6, 24)', '[0, -15, -5]'), /CLASH/); assert.match(await says('k.box(30, 30, 10)', 'k.cylinder(3, 24)'), /CLASH/); // half outside, and a thin one
  for (const d of [5.6, 6, 7]) assert.doesNotMatch(await says(`k.box(30, 30, 10).cut(k.cylinder(${d}, 20, { at: [0, 0, -5] }))`, 'k.cylinder(6, 24)'), /CLASH/, `hole of ${d}`); // a press fit, a close one, a loose one
  for (const turn of [0, 180]) assert.doesNotMatch(await says('k.box(26, 26, 10).cut(k.threadHole(16, 16, { pitch: 3, at: [0, 0, -3] }))', `k.thread(16, 16, { pitch: 3 }).rotate(${turn})`, '[0, 0, -3]'), /CLASH/, `thread at ${turn}`);
});

test('several shapes are all joined and all cut, and a cut that misses is told', async () => {
  const b = backend(kernel, load), made = async (shape) => { const s = await b.set({ code: one(shape) }); assert.equal(s.error, null); return s.design; }, size = async (shape) => Math.round((await made(shape)).parts[0].volume);
  const pegs = "k.box(4, 4, 20, { at: [-10, 0, 0] }), k.box(4, 4, 20, { at: [10, 0, 0] })", plate = 'k.box(40, 20, 10)';
  assert.equal(await size(`${plate}.cut(${pegs})`), 8000 - 320); assert.equal(await size(`${plate}.cut([${pegs}])`), 8000 - 320); assert.equal(await size(`${plate}.fuse(${pegs})`), 8000 + 320); assert.equal(await size(`${plate}.fuse(${pegs}, { simplify: false })`), 8000 + 320);
  assert.equal(await size('k.plate(k.drawRectangle(40, 20).cut(k.drawRectangle(4, 4).translate(-10, 0), k.drawRectangle(4, 4).translate(10, 0)), 10)'), 8000 - 320);
  for (const at of ['[0, 0, -30]', '[0, 12, 0]']) assert.match((await made(`${plate}.cut(${pegs}, k.box(4, 4, 20, { at: ${at} }))`)).warnings.join(), /^A cut took nothing away: its tool spans x -2 to 2, .*middle of the base/);
  assert.deepEqual((await made(`${plate}.cut(${pegs})`)).warnings, []); // and the one before is forgotten
  for (const bad of ["'hole'", 'undefined', '']) assert.match((await b.set({ code: one(`${plate}.cut(${bad})`) })).error, /\.cut\(\) takes solids, one or several/);
});

test('a plate runs to one side of its plane, or to both when centred', async () => {
  const b = backend(kernel, load), spans = async (options) => { const s = await b.set({ code: one(`k.plate([[0, 0], [20, 0], [20, 10], [0, 10]], 6, ${options})`) }); return s.design.parts[0].box.map((v) => v.map((q) => Math.round(q) || 0)); };
  assert.deepEqual(await spans("{ plane: 'XZ' }"), [[0, -6, 0], [20, 0, 10]]); assert.deepEqual(await spans("{ plane: 'XZ', center: true }"), [[0, -3, 0], [20, 3, 10]]);
  assert.deepEqual(await spans("{ plane: 'YZ', center: true }"), [[-3, 0, 0], [3, 20, 10]]); assert.deepEqual(await spans('{ center: true }'), [[0, 0, -3], [20, 10, 3]]);
});

test('a stress test that holds the part where the load is says so', async () => {
  // A desk clamp with a shelf for headphones, held by the shelf's own lip, then where it really sits: under the upper jaw.
  const hook = (fix) => `export default (p, k) => ({ title: 'H', parts: { h: { shape: k.box(38, 12, 82, { at: [0, -5, -50] }).fuse(k.box(38, 30, 7, { at: [0, 15, 25] })).fuse(k.box(38, 30, 12, { at: [0, -25, -50] })), make: 'print', material: 'PETG', printRotate: [0, 90, 0] } }, tests: { t: { part: 'h', fix: ${fix}, loads: [{ at: { near: [0, -36, -40], radius: 8 }, kg: 1.5 }], margin: 1 } } });`;
  const b = backend(kernel, load), says = async (fix) => { await b.set({ code: hook(fix) }); return (await b.report('stress')).text; };
  const wrong = await says("'-y'"); assert.match(wrong, /Held at x -\d.* to .*, y -40, z/); assert.match(wrong, /WARNING: the load lands right where the part is held/); assert.doesNotMatch(wrong, /slimmer/);
  const right = await says('{ box: [[-20, 4, 24], [20, 31, 26]] }'); assert.match(right, /Held at .*z 2[456]/); assert.doesNotMatch(right, /WARNING/);
});

test('a coarse stress test counts itself down and never asks for a thicker part', async () => {
  // A 3.1 mm arm with 0.3 kg at its end: a beam, so the margin is known. 45 MPa over M / W.
  const arm = (kg, t = 3.1) => `export default (p, k) => ({ title: 'Arm', parts: { arm: { shape: k.box(40, 10, 60, { at: [0, 5, 0] }).fuse(k.box(40, 80, ${t}, { at: [0, 40, 27.3] })), make: 'print', material: 'PETG', printRotate: [0, 90, 0] } }, tests: { a: { part: 'arm', fix: '-y', loads: [{ at: { box: [[-20, 74, 20], [20, 80, 40]], side: '+z' }, kg: ${kg} }], margin: 2 } } });`;
  const b = backend(kernel, load), known = 45 / ((0.3 * 9.81 * 67) / ((40 * 3.1 ** 2) / 6)); await b.set({ code: arm(0.3) }); const light = (await b.report('stress')).text, counted = +light.match(/Counted down for that, the margin is still (\d+(?:\.\d+)?)/)[1];
  assert.match(light, /^ESTIMATED PASS/); assert.match(light, /need not be thicker/); assert.ok(counted > 2 && counted < known, `${counted} against ${known}`);
  await b.set({ code: arm(6) }); assert.match((await b.report('stress')).text, /^FAIL[\s\S]*FAILS: margin/); // too much is still too much
});

test('weapons and copies of them are ruled out wherever an agent reads, and a fault is not the end', async (t) => {
  if (!existsSync(new URL('../dist/widget.js', import.meta.url))) return t.skip('npm run build first');
  const host = await startHost({ version: '9.9.9', port: 0 }), c = new Client({ name: 'test', version: '1' }); t.after(async () => { await c.close(); await host.close(); }); await c.connect(new StreamableHTTPClientTransport(new URL(host.mcp))); const call = (name, args = {}) => c.callTool({ name, arguments: args });
  const skill = (app) => readFileSync(new URL(`../plugins/${app}/skills/makeathing/SKILL.md`, import.meta.url), 'utf8');
  for (const said of [c.getInstructions(), (await c.listTools()).tools.find((q) => q.name === 'build').description, (await call('guide')).content[0].text, skill('chatgpt'), skill('codex')]) assert.match(said, /replicas, props or non-working versions/);
  const told = async (text) => { const { id } = (await call('build', { code: 'x', also: [] })).structuredContent; await call('report', { id, kind: 'build', text }); return (await call('result', { id })).content.map((q) => q.text).join('\n'); };
  for (const bad of ['BROKEN: hook is 3 separate pieces', 'CLASH: a and b share 78 mm3.', 'WARNING: a wall of 0.3 mm']) assert.match(await told(`Built "T".\n${bad}`), /Not finished: there is a fault above/);
  for (const good of ['All is well.', 'UNSURE: too coarse to be sure.']) assert.doesNotMatch(await told(`Built "T".\n${good}`), /Not finished/);
});

test('someone who calls too often is told to wait, and every tool says what it does', async (t) => {
  assert.deepEqual(OURS, ALSO); if (!existsSync(new URL('../dist/widget.js', import.meta.url))) return t.skip('npm run build first');
  const asked = [], host = await startHost({ version: '9.9.9', port: 0, allow: (who) => { asked.push(who); return who !== 'bob'; } }), c = new Client({ name: 'test', version: '1' }); t.after(async () => { await c.close(); await host.close(); }); await c.connect(new StreamableHTTPClientTransport(new URL(host.mcp)));
  const setup = (who) => c.callTool({ name: 'setup', arguments: {}, ...(who && { _meta: { 'openai/subject': who } }) }), no = await setup('bob'); assert.equal(no.isError, true); assert.match(no.content[0].text, /Wait a minute/); assert.ok(!(await setup('ann')).isError); assert.ok(!(await setup()).isError); assert.deepEqual(asked, ['bob', 'ann', undefined]);
  for (const q of (await c.listTools()).tools) assert.deepEqual([typeof q.annotations.readOnlyHint, q.annotations.destructiveHint, q.annotations.openWorldHint], ['boolean', false, false], q.name);
  // The listing keeps to OpenAI's limits, and names only tools there are.
  const { faults } = await import('../scripts/chatgpt.js'); assert.deepEqual(faults().wrong, []); const names = (await c.listTools()).tools.map((q) => q.name), cases = JSON.parse(readFileSync(new URL('../plugins/chatgpt/plugin.json', import.meta.url))).extensions['com.openai'].review.test_cases;
  for (const q of cases.positive) for (const n of q.tools_triggered.split(', ')) assert.ok(names.includes(n) && n !== 'report', n);
});

test('the privacy, terms and help pages say who is behind them', async () => {
  const { legal } = await import('../scripts/pages.js'), made = legal({ name: 'Ann & Co', address: 'Street 1', email: 'ann@example.com' }, 'https://x.y/'); assert.deepEqual(Object.keys(made), ['privacy', 'terms', 'support']);
  for (const [n, html] of Object.entries(made)) { assert.match(html, /<a href="mailto:ann@example.com">/, n); assert.doesNotMatch(html, /\{\w+\}|\*\*|\]\(/, n); assert.match(html, new RegExp(`canonical" href="https://x.y/${n}/"`)); } assert.match(made.privacy, /Ann &amp; Co, Street 1/);
});

test('designs on show are forgotten in time, and never pile up', () => {
  const s = new Shown(), first = s.add(['build']); for (let i = 0; i < 450; i++) s.add(['build']); assert.ok(s.all.size <= 400); assert.throws(() => s.get(first), /no design/); assert.throws(() => s.tell(first, 'build', { text: '' }), /no design/);
  // Pictures are the heavy part: the newest design keeps its own, whatever the others held.
  const big = 'x'.repeat(2e6), heavy = new Shown(), ids = Array.from({ length: 80 }, () => { const id = heavy.add(['build']); heavy.tell(id, 'build', { text: 'Built', pictures: [big] }); return id; }); assert.ok(heavy.all.size < 70); assert.equal(heavy.get(ids.at(-1)).said.get('build').pictures[0].length, 2e6); assert.throws(() => heavy.get(ids[0]), /no design/);
});

test('the browser\'s stand-ins for Node do what Node does', () => {
  const b = Small.concat([Small.from('IHDR'), Small.from([1, 2, 3]), Small.alloc(4)]); b.writeUInt32BE(0xdeadbeef, 7); assert.deepEqual([...b], [...Buffer.concat([Buffer.from('IHDR'), Buffer.from([1, 2, 3]), Buffer.from([0xde, 0xad, 0xbe, 0xef])])]);
  assert.equal(b.toString('base64'), Buffer.from(b).toString('base64')); const f = new Float32Array([1.5, -2]), view = Small.from(f.buffer, 4, 4), to = Small.alloc(6); view.copy(to, 1); assert.deepEqual([...to], [0, ...Buffer.from(f.buffer, 4, 4), 0]);
  assert.equal(Small.from(new Uint8Array(70000).fill(65)).toString('base64').length, Buffer.alloc(70000, 65).toString('base64').length); assert.deepEqual([...deflateSync(new Uint8Array([1, 2, 3])).subarray(0, 1)], [0x78]);
});
