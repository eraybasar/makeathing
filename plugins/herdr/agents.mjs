// Lets the Studio start agents in Herdr, each in a pane of its own beside the Studio. The Studio's server loads this file.
// Terminal Herdr and the desktop app are two programs with their own commands. Each tells the panes in it who they are.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { claim, clean, command, due, herdr, panes, prompt } from './lib.mjs';

/** The ones that take a first message when they start, and how. */
const KINDS = { claude: ['Claude Code', []], codex: ['Codex', []], pi: ['Pi', []], gemini: ['Gemini', ['-i']], opencode: ['OpenCode', ['--prompt']] };
const installed = (name) => (process.env.PATH ?? '').split(path.delimiter).some((d) => { try { fs.accessSync(path.join(d, name), fs.constants.X_OK); return Boolean(d); } catch { return false; } });
const same = (a, b) => { try { return fs.realpathSync(a) === fs.realpathSync(b); } catch { return false; } };
const words = (kind, text) => (text ? [...KINDS[kind][1], clean(text)] : []);
const own = new Map(); // the agent started for each folder: { kind, pane }
let last = null; // the kind used last

const terminal = {
  /** Those at work here now come first. */
  used: async () => (await panes()).map((p) => p.agent).filter(Boolean),
  at: async (folder) => (await panes()).find((p) => p.agent && (p.pane_id === own.get(folder)?.pane || same(p.foreground_cwd ?? p.cwd, folder)))?.pane_id,
  focus: (pane) => herdr('agent', 'focus', pane),
  free: async (pane) => ['idle', 'done'].includes((await panes()).find((p) => p.pane_id === pane)?.agent_status),
  tell: (pane, text) => herdr('agent', 'prompt', pane, text),
  async start(folder, kind, text, go) {
    const all = await panes(), me = process.env.HERDR_PANE_ID, before = [...own.values()].map((o) => o.pane).filter((id) => all.some((p) => p.pane_id === id && p.tab_id === all.find((q) => q.pane_id === me)?.tab_id)).at(-1);
    // The first stands at the Studio's right, the next ones under it.
    const { pane } = await herdr('pane', 'split', '--pane', before ?? me, '--direction', before ? 'down' : 'right', ...(before ? [] : ['--ratio', '0.66']), '--cwd', folder, go ? '--focus' : '--no-focus'); own.set(folder, { kind, pane: pane.pane_id });
    // It answers once the agent waits for input. One that is at work by then, or first asks whether to trust the folder, is there all the same.
    herdr('agent', 'start', `${path.basename(folder).slice(0, 24)}-${Date.now().toString(36).slice(-4)}`, '--kind', kind, '--pane', pane.pane_id, '--', ...words(kind, text)).catch(() => {});
  },
};
const hc = (...args) => new Promise((ok, no) => execFile('hc', [...args, '--json'], { timeout: 15000 }, (e, out, err) => { if (e) no(new Error(err.trim() || e.message)); else try { ok(JSON.parse(out)); } catch { ok({}); } }));
const app = (name, args) => new Promise((ok, no) => execFile('herdr-app', ['do', name, JSON.stringify(args)], { timeout: 15000 }, (e, out, err) => { const said = [out, err].map((t) => { try { return JSON.parse(t); } catch { return null; } }).find(Boolean); if (e || said?.error) no(new Error(said?.error ?? (err.trim() || e.message))); else ok(said ?? {}); }));
const desktop = {
  used: async () => (await hc('ls')).terminals?.map((t) => t.agent).filter(Boolean) ?? [],
  /** The one we started, else one in the folder itself, else the only one in a folder above it. */
  at: async (folder) => {
    const all = ((await hc('ls')).terminals ?? []).filter((t) => t.state === 'live'), mine = all.find((t) => t.address === own.get(folder)?.pane), here = all.filter((t) => Object.hasOwn(KINDS, t.agent)), above = here.filter((t) => t.cwd && folder.startsWith(`${t.cwd}${path.sep}`));
    return (mine ?? here.find((t) => same(t.cwd, folder)) ?? (above.length === 1 ? above[0] : null))?.address;
  },
  focus: (terminal) => app('pane.focus', { terminal }),
  free: async () => true, // its send waits by itself while someone is typing
  tell: (terminal, text) => hc('send', terminal, text),
  async start(folder, kind, text, go) {
    // Beside the Studio, or under the last agent started here. The app splits the pane that has the keyboard.
    const me = process.env.HC_TERMINAL_ID, alive = new Set((await hc('ls')).terminals?.filter((t) => t.state === 'live').map((t) => t.address)), before = [...own.values()].map((o) => o.pane).filter((id) => alive.has(id)).at(-1);
    await app('pane.focus', { terminal: before ?? me });
    const t = await app('terminal.open', { argv: [kind, ...words(kind, text)], folder, place: before ? 'down' : 'right' }); own.set(folder, { kind, pane: t.terminal }); if (!go) await app('pane.focus', { terminal: me });
  },
};
const here = process.env.HERDR_PANE_ID ? terminal : process.env.HC_TERMINAL_ID ? desktop : null;

export async function agents() {
  if (!here) return []; const used = [last, ...await here.used().catch(() => [])], place = (k) => (used.includes(k) ? used.indexOf(k) : used.length);
  return Object.keys(KINDS).filter((k) => installed(k) || used.includes(k)).sort((a, b) => place(a) - place(b)).map((id) => ({ id, name: KINDS[id][0] }));
}
export async function start({ folder, task, agent }) { last = agent; await here.start(folder, agent, task); }
/** Goes to the project's agent, or starts one there. */
export async function chat({ folder }) {
  const on = await here.at(folder); if (on) { await here.focus(on); return; } const kind = own.get(folder)?.kind ?? (await agents())[0]?.id; if (!kind) throw new Error('No agent was found here.');
  await here.start(folder, kind, '', true);
}

const watched = new Map();
/** From when a project's viewer is open, comments pinned there go to its agent once that is free. Those from before stay with the design: they may be done with, or have come with someone's files. */
export function opened({ folder }) {
  if (!here || watched.has(folder)) return; const notes = () => { try { return JSON.parse(fs.readFileSync(path.join(folder, '.makeathing/feedback.json'), 'utf8')); } catch { return []; } };
  const sent = new Set(), old = new Set(notes().map((n) => n.id)); let busy = false;
  watched.set(folder, setInterval(async () => {
    if (busy) return; busy = true;
    try {
      const list = due(notes(), { sent, old }), to = list.length && await here.at(folder);
      if (to && await here.free(to)) {
        const { mine, back } = claim(folder, list), told = mine.map((n) => ({ ...n, parts: n.parts ?? [...new Set((n.targets ?? []).map((t) => t.part).filter(Boolean))] }));
        try { if (mine.length) await here.tell(to, prompt(told, folder, command())); } catch (e) { back(); throw e; } for (const n of list) sent.add(n.id);
      }
    } catch { /* tried again soon */ }
    busy = false;
  }, 1500));
}
