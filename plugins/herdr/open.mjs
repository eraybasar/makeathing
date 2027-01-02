// The action: finds the design for the focused pane, and opens its viewer and status pane, or goes back to the one already open.
import { browse, find, herdr, mark, panes, running } from './lib.mjs';

const context = JSON.parse(process.env.HERDR_PLUGIN_CONTEXT_JSON || '{}'), all = await panes(), here = all.find((p) => p.pane_id === context.focused_pane_id);
// An agent may have moved to another folder than its shell.
const folder = here?.foreground_cwd ?? here?.cwd ?? context.focused_pane_cwd ?? context.workspace_cwd;
if (!folder) throw new Error('Focus a pane in a folder first.');
const dir = find(folder), open = here?.tokens?.makeathing ? here : all.find((p) => p.tokens?.makeathing === mark(dir ?? folder) && p.workspace_id === here?.workspace_id);
if (open) {
  if (here?.agent && here !== open) await herdr('pane', 'report-metadata', open.pane_id, '--source', 'makeathing', '--token', `makeathing-agent=${here.pane_id}`);
  const on = await running(find(open.foreground_cwd ?? folder) ?? folder); if (on) browse(on.url);
} else {
  const { plugin_pane: { pane } } = await herdr('plugin', 'pane', 'open', '--plugin', process.env.HERDR_PLUGIN_ID ?? 'makeathing', '--entrypoint', 'status', '--direction', 'down', ...(here ? ['--target-pane', here.pane_id] : []), '--env', `MAKEATHING_FOLDER=${folder}`, '--env', `MAKEATHING_AGENT=${here?.pane_id ?? ''}`, '--no-focus');
  // A new split takes half. Give back all but the few lines it needs.
  try { const { layout } = await herdr('pane', 'layout', '--pane', pane.pane_id), split = layout.splits.filter((s) => s.direction === 'down').sort((a, b) => a.rect.height - b.rect.height)[0], spare = 0.5 - 7 / split.rect.height; if (spare > 0.02) await herdr('pane', 'resize', '--pane', pane.pane_id, '--direction', 'down', '--amount', spare.toFixed(3)); } catch { /* only its size */ }
}
