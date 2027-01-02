// The Herdr plugin's own logic. Herdr itself is not needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { agentFor, claim, clean, command, due, find, prompt, running, screen } from '../plugins/herdr/lib.mjs';
import { EventEmitter } from 'node:events';
import { draws, frame, read } from '../plugins/herdr/screen3d.mjs';
import { serve } from '../plugins/herdr/studio.mjs';

const room = (t) => { const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'herdr-'))); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const put = (dir, text = 'export default () => ({ parts: {} });', at) => { fs.mkdirSync(dir, { recursive: true }); const f = path.join(dir, 'design.mjs'); fs.writeFileSync(f, text); if (at) fs.utimesSync(f, at, at); return dir; };

test('finds the design here or above before one below', (t) => {
  const d = room(t), lamp = put(path.join(d, 'lamp')); fs.mkdirSync(path.join(lamp, 'notes')); put(path.join(lamp, 'notes', 'old'));
  assert.equal(find(lamp), lamp); assert.equal(find(path.join(lamp, 'notes')), lamp);
});
test('below, takes the design changed last, and skips hidden and installed folders', (t) => {
  const d = room(t); put(path.join(d, 'hook'), undefined, 1000); const stand = put(path.join(d, 'things/stand'), undefined, 2000); put(path.join(d, 'node_modules/x')); put(path.join(d, '.git/x')); put(path.join(d, 'a/b/deep'));
  assert.equal(find(d), stand);
});
test('leaves a home folder alone, and a design.mjs that is no design', (t) => {
  const d = room(t); put(d); put(path.join(d, 'lamp')); assert.equal(find(d, d), null); assert.equal(find(path.dirname(d), d), null); assert.equal(find(path.join(d, 'lamp'), d), path.join(d, 'lamp'));
  fs.mkdirSync(path.join(d, 'empty')); assert.equal(find(path.join(d, 'empty'), d), null, 'does not climb into it');
  const site = room(t); put(site, 'export const colours = {};'); assert.equal(find(site), null);
});
test('uses a running viewer only when it is on this machine and serves this folder', async (t) => {
  const d = room(t); let dir = d; const s = http.createServer((q, r) => r.end(JSON.stringify({ dir }))); await new Promise((ok) => s.listen(0, '127.0.0.1', ok)); t.after(() => s.close());
  const save = (url) => { fs.mkdirSync(path.join(d, '.makeathing'), { recursive: true }); fs.writeFileSync(path.join(d, '.makeathing/server.json'), JSON.stringify({ url, pid: 1 })); }, { port } = s.address();
  assert.equal(await running(d), null); save(`http://127.0.0.1:${port}`); assert.equal((await running(d)).url, `http://127.0.0.1:${port}`);
  save(`http://127.0.0.1:${port}/x`); assert.equal(await running(d), null); save(`http://localhost.example:${port}`); assert.equal(await running(d), null);
  save(`http://127.0.0.1:${port}`); dir = os.tmpdir(); assert.equal(await running(d), null);
});
test('runs the Makeathing they named, then the copy it is linked from, then an installed one, then npm\'s', (t) => {
  const d = room(t); assert.deepEqual(command({ PATH: d }, d), ['npx', '-y', 'makeathing']); fs.writeFileSync(path.join(d, 'makeathing'), '', { mode: 0o755 }); assert.deepEqual(command({ PATH: d }, d), ['makeathing']);
  fs.mkdirSync(path.join(d, 'node_modules')); fs.mkdirSync(path.join(d, 'dist')); fs.writeFileSync(path.join(d, 'dist/studio.js'), ''); assert.deepEqual(command({ PATH: d }, d), [process.execPath, path.join(d, 'bin/makeathing.js')]);
  assert.deepEqual(command({ PATH: d, MAKEATHING_BIN: '/x/makeathing.js' }, d), [process.execPath, '/x/makeathing.js']);
});
test('picks the agent it was opened from, else the only one near, never a guess', () => {
  const p = (pane_id, tab_id, agent) => ({ pane_id, tab_id, workspace_id: 'w', agent }), own = p('me', 't1');
  assert.equal(agentFor([own, p('a', 't1', 'claude'), p('b', 't1', 'codex')], 'me', 'b').pane_id, 'b');
  assert.equal(agentFor([own, p('a', 't1', 'claude'), p('b', 't2', 'codex')], 'me', 'shell').pane_id, 'a');
  assert.equal(agentFor([own, p('b', 't2', 'codex')], 'me').pane_id, 'b');
  assert.equal(agentFor([own, p('a', 't1', 'claude'), p('b', 't1', 'codex')], 'me'), null);
});
test('passes on new open comments once, and older ones only when asked', () => {
  const f = (id, status = 'open') => ({ id, status }), list = [f('old'), f('sent'), f('new'), f('done', 'done')], known = { sent: new Set(['sent']), old: new Set(['old']) }, ids = (l) => l.map((x) => x.id);
  assert.deepEqual(ids(due(list, known)), ['new']); assert.deepEqual(ids(due(list, { ...known, all: true })), ['old', 'new']);
});
test('a comment or title cannot press keys, and a path is quoted for the shell', () => {
  assert.equal(clean('a\r\n\x1b[2Jb\u202e c'), 'a [2Jb c');
  const text = prompt([{ id: '1', text: 'thicker\n\x03', parts: ['lip'] }], "/x/it's $(here)", ['npx', '-y', 'makeathing']);
  assert.ok(!/\p{Cc}/u.test(text)); assert.ok(text.includes('[1] on lip: "thicker"')); assert.ok(text.includes(`npx -y makeathing feedback '/x/it'\\''s $(here)'`));
});
test('the pane fits its width and says what matters', () => {
  const say = (s, w) => screen({ folder: '/d/stand', parts: 1, clashes: 0, ...s }, w).map(([, t]) => t);
  assert.equal(say({ phase: 'ready' })[0], 'stand: 1 part, no overlaps'); assert.match(say({ phase: 'ready', clashes: 2, title: 'Lamp' })[0], /^Lamp: 1 part, 2 overlaps/);
  assert.deepEqual(say({ phase: 'ready', error: 'boom' }).slice(0, 2), ['stand: The build failed', 'boom']); assert.match(say({ phase: 'ready', agent: 'claude', waiting: 2 })[2], /^2 comments for claude/);
  assert.ok(say({ phase: 'ready', title: 'x'.repeat(99) }, 30).every((l) => l.length < 30));
});
test('a picture goes to the terminal whole, by text or by file, and takes the place of the last', () => {
  const data = 'A'.repeat(9000), text = frame(data, 0, 80, 24); assert.equal([...text.matchAll(/m=[01];([^\x1b]*)/g)].map((m) => m[1]).join(''), data); assert.equal(text.match(/m=0;/g).length, 1);
  assert.match(text, /i=7100.*a=d,d=I,i=7101/s); assert.match(frame(data, 1, 80, 24), /i=7101.*a=d,d=I,i=7100/s);
  const file = frame('', 0, 80, 24, '/tmp/x'); assert.ok(file.includes(`t=t,`) && file.includes(Buffer.from('/tmp/x').toString('base64')));
});
test('the mouse and keys reach the page where they were meant', () => {
  const calls = read('\x1b[<0;10;20M\x1b[<32;12;20M\x1b[<0;12;20m\x1b[<65;5;5Ma\x1b[A', (x, y) => ({ x, y }));
  assert.deepEqual(calls.slice(0, 4).map((c) => [c.mouse.type, c.mouse.x, c.mouse.y]), [['mousePressed', 10, 20], ['mouseMoved', 12, 20], ['mouseReleased', 12, 20], ['mouseWheel', 5, 5]]);
  assert.equal(calls[1].mouse.button, 'left'); assert.equal(calls[3].mouse.deltaY, 40); assert.deepEqual(calls.slice(4), [{ key: 'a' }, { key: '\x1b[A' }]);
});

