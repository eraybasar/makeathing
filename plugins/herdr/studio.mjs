// Makeathing Studio in Herdr. "open" is the action: it opens the Studio's tab, or goes back to it. Else this is what runs in the tab: the Studio's server, with its page in the pane where the terminal shows pictures, or in the browser.
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { browse, command, find, herdr, markApp, panes } from './lib.mjs';
import { chrome, draws, show } from './screen3d.mjs';

/** Starts the server. ready: its address. It ends when we let go of it. */
export function serve(run, folder) {
  const child = spawn(run[0], [...run.slice(1), 'studio', folder ?? os.tmpdir(), '--with', path.join(import.meta.dirname, 'agents.mjs')], { cwd: os.homedir(), stdio: ['ignore', 'pipe', 'pipe'] });
  const ready = new Promise((ok, no) => {
    let out = ''; const read = (c) => { out = (out + c).slice(-4000); const url = /^Studio: (http:\/\/127\.0\.0\.1:\d+)$/m.exec(out)?.[1]; if (url) ok(url); }; child.stdout.on('data', read); child.stderr.on('data', read);
    child.on('error', (e) => no(new Error(e.code === 'ENOENT' ? `${run[0]} was not found. Makeathing needs Node.js 22.13 or newer.` : e.message)));
    child.on('exit', () => no(new Error(/Unknown command|Unknown option/.test(out) ? 'This Makeathing is too old for the Studio. Update it with: npm install -g makeathing' : out.trim().split('\n').at(-1) || 'It stopped without a word.')));
  });
  return { child, ready };
}

if (process.argv[2] === 'open') {
  const context = JSON.parse(process.env.HERDR_PLUGIN_CONTEXT_JSON || '{}'), all = await panes(), here = all.find((p) => p.pane_id === context.focused_pane_id), on = all.find((p) => p.tokens?.['makeathing-studio']);
  if (on) await herdr('tab', 'focus', on.tab_id);
  // Asked for from outside, opening alone does not bring the tab to the front.
  else { const { plugin_pane: { pane } } = await herdr('plugin', 'pane', 'open', '--plugin', process.env.HERDR_PLUGIN_ID ?? 'makeathing', '--entrypoint', 'studio', '--focus', '--env', `MAKEATHING_FOLDER=${here?.foreground_cwd ?? here?.cwd ?? context.workspace_cwd ?? os.homedir()}`); await herdr('tab', 'focus', pane.tab_id); await herdr('tab', 'rename', pane.tab_id, 'Studio').catch(() => {}); }
} else if (process.argv[1] === import.meta.filename) try {
  if (process.env.HERDR_PLUGIN_ID) await herdr('pane', 'report-metadata', process.env.HERDR_PANE_ID, '--source', 'makeathing', '--token', 'makeathing-studio=1').catch(() => {});
  markApp('studio'); const inside = chrome() && await draws(); console.log('Opening Makeathing Studio. The first time takes a minute.');
  const { child, ready } = serve(command(), find(process.env.MAKEATHING_FOLDER ?? '.')), stop = () => child.kill(), url = await ready;
  process.on('exit', stop);
  if (inside) await show(url, { opening: 'Opening Makeathing Studio', onQuit: stop });
  else {
    for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit());
    console.clear(); console.log(`Makeathing Studio is open in your browser.\n${url}\n\no opens it again · q closes it`); browse(url);
    process.stdin.setRawMode?.(true); process.stdin.resume().setEncoding('utf8').on('data', (k) => { if (k === 'o') browse(url); if (/[q\x03\x11]/.test(k)) process.exit(); });
  }
  child.on('exit', () => process.exit());
} catch (e) { console.error(e.message); process.stdin.resume(); }
