import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';
import { encode } from './codec.js';
import { MATERIALS, KINDS } from './materials.js';

const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const LIMIT = 150e6;

/** A viewer already serving this project, if one answers. */
export async function running(project) {
  const s = project.json('server.json', null); if (!s) return null;
  try { const r = await fetch(`${s.url}/api/ping`, { signal: AbortSignal.timeout(700) }); return (await r.json()).dir === project.dir ? s.url : null; } catch { return null; }
}

export async function serve(project, { port = 4870 } = {}) {
  const existing = await running(project); if (existing) return { url: existing, reused: true, close() {} };
  const clients = new Set(); let state = null, busy = null, again = false, careful = false, settle, turn = 0, print = '', timer, url;
  const shelf = () => project.shelf(state?.design);
  const tell = (event, data = {}) => { for (const c of clients) c.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); };
  /** quick: show the new shape at once, then check it for overlaps when the changes stop. by: the page that asked, which gets the result as its answer. */
  const rebuild = ({ quick = false, by } = {}) => {
    clearTimeout(settle);
    if (busy) { again = true; careful ||= !quick; return busy; }
    tell('building', { by }); careful = !quick;
    busy = (async () => {
      do {
        again = false; const full = careful; careful = false; print = project.exists ? project.fingerprint() : '';
        try { const d = await project.rebuild({ quick: !full }), old = state?.design; if (!full) d.clashes = old?.clashes ?? []; state = { design: d, plan: project.plan(d), error: null, rough: !full }; const k = project.drawn; if (k?.shapes && k.print !== project.sourcePrint()) project.clearSketch(); }
        catch (e) { state = { ...(state ?? { design: null, plan: null }), error: e.message, rough: !full }; }
      } while (again);
      busy = null; state.turn = ++turn; tell('state', { by, turn }); if (state.rough) settle = setTimeout(finish, 350);
    })();
    return busy;
  };
  const finish = async () => {
    if (busy || !state?.rough) return; if (state.error) { rebuild(); return; }
    const before = state; let d; busy = (async () => { try { d = await project.rebuild(); } catch { /* reported by the next build */ } busy = null; })(); await busy;
    if (d && state === before) { Object.assign(state.design, { clashes: d.clashes }); state.rough = false; tell('checked', { clashes: d.clashes, turn: state.turn }); } if (again) { again = false; rebuild({ quick: !careful }); }
  };
  const extras = () => ({ versions: project.versions().map(({ n, title, reason, at }) => ({ n, title, reason, at })), feedback: project.feedback().slice(-30).map(({ id, text, status, reply, at, targets }) => ({ id, text, status, reply, at, parts: [...new Set((targets ?? []).map((t) => t.part).filter(Boolean))] })), status: project.json('status.json', null), ...shelf(), sketch: project.drawn, materials: MATERIALS, kinds: KINDS, dir: path.basename(project.dir), presets: project.presets, slices: project.slices(project.bed(state?.design)), sliced: cut?.stamp === stampOf() ? cut.result : null });
  /** The last slicing, for as long as nothing it depends on has changed. */
  let cut = null; const stampOf = (supports = cut?.supports) => `${project.fingerprint()}|${JSON.stringify(project.setup)}|${JSON.stringify(project.atPrinter(project.bed(state?.design)))}|${supports}`;
  const body = (req) => new Promise((ok, no) => { const c = []; let size = 0; req.on('data', (d) => { size += d.length; if (size > LIMIT) { no(new Error('That file is too large.')); req.destroy(); } else c.push(d); }); req.on('end', () => ok(Buffer.concat(c))); req.on('error', no); });

  const routes = {
    'GET /api/ping': () => ({ dir: project.dir }),
    'GET /api/state': async () => { if (!state) await rebuild(); else if (busy) await busy; return { ...state, ...extras() }; },
    'GET /api/extras': () => extras(),
    'GET /api/hulls': async () => { if (busy) await busy; return state?.design ? project.hulls(state.design) : {}; },
    'POST /api/values': async (q, data) => { project.setValues(JSON.parse(data)); do await rebuild({ quick: true, by: q.get('by') }); while (busy); return { ...state, ...extras() }; },
    'POST /api/looks': async (q, data) => { project.setLooks(JSON.parse(data)); await rebuild({ quick: true }); return {}; },
    'POST /api/stress': async (q, data) => project.stress(JSON.parse(data).test, { field: true }),
    'POST /api/slice': async (q, data) => { const { supports = true } = JSON.parse(data), stamp = stampOf(supports); if (cut?.stamp !== stamp) cut = { stamp, supports, result: await project.slice({ supports }) }; return cut.result; },
    'POST /api/preset': (q, data) => { const { name, values, drop } = JSON.parse(data); if (drop) project.dropPreset(name); else project.keepPreset(name, values); tell('extras'); return { presets: project.presets }; },
    'POST /api/check': async () => { const c = await project.check(); return { clashes: c.clashes, swept: c.swept, print: c.print }; },
    'POST /api/feedback': (q, data) => { const { picture, ...note } = JSON.parse(data); if (!String(note.text ?? '').trim()) throw new Error('Say what to change.'); const item = project.addFeedback(note, picture ? Buffer.from(picture.split(',')[1], 'base64') : null); tell('extras'); return item; },
    'POST /api/save': (q, data) => { const v = project.commit(JSON.parse(data).title); tell('extras'); return v; },
    'POST /api/restore': async (q, data) => { const v = project.restore(JSON.parse(data).n); await rebuild(); return v; },
    'POST /api/import': async (q, data) => {
      const name = path.basename(q.get('name') ?? '').replace(/[^\w.-]/g, '_'); if (!/^\w[\w.-]*\.(step|stp|stl)$/i.test(name)) throw new Error('Drop a STEP or STL file.');
      let file = name; for (let i = 2; fs.existsSync(path.join(project.dir, file)); i++) file = name.replace(/(\.\w+)$/, `-${i}$1`);
      fs.writeFileSync(path.join(project.dir, file), data); const { id } = project.addFeedback({ kind: 'file', text: `I added the file ${file}. Please bring it into the design.` }); tell('extras'); return { file, id };
    },
  };

  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x'), host = (req.headers.host ?? '').replace(/:\d+$/, '');
    // Only this machine, and only our own page: stops other sites from reaching the viewer through the browser.
    if (!['127.0.0.1', 'localhost'].includes(host) || (req.method !== 'GET' && (req.headers.origin !== `http://${req.headers.host}` || req.headers['x-makeathing'] !== '1'))) { res.writeHead(403).end(); return; }
    try {
      if (u.pathname === '/events') { res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }); res.write('retry: 1000\n\n'); clients.add(res); req.on('close', () => clients.delete(res)); return; }
      if (u.pathname === '/api/export') {
        const files = await project.export(u.searchParams.get('format'), { part: u.searchParams.get('part') ?? undefined, make: u.searchParams.get('make') ?? undefined, supports: u.searchParams.get('supports') !== 'no' });
        const one = files.length === 1 ? files[0] : { name: `${u.searchParams.get('format')}-files.zip`, data: zipSync(Object.fromEntries(files.map((f) => [f.name, f.data]))) };
        res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-disposition': `attachment; filename="${one.name}"` }).end(one.data); return;
      }
      if (u.pathname === '/api/share') { const page = await share(project); res.writeHead(200, { 'content-type': 'text/html', 'content-disposition': 'attachment; filename="design.html"' }).end(page); return; }
      if (u.pathname === '/page') { res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-store' }).end(framed(u.searchParams.get('within') ?? '')); return; }
      const route = routes[`${req.method} ${u.pathname}`];
      if (route) { const out = await route(u.searchParams, req.method === 'POST' ? await body(req) : null); res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(encode(out)); return; }
      const file = path.join(dist, u.pathname === '/' ? 'index.html' : path.basename(u.pathname));
      if (req.method === 'GET' && fs.existsSync(file) && fs.statSync(file).isFile()) { res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(fs.readFileSync(file)); return; }
      res.writeHead(404).end();
    } catch (e) { if (!res.headersSent) res.writeHead(400, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: e.message })); }
  });
  await new Promise((ok, no) => { let p = port; server.on('error', (e) => { if (e.code === 'EADDRINUSE' && p < port + 60) server.listen(++p, '127.0.0.1'); else no(e); }); server.on('listening', ok); server.listen(p, '127.0.0.1'); });
  url = `http://127.0.0.1:${server.address().port}`;
  project.save('server.json', { url, pid: process.pid });
  const stamp = (f) => { try { return fs.statSync(project.file(f)).mtimeMs; } catch { return 0; } }; let made = stamp('setup.json'); const seen = () => { made = stamp('setup.json'); };
  print = project.exists ? project.fingerprint() : ''; let extra = '';
  timer = setInterval(() => { // polling, because file events are unreliable across editors and network drives
    try { const p = project.exists ? project.fingerprint() : ''; if (p !== print && !busy) { print = p; if (p) rebuild(); } if (!busy && stamp('setup.json') !== made) { seen(); if (p) rebuild({ quick: true }); } const e = ['feedback.json', 'versions.json', 'status.json', 'sketch.json', 'presets.json'].map(stamp).join(); if (e !== extra) { extra = e; tell('extras'); } } catch { /* a file is mid-save */ }
  }, 500);
  const close = () => { clearInterval(timer); clearTimeout(settle); project.rest(); for (const c of clients) c.end(); server.close(); try { fs.rmSync(project.file('server.json')); } catch { /* gone */ } };
  return { url, close };
}

