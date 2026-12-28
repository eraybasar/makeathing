// The hosted server as it runs on Cloudflare, on Cloudflare's own engine. Needs `npm run cloud` first, and skips without it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const root = new URL('../', import.meta.url), free = () => new Promise((ok) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });

test('Cloudflare serves the viewer, keeps what it found, and holds no engine', async (t) => {
  if (!existsSync(new URL('cloud/server/worker.js', root))) return t.skip('npm run cloud first');
  const text = readFileSync(new URL('cloud/server/worker.js', root), 'utf8'); assert.ok(statSync(new URL('cloud/server/worker.js', root)).size < 2e6); assert.doesNotMatch(text, /rapier|opencascade\.js|new Worker\(/i); // nothing in it could build a design
  const port = await free(), url = `http://localhost:${port}`, dev = spawn(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'dev', '--port', port, '--inspector-port', await free(), '--persist-to', `${process.env.TMPDIR ?? '/tmp'}/makeathing-cloud-${port}`, '--var', `ORIGIN:${url}`, '--var', 'OPENAI_APPS_CHALLENGE:abc-123'], { cwd: root, stdio: 'ignore', env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' } });
  const c = new Client({ name: 'test', version: '1' }); t.after(async () => { await c.close(); dev.kill(); });
  for (let n = 0; ; n++) { try { if ((await fetch(url)).ok) break; } catch { /* still starting */ } assert.ok(n < 60, 'it did not start'); await new Promise((ok) => setTimeout(ok, 500)); }
  await c.connect(new StreamableHTTPClientTransport(new URL(`${url}/mcp`))); const call = (name, args = {}, who = 'ann') => c.callTool({ name, arguments: args, _meta: { 'openai/subject': who } });
  for (const q of (await c.listTools()).tools) for (const h of ['readOnlyHint', 'destructiveHint', 'openWorldHint']) assert.equal(typeof q.annotations[h], 'boolean', `${q.name} ${h}`);
  assert.match((await call('guide')).content[0].text, /Never design weapons[\s\S]*# The guide/); assert.match((await call('setup', { printer: 'a1', filament: 'petg' })).content[0].text, /Bambu Lab A1/);
  // One design: the viewer reports while the agent waits, with pictures as large as they get.
  const { id } = (await call('build', { code: 'x', also: ['check'] })).structuredContent, big = 'x'.repeat(1.9e6), waits = call('result', { id, wait: 20 }); await call('report', { id, kind: 'check', text: 'No concerns found.' }); await call('report', { id, kind: 'build', text: 'Built', pictures: [big] });
  const r = await waits; assert.deepEqual(r.content.map((q) => q.type), ['text', 'image', 'text']); assert.equal(r.content[1].data.length, big.length);
  const none = await call('result', { id: 'nope', wait: 0 }); assert.equal(none.isError, true); assert.match(none.content[0].text, /no design "nope" here any more/); assert.equal((await call('report', { id: 'nope', kind: 'build', text: 'x' })).isError, true);
  // The viewer's files, whole and in pieces, for any origin.
  for (const name of ['widget.js', 'worker.js', 'app.css', 'replicad_single.js', 'replicad_single.wasm']) { const f = await fetch(`${url}/assets/${name}?v=1`), h = f.headers; assert.equal(f.status, 200); assert.equal(h.get('access-control-allow-origin'), '*'); assert.equal(+h.get('x-size'), (await f.arrayBuffer()).byteLength, name); assert.match(h.get('cache-control'), /^public, max-age=31536000, immutable$/); if (name.endsWith('wasm')) assert.equal(h.get('content-type'), 'application/wasm'); }
  const got = []; for (let n = 0, of = 1; n < of; n++) { const q = (await c.readResource({ uri: `makeathing://files/1/worker.js/${n}` })).contents[0]; of = q._meta.makeathing.pieces; got.push(Buffer.from(q.blob, 'base64')); } assert.ok(gunzipSync(Buffer.concat(got)).equals(readFileSync(new URL('dist/worker.js', root)))); await assert.rejects(c.readResource({ uri: 'makeathing://files/1/worker.js/99' }));
  assert.equal(await (await fetch(`${url}/.well-known/openai-apps-challenge`)).text(), 'abc-123'); assert.equal((await fetch(`${url}/mcp`)).status, 405); assert.equal((await fetch(`${url}/package.json`)).status, 404);
  // One person who calls too often is held back, and nobody else.
  let held = 0; for (let n = 0; n < 130 && !held; n++) if ((await call('setup', {}, 'bob')).isError) held = n; assert.ok(held >= 60, `held after ${held}`); assert.equal((await call('setup', {}, 'cy')).isError, undefined);
});
