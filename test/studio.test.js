// The Studio's server: what it answers, whom it answers, and what happens to a new project.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

// Projects and printers are kept in the home folder, so these get one of their own before anything looks there.
const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'studio-'))); process.env.HOME = process.env.USERPROFILE = home; test.after(() => fs.rmSync(home, { recursive: true, force: true }));
const { freshFolder, studio, task } = await import('../src/studio-page.js');

const run = async (t, options) => { const s = await studio({ port: 0, ...options }); t.after(() => s.close()); return s.url; };
const ask = async (url, what, args = {}, headers = { origin: url, 'x-makeathing': '1' }) => { const r = await fetch(`${url}/api/${what}`, { method: 'POST', headers, body: JSON.stringify(args) }); return { status: r.status, answer: r.status === 403 || r.status === 404 ? null : await r.json() }; };
const raw = (url, options) => new Promise((ok, no) => http.request(url, options, (r) => { r.resume(); ok(r.statusCode); }).on('error', no).end());

test('a new folder is called after what was said, and never takes one that is there', () => {
  const root = path.join(home, 'names'), name = (s) => path.basename(freshFolder(s, root));
  assert.equal(name('A small tray for my keys, please'), 'a-small-tray-for-my'); assert.equal(name('A small tray for my keys'), 'a-small-tray-for-my-2');
  assert.equal(name('Ein Haken für Töpfe'), 'ein-haken-fur-topfe'); assert.equal(name('../../etc'), 'etc'); assert.match(name('花瓶'), /^\d{4}-\d\d-\d\d$/);
});
test('the agent is told the folder, in quotes where needed, and what to make', () => {
  const t = task("/a b/it's", '  A hook \n'); assert.match(t, /'\/a b\/it'\\''s'/); assert.match(t, /What to make: A hook$/);
});
test('without anything to start agents, New makes the project and gives the words for one', async (t) => {
  const url = await run(t), { answer } = await ask(url, 'start', { said: 'A pen holder' });
  assert.equal(answer.folder, path.join(home, 'Makeathing/a-pen-holder')); assert.ok(fs.existsSync(path.join(answer.folder, 'design.mjs'))); assert.match(answer.task, /What to make: A pen holder$/);
  const [p] = (await ask(url, 'projects')).answer.filter((x) => x.folder === answer.folder); assert.equal(p.name, 'A pen holder'); assert.deepEqual((await ask(url, 'agents')).answer, []);
  assert.equal((await ask(url, 'start', { said: ' ' })).status, 400);
});
test('New goes to the agent picked, or to the first when that one is gone', async (t) => {
  const got = [], host = { agents: async () => [{ id: 'one', name: 'One' }, { id: 'two', name: 'Two' }], start: async (x) => { got.push(x); }, chat: async (x) => { got.push(x); } }, url = await run(t, { host });
  const { answer } = await ask(url, 'start', { said: 'A door stop', agent: 'two' }); await ask(url, 'start', { said: 'A door stop', agent: 'gone' }); await ask(url, 'chat', { folder: answer.folder });
  assert.deepEqual(got.map((g) => g.agent), ['two', 'one', undefined]); assert.equal(got[0].folder, answer.folder); assert.equal(got[2].folder, answer.folder); assert.equal(answer.task, undefined);
});
test('when the agent cannot start, it says so and where the project is', async (t) => {
  const url = await run(t, { host: { agents: async () => [{ id: 'one', name: 'One' }], start: async () => { throw new Error('No room.'); } } }), { status, answer } = await ask(url, 'start', { said: 'A shelf pin' });
  assert.equal(status, 400); assert.match(answer.error, /^No room\. The project was made in .*a-shelf-pin\.$/);
});
test('printers are kept and dropped', async (t) => {
  const url = await run(t), all = (await ask(url, 'catalog')).answer; assert.ok(JSON.stringify(all).includes('Bambu Lab')); const printer = all.printers.find((p) => p.short === 'P2S'); await ask(url, 'keep', { printer, filament: 'PLA' });
  const [mine] = (await ask(url, 'setups')).answer.list; assert.equal(mine.filament, 'PLA'); await ask(url, 'drop', { id: mine.id }); assert.deepEqual((await ask(url, 'setups')).answer.list, []);
});
test('it asks after printers on the network, and says why one cannot be reached', async (t) => {
  const url = await run(t); assert.deepEqual((await ask(url, 'links')).answer, []); assert.equal((await ask(url, 'called', { folder: '/nowhere' })).answer, null);
  const { status, answer } = await ask(url, 'link', { host: '', serial: 'X', code: '1', name: '', printer: 'Bambu Lab A1' }); assert.equal(status, 400); assert.ok(answer.error.length > 5); assert.equal((await ask(url, 'picture', { serial: 'X' })).status, 400);
});
test('it opens a project in its viewer, and tells who can send its comments on', async (t) => {
  const seen = [], url = await run(t, { host: { agents: async () => [], opened: (x) => seen.push(x.folder) } }), { answer: { folder } } = await ask(url, 'start', { said: 'A coaster' }), { answer } = await ask(url, 'view', { folder });
  assert.match(answer.url, /^http:\/\/127\.0\.0\.1:\d+/); assert.equal(answer.agents, false); assert.deepEqual(seen, [folder]); assert.equal((await fetch(answer.url)).status, 200);
  const other = path.join(home, 'elsewhere'); fs.mkdirSync(other); for (const what of ['view', 'chat', 'model']) assert.equal((await ask(url, what, { folder: other })).status, 400, `${what} of a folder not listed`);
});
test('answers only this machine and its own page', async (t) => {
  const url = await run(t), own = { origin: url, 'x-makeathing': '1' };
  assert.equal((await ask(url, 'projects', {}, { ...own, origin: 'http://example.com' })).status, 403); assert.equal((await ask(url, 'projects', {}, { origin: url })).status, 403); assert.equal(await raw(url, { headers: { host: 'example.com' } }), 403);
  assert.equal((await ask(url, 'toString')).status, 404); assert.equal(await raw(`${url}/../package.json`), 404);
  const page = await fetch(url); assert.equal(page.status, 200); assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/);
});