const safe = (s) => s.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
/** The viewer in one file. Functions below: replacement text may hold $ signs. */
const whole = (title, data = '') => { const read = (f) => fs.readFileSync(path.join(dist, f), 'utf8'); return read('index.html').replace('<title>Makeathing</title>', () => `<title>${title}</title>`).replace('<link rel="stylesheet" href="app.css">', () => `<style>${read('app.css')}</style>`).replace('<script type="module" src="app.js"></script>', () => `${data}<script type="module">${safe(read('app.js'))}</script>`); };
/** The page for an app that frames it and passes its requests on. */
const framed = (app) => whole('Makeathing').replace('<html lang="en">', `<html lang="en" data-within="${app.replace(/[^\w-]/g, '') || 'app'}">`);

/** The whole viewer and design in one HTML file that works offline. */
export async function share(project) {
  const d = await project.build(), stress = {};
  for (const id of Object.keys(d.tests)) { try { stress[id] = await project.stress(id, { field: true }); } catch { /* the page shows it as not run */ } }
  await project.hulls(d);
  const data = safe(encode({ design: d, plan: project.plan(d), stress, versions: [], feedback: [], setup: project.setup, bed: project.bed(d), filaments: {}, materials: MATERIALS, kinds: KINDS, shared: true }));
  return whole(d.title.replace(/[<>&]/g, ''), `<script type="application/json" id="shared">${data}</script>`);
}