test('a terminal shows pictures only when it says so, and in terminal Herdr tells its size', async () => {
  const says = (answer) => { const input = Object.assign(new EventEmitter(), { isTTY: true, setRawMode() {}, resume() {}, pause() {} }); return draws(input, { isTTY: true, write: () => setImmediate(() => input.emit('data', answer)) }); };
  assert.equal(await says('\x1b_Gi=7098;OK\x1b\\\x1b[4;990;1557t\x1b[?62;22c'), true); assert.equal(await says('\x1b_Gi=7098;OK\x1b\\\x1b[4;0;0t\x1b[?62;22c'), true, 'a new tab in the Herdr app'); assert.equal(await says('\x1b[?62;22c'), false); assert.equal(await draws({ isTTY: false }, {}), false);
  // Terminal Herdr says yes with its pictures off, but then without a size. With them on it says yes for Apple's Terminal too, which has none.
  const { HERDR_PANE_ID: pane, TERM_PROGRAM: name } = process.env; Object.assign(process.env, { HERDR_PANE_ID: 'w1:p1', TERM_PROGRAM: 'ghostty' });
  try { assert.equal(await says('\x1b_Gi=7098;OK\x1b\\\x1b[?62;22c'), false, 'Herdr with pictures off'); process.env.TERM_PROGRAM = 'Apple_Terminal'; assert.equal(await says('\x1b_Gi=7098;OK\x1b\\\x1b[4;990;1557t\x1b[?62;22c'), false); } finally { for (const [k, v] of Object.entries({ HERDR_PANE_ID: pane, TERM_PROGRAM: name })) if (v === undefined) delete process.env[k]; else process.env[k] = v; }
});
test('the Studio starts, and an older Makeathing is told apart', async (t) => {
  const d = room(t), as = (text) => { const f = path.join(d, `${Math.random()}.mjs`); fs.writeFileSync(f, text); const s = serve([process.execPath, f], d); t.after(() => s.child.kill()); return s.ready; };
  assert.equal(await as("console.log('Studio: http://127.0.0.1:4891'); setInterval(() => {}, 1000);"), 'http://127.0.0.1:4891');
  await assert.rejects(as("console.error('Unknown command \"studio\".'); process.exit(1);"), /too old for the Studio/); await assert.rejects(as("console.error('No space left'); process.exit(1);"), /No space left/);
});
test('an agent gets its pane beside the Studio, later ones below, and Chat finds it again', async (t) => {
  const d = room(t), log = path.join(d, 'log'), bin = path.join(d, 'herdr'), keep = { ...process.env }; t.after(() => { process.env = keep; });
  // A stand-in for Herdr: it writes down what it is asked, and knows the panes it split.
  fs.writeFileSync(bin, `#!${process.execPath}
const fs = require('fs'), a = process.argv.slice(2), log = ${JSON.stringify(log)}, all = () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\\n').map((l) => JSON.parse(l)) : []), splits = () => all().filter((x) => x[1] === 'split');
fs.appendFileSync(log, JSON.stringify(a) + '\\n'); const at = (x, k) => x[x.indexOf(k) + 1];
console.log(JSON.stringify({ result: a[1] === 'list' ? { panes: [{ pane_id: 'p0', tab_id: 't1' }, ...splits().map((x, i) => ({ pane_id: 'p' + (i + 1), tab_id: 't1', agent: 'claude', agent_status: 'idle', cwd: at(x, '--cwd') }))] } : a[1] === 'split' ? { pane: { pane_id: 'p' + splits().length } } : {} }));
`, { mode: 0o755 });
  Object.assign(process.env, { HERDR_PANE_ID: 'p0', HERDR_BIN_PATH: bin }); const { agents, chat, start } = await import('../plugins/herdr/agents.mjs?test'), done = (what) => fs.readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((x) => x[1] === what);
  const one = path.join(d, 'one'), two = path.join(d, 'two'); fs.mkdirSync(one); fs.mkdirSync(two);
  await start({ folder: one, task: 'make\x1b a tray', agent: 'claude' }); await start({ folder: two, task: 'make a hook', agent: 'claude' }); await chat({ folder: one });
  const at = (x, k) => x[x.indexOf(k) + 1]; assert.deepEqual(done('split').map((x) => [at(x, '--pane'), at(x, '--direction'), at(x, '--cwd')]), [['p0', 'right', one], ['p1', 'down', two]]);
  for (let i = 0; i < 40 && done('start').length < 2; i++) await new Promise((ok) => setTimeout(ok, 50));
  assert.ok(done('start').every((x) => x.at(-2) === '--' && !x.at(-1).includes('\x1b'))); assert.deepEqual(done('focus').map((x) => x.at(-1)), ['p1']); assert.equal((await agents())[0].id, 'claude');
});

