// What the action and the pane share: finding the design, Makeathing and the agent, and the words people read.
import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** Herdr's own command line, which is the whole plugin API. Gives its result, or throws what it said. */
export const herdr = (...args) => new Promise((ok, no) => execFile(process.env.HERDR_BIN_PATH ?? 'herdr', args, { timeout: 15000 }, (e, out, err) => {
  const read = (t) => { try { return JSON.parse(t); } catch { return null; } };
  if (e) no(new Error(read(err)?.error?.message ?? (err.trim() || e.message))); else ok(read(out)?.result ?? {});
}));
export const panes = async () => (await herdr('pane', 'list')).panes ?? [];

/** A design is a program that exports one function, so a design.mjs without an export is somebody else's file. */
const design = (dir) => { try { const f = path.join(dir, 'design.mjs'); return /^\s*export\s+default\b/m.test(fs.readFileSync(f, 'utf8')) ? fs.statSync(f).mtimeMs : 0; } catch { return 0; } };
const SKIP = new Set(['node_modules', 'dist', 'build', 'target', 'vendor', 'exports']);

/** The folder of the nearest design: this one or one above it, else the one changed last up to two below. Never searches a home folder, which is large and private. */
export function find(folder, home = os.homedir()) {
  const from = path.resolve(folder), holds = (dir) => { const r = path.relative(dir, home); return !r.startsWith('..') && !path.isAbsolute(r); };
  for (let dir = from; !holds(dir); dir = path.dirname(dir)) { if (design(dir)) return dir; if (dir === path.dirname(dir)) break; }
  if (holds(from)) return null;
  let best = null, when = 0, left = 400, level = [from];
  for (let depth = 0; depth < 2; depth++) {
    const next = [];
    for (const dir of level) { let list = []; try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { /* not ours to read */ } for (const e of list) if (e.isDirectory() && !e.name.startsWith('.') && !SKIP.has(e.name) && left-- > 0) next.push(path.join(dir, e.name)); }
    for (const dir of next) { const at = design(dir); if (at > when) { best = dir; when = at; } } level = next;
  }
  return best;
}

/** The viewer already serving this folder, if one answers. The address comes from a file in the project, so only this machine will do. */
export async function running(dir) {
  try {
    const { url, pid } = JSON.parse(fs.readFileSync(path.join(dir, '.makeathing/server.json'), 'utf8')); if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(url)) return null;
    const r = await fetch(`${url}/api/ping`, { signal: AbortSignal.timeout(1500) }); return fs.realpathSync((await r.json()).dir) === fs.realpathSync(dir) ? { url, pid } : null;
  } catch { return null; }
}

/** How to run Makeathing here: MAKEATHING_BIN, the copy this plugin was linked from when that is built, an installed one, or the one npm has. */
export function command(env = process.env, copy = path.join(import.meta.dirname, '../..')) {
  const own = env.MAKEATHING_BIN; if (own) return /\.m?js$/.test(own) ? [process.execPath, own] : [own];
  if (['dist/studio.js', 'node_modules'].every((f) => fs.existsSync(path.join(copy, f)))) return [process.execPath, path.join(copy, 'bin/makeathing.js')];
  const on = (env.PATH ?? '').split(path.delimiter).some((p) => { try { fs.accessSync(path.join(p, 'makeathing'), fs.constants.X_OK); return Boolean(p); } catch { return false; } });
  return on ? ['makeathing'] : ['npx', '-y', 'makeathing'];
}

/** Starts a server for the design. ready: its address, once it answers. Run from the home folder, so npx takes the published package and not one it finds in the project. */
export function start(dir, run) {
  const child = spawn(run[0], [...run.slice(1), 'serve', dir], { cwd: os.homedir(), stdio: ['ignore', 'pipe', 'pipe'] });
  const ready = new Promise((ok, no) => {
    let out = ''; const read = (c) => { out = (out + c).slice(-4000); if (/^Viewer: http/m.test(out)) ok(running(dir)); }; child.stdout.on('data', read); child.stderr.on('data', read);
    child.on('error', (e) => no(new Error(e.code === 'ENOENT' ? `${run[0]} was not found. Makeathing needs Node.js 22.13 or newer.` : e.message)));
    child.on('exit', () => no(new Error(out.trim().split('\n').findLast((l) => l.trim() && !/npm notice/.test(l)) ?? 'It stopped without a word.')));
  });
  return { child, ready };
}

/** Marks a pane as the one for this folder. Herdr drops the mark with the pane, so it never goes stale. */
export const mark = (dir) => createHash('sha256').update(dir).digest('hex').slice(0, 16);

