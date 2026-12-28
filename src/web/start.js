// What an app frames first: small enough to stand in the page itself. It answers the app at once (ChatGPT gives up on
// a viewer that is silent for 5 seconds), then brings in the rest. Straight from the server where the frame may reach
// it. Where it may not, through the app: ChatGPT frames viewers on the web, and its browser keeps such pages away from
// a server on the person's own computer, but the app itself talks to that server anyway.
import { App } from '@modelcontextprotocol/ext-apps/app-with-deps';

const { assets, v } = document.documentElement.dataset, wait = document.getElementById('wait'), AT_ONCE = 3;
const app = new App({ name: 'Makeathing', version: v ?? '0' }, { availableDisplayModes: ['inline', 'fullscreen'] }, { autoResize: false });
const said = (text, fault = false) => { if (wait) wait.firstChild.textContent = text; if (fault) wait?.classList.add('fault'); };
const bytes = (b64) => { const s = atob(b64), out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };
const joined = (parts) => { const all = new Uint8Array(parts.reduce((n, q) => n + q.length, 0)); let o = 0; for (const q of parts) { all.set(q, o); o += q.length; } return all; };

async function direct(name, tell) {
  const r = await fetch(`${assets}/${name}?v=${v}`); if (!r.ok) throw new Error(`the server answered ${r.status}`);
  const total = +(r.headers.get('x-size') ?? 0), parts = []; let done = 0;
  for (const from = r.body.getReader(); ;) { const { done: end, value } = await from.read(); if (end) return joined(parts); parts.push(value); done += value.length; tell(done, total); }
}
/** The same file as pieces of a zip, each one an answer the app passes on. */
async function through(name, tell) {
  if (!app.getHostCapabilities()?.serverResources) throw new Error('this app passes no files on');
  const piece = async (n) => { const c = (await app.readServerResource({ uri: `makeathing://files/${v}/${name}/${n}` })).contents[0]; return { data: bytes(c.blob), ...c._meta?.makeathing }; };
  const first = await piece(0), { pieces, size } = first, got = [first.data]; let next = 1, done = 1; tell(size / pieces, size);
  await Promise.all(Array.from({ length: AT_ONCE }, async () => { while (next < pieces) { const n = next++; got[n] = (await piece(n)).data; tell((size * ++done) / pieces, size); } }));
  return new Uint8Array(await new Response(new Blob(got).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
let way = null;
/** One of the viewer's own files. Whichever way worked for the first one is the way for all of them. */
async function file(name, tell = () => {}) {
  if (way) return way(name, tell);
  try { const out = await direct(name, tell); way = direct; return out; }
  catch (near) { try { const out = await through(name, tell); way = through; return out; } catch (far) { throw new Error(`${name} could not be fetched: ${near.message}; ${far.message}.`); } }
}

// The app may send the design before the viewer is here to take it: it waits.
const early = {}; for (const on of ['ontoolinput', 'ontoolresult']) app[on] = (p) => { early[on] = p; };
globalThis.makeathingStart = { app, file, early, said };
try {
  await app.connect(); said('Fetching the viewer…'); const room = app.getHostContext()?.containerDimensions ?? {}; if (!('height' in room)) app.sendSizeChanged({ height: Math.min(640, room.maxHeight ?? 640) }).catch(() => {});
  const css = new TextDecoder().decode(await file('app.css')); document.head.prepend(Object.assign(document.createElement('style'), { textContent: css }));
  if (way === direct) await import(`${assets}/widget.js?v=${v}`);
  else { const url = URL.createObjectURL(new Blob([await file('widget.js')], { type: 'text/javascript' })); try { await import(url); } finally { URL.revokeObjectURL(url); } }
} catch (e) {
  console.error(`Makeathing: ${e?.stack ?? e}`);
  said(app.getHostVersion() ? `The viewer could not start in this app. ${e.message}` : `This page is the Makeathing viewer, for an app to show. ${e.message}`, true);
  // The agent is waiting to hear about a design that will never be built.
  const tell = (r) => { const id = r?.structuredContent?.id; if (id) app.callServerTool({ name: 'report', arguments: { id, kind: 'build', failed: true, text: `The viewer could not start in this app, so nothing was built: ${e.message} It needs scripts and workers made from blobs, and WebAssembly, which this app's rules for the frame may not allow. Tell the person, and do not keep trying.` } }).catch(() => {}); };
  app.ontoolresult = tell; tell(early.ontoolresult);
}
