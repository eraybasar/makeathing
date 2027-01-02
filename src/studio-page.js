// Makeathing Studio: a page with every project on this computer and the printers they are made on. It opens a project in the live viewer and hands a new one to an agent.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Project } from './project.js';
import { serve } from './server.js';
import { catalog, choose, drop, keep, projects, setups } from './shelf.js';

const here = path.dirname(fileURLToPath(import.meta.url)), dist = path.join(here, '..', 'dist'), LIMIT = 1e5;
const FILES = { '/': ['studio.html', 'text/html'], '/studio.js': ['studio.js', 'text/javascript'], '/studio.css': ['studio.css', 'text/css'] };
const STARTER = 'New design'; // what a design is called before an agent has written it

/** Models come from a process of their own, started at its first use: making one takes a while, and all else should answer meanwhile. */
function maker() {
  let child = null, n = 0; const waiting = new Map();
  const run = () => {
    if (child) return child; const c = child = fork(path.join(here, 'shelf.js'), [], { cwd: os.homedir(), execArgv: [], stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
    const over = () => { if (child !== c) return; child = null; for (const [, no] of waiting.values()) no(new Error('Makeathing stopped. Try again.')); waiting.clear(); };
    c.on('exit', over); c.on('error', over); c.on('message', (m) => { const [ok, no] = waiting.get(m.n) ?? []; waiting.delete(m.n); if (m.failed === undefined) ok?.(m.answer); else no?.(new Error(m.failed)); }); return c;
  };
  return { ask: (ask, args = {}) => new Promise((ok, no) => { const id = ++n; waiting.set(id, [ok, no]); run().send({ n: id, ask, args }); }), close: () => child?.kill() };
}

/** A new folder in ~/Makeathing, called after the first words of what was said, or the next free one after it. */
export function freshFolder(said, root = path.join(os.homedir(), 'Makeathing')) {
  fs.mkdirSync(root, { recursive: true }); const words = said.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean), base = words.slice(0, 5).join('-').slice(0, 40).replace(/-$/, '') || new Date().toISOString().slice(0, 10);
  for (let n = 1; ; n++) try { const dir = path.join(root, n === 1 ? base : `${base}-${n}`); fs.mkdirSync(dir); return fs.realpathSync(dir); } catch (e) { if (e.code !== 'EEXIST') throw e; }
}
const named = (folder) => { const s = path.basename(folder).replace(/-/g, ' '); return s[0].toUpperCase() + s.slice(1); };
const quoted = (s) => (/^[\w./-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`);
/** What the agent of a new project is told. */
export const task = (folder, said) => `Use Makeathing: run ${[process.execPath, path.join(here, '../bin/makeathing.js')].map(quoted).join(' ')} guide and follow it. The project is ${quoted(folder)}. Its design.mjs holds a placeholder and is already open in the live viewer, so change that file and start no other design or viewer. What to make: ${said.trim()}`;

/**
 * folders: projects kept elsewhere than ~/Makeathing. host: what can start agents, if anything can:
 * { agents() → [{ id, name }], start({ folder, task, agent }), chat({ folder }), opened({ folder }) }.
 */
export async function studio({ port = 4890, folders = [], host = null } = {}) {
  const models = maker(), views = new Map(); let known = new Map();
  const list = () => {
    const all = projects({ folders }).map((p) => (p.begun && p.name !== STARTER ? p : { ...p, begun: false, name: named(p.folder) }));
    known = new Map(all.map((p) => [p.folder, p])); return all;
  };
  /** A page names one of the projects listed and no other folder. */
  const project = (folder) => { if (!known.has(folder)) list(); const p = known.get(folder); if (!p) throw new Error('This project is not there any more.'); return p; };
  /** Its viewer: one already running, or one of ours, which ends with the Studio. */
  const view = (folder) => { const on = views.get(folder) ?? serve(new Project(folder)).then((s) => { if (s.reused) views.delete(folder); return s; }, (e) => { views.delete(folder); throw e; }); views.set(folder, on); return on; };
  const does = {
    projects: list, setups, catalog,
    model: async ({ folder, again }) => { project(folder); return models.ask('model', { folder, again: again === true }); },
    keep, drop: ({ id }) => drop(id),
    choose: ({ id, folder }) => { if (folder !== undefined) project(folder); choose(id, folder); },
    // Printers on the network: their lines stay open in the process that makes the models.
    links: () => models.ask('links'), nearby: () => models.ask('nearby'), unlink: ({ serial }) => models.ask('unlink', { serial }), picture: ({ serial }) => models.ask('picture', { serial }),
    link: ({ host: at, serial, code, name, printer }) => models.ask('link', { host: at, serial, code, name, printer }),
    called: ({ folder }) => { list(); return known.get(folder)?.name ?? null; },
    agents: async () => (host ? host.agents() : []),
    view: async ({ folder }) => { const { name } = project(folder); const { url } = await view(folder); host?.opened?.({ folder }); return { url, name, agents: !!(host && (await host.agents()).length) }; },
    chat: async ({ folder }) => { project(folder); await host?.chat({ folder }); return {}; },
    start: async ({ said, agent }) => {
      if (typeof said !== 'string' || !said.trim()) throw new Error('Say what to make.');
      const team = host ? await host.agents() : [], who = team.find((a) => a.id === agent) ?? team[0], folder = freshFolder(said);
      try { new Project(folder).create(); const told = task(folder, said); list(); if (!who) return { folder, task: told }; await host.start({ folder, task: told, agent: who.id }); return { folder }; }
      catch (e) { throw new Error(`${e.message} The project was made in ${folder}.`); }
    },
  };
  const body = (req) => new Promise((ok, no) => { const c = []; let size = 0; req.on('data', (d) => { if ((size += d.length) > LIMIT) { no(new Error('That is too long.')); req.destroy(); } else c.push(d); }); req.on('end', () => ok(Buffer.concat(c))); req.on('error', no); });
  const server = http.createServer(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://x'), name = (req.headers.host ?? '').replace(/:\d+$/, ''), send = (code, data) => res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(data));
    // Only this machine, and only our own page: starting an agent must not be open to other sites.
    if (!['127.0.0.1', 'localhost'].includes(name) || (req.method !== 'GET' && (req.headers.origin !== `http://${req.headers.host}` || req.headers['x-makeathing'] !== '1'))) { res.writeHead(403).end(); return; }
    if (req.method === 'GET') { const f = FILES[pathname]; if (!f) res.writeHead(404).end(); else res.writeHead(200, { 'content-type': `${f[1]}; charset=utf-8`, 'cache-control': 'no-store', 'content-security-policy': "frame-ancestors 'none'" }).end(fs.readFileSync(path.join(dist, f[0]))); return; }
    const what = pathname.replace('/api/', ''); if (!Object.hasOwn(does, what)) { res.writeHead(404).end(); return; }
    try { send(200, (await does[what](JSON.parse(await body(req)))) ?? null); } catch (e) { send(400, { error: e.message }); }
  });
  await new Promise((ok, no) => { let p = port; server.on('error', (e) => { if (e.code === 'EADDRINUSE' && p && p < port + 60) server.listen(++p, '127.0.0.1'); else no(e); }); server.on('listening', ok); server.listen(p, '127.0.0.1'); });
  const close = async () => { models.close(); server.close(); server.closeAllConnections(); for (const v of views.values()) try { (await v).close(); } catch { /* it never started */ } };
  return { url: `http://127.0.0.1:${server.address().port}`, close };
}
