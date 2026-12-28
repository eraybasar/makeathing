// The viewer as an MCP App: shown inside ChatGPT, Codex, Claude or any other app that takes one. The design is built
// here, in a worker, so the server never runs design code. What the build found goes back to the agent from here.
import { icon } from '../viewer/icons.js';

// start.js has already met the app, and knows how files get here.
const root = document.documentElement, wait = document.getElementById('wait'), { app, file, early, said } = globalThis.makeathingStart;
const HIGH = 640, LONG = 100000, b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); };
const fetching = (done, total) => said(`Fetching the CAD kernel, ${Math.round(done / 1e6)}${total ? ` of ${Math.round(total / 1e6)}` : ''} MB…`);

/* ---------- the worker ---------- */
let worker = null, started = null, count = 0, design = null, on = {}, sent = new Map(), later;
const asks = new Map(), shown = {}; shown.once = new Promise((ok) => { shown.ok = ok; });
const heard = ({ data }) => {
  if (data.event) { if (design?.live) { on[data.event]?.(data.data); if (data.event === 'checked') { clearTimeout(later); later = setTimeout(() => told(design, ['build']), 900); } } return; }
  const a = asks.get(data.n); if (!a) return; asks.delete(data.n); clearTimeout(a.timer); if ('error' in data) a.no(new Error(data.error)); else a.ok(data.data);
};
/** Ask the worker for one thing. A design that never ends is stopped, and the kernel starts afresh for the next. */
const call = (message, ms = LONG) => new Promise((ok, no) => {
  const n = ++count, timer = setTimeout(() => { stop(`Stopped after ${ms / 1000} s. Look for an endless loop, or simplify the shape.`); }, ms);
  asks.set(n, { ok, no, timer }); worker.postMessage({ n, ...message });
});
const stop = (why) => { worker?.terminate(); worker = started = null; for (const a of asks.values()) { clearTimeout(a.timer); a.no(new Error(why)); } asks.clear(); };
// A worker has to come from the page's own address, and this page has none: it is made from the script's text.
const start = () => (started ??= (async () => {
  // OpenCascade comes as its makers publish it, two files beside ours, never packed into one of them.
  const [text, glue, wasm] = await Promise.all([file('worker.js'), file('replicad_single.js'), file('replicad_single.wasm', design?.live ? undefined : fetching)]); if (!design?.live) said('Starting the CAD kernel…');
  worker = new Worker(URL.createObjectURL(new Blob([text], { type: 'text/javascript' })), { type: 'module' }); worker.onmessage = heard;
  worker.onerror = (e) => stop(e.message || 'The CAD kernel stopped.'); await call({ boot: { glue, wasm } });
})().catch((e) => { started = null; throw e; }));

/* ---------- telling the agent ---------- */
const picture = (data) => ({ type: 'image', data, mimeType: 'image/png' });
/** The reports the agent asked for, one at a time as they finish: kept by the server for `result`, and left as context for its next turn. */
async function told(d, kinds) {
  for (const kind of kinds) {
    let r; try { await start(); r = await call({ report: kind, view: d.view }); } catch (e) { r = { failed: true, text: e.message }; } if (d !== design) return;
    app.callServerTool({ name: 'report', arguments: { id: d.id, kind, text: r.text, pictures: r.pictures ?? [], failed: !!r.failed } }).catch(() => {});
    if (kind === 'build') app.updateModelContext({ content: [{ type: 'text', text: `Makeathing design ${d.id}, as its viewer shows it now:\n${r.text}` }, ...(r.pictures ?? []).map(picture)] }).catch(() => {});
    if (r.failed && kind === 'build') return;
  }
}
/** A design to show: what `build` answered with. */
async function show(d) {
  if (!d?.id || typeof d.code !== 'string' || d.id === design?.id) return; design = d;
  const failed = (text, why) => { if (d !== design) return; said(text); wait?.classList.add('fault'); app.callServerTool({ name: 'report', arguments: { id: d.id, kind: 'build', failed: true, text: why } }).catch(() => {}); };
  try { await start(); } catch (e) { return failed(`The CAD kernel could not start in this app. ${e.message}`, `The viewer could not start its CAD kernel in this app, so nothing was built: ${e.message} It needs WebAssembly and a worker, which this app's rules for the frame may not allow. Tell the person, and do not keep trying.`); }
  // A design that never ends takes the kernel with it. The next one starts a new kernel.
  said('Building…'); try { await call({ set: { code: d.code, setup: d.setup ?? null } }); } catch (e) { return failed(e.message, `This design does not build.\n${e.message}`); }
  if (d !== design) return; d.live = true; wait?.remove(); const first = !shown.done; shown.done = true; shown.ok(); if (!first) on.state?.({}); told(d, ['build', ...(d.also ?? [])]);
}