test('a comment is passed on by one pane only, and again if that failed', (t) => {
  const d = room(t), notes = [{ id: 'a', text: 'thicker' }, { id: 'b', text: 'wider' }], first = claim(d, notes); t.after(first.back);
  assert.equal(first.mine.length, 2); assert.equal(claim(d, notes).mine.length, 0); first.back(); const again = claim(d, notes); t.after(again.back); assert.equal(again.mine.length, 2);
});
test('in the Herdr app an agent opens beside the Studio, later ones below, and the keys stay in the Studio', async (t) => {
  const d = room(t), log = path.join(d, 'log'), keep = { ...process.env }; t.after(() => { process.env = keep; });
  // A stand-in for the app and its core.
  const fake = `#!${process.execPath}
const fs = require('fs'), a = process.argv.slice(2), log = ${JSON.stringify(log)}, opened = () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\\n').map((l) => JSON.parse(l)) : []).filter((x) => x[1] === 'terminal.open').map((x) => JSON.parse(x[2]));
fs.appendFileSync(log, JSON.stringify(a) + '\\n');
console.log(JSON.stringify(a[0] === 'ls' ? { terminals: [{ address: 't1', state: 'live', cwd: '/' }, ...opened().map((o, i) => ({ address: 't' + (i + 2), state: 'live', agent: 'claude', cwd: o.folder }))] } : a[1] === 'terminal.open' ? { terminal: 't' + (opened().length + 1) } : { ok: true }));
`;
  for (const n of ['hc', 'herdr-app']) fs.writeFileSync(path.join(d, n), fake, { mode: 0o755 });
  delete process.env.HERDR_PANE_ID; Object.assign(process.env, { HC_TERMINAL_ID: 't1', PATH: `${d}${path.delimiter}${process.env.PATH}` });
  const { chat, start } = await import('../plugins/herdr/agents.mjs?app'), one = path.join(d, 'one'), two = path.join(d, 'two');
  await start({ folder: one, task: 'make a tray', agent: 'claude' }); await start({ folder: two, task: 'make a hook', agent: 'claude' }); await chat({ folder: one });
  const did = fs.readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((x) => x[0] === 'do').map((x) => [x[1], JSON.parse(x[2])]);
  assert.deepEqual(did.filter(([n]) => n === 'terminal.open').map(([, a]) => [a.place, a.folder, a.argv]), [['right', one, ['claude', 'make a tray']], ['down', two, ['claude', 'make a hook']]]);
  assert.deepEqual(did.filter(([n]) => n === 'pane.focus').map(([, a]) => a.terminal), ['t1', 't1', 't2', 't1', 't2']);
});
test('the mod for the Herdr app goes in and out, and leaves another mod of that name alone', (t) => {
  const d = room(t), at = path.join(d, 'mods/makeathing'), run = (...more) => spawnSync(process.execPath, [path.join(import.meta.dirname, '../plugins/herdr-app/install.mjs'), ...more], { env: { ...process.env, HERDR_APP_HOME: d }, encoding: 'utf8' });
  assert.equal(run().status, 1); fs.mkdirSync(path.join(d, 'mods/other'), { recursive: true }); assert.equal(run().status, 0);
  const programs = /programs = (".*");/.exec(fs.readFileSync(path.join(at, 'where.js'), 'utf8'))[1]; for (const f of ['studio.mjs', 'screen3d.mjs', 'design.mjs']) assert.ok(fs.existsSync(path.join(JSON.parse(programs), f)));
  assert.equal(JSON.parse(fs.readFileSync(path.join(at, 'mod.json'), 'utf8')).place, 'none', 'it takes no place in the layout');
  assert.equal(run('--remove').status, 0); assert.deepEqual(fs.readdirSync(path.join(d, 'mods')), ['other']);
  fs.mkdirSync(at); fs.writeFileSync(path.join(at, 'main.js'), '// mine'); assert.equal(run().status, 1); assert.equal(run('--remove').status, 1); assert.equal(fs.readFileSync(path.join(at, 'main.js'), 'utf8'), '// mine');
});
