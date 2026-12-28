// Runs in a separate, locked-down process: design code gets the CAD toolbox and nothing else.
import module from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadKernel } from './kernel.js';
import { remember } from './memo.js';
import { build, fault } from './build.js';

const send = process.send.bind(process), exit = process.exit.bind(process);
const size = process.memoryUsage.bind(process), warm = process.argv[2] === 'warm';
process.on('disconnect', () => exit(0));
let kernel, memory = null, turn = 0; // the warm process keeps these between jobs
process[warm ? 'on' : 'once']('message', async (job) => {
  const leave = (code) => (warm ? undefined : () => exit(code));
  try { const result = await run(job); send({ ok: true, result, heavy: warm && size().rss > 1.6e9 }, leave(0)); }
  catch (e) {
    let msg = e?.message ?? fault(e);
    const line = String(e?.stack ?? '').match(/design\.mjs[^:]*:(\d+)/)?.[1];
    if (line) msg += ` (design.mjs line ${line})`;
    send({ ok: false, error: msg }, leave(1));
  }
});

async function prepare(dir) {
  const loaded = await loadKernel(dir); if (warm) memory = remember(loaded, dir);
  const root = pathToFileURL(dir + path.sep).href;
  module.registerHooks({
    resolve(specifier, context, next) {
      if (context.parentURL?.startsWith(root) && !/^\.{1,2}\//.test(specifier)) throw new Error(`Designs can only import their own files, not "${specifier}". The CAD toolbox is the function's second argument.`);
      const found = next(specifier, context);
      if (context.parentURL?.startsWith(root) && !found.url.startsWith(root)) throw new Error(`"${specifier}" is outside the project folder.`);
      return warm && found.url.startsWith(root) ? { ...found, url: `${found.url.split('?')[0]}?${turn}` } : found; // read afresh each time, so nothing carries over from the last run
    },
  });
  // Defence in depth. The process permissions are the real wall for files and programs.
  for (const name of ['process', 'fetch', 'WebSocket', 'EventSource', 'XMLHttpRequest']) { try { Object.defineProperty(globalThis, name, { value: undefined, configurable: false }); } catch { /* absent */ } }
  return loaded;
}

async function run(job) {
  const { R, k } = await (kernel ??= prepare(job.dir)); turn++;
  return build(job, { R, k, source: await import(pathToFileURL(path.join(job.dir, 'design.mjs')).href), memory });
}
