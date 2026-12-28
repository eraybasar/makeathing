import { decode } from '../codec.js';
/** Build an element. Children are always text or nodes, so names from a design can never become markup. */
export function h(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (v == null || (v === false && !k.startsWith('aria-'))) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (['value', 'checked', 'selected', 'disabled'].includes(k)) continue; else e.setAttribute(k, v); }
  e.append(...children.flat(3).filter((c) => c != null && c !== false && c !== ''));
  for (const k of ['value', 'checked', 'selected', 'disabled']) if (props[k] != null) e[k] = k === 'value' ? props[k] : !!props[k]; // after min and max, which would clamp
  return e;
}
/** The hosted viewer: the page is its own backend, with a worker in the server's place and an app around it to tell. Set before this file loads. */
export const local = globalThis.makeathingHost ?? null;
/** Inside an app that frames this page (Pi Roam): the page has no address of its own to ask, so every request goes through the app. */
export const within = document.documentElement.dataset.within ?? '';
const asks = new Map(), news = new Map(); let count = 0;
const pack = async (blob) => { const b = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
const unpack = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
if (within) addEventListener('message', ({ source, data }) => {
  if (source !== parent || !data) return;
  if (data.makeathing === 'answer') { const done = asks.get(data.n); asks.delete(data.n); if (data.failed) done?.no(new Error(data.failed)); else done?.ok(new Response(data.packed ? unpack(data.body) : data.body, { status: data.status, headers: { 'content-disposition': data.named ?? '' } })); }
  if (data.makeathing === 'news') news.get(data.event)?.(data.data);
});
const ask = (path, { method = 'GET', headers, body } = {}) => local ? local.ask(path, { method, body }) : within
  ? new Promise((ok, no) => { (async () => { if (body?.size > 40e6) throw new Error('That file is too large to send from here. Copy it into the design\u2019s folder instead.'); const packed = body instanceof Blob, sent = packed ? await pack(body) : body, n = ++count; asks.set(n, { ok, no }); parent.postMessage({ makeathing: 'ask', n, method, path, body: sent, packed }, '*'); })().catch(no); })
  : fetch(path, { method, headers, body });
const read = async (r) => { if (local) return r; const t = await r.text(), d = t ? decode(t) : {}; if (!r.ok) throw new Error(d.error ?? 'That did not work.'); return d; };
export const api = {
  state: () => ask('/api/state').then(read), get: (p) => ask(`/api/${p}`).then(read),
  post: (p, body) => ask(`/api/${p}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-makeathing': '1' }, body: JSON.stringify(body) }).then(read),
  upload: (f) => ask(`/api/import?name=${encodeURIComponent(f.name)}`, { method: 'POST', headers: { 'x-makeathing': '1' }, body: f }).then(read),
};
/** Copying needs a permission a framed page may not have; the older way does not. */
export async function copy(text) {
  try { await navigator.clipboard.writeText(text); } catch { const t = h('textarea', { style: 'position:fixed;opacity:0' }); t.value = text; document.body.append(t); t.select(); const ok = document.execCommand('copy'); t.remove(); if (!ok) throw new Error('This app does not let the page copy.'); }
}
export async function download(from, name) {
  if (local) return local.download(from, name); let blob;
  if (typeof from === 'string') { const r = await ask(from); if (!r.ok) throw new Error((await r.json()).error); name = r.headers.get('content-disposition').match(/filename="(.+)"/)[1]; blob = await r.blob(); } else blob = new Blob([from]);
  if (within) { parent.postMessage({ makeathing: 'file', name, blob }, '*'); return; } // the app saves it: a framed page may not
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export function live(on) { if (local) return local.listen(on); if (within) { for (const [k, f] of Object.entries(on)) news.set(k, f); parent.postMessage({ makeathing: 'listen' }, '*'); return; } const s = new EventSource('/events'); let lost = false; for (const [k, f] of Object.entries(on)) s.addEventListener(k, (e) => f(JSON.parse(e.data))); s.onerror = () => { lost = true; }; s.onopen = () => { if (lost) { lost = false; on.state(); } }; }
