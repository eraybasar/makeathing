// The status pane: runs the viewer's server, shows how the design is doing, and passes pinned comments to the agent.
import http from 'node:http';
import { agentFor, browse, claim, command, due, find, herdr, mark, opening, panes, prompt, running, screen, start } from './lib.mjs';

const context = JSON.parse(process.env.HERDR_PLUGIN_CONTEXT_JSON || '{}'), folder = process.env.MAKEATHING_FOLDER || context.focused_pane_cwd || process.cwd(), own = process.env.HERDR_PANE_ID, run = command();
const s = { phase: 'empty', folder, note: '' }, sent = new Set(), old = new Set(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let feedback = [], known = false, server = null, child = null, again = null, turn = 0, sending = false, fade;

const looks = { bold: 1, dim: 2, red: 31, yellow: 33 };
function draw() { process.stdout.write(`\x1b[?25l\x1b[H\x1b[2J${screen(s, process.stdout.columns).slice(0, process.stdout.rows || 24).map(([k, t]) => (k ? `\x1b[${looks[k]}m${t}\x1b[0m` : t)).join('\r\n')}`); }
const show = (more) => { Object.assign(s, more); draw(); };
const say = (note) => { clearTimeout(fade); fade = setTimeout(() => show({ note: '' }), 4000); show({ note }); };
const tag = (dir) => herdr('pane', 'report-metadata', own, '--source', 'makeathing', '--token', `makeathing=${mark(dir)}`).catch(() => {});

/** The agent to talk to now. Opening the design again from another agent's pane leaves that one's id on this pane. */
const agent = async () => { const all = await panes(); return agentFor(all, own, all.find((p) => p.pane_id === own)?.tokens?.['makeathing-agent'] ?? process.env.MAKEATHING_AGENT); };

/** Passes comments on when the agent is free. One that is working may be waiting on feedback itself, and then marks them done before its turn ends. */
async function deliver(now = false) {
  if (sending) return; sending = true;
  try {
    const to = await agent(), list = due(feedback, { sent, old, all: now });
    if (list.length && to && (now || ['idle', 'done'].includes(to.agent_status))) {
      const { mine, back } = now ? { mine: list } : claim(s.folder, list);
      try { if (mine.length) await herdr('agent', 'prompt', to.pane_id, prompt(mine, s.folder, run)); } catch (e) { back?.(); throw e; }
      for (const f of list) sent.add(f.id); if (mine.length) say(`Sent ${mine.length === 1 ? 'your comment' : `${mine.length} comments`} to ${to.agent}`);
    }
    const waiting = due(feedback, { sent, old }).length; show({ agent: to?.agent, waiting, older: due(feedback, { sent, old, all: true }).length - waiting });
  } catch (e) { say(`Could not reach the agent: ${e.message}`); } finally { sending = false; }
}

const get = async (route) => { const r = await fetch(`${s.url}/api/${route}`), d = await r.json(); if (!r.ok) throw new Error(d.error); return d; };
function heard(d) { feedback = d.feedback ?? []; if (!known) { known = true; for (const f of feedback) old.add(f.id); } deliver(); }
async function refresh() { const mine = ++turn, d = await get('state'); if (mine !== turn) return; heard(d); show({ phase: 'ready', title: d.design?.title, parts: d.design?.parts?.length ?? 0, clashes: d.design?.clashes?.length ?? 0, error: d.error }); }

/** Follows the server's news until it stops. http, since fetch gives up on a stream that is quiet for five minutes. */
const follow = () => new Promise((end) => {
  const oops = (e) => { if (s.url) say(e.message); };
  http.get(`${s.url}/events`, (r) => {
    let text = ''; refresh().catch(oops); r.setEncoding('utf8');
    r.on('data', (c) => { const all = (text + c).split('\n\n'); text = all.pop(); for (const e of all) { const name = /^event: (\w+)/m.exec(e)?.[1]; if (name === 'building') show({ phase: 'building' }); else if (name === 'extras') get('extras').then(heard, oops); else if (name) refresh().catch(oops); } });
    r.on('close', end);
  }).on('error', end);
});

/** Stops the server only if this pane started it: an agent may be using another. */
function stop() { if (server) try { process.kill(server, 'SIGTERM'); } catch { /* gone */ } child?.kill(); }
function quit() { stop(); process.stdout.write('\x1b[?25h\x1b[H\x1b[2J'); process.exit(0); }
for (const signal of ['SIGHUP', 'SIGTERM', 'SIGINT']) process.on(signal, quit);

const keys = {
  q: quit, '\x03': quit, o: () => s.url && browse(s.url), s: () => deliver(true), r: () => again?.(),
  async n() { if (s.phase !== 'empty') return; const to = await agent(); if (!to) return; await herdr('pane', 'send-text', to.pane_id, opening(run)); await herdr('agent', 'focus', to.pane_id); say(`Finish the sentence in ${to.agent}`); },
};
process.stdin.setRawMode?.(true); process.stdin.setEncoding('utf8').on('data', (k) => Promise.resolve(keys[k]?.()).catch((e) => say(e.message))); process.stdout.on('resize', draw);

let dir = find(folder); await tag(dir ?? folder); show({});
while (!dir) { const to = await agent().catch(() => null); show({ agent: to?.agent }); await wait(2000); dir = find(folder); }
await tag(dir); process.chdir(dir); show({ folder: dir, note: '' }); setInterval(deliver, 3000); deliver();
for (let shown = false; ;) {
  let on = await running(dir);
  if (!on) try { show({ phase: run[0] === 'npx' ? 'getting' : 'starting', url: null, error: null }); const begun = start(dir, run); child = begun.child; on = await begun.ready; if (!on) throw new Error('It started, but does not answer.'); server = on.pid; } catch (e) { stop(); server = null; show({ phase: 'stopped', url: null, error: e.message }); await new Promise((r) => { again = r; }); continue; }
  show({ phase: 'building', url: on.url }); if (!shown) { shown = true; browse(on.url); }
  await follow(); await wait(500);
}
