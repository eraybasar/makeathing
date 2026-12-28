// The hosted viewer's other half: the CAD kernel and the design, off the page's own thread so the view stays smooth.
// Design code runs here and nowhere else. It is the agent's own writing, shown to the person who asked for it, inside
// the frame their app made for it; the server never runs it.
import * as R from 'replicad';
import { toolbox } from '../toolbox.js';
import { backend, alone } from './backend.js';

let back;
const post = (m) => self.postMessage(m);
/** The design's module, from its text. */
const load = async (code) => { const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' })); try { return await import(url); } finally { URL.revokeObjectURL(url); } };

/** glue, wasm: OpenCascade's two files as its makers publish them. The page fetched them; they are never packed into this file. */
async function boot({ glue, wasm }) {
  const url = URL.createObjectURL(new Blob([glue], { type: 'text/javascript' })), { default: init } = await import(url); URL.revokeObjectURL(url);
  // This build of the glue takes no bytes, only an address or an instance: given neither, it fetches the 23 MB once more.
  R.setOC(await new Promise((ok, no) => { init({ instantiateWasm: (imports, got) => { WebAssembly.instantiate(wasm, imports).then((r) => got(r.instance)).catch(no); }, print: () => {}, printErr: () => {} }).then(ok, no); }));
  // Defence in depth. The frame's own rules are the wall: a design has no business on the network.
  for (const name of ['fetch', 'WebSocket', 'EventSource', 'XMLHttpRequest', 'importScripts', 'indexedDB', 'caches', 'BroadcastChannel']) { try { Object.defineProperty(self, name, { value: undefined, configurable: false }); } catch { /* absent */ } }
  back = backend(toolbox(R, alone), load, (event, data) => post({ event, data }));
}

self.onmessage = async ({ data: { n, boot: start, set, report, view, ...ask } }) => {
  try { post({ n, data: start ? await boot(start) : set ? await back.set(set) : report ? await back.report(report, view) : await back.ask(ask) }); }
  catch (e) { post({ n, error: e?.message ?? String(e) }); }
};