/** The same in the Herdr app: marks our terminal until this program ends, so the app's Makeathing window finds it again. */
export function markApp(value) {
  const id = process.env.HC_TERMINAL_ID; if (!id || process.env.HERDR_PANE_ID) return; const set = (v) => ['label', id, `makeathing=${v}`];
  execFile('hc', set(value), () => {}); process.on('exit', () => { try { spawn('hc', set(''), { stdio: 'ignore', detached: true }).unref(); } catch { /* the app is gone */ } });
}

/** The agent that gets the comments: the one in the pane this was opened from, else the only one in the tab, else the only one in the workspace. */
export function agentFor(all, own, asked) {
  const me = all.find((p) => p.pane_id === own), agents = all.filter((p) => p.agent && p.pane_id !== own), alone = (key) => { const l = agents.filter((p) => me && p[key] === me[key]); return l.length === 1 ? l[0] : null; };
  return agents.find((p) => p.pane_id === asked) ?? alone('tab_id') ?? alone('workspace_id');
}

/** Open comments to pass on. Those from before the pane opened wait for a key press: they may have been read, or have come with someone's repository. */
export const due = (feedback, { sent, old, all = false }) => feedback.filter((f) => f.status === 'open' && !sent.has(f.id) && (all || !old.has(f.id)));

/** Of these comments, the ones no other pane is passing on: the Studio, the view and the status pane may all have the same design open. Not sent after all: give them back. */
export function claim(folder, list) {
  const at = path.join(os.tmpdir(), 'makeathing-told'), file = (f) => path.join(at, mark(JSON.stringify([folder, f.id, f.text]))); fs.mkdirSync(at, { recursive: true, mode: 0o700 });
  const mine = list.filter((f) => { try { fs.writeFileSync(file(f), '', { flag: 'wx' }); return true; } catch { return false; } }); return { mine, back: () => { for (const f of mine) fs.rmSync(file(f), { force: true }); } };
}

/** One safe line: a design's title or a comment must not move the cursor or press a key. */
export const clean = (s, most = Infinity) => { const t = String(s ?? '').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, ' ').replace(/ +/g, ' ').trim(); return t.length > most ? `${t.slice(0, Math.max(0, most - 1))}…` : t; };
const quoted = (s) => (/^[\w./-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`);

export const prompt = (list, dir, run) => `I pinned ${list.length === 1 ? 'a comment' : `${list.length} comments`} on the design in ${quoted(dir)}: ${list.map((f) => `[${f.id}] ${f.parts?.length ? `on ${clean(f.parts.join(', '), 200)}: ` : ''}${JSON.stringify(clean(f.text, 2000))}`).join('; ')}. Read the exact spots and pictures with Makeathing's feedback tool, or run: ${run.map(quoted).join(' ')} feedback ${quoted(dir)}. Change only what they point at, then mark each one done with a short reply.`;
export const opening = (run) => `Run "${run.map(quoted).join(' ')} guide" and follow it. In a new folder here, design `;

export function browse(url) { const c = spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], { stdio: 'ignore', detached: true }); c.on('error', () => {}); c.unref(); }

const some = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** The pane's lines, widest first cut to fit. s: { phase, folder, url, title, parts, clashes, error, agent, waiting, older, note } */
export function screen(s, columns = 80) {
  const cut = (t) => clean(t, columns - 1), who = s.agent ?? 'an agent', lines = [];
  if (s.phase === 'empty') lines.push(['bold', 'No design here yet'], ['', `Watching ${s.folder}`], ['dim', s.note || (s.agent ? `n starts one with ${who} · q closes` : 'Start an agent beside this pane, then press n · q closes')]);
  else {
    const state = { getting: 'Getting Makeathing from npm. The first time takes a minute.', starting: 'Starting the viewer', building: 'Building', stopped: 'The viewer did not start' }[s.phase] ?? (s.error ? 'The build failed' : [some(s.parts, 'part'), s.clashes ? some(s.clashes, 'overlap') : 'no overlaps'].join(', '));
    lines.push([s.error ? 'red' : s.clashes ? 'yellow' : 'bold', `${s.title || path.basename(s.folder)}: ${state}`]); if (s.error) lines.push(['', s.error]);
    lines.push(['', s.url ?? s.folder]);
    if (s.phase !== 'stopped') lines.push(['', s.note || (s.waiting ? `${some(s.waiting, 'comment')} for ${who}, sent when it is free` : s.older ? `${some(s.older, 'older comment')} still open` : s.agent ? `Comments you pin in the viewer go to ${who}` : 'No agent beside this pane to send comments to')]);
    lines.push(['dim', s.phase === 'stopped' ? 'r tries again · q closes' : `${s.url ? 'o opens the browser · ' : ''}${s.agent && (s.waiting || s.older) ? 's sends now · ' : ''}q closes`]);
  }
  return lines.map(([look, t]) => [look, cut(t)]);
}