/* ---------- what the viewer's page asks of its backend ---------- */
const where = (f) => (f.targets?.length ? ` on ${f.targets.map((t) => `${t.part}${t.point ? ` at ${t.point.map((n) => +n.toFixed(1)).join(', ')} (its own axes)` : ''}`).join('; ')}` : '');
/** A note the person pinned goes to the agent as their next message, with the marked picture. */
async function comment({ picture: marked, ...f }) {
  if (!String(f.text ?? '').trim()) throw new Error('Say what to change.'); const id = Math.random().toString(36).slice(2, 10);
  const content = [{ type: 'text', text: `${f.text.trim()}\n\n(Pinned in the Makeathing viewer${where(f)}, design ${design?.id}.${marked ? ' The marked picture is attached.' : ''} Change only what this points at.)` }, ...(marked ? [picture(marked.split(',')[1])] : [])];
  sent.set(id, app.sendMessage({ role: 'user', content }).then((r) => !r?.isError, () => false)); return { id, ...f };
}
globalThis.makeathingHost = {
  async ask(path, { method = 'GET', body } = {}) { await shown.once; if (method === 'POST' && path.startsWith('/api/feedback')) return comment(JSON.parse(body)); await start(); return call({ method, path, body }, path.startsWith('/api/stress') ? 2 * LONG : LONG); },
  listen(handlers) { on = handlers; },
  noted: (id) => sent.get(id) ?? Promise.resolve(false),
  /** Files go out through the app: a framed page may not save any. */
  async download(from, name) {
    let data = from; if (typeof from === 'string') ({ name, data } = (await this.ask(from)).file);
    const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : new Uint8Array(data);
    if (app.getHostCapabilities()?.downloadFile) { const r = await app.downloadFile({ contents: [{ type: 'resource', resource: { uri: `file:///${encodeURIComponent(name)}`, mimeType: 'application/octet-stream', blob: b64(bytes) } }] }); if (r?.isError) throw new Error('The app did not save the file.'); return; }
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([bytes])), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },
  /** Buttons of this app's own, for the viewer's header. */
  acts() { const c = app.getHostContext(); if (!c?.availableDisplayModes?.includes('fullscreen')) return []; const full = c.displayMode === 'fullscreen'; return [Object.assign(document.createElement('button'), { className: 'only-icon', title: full ? 'Back into the chat' : 'Full screen', onclick: () => app.requestDisplayMode({ mode: full ? 'inline' : 'fullscreen' }).catch(() => {}) }, { ariaLabel: full ? 'Back into the chat' : 'Full screen' })].map((b) => { b.append(icon('fit')); return b; }); },
};

/* ---------- the app around it ---------- */
/** In the chat the frame is as tall as it is told to be; full screen, as tall as the app makes it. */
function fit() {
  const c = app.getHostContext() ?? {}, room = c.containerDimensions ?? {}, full = c.displayMode === 'fullscreen', high = full ? null : room.height ?? Math.min(HIGH, room.maxHeight ?? HIGH);
  root.style.height = high ? `${high}px` : '100vh'; if (high && !('height' in room)) app.sendSizeChanged({ height: high }).catch(() => {}); dispatchEvent(new Event('resize'));
}
// The design's text comes beside the answer, or, from an app that drops that, with the call itself.
let asked = null; app.ontoolinput = (i) => { asked = i?.arguments ?? null; };
app.ontoolresult = (r) => show(r?.structuredContent && { ...r.structuredContent, code: r._meta?.makeathing?.code ?? r.structuredContent.code ?? asked?.code });
app.onhostcontextchanged = () => { fit(); on.extras?.(); };
start().catch(() => {}); // the kernel is the slow part: fetch it while the app is still sending the design
if (early.ontoolinput) app.ontoolinput(early.ontoolinput); if (early.ontoolresult) app.ontoolresult(early.ontoolresult);
fit(); await import('../viewer/app.js'); fit();
