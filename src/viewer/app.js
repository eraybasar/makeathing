import { settingOf, THINGS } from '../settings.js';
import { joke, litter } from './titles.js';
import { note, sticky, chalk, STICKY } from './paper.js';
import { h, live, api, download, copy, within, local } from './ui.js';
import { Stage, THREE, around } from './stage.js';
import { sample } from './surface.js';
import { icon } from './icons.js';
import { cube } from './cube.js';
import { decode, heat, scaleTop } from '../codec.js';
import { createSim, SCENE } from '../sim.js';
import { beds, bedName } from '../files.js';
import { bedFile, partFile } from '../plate.js';
import { told } from '../lint.js';
import { tray as trayOf } from '../tray.js';
import { clock, compose, translation, pose } from '../math.js';
import { film, TOOLS } from '../film.js';
import { Loom } from './loom.js';
import { lengthNote, lit as shining } from '../wiring.js';
import { Shop } from './shop.js';
import { Draft } from './draft.js';
import { Tips } from './tips.js';
import { Joints, leader, limits, clampTo } from './joints.js';
import { Notes } from './notes.js';
import { MAKES, PICKS, KINDS } from '../materials.js';
import { slings } from '../printers.js';

const shared = document.getElementById('shared'), app = document.getElementById('app'), small = matchMedia('(max-width: 760px)');
const S = { off: new Set(), room: 0.4, state: null, tab: 'design', tool: 'turn', sel: new Set(), hidden: new Set(), only: null, stress: {}, edits: {}, test: null, scene: null, bend: 0, explode: 0, section: null, panel: true };
const D = () => S.state?.design, fmt = (v, d = 1) => (Number.isFinite(v) ? String(+v.toFixed(d)) : 'over 100'), grams = (g) => (g >= 1000 ? `${fmt(g / 1000, 2)} kg` : `${fmt(g)} g`), hex = (c) => (/^#[\da-f]{6}$/i.test(c) ? c : '#999999');

/* ---------- frame ---------- */
const host = h('main', { id: 'stage' }), title = h('h1', {}, 'Makeathing'), versions = h('div', { class: 'tagged' }), above = h('div', { class: 'above' }), scroll = h('div', { class: 'scroll' }), side = h('aside', { class: 'side', id: 'side', 'aria-label': 'Details' }, above, scroll), info = h('section', { class: 'info', 'aria-label': 'Selected part' }), right = h('div', { class: 'acts' });
const TABS = [['design', 'Design'], ['test', 'Try it'], ['make', 'Make']], tabs = h('nav', { class: 'tabs', role: 'tablist' }, TABS.map(([id, n], k) => h('button', { role: 'tab', id: `tab-${id}`, 'aria-label': n, title: `Step ${k + 1}: ${n} (${k + 1})`, onclick: () => go(id) }, icon(id), h('span', {}, n))));
const toggle = h('button', { class: 'only-icon', 'aria-label': 'Show or hide the details panel', onclick: () => { S.panel = !S.panel; fit(); } }, icon('panel'));
app.append(host, h('header', {}, h('div', { class: 'name' }, title, versions), tabs, right), side, info);
const stage = new Stage(host), tips = new Tips(stage), ink = h('canvas', { id: 'ink' }), bar = h('div', { class: 'bar', role: 'toolbar', 'aria-label': 'Tools' }), tray = h('div', { class: 'tray' }), over = h('div', {}), grip = h('button', { class: 'grip', 'aria-label': 'Slide the cut', hidden: '' }, icon('swap')), work = h('div', { class: 'work', hidden: '' });
const compass = cube((n) => stage.look(n, { box: aim() })), slideKey = h('button', { class: 'only-icon', 'aria-label': 'Move the view (V)', 'aria-pressed': 'false', title: 'Move the view: drag to slide it. Right-drag or Shift-drag also works at any time.', onclick: () => setPan(!S.pan) }, icon('move')), views = h('div', { class: 'views' }, compass, slideKey, h('button', { class: 'only-icon', 'aria-label': 'Starting view (F)', title: 'Starting view', onclick: () => stage.look(D()?.view ?? [1, -1.5, 0.85], { box: aim() }) }, icon('home')));
const notes = new Notes(stage, host); host.append(ink, over, grip, work); app.append(h('div', { class: 'dock' }, tray, bar), views); tips.others = () => [bar, views];
const aim = () => S.aim?.() ?? stage.box({ at: S.tab === 'design' && S.explode ? 'apart' : 'now' });
/** Slide panels and tell the stage how much room is left. */
function fit(now) {
  app.classList.toggle('shut', !S.panel); toggle.setAttribute('aria-expanded', S.panel); const phone = small.matches;
  stage.margins(phone ? { left: 0, right: 0, top: 62, bottom: S.panel ? Math.round(innerHeight * 0.4) + 66 : 120 } : { left: 0, right: S.panel ? 348 : 0, top: 70, bottom: 80 }, now);
}
const resized = () => { const room = stage.room; fit(true); stage.room = room; stage.reframe(); }; small.addEventListener('change', resized); addEventListener('resize', resized);
const filled = (e) => { const { min, max, value } = e; e.style.setProperty('--n', (value - (min || 0)) / ((max || 100) - (min || 0) || 1)); return e; };
document.addEventListener('input', (e) => { if (e.target.type === 'range') filled(e.target); });
/** A choice between a few. The highlight glides to the one under the pointer, and home again when it leaves. */
const spots = {}, hovers = matchMedia('(hover: hover)');
function segments(props, buttons) {
  const box = h('div', { role: 'group', ...props }, buttons), key = buttons.map((b) => b.textContent).join(), on = () => buttons.find((b) => b.getAttribute('aria-pressed') === 'true');
  const lay = (p) => { for (const k of ['x', 'y', 'w', 'h']) box.style.setProperty(`--${k}`, `${p[k]}px`); }, move = (b) => { if (!b?.offsetWidth) return; lay(spots[key] = { x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, h: b.offsetHeight }); for (const q of buttons) q.classList.toggle('lit', q === b); };
  for (const b of buttons) b.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && move(b)); box.addEventListener('pointerleave', () => move(on())); box.addEventListener('click', (e) => move(buttons.find((b) => b.contains(e.target)) ?? on()));
  // A redrawn panel starts from where the highlight was, so it never jumps.
  new ResizeObserver(() => { const from = !box.classList.contains('glide') && spots[key]; if (from) { lay(from); void getComputedStyle(box, '::before').transform; box.classList.add('glide'); } move((hovers.matches && buttons.find((b) => b.matches(':hover'))) || on()); if (!from) requestAnimationFrame(() => box.classList.add('glide')); }).observe(box);
  return box;
}
const range = (props) => filled(h('input', { type: 'range', ...props }));

let toastTimer; const toast = (text, ms = 4500) => { clearTimeout(toastTimer); const old = host.querySelector('.toast'); if (!text) { if (old) { old.classList.add('bye'); setTimeout(() => old.remove(), 200); } return; } if (old && !old.classList.contains('bye')) old.textContent = text; else host.append(h('div', { class: 'toast', role: 'status' }, text)); if (ms) toastTimer = setTimeout(() => toast(''), ms); };
/** A note is saved. Inside an app that can pass it on, ask it to, and say whether it went. */
const noted = ({ id }) => {
  const saved = (why) => toast(`${why ? `${why} ` : ''}Saved. Tell your agent to check your notes, unless it is already waiting for them.`, 7000); if (local) return local.noted(id).then((sent) => toast(sent ? 'Sent to your agent.' : 'That could not be sent from here. Say it in the chat instead.', 7000)); if (!within) return saved();
  const heard = (e) => { if (e.source !== parent || e.data?.makeathing !== 'comment' || e.data.id !== id) return; done(); if (e.data.sent) toast('Sent to your agent.'); else saved(String(e.data.said ?? '')); }, done = () => { clearTimeout(late); removeEventListener('message', heard); }, late = setTimeout(() => { done(); saved(); }, 8000);
  addEventListener('message', heard); parent.postMessage({ makeathing: 'comment', id }, '*');
};
const attempt = async (fn) => { try { return await fn(); } catch (e) { toast(e.message, 8000); } };

/** Never rebuild the panel under someone's finger. */
let pressed = false, gliding = null, waiting = null; const quietly = (fn) => { if (pressed || gliding) waiting = fn; else fn(); }, settle = () => setTimeout(() => { if (pressed || gliding || !waiting) return; const f = waiting; waiting = null; f(); });
for (const el of [side, info]) el.addEventListener('pointerdown', () => { pressed = true; }); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { if (!pressed) return; pressed = false; settle(); });
// The focus frame is for people using the keyboard.
for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => document.documentElement.classList.toggle('by-hand', t === 'pointerdown'), true);
/** Pressing a slider beside its grip glides there, and what it controls moves along. Taking the grip itself is left to the browser. */
document.addEventListener('pointerdown', (e) => {
  const r = e.target; if (r.type !== 'range' || r.disabled || e.button || calm.matches) return; gliding?.end(); const lo = +r.min || 0, hi = +(r.max || 100), grip = 18, box = r.getBoundingClientRect();
  const under = (x) => lo + Math.min(1, Math.max(0, (x - box.left - grip / 2) / (box.width - grip))) * (hi - lo); if (Math.abs(e.clientX - box.left - grip / 2 - ((+r.value - lo) / (hi - lo)) * (box.width - grip)) <= grip / 2 + 2) return;
  e.preventDefault(); r.focus({ preventScroll: true }); try { r.setPointerCapture(e.pointerId); } catch { /* already let go */ }
  const step = r.step, tidy = (v) => { r.step = step; r.value = v; return r.value; }, me = (gliding = { held: true }); let now = +r.value, told = r.value, goal = +tidy(under(e.clientX)), last = performance.now();
  const tell = (kind) => r.dispatchEvent(new Event(kind, { bubbles: true })), off = new AbortController(), on = { signal: off.signal };
  r.addEventListener('pointermove', (m) => { goal = +tidy(under(m.clientX)); }, on); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { me.held = false; }, on);
  me.end = () => { now = goal; me.held = false; tick(last); }; // the next press need not wait
  const tick = (t) => {
    now += (goal - now) * (1 - Math.exp(-Math.max(0, t - last) / 45)); last = Math.max(last, t); const there = Math.abs(goal - now) < (hi - lo) * 0.002; if (there) now = goal;
    if (gliding !== me) return; const v = tidy(now); if (v !== told) { told = v; tell('input'); }
    if (there && !me.held) { off.abort(); tell('change'); gliding = null; settle(); /* a redraw waits until after the next press */ return; }
    if (!there) { r.step = 'any'; r.value = now; filled(r); } requestAnimationFrame(tick); // between steps it still moves evenly
  }; requestAnimationFrame(tick);
}, true);
for (const t of ['mousedown', 'touchstart']) document.addEventListener(t, (e) => { if (gliding && e.target.type === 'range') e.preventDefault(); }, { capture: true, passive: false });
function fillPanel(list, fresh) { const at = scroll.scrollTop, [first, ...rest] = list.filter(Boolean), pick = first?.classList.contains('views2') ? first : null, focus = side.contains(document.activeElement) ? document.activeElement.getAttribute('aria-label') : null; above.replaceChildren(...[pick].filter(Boolean)); scroll.replaceChildren(h('div', { class: fresh ? 'page in' : 'page' }, pick ? rest : [first, ...rest])); scroll.scrollTop = fresh ? 0 : at; if (focus && !fresh) [...side.querySelectorAll('[aria-label]')].find((e) => e.getAttribute('aria-label') === focus)?.focus({ preventScroll: true }); }

/* ---------- loading ---------- */
const me = Math.random().toString(36).slice(2), busy = (on) => { clearTimeout(busy.timer); if (on) busy.timer = setTimeout(() => { work.hidden = false; }, 350); else work.hidden = true; };
const load = async (first) => take(shared ? decode(shared.textContent) : await api.state(), first);
/** Show a design that just arrived. brisk: one of many while a slider moves. */
function take(next, first, brisk) {
  const old = D(); S.state = next; if (next.stress) S.stress = next.stress; if (old && !shared) S.stress = {};
  const d = D(); document.title = title.textContent = d?.title ?? next.dir ?? 'Makeathing'; toast(''); host.querySelector('.fault')?.remove(); busy(false);
  if (next.error) host.append(h('div', { class: 'fault', role: 'alert' }, h('b', {}, d ? 'The last change did not build. Showing the version before it.' : 'This design does not build yet.'), next.error));
  if (d) {
    for (const p of d.params) if (p.id in S.edits) { if (S.edits[p.id] === p.value) delete S.edits[p.id]; else p.value = S.edits[p.id]; }
    const has = new Set(d.parts.map((p) => p.id)); for (const set of [S.sel, S.hidden]) for (const id of set) if (!has.has(id)) set.delete(id); if (S.only && !S.only.some((id) => has.has(id))) S.only = null; for (const k of Object.keys(stage.values)) if (!d.joints.some((j) => j.id === k)) delete stage.values[k];
  }
  head(); enter({ first: first || !old, fresh: first || !old, reload: true, brisk }); news(); clearTimeout(shells.timer); S.hulls = null; if (d && !shared) { for (const p of d.parts) p.hulls ??= old?.parts.find((q) => q.key && q.key === p.key)?.hulls; shells.timer = setTimeout(shells, 700); }
}
/** Shapes for the physics: fetched once things are quiet, or as soon as Try it needs them. */
const shells = () => { const d = D(); clearTimeout(shells.timer); if (d.parts.every((p) => p.hulls)) return Promise.resolve(); return (S.hulls ??= api.get('hulls').then((all) => { for (const p of d.parts) p.hulls ??= all[p.id]; }).catch(() => { S.hulls = null; })); };
const news = () => { const s = S.state.status; if (s?.text && Date.now() - new Date(s.at) < 60000 && s.at !== S.lastStatus) { S.lastStatus = s.at; toast(s.text, 9000); } };

/* ---------- header ---------- */
function menu(label, content) { const box = h('div', { class: 'menu' }), b = h('button', { 'aria-haspopup': 'true', 'aria-expanded': 'false', onclick: () => { const open = box.children[1]; closeMenus(); if (!open) { box.append(h('div', {}, content())); b.setAttribute('aria-expanded', 'true'); } } }, label); box.append(b); return box; }
const closeMenus = () => document.querySelectorAll('.menu > div').forEach((d) => { d.previousSibling.setAttribute('aria-expanded', 'false'); d.remove(); });
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.menu')) closeMenus(); });
function head() {
  const now = TABS.findIndex(([id]) => id === S.tab); TABS.forEach(([id], k) => { const b = document.getElementById(`tab-${id}`); b.setAttribute('aria-selected', k === now); b.classList.toggle('past', k < now); });
  const v = S.state?.versions ?? [], d = D();
  title.title = d?.about ?? ''; versions.replaceChildren(...[!shared && !local && menu(v.length ? `v${v.at(-1).n}` : 'Versions', () => [h('button', { onclick: () => attempt(async () => { closeMenus(); const r = await api.post('save', { title: 'Saved from the viewer' }); toast(r.unchanged ? `Nothing changed since v${r.n}` : `Saved v${r.n}`); await extras(); }) }, 'Save this as a version'), ...[...v].reverse().map((q) => h('button', { title: 'Go back to this version', onclick: () => attempt(async () => { closeMenus(); toast(`Going back to v${q.n}…`, 0); S.edits = {}; await api.post('restore', { n: q.n }); }) }, `v${q.n}  ${q.title}`, h('small', {}, `${new Date(q.at).toLocaleString()}${q.reason ? `. ${q.reason}` : ''}`)))])].filter(Boolean));
  right.replaceChildren(...[d && menu([icon('export'), h('span', {}, 'Export')], () => { const run = (format) => () => { closeMenus(); save(format); }, has = (m) => d.parts.some((p) => p.make === m); return [
      has('print') && h('button', { onclick: run('3mf') }, '3MF for printing', h('small', {}, 'Printed parts, laid out on beds')), has('print') && S.state.slices && h('button', { onclick: run('bambu') }, 'Bambu Studio project', h('small', {}, 'All plates, filaments and settings in one file')), h('button', { onclick: run('stl') }, 'STL', h('small', {}, 'Every made part, one file each')),
      !shared && h('button', { onclick: run('step') }, 'STEP', h('small', {}, 'Exact solids for other CAD programs')), !shared && (has('laser') || has('hand')) && h('button', { onclick: run('dxf') }, 'DXF outlines', h('small', {}, 'Flat parts, for a laser or knife')),
      !shared && !local && h('button', { onclick: () => attempt(async () => { closeMenus(); toast('Running the tests and packing the page…', 0); await download('/api/share'); toast(''); }) }, 'Page to share', h('small', {}, 'One HTML file that works offline'))].filter(Boolean); }), ...(local?.acts() ?? []), toggle].filter(Boolean));
}
function save(format, { part, make } = {}) {
  const d = D(), printer = S.state.bed;
  if (!shared) { const q = new URLSearchParams({ format, ...(part && { part }), ...(make && { make }), ...(S.bare && { supports: 'no' }) }); attempt(async () => { toast('Preparing the file…', 0); await download(`/api/export?${q}`); toast('Downloaded. Have someone qualified check anything that carries weight.'); }); return; }
  attempt(() => { const chosen = d.parts.filter((p) => (part ? p.id === part : make ? p.make === make : p.make !== 'buy')); if (format === 'stl') for (const p of chosen) download(partFile(p, { supports: !S.bare, bed: printer.size }), `${p.id}.stl`); else beds(d, printer, { supports: !S.bare }).plates.forEach((p, i, all) => download(bedFile(p, d.title), bedName(all, i))); });
}

/* ---------- moving between tabs ---------- */
let warming = 0; const where = (d, scene) => settingOf(d, scene), placeOf = (d, scene) => scene?.place ?? (Math.max(...stage.box({ at: 'rest' }).size) > 430 ? 'floor' : 'desk');
function go(tab) { if (tab === S.tab || !D()) return; if (S.tab === 'design') S.facing = stage.facing; S.tab = tab; app.classList.toggle('testing', tab !== 'design'); app.classList.toggle('trying', tab === 'test'); S.open = null; setTool('turn'); head(); enter({ fresh: true }); }
/** Bring the stage to what this tab shows. Nothing is thrown away: parts, cut and camera all travel from where they are. */
function enter({ fresh, first, reload, brisk } = {}) {
  const d = D(); if (!d) { sketching(first); fillPanel([h('h2', {}, S.state.sketch?.shapes?.length ? 'Taking shape' : 'Nothing here yet'), h('p', {}, 'Ask your agent to design something. It appears here as it takes shape.')], true); bar.replaceChildren(); fit(first); return; }
  stopSim(); stage.clearExtras(); stage.ontick = null; S.aim = null; if (S.tab !== 'make') { shop.shut(); loom.film = null; pinCard(null); stage.grow = null; stage.stands(NONE); stage.printing(null); F.on = false; F.free = false; } flags.clear(); const same = stage.design === d; stage.show(d); wipe(); if (!reload) measure.points = []; over.replaceChildren();
  if (first) fit(true);
  const design = S.tab === 'design'; stage.only = null; stage.ghosts = null; stage.hidden = design ? new Set([...S.hidden, ...(S.only ? d.parts.filter((p) => !S.only.includes(p.id)).map((p) => p.id) : [])]) : new Set(); stage.slicer(design ? S.section : null); stage.explode(design ? S.explode : 0); stage.selected = S.tab === 'test' ? new Set() : S.sel;
  if (S.tab !== 'test' || !S.test) stage.heatOff(); unpin(); if (S.tab !== 'test') { clearTimeout(warming); warming = setTimeout(() => { if (S.tab === 'design') stage.warm(placeOf(D(), Object.values(D().scenes)[0]), D().view ?? [1, -1.5, 0.85], where(D(), Object.values(D().scenes)[0])); }, 1400); }
  if (design) { stage.appear(); if (fresh || !same) stage.layout(null, { ms: fresh ? 800 : brisk ? 140 : 420, lift: fresh ? 0.12 * stage.reachOf : 0, stagger: fresh ? 14 : 0 }); stage.sheets(); quietly(() => designPanel(fresh)); if (first) { stage.look(d.view ?? [1, -1.5, 0.85], { box: stage.box({ at: 'rest' }), ms: 0 }); } else if (fresh) stage.look(S.facing, { box: stage.box({ at: S.explode ? 'apart' : 'rest' }), ms: 950 }); }
  else if (S.tab === 'test') testTab(fresh); else makeTab(fresh);
  tools(); inspect(); sketching(first);
}
const section = (name, ...more) => h('h2', {}, name, ...more), readout = (name, value, unit, id) => h('div', {}, h('small', {}, name), h('b', { id }, value), unit && h('i', {}, unit));

/* ---------- design ---------- */
/** Send sizes as they change: one request at a time, always the newest, so the model keeps up with the slider. */
let wanted = null, flying = false; const push = async (values) => {
  wanted = values; if (flying) return; flying = true; busy(true);
  try { while (wanted) { const v = wanted; wanted = null; take(await api.post(`values?by=${me}`, v), false, true); } } catch (e) { busy(false); toast(e.message, 8000); } finally { flying = false; }
};
/** One filament for everything printed; single parts are changed on their own card. */
function plastics(d) {
  const made = d.parts.filter((p) => p.make === 'print'), list = S.state.filaments, used = [...new Set(made.map((p) => p.material))]; if (!made.length || shared || !Object.keys(list).length) return [];
  const pick = h('select', { onchange: (e) => dress(made.map((p) => p.id), { material: e.target.value }) }, (used.length > 1 || !list[used[0]]) && h('option', { value: '', disabled: true, selected: true }, used.length > 1 ? 'Mixed' : used[0]), Object.entries(list).map(([id, f]) => h('option', { value: id, selected: used.length === 1 && used[0] === id }, f.label)));
  return [section('Printed in', S.state.setup?.printer && h('span', { class: 'muted' }, S.state.setup.printer.short)), h('label', { class: 'row' }, made.length > 1 ? 'All printed parts' : made[0].label, pick), made.length > 1 && h('p', { class: 'small' }, used.length > 1 ? `${used.join(' and ')}. Each gets its own bed.` : 'To change just one, click it on the model.')];
}
const values = () => Object.fromEntries(D().params.filter((p) => p.value !== p.initial).map((p) => [p.id, p.value]));
function designPanel(fresh) {
  const d = D(), idea = S.state.sketch; if (S.tab !== 'design') return;
  if (idea?.shapes?.length && !idea.over) { const names = [...new Set(idea.shapes.map((s) => s.part))]; fillPanel([h('h2', {}, 'Taking shape'), h('p', {}, 'A rough idea, not the real parts yet. Tell your agent if it is heading the wrong way.'), h('div', { class: 'parts idea' }, names.map((n) => h('p', { class: n === idea.part ? 'lit' : '' }, n.replace(/[-_]/g, ' '))))], fresh); return; }
  const row = (p) => {
    // The design may have been rebuilt since this row was drawn, while a finger held the slider: the size to change is the one shown now.
    const set = (v) => { p.value = v; S.edits[p.id] = v; const now = D().params.find((q) => q.id === p.id); if (now) now.value = v; push(values()); };
    if (typeof p.value === 'boolean') return h('label', { class: 'row' }, p.label, h('input', { type: 'checkbox', class: 'switch', checked: p.value, disabled: shared, onchange: (e) => set(e.target.checked) }));
    if (p.options) return h('label', { class: 'row' }, p.label, h('select', { disabled: shared, onchange: (e) => set(p.options[e.target.selectedIndex]) }, p.options.map((o) => h('option', { selected: o === p.value }, String(o)))));
    if (typeof p.value !== 'number') return h('label', { class: 'row' }, p.label, h('input', { value: p.value, disabled: shared, onchange: (e) => set(e.target.value) }));
    const lo = p.min ?? 0, hi = p.max ?? Math.max(1, p.value * 3), step = p.step ?? 'any', n = h('input', { type: 'number', value: fmt(p.value, 3), min: p.min, max: p.max, step, disabled: shared, 'aria-label': `${p.label}, typed`, onchange: (e) => { const v = Math.min(hi, Math.max(lo, +e.target.value || lo)); r.value = v; filled(r); e.target.value = v; set(v); } }), r = range({ min: lo, max: hi, step, value: p.value, disabled: shared, 'aria-label': p.label, oninput: (e) => { n.value = fmt(+e.target.value, 2); set(+(+e.target.value).toFixed(3)); } });
    return h('div', { class: 'row' }, h('span', {}, p.label), h('span', { class: 'num' }, n, p.unit), r);
  };
  const notes = (S.state.feedback ?? []).slice(-6).reverse(), free = d.joints.filter((j) => !j.follows);
  // Two lists, one at a time: what can be changed, and what it is made of.
  const both = d.params.length > 0 || d.joints.length > 0, parts = !both || S.list === 'parts', pick = both && segments( { class: 'seg views2', 'aria-label': 'Show' }, [[false, 'Adjust'], [true, 'Parts']].map(([v, n]) => h('button', { 'aria-pressed': parts === v, onclick: () => { S.list = v ? 'parts' : 'adjust'; designPanel(true); } }, n)));
  fillPanel([
    pick, ...(parts ? [
      section('Parts', S.hidden.size || S.only ? h('button', { class: 'quiet', onclick: showAll }, 'Show all') : h('span', { class: 'muted' }, grams(d.stability.mass))),
      h('div', { class: 'parts' }, d.parts.map((p) => { const on = S.sel.has(p.id), off = stage.hidden.has(p.id); return h('div', { class: `${on ? 'on' : ''} ${off ? 'off' : ''}`, onpointerenter: () => hover(p.id), onpointerleave: () => hover(null) }, h('button', { class: 'part', 'aria-pressed': on, onclick: (e) => choose(p.id, e.shiftKey || e.metaKey) }, h('span', { class: 'swatch', style: `background:${sample(p.material, hex(p.color))}` }), h('span', { class: 'grow' }, p.label, p.count > 1 && h('span', { class: 'muted' }, ` × ${p.count}`)), h('span', { class: 'muted of' }, p.material), h('span', { class: 'muted' }, fmt(p.mass * p.count), ' g')), h('button', { class: 'only-icon eye', 'aria-label': `${off ? 'Show' : 'Hide'} ${p.label}`, onclick: () => hide([p.id], !off) }, icon(off ? 'off' : 'eye'))); })),
      d.wires?.length > 0 && section('Cables', h('span', { class: 'muted' }, d.wires.length)), d.wires?.length > 0 && h('div', { class: 'leads wide' }, d.wires.map((w) => h('p', { title: w.cores.map((c) => `${c.from} to ${c.to}`).join(', '), onpointerenter: () => { loom.lit = w.id; stage.draw(); }, onpointerleave: () => { loom.lit = null; stage.draw(); } }, h('span', { class: 'dots' }, w.cores.slice(0, 6).map((x) => h('i', { style: `background:${w.sheath?.color ?? x.color}` }))), h('span', { class: 'grow' }, w.label), h('span', { class: 'muted' }, `${fmt(Math.ceil(w.length / 5) * 5, 0)} mm`)))),
    ] : [
      h('div', { class: 'readouts' }, readout('Mass', ...grams(d.stability.mass).split(' ')), d.stability.tip ? readout('Tips over at', fmt(d.stability.tip), '°') : readout('Standing', 'not by itself')),
      d.params.length > 0 && section('Sizes', Object.keys(values()).length > 0 && !shared && h('button', { class: 'quiet', onclick: () => { S.edits = {}; push({}); } }, 'Reset')), shared && d.params.length > 0 && h('p', {}, 'Sizes are fixed in a shared page.'), ...presets(d), ...d.params.map(row),
      ...plastics(d),
      free.length > 0 && section('Joints', free.some((j) => stage.values[j.id]) && h('button', { class: 'quiet', onclick: homeJoints }, 'Reset')), ...free.map(jointRow), ...d.joints.filter((j) => j.follows).map((j) => { const { joint, ratio } = leader(d, j); return h('p', { class: 'follow', onpointerenter: () => showJoint(j), onpointerleave: () => showJoint(null) }, h('span', {}, j.label), h('span', { class: 'muted' }, `turns with ${joint.label}, × ${fmt(ratio, 2)}`)); }),
    ]),
    (d.clashes.length > 0 || d.warnings.length > 0 || d.flaws?.length > 0) && section('Needs attention'), ...(d.flaws ?? []).map((f) => h('p', { class: 'fail' }, told(d.parts.find((p) => p.id === f.part)?.label ?? f.part, f))), ...d.clashes.map((c) => h('p', { class: 'fail' }, c.unknown ? `Could not compare ${c.a} and ${c.b}` : `${c.a} and ${c.b} overlap by ${fmt(c.volume, 0)} mm³`)), ...d.warnings.map((w) => h('p', { class: 'unsure' }, w)),
    notes.length > 0 && section('Your notes'), ...notes.map((f) => h('div', { class: `note ${f.status === 'done' ? 'done' : ''}` }, f.text, h('div', { class: 'muted' }, f.status === 'done' ? f.reply || 'Done' : 'Waiting for your agent'))),
    d.risks.length > 0 && h('p', { class: 'small' }, `Stated risks: ${d.risks.join(', ').replace(/\.$/, '')}. Have someone qualified check this before it is used.`),
  ], fresh);
}

/* ---------- joints ---------- */
let lit = null, swing = 0;
const reading = (j, v) => (j.type === 'hinge' ? `${fmt(limits(j) ? v : ((v % 360) + 360) % 360, 0)}°` : `${fmt(v, 1)} mm`);
const knobs = new Joints(stage, host, { set: (id, v) => { swing++; setJoint(id, v); }, done: () => quietly(() => designPanel()), say: reading });
const setJoint = (id, v) => { stage.joint(id, v); const j = D().joints.find((q) => q.id === id), w = limits(j) ? v : ((v % 360) + 360) % 360, row = side.querySelector(`[data-joint="${CSS.escape(id)}"]`); if (row) { const [n, r] = row.querySelectorAll('input'); if (document.activeElement !== n) n.value = fmt(w, 1); r.value = w; filled(r); } };
/** Move joints to where they are wanted, smoothly. ends: { id: value }. */
function glideJoints(ends, ms = 480) { const mine = ++swing, from = Object.fromEntries(Object.keys(ends).map((id) => [id, stage.values[id] ?? 0])), t0 = performance.now(); return new Promise((ok) => { const go = (now) => { if (mine !== swing || S.tab !== 'design') return ok(false); const t = Math.min(1, Math.max(0, (now - t0) / ms)), e = t * t * (3 - 2 * t); for (const id in ends) if (D().joints.some((j) => j.id === id)) setJoint(id, from[id] + (ends[id] - from[id]) * e); if (t < 1) requestAnimationFrame(go); else ok(true); }; requestAnimationFrame(go); }); }
const homeJoints = async () => { await glideJoints(Object.fromEntries(Object.entries(stage.values).map(([id, v]) => [id, limits(D().joints.find((j) => j.id === id)) ? 0 : Math.round(v / 360) * 360]))); for (const id of Object.keys(stage.values)) if (Math.abs(stage.values[id] % 360) < 1e-6) delete stage.values[id]; designPanel(); };
/** Run a joint through everything it can do, and back to where it was. */
async function sweep(j) { const r = limits(j), at = stage.values[j.id] ?? 0; lit = j; const stops = r ? [r[1], r[0], at] : [at + 360], span = r ? r[1] - r[0] : 360; let was = at; for (const v of stops) { const go = glideJoints({ [j.id]: v }, r ? 350 + (1100 * Math.abs(v - was)) / span : 2600); was = v; if (!(await go)) break; } if (lit === j) lit = null; stage.draw(); }
const showJoint = (j) => { lit = j; stage.draw(); };
function jointRow(j) {
  const [a, b] = limits(j) ?? [0, 360], unit = j.type === 'hinge' ? '°' : 'mm', v = stage.values[j.id] ?? 0, w = limits(j) ? v : ((v % 360) + 360) % 360, set = (x) => { swing++; setJoint(j.id, clampTo(j, x)); };
  const n = h('input', { type: 'number', value: fmt(w, 1), min: a, max: b, step: 'any', 'aria-label': `${j.label}, typed`, onchange: (e) => { const x = clampTo(j, +e.target.value || 0); e.target.value = fmt(x, 1); glideJoints({ [j.id]: x }, 300); } });
  const r = range({ min: a, max: b, step: 'any', value: w, 'aria-label': j.label, oninput: (e) => { set(Math.abs(+e.target.value) < (b - a) * 0.012 ? 0 : +e.target.value); }, onchange: () => quietly(() => designPanel()) });
  return h('div', { class: 'row joint', 'data-joint': j.id, onpointerenter: () => showJoint(j), onpointerleave: () => showJoint(null), onfocusin: () => showJoint(j), onfocusout: () => showJoint(null) }, h('span', {}, j.label, h('button', { class: 'only-icon', 'aria-label': `Show how ${j.label} moves`, title: 'Show how it moves', onclick: () => sweep(j) }, icon('play'))), h('span', { class: 'num' }, n, unit), r);
}
/** Knobs on the model: for the joint being pointed at in the panel, or for whatever is selected. */
function jointKnobs() {
  const d = D(), on = !!d && S.tab === 'design' && S.tool === 'turn' && !S.explode && stage.apart.v < 0.01 && !stage.settling; if (!on) { knobs.draw(false); return; }
  const live = stage.items.filter((i) => !i.gone && i.alpha.v > 0.3), of = (i) => d.instances.find((q) => q.id === i.id)?.joint, pairs = [], took = new Set(), take = (i, id) => { const joint = d.joints.find((j) => j.id === id); if (joint && !took.has(id)) { took.add(id); pairs.push({ joint, item: i }); } };
  if (!knobs.held) { if (lit) { const i = live.filter((q) => of(q) === lit.id).sort((p, q) => q.part.volume - p.part.volume)[0]; if (i) take(i, lit.id); } else for (const i of live) if (S.sel.has(i.part.id)) take(i, of(i)); knobs.show(pairs); }
  knobs.draw(true);
}

/** The name of whatever is pointed at or picked. */
function jotted() {
  const d = D(), on = !!d && S.tab === 'design' && !S.explode && stage.apart.v < 0.01 && !draft.on, shown = on ? stage.items.filter((i) => !i.gone && !stage.hidden.has(i.part.id)) : [];
  const middle = (id) => { const i = shown.find((q) => q.part.id === id); return i && stage.project(stage.box({ items: [i] }).mid); }, list = [], one = S.sel.size === 1 && [...S.sel][0], at = one && !small.matches && middle(one);
  if (at && info.classList.contains('open')) { const x = info.offsetLeft + info.offsetWidth; if (at[0] > x + 60) list.push({ at, from: [x, info.offsetTop + 30] }); }
  const over2 = S.tool === 'turn' && stage.hovered && !S.sel.has(stage.hovered) && middle(stage.hovered); if (over2) { const p = d.parts.find((q) => q.id === stage.hovered), free = host.clientWidth - (S.panel && !small.matches ? 348 : 0); list.push({ at: over2, title: p.label, sub: `${p.material}, ${grams(p.mass)}`, left: over2[0] > free / 2 }); }
  notes.label(list);
}

/* ---------- choosing parts ---------- */
const hover = (id) => { if (stage.hovered !== id) { stage.hovered = id; stage.draw(); } };
function choose(id, more) { if (!id) S.sel.clear(); else if (more) { if (!S.sel.delete(id)) S.sel.add(id); } else { const only = S.sel.size === 1 && S.sel.has(id); S.sel.clear(); if (!only) S.sel.add(id); } stage.selected = S.sel; stage.draw(); if (S.tab === 'design') designPanel(); else if (S.tab === 'make') { makePanel(); if (S.view === 'parts') zoomIn(); } inspect(); }
function seen() { const d = D(); stage.hidden = new Set([...S.hidden, ...(S.only ? d.parts.filter((p) => !S.only.includes(p.id)).map((p) => p.id) : [])]); stage.appear(); designPanel(); inspect(); }
function hide(ids, off) { S.only = off ? S.only : null; for (const id of ids) if (off) { S.hidden.add(id); S.sel.delete(id); } else S.hidden.delete(id); seen(); }
function showAll() { S.hidden.clear(); S.only = null; seen(); stage.look(null, { box: aim() }); }
const boxFor = (ids) => stage.box({ items: stage.items.filter((i) => !i.gone && ids.includes(i.part.id)) });
let sending; function dress(ids, change) {
  const d = D(), body = {}; for (const id of ids) {
    // Filament comes in every colour, so a new one keeps the colour. Carbon-filled ones are dark grey.
    const p = d.parts.find((q) => q.id === id), dyed = (m) => KINDS.Printed.includes(m) && !m.endsWith('-CF'), keep = change?.material && dyed(change.material) && (dyed(p.material) || dyed(p.drawn.material)); if (keep && !dyed(p.material)) p.color = p.drawn.color; if (change?.make) p.make = change.make; body[id] = change; if (change === null) Object.assign(p, p.drawn, { chosen: false }); else { if (change.material) { p.material = change.material; if (!change.color && !keep) p.color = S.state.materials[change.material].color; } if (change.color) p.color = change.color; p.chosen = true; }
    if (change?.material && change.color === undefined) body[id] = { ...change, color: keep ? hex(p.color) : null };
    stage.dress(id, p.material, hex(p.color));
  }
  S.looks = { ...S.looks, ...Object.fromEntries(ids.map((id) => [id, body[id] === null ? null : { ...S.looks?.[id], ...body[id] }])) }; quietly(() => { inspect(); designPanel(); if (S.tab === 'make') makePanel(); });
  clearTimeout(sending); sending = setTimeout(() => attempt(async () => { const all = S.looks; S.looks = {}; await api.post('looks', all); }), 220);
}
const PAINTS = ['#f3ead7', '#e4e7e8', '#8f999c', '#2a3134', '#cf4a32', '#ef8a34', '#f0b92e', '#6fa457', '#2c7a6b', '#2f7fb8', '#23495e', '#7a5a9e', '#d98aa0', '#8a5a3a'];
const moves = (p) => [...new Set(D().instances.filter((i) => i.part === p.id && i.joint).map((i) => D().joints.find((j) => j.id === i.joint).label))].join(', ');
/** Filaments this printer takes, to switch to. */
function filaments(ids, now) {
  const { filaments: list, cannot = [], setup } = S.state, q = list[now], name = setup?.printer?.short;
  return h('div', { class: 'mats' }, h('h3', {}, 'Printed in'), h('div', { class: 'chips' }, Object.entries(list).map(([id, f]) => h('button', { class: 'chip text', title: f.about, 'aria-pressed': now === id, onclick: () => dress(ids, { material: id }) }, f.label))),
    q && h('p', {}, q.about, q.note && ` ${q.note[0].toUpperCase()}${q.note.slice(1)}.`),
    cannot.length > 0 && h('details', { open: S.why, ontoggle: (e) => { S.why = e.target.open; } }, h('summary', {}, `Not on the ${name}`), cannot.map((c) => h('p', {}, h('b', {}, c.label), ` ${c.why}`))));
}
/** Ways to make it. Laser cutting is only there for flat parts. */
function ways(parts, now) {
  const ids = parts.map((p) => p.id), drawn = parts[0].drawn.make, list = [...new Set([...(parts.every((p) => p.drawn.make === drawn) ? [drawn] : []), ...PICKS])].filter((m) => m !== 'laser' || drawn === m || parts.every((p) => p.flat)), how = MAKES[now];
  const pick = (m) => { const own = parts[0].drawn, home = own.make === m, have = m === 'print' ? Object.keys(S.state.filaments) : MAKES[m].from; dress(ids, { make: m, material: home && (have.includes(own.material) || m !== 'print') ? own.material : m === 'print' ? S.state.setup?.filament ?? have[0] ?? 'PLA' : have[0] }); };
  return h('div', { class: 'mats' }, h('h3', {}, 'Made by'), h('div', { class: 'chips' }, list.map((m) => h('button', { class: 'chip text', 'aria-pressed': now === m, onclick: () => now !== m && pick(m) }, MAKES[m].label))),
    how?.about && h('p', {}, how.about, now === 'laser' && parts[0].flat && ` ${fmt(parts[0].flat)} mm thick.`));
}
/** What about the shape no longer suits, now that it is made another way. */
function refit(parts) {
  const moved = parts.filter((p) => p.make !== p.drawn.make && p.fit?.length), low = (c) => c.toLowerCase();
  return moved.length > 0 && h('div', { class: 'refit' }, h('b', {}, `Drawn to be ${MAKES[moved[0].drawn.make].label.replace(/^[A-Z]/, low)}`), [...new Set(moved.flatMap((p) => p.fit ?? []))].map((t) => h('p', {}, t)), h('button', { class: 'ink', onclick: () => attempt(async () => { const note = await api.post('feedback', { kind: 'make', text: moved.map((p) => `Please reshape "${p.id}" so it can be ${MAKES[p.make].label.replace(/^[A-Z]/, low)} in ${p.material}. It was drawn to be ${MAKES[p.drawn.make].label.replace(/^[A-Z]/, low)}. ${(p.fit ?? []).join(' ')}`).join('\n'), targets: moved.map((p) => ({ part: p.id })) }); noted(note); await extras(); }) }, 'Ask your agent to reshape it'));
}
/** The card for whatever is selected. */
function inspect() {
  const d = D(), parts = d && S.tab !== 'test' ? d.parts.filter((p) => S.sel.has(p.id)) : []; info.classList.toggle('open', parts.length > 0); app.classList.toggle('picking', parts.length > 0); if (!parts.length) { info.inert = true; return; } info.inert = false;
  const ids = parts.map((p) => p.id), p = parts[0], one = parts.length === 1, all = (f) => parts.every((q) => f(q) === f(p)), mats = S.state.materials, dims = one && p.box[1].map((v, k) => fmt(v - p.box[0][k])).join(' × '), locked = !!shared || S.tab !== 'design', at = info.scrollTop;
  // How it is made comes first, and the materials follow from it. Bought parts are what they are.
  const plastic = parts.every((q) => q.make === 'print'), bought = parts.some((q) => q.make === 'buy'), same = all((q) => q.make), given = !locked && !bought, from = given && same && !plastic ? MAKES[p.make].from : [];
  info.replaceChildren(...[
    h('div', { class: 'top' }, h('div', { class: 'grow' }, h('b', {}, one ? p.label : `${parts.length} parts`), h('div', { class: 'muted' }, one ? `${dims} mm${p.count > 1 ? `, ${p.count} of them` : ''}` : parts.map((q) => q.label).join(', '))), h('button', { class: 'only-icon', 'aria-label': 'Close', onclick: () => choose(null) }, icon('close'))),
    h('div', { class: 'acts' }, h('button', { onclick: () => stage.look(null, { box: boxFor(ids), tight: 1.7 }) }, 'Zoom'), S.tab === 'design' && h('button', { 'aria-pressed': !!S.only, onclick: () => { S.only = S.only ? null : ids; seen(); stage.look(null, { box: aim(), tight: S.only ? 1.4 : 1.13 }); } }, S.only ? 'Show all' : 'Isolate'), S.tab === 'design' && h('button', { onclick: () => hide(ids, true) }, 'Hide')),
    h('dl', {}, h('dt', {}, 'Weight'), h('dd', {}, one ? `${grams(p.mass)}${p.count > 1 ? ' each' : ''}` : grams(parts.reduce((s, q) => s + q.mass * q.count, 0))), !given && [h('dt', {}, 'Made by'), h('dd', {}, same ? MAKES[p.make].label : 'Mixed')], !given && [h('dt', {}, 'Material'), h('dd', {}, all((q) => q.material) ? p.material : 'mixed')], one && moves(p) && [h('dt', {}, 'Moves on'), h('dd', {}, moves(p))]),
    one && p.note && h('p', {}, p.note),
    given && ways(parts, same ? p.make : null),
    given && plastic && filaments(ids, all((q) => q.material) ? p.material : null),
    from.length > 0 && h('div', { class: 'mats' }, h('h3', {}, 'Made of'), h('div', { class: 'chips' }, from.map((m) => h('button', { class: 'chip', 'aria-pressed': all((q) => q.material) && p.material === m, onclick: () => dress(ids, { material: m }) }, h('span', { class: 'ball', style: `background:${sample(m, mats[m].color)}` }), m === 'PA12' ? 'Nylon (PA12)' : m)))),
    given && refit(parts),
    !locked && h('h3', {}, 'Colour'), !locked && h('div', { class: 'paints' }, PAINTS.map((c) => h('button', { style: `background:${c}`, 'aria-label': `Colour ${c}`, 'aria-pressed': all((q) => q.color.toLowerCase()) && p.color.toLowerCase() === c, onclick: () => dress(ids, { color: c }) })), h('label', { class: 'any', title: 'Any colour' }, h('input', { type: 'color', value: hex(p.color), 'aria-label': 'Any colour', oninput: (e) => { for (const id of ids) stage.dress(id, D().parts.find((q) => q.id === id).material, e.target.value); }, onchange: (e) => dress(ids, { color: e.target.value }) }))),
    !locked && parts.some((q) => q.chosen) && h('button', { class: 'quiet wide', onclick: () => dress(ids, null) }, 'Back to how it was designed'),
    one && p.make !== 'buy' && h('div', { class: 'acts foot' }, h('button', { onclick: () => save('stl', { part: p.id }) }, 'STL'), !shared && h('button', { onclick: () => save('step', { part: p.id }) }, 'STEP')),
  ].filter(Boolean)); info.scrollTop = at;
}

/* ---------- tools ---------- */
const measure = { points: [] }; let stroke = null, depth = null;
/** Drag to slide the camera instead of turning it. Off, the same drag turns the view, or takes hold of a part in Try it. */
function setPan(on) { if (on && S.tool !== 'turn') setTool('turn'); S.pan = on; stage.panning(on); host.classList.toggle('pan', on); slideKey.setAttribute('aria-pressed', on); tools(); }
function setTool(t) { if (t !== 'turn' && S.pan) setPan(false); S.tool = t; stage.controls.enabled = t === 'turn' || t === 'measure' || t === 'comment'; host.dataset.tool = t; over.querySelector('.pop')?.remove(); wipe(); measure.points = []; stage.draw(); }
const act = (name, label, on, fn, key) => h('button', { 'aria-pressed': on ?? undefined, 'aria-label': label, 'data-tip': key ? `${label}  ${key}` : label, onclick: () => { fn(); tools(); } }, icon(name));
const toggleSection = () => { S.section = S.section ? null : { axis: 'y', at: 0.5 }; stage.slicer(S.section); }, toggleExplode = () => { S.explode = S.explode ? 0 : 1; stage.explode(S.explode); stage.look(null, { box: stage.box({ at: 'apart' }), ms: 1000 }); };
function tools() {
  const pick = (t, name, label, key) => act(name, label, S.tool === t, () => setTool(S.tool === t ? 'turn' : t), key), d = D(); if (!d) return;
  const rows = []; let list = [];
  if (S.tab === 'design') {
    list = [!shared && pick('comment', 'comment', 'Comment', 'C'), !shared && pick('circle', 'circle', 'Circle', 'O'), pick('measure', 'measure', 'Measure', 'M'), h('i'), act('section', 'Section', !!S.section, toggleSection, 'S'), d.instances.length > 1 && act('explode', 'Explode', !!S.explode, toggleExplode, 'E'), act('fit', 'Fit', null, () => stage.look(null, { box: aim() }), 'F')];
    if (S.section) rows.push(['section', () => { const seg = segments( { class: 'seg', 'aria-label': 'Cut across' }, [['y', 'Front'], ['x', 'Side'], ['z', 'Top']].map(([v, n]) => h('button', { 'aria-pressed': S.section.axis === v, onclick: (e) => { S.section = { ...S.section, axis: v }; stage.slicer(S.section); for (const b of seg.children) b.setAttribute('aria-pressed', b === e.currentTarget); } }, n))); const mm = h('input', { type: 'number', step: 'any', 'aria-label': 'Where to cut, in millimetres', onchange: (e) => { S.section.at = stage.cutFor(S.section.axis, +e.target.value || 0); stage.slicer(S.section); e.target.blur(); } }); depth = () => { if (!mm.isConnected) return; if (document.activeElement !== mm && stage.cutAt != null) mm.value = fmt(stage.cutAt, 1); const r = document.getElementById('depth'); if (r && +r.value !== S.section?.at && S.section) { r.value = S.section.at; filled(r); } }; return [seg, range({ min: 0, max: 1, step: 0.002, value: S.section.at, id: 'depth', 'aria-label': 'Depth of cut', oninput: (e) => { S.section.at = +e.target.value; stage.slicer(S.section, true); } }), h('span', { class: 'num' }, mm, 'mm'), h('button', { class: 'only-icon', 'aria-label': 'Keep the other half', title: 'Keep the other half', onclick: () => { S.section = { ...S.section, flip: !S.section.flip }; stage.slicer(S.section); } }, icon('swap'))]; }]);
    if (S.explode) rows.push(['explode', () => [h('span', {}, 'Apart'), range({ min: 0.02, max: 1, step: 0.005, value: S.explode, 'aria-label': 'How far apart', oninput: (e) => { S.explode = +e.target.value; stage.explode(S.explode, true); } })]]);
  } else if (S.tab === 'test' && !S.test && sim) list = [poised ? h('button', { class: 'go', title: 'Run it (Space)', onclick: startScene }, icon('play'), h('b', {}, 'Run it')) : h('button', { class: 'round', 'aria-label': playing ? 'Pause' : 'Play', 'data-tip': `${playing ? 'Pause' : 'Play'}  Space`, onclick: () => { playing = !playing; tools(); } }, icon(playing ? 'pause' : 'play')), h('button', { onclick: () => { runScene(S.scene); tools(); } }, 'Start again')];
  const rolling = S.tab === 'make' && S.view !== 'parts' && F.film?.scenes.length; if (rolling) { if (deck?.of !== F.film || !deck.el.isConnected) { bar.replaceChildren(player()); reflect(); } bar.classList.remove('none'); bar.classList.add('wide'); for (const e of [...tray.children]) e.remove(); return; } bar.classList.remove('wide');
  bar.replaceChildren(...list.filter(Boolean)); bar.classList.toggle('none', !list.some(Boolean));
  const want = rows.map((r) => r[0]); for (const e of [...tray.children]) if (!want.includes(e.dataset.id)) { e.classList.add('bye'); e.dataset.id = ''; setTimeout(() => e.remove(), 200); } for (const [id, make] of rows) if (![...tray.children].some((e) => e.dataset.id === id)) tray.append(h('div', { class: 'slip', 'data-id': id }, make()));
}
const pen = () => { const r = devicePixelRatio, { clientWidth: w, clientHeight: v } = host; if (ink.width !== Math.round(w * r) || ink.height !== Math.round(v * r)) { ink.width = Math.round(w * r); ink.height = Math.round(v * r); } const g = ink.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.strokeStyle = g.fillStyle = '#2f7be6'; g.lineWidth = 3; g.lineCap = g.lineJoin = 'round'; return g; };
const wipe = () => { const g = pen(); g.clearRect(0, 0, host.clientWidth, host.clientHeight); return g; };
const dotAt = (g, [x, y], r = 6) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = '#2f7be6'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); g.strokeStyle = '#2f7be6'; g.lineWidth = 3; };
stage.onlight = (step) => app.classList.toggle('light', step.plain);
stage.onframe = () => {
  compass.turn(stage.camera); jointKnobs(); jotted(); depth?.();
  if (S.tab === 'make' && laid && S.view === 'parts') laid.groups.forEach((g, n) => flag(`make${n}`, g.tag, g.label, 'mat')); else if (S.tab === 'make' && F.frame) (F.frame.tags ?? []).forEach((t, n) => flag(`make${n}`, t.p, t.text, t.done ? 'done' : 'live')); { const t = S.tab === 'make' && S.view !== 'parts' && F.frame?.tool; if (t?.who && t.turn > 0 && t.e < 1 && !F.frame.tags?.length) flag('maketool', t.spot, D().parts.find((p) => p.id === D().instances.find((i) => i.id === t.who)?.part)?.label ?? '', 'live', 'Turn clockwise'); } sweepFlags('make');
  if (draft.on) { const b = draft.box(S.state.sketch?.part) ?? draft.box(); if (b) flag('draft', [b.mid[0], b.mid[1], b.hi[2]], S.doing); } sweepFlags('draft');
  const k = S.tab === 'design' ? stage.grip : null; grip.hidden = !k; if (k) { grip.style.transform = `translate(${k.at[0]}px, ${k.at[1]}px) translate(-50%, -50%)`; grip.firstChild.style.transform = `rotate(${Math.atan2(k.along[1], k.along[0])}rad)`; grip.reach = k; }
  if (pin && over.querySelector('.pop') && S.tool === 'comment') { const g = wipe(); dotAt(g, stage.project(pin)); }
  if (S.tab === 'test' && (held || S.line)) { const g = wipe(); S.line = !!held; if (held) { const [a, b] = held.line().map((q) => stage.project(q)); g.lineWidth = 2; g.setLineDash([5, 5]); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); g.setLineDash([]); dotAt(g, a, 5); dotAt(g, b, 4); } }
  if (S.tab !== 'design' || S.tool !== 'measure') return; const g = wipe(), p = measure.points.map((q) => stage.project(q)); if (p[1]) { g.beginPath(); g.moveTo(...p[0]); g.lineTo(...p[1]); g.stroke(); } p.forEach((q) => dotAt(g, q, 4.5));
  if (p[1]) { const d = measure.points[1].map((v, n) => v - measure.points[0][n]), text = `${fmt(Math.hypot(...d), 2)} mm`, parts = d.map((v, n) => (Math.abs(v) > 0.005 ? `${'XYZ'[n]} ${fmt(Math.abs(v), 2)}` : null)).filter(Boolean), sub = parts.length > 1 ? parts.join('   ') : '', x = (p[0][0] + p[1][0]) / 2, y = (p[0][1] + p[1][1]) / 2 - 26; g.font = '500 12px system-ui'; const w2 = g.measureText(sub).width; g.font = '650 15px system-ui'; const w = Math.max(g.measureText(text).width, w2) + 22, t = sub ? 44 : 28; g.fillStyle = '#17262af2'; g.beginPath(); g.roundRect(x - w / 2, y - t, w, t, 8); g.fill(); g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText(text, x, y - t + 19); if (sub) { g.font = '500 12px system-ui'; g.fillStyle = '#ffffffb8'; g.fillText(sub, x, y - 9); } g.textAlign = 'start'; }
};
grip.addEventListener('pointerdown', (e) => { e.preventDefault(); grip.setPointerCapture(e.pointerId); const { along, share } = grip.reach, len = along[0] ** 2 + along[1] ** 2 || 1, x = e.clientX, y = e.clientY, from = S.section.at; const move = (m) => { S.section.at = Math.max(0, Math.min(1, from + (((m.clientX - x) * along[0] + (m.clientY - y) * along[1]) / len) * share)); stage.slicer(S.section, true); }, up = () => { grip.removeEventListener('pointermove', move); }; grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up, { once: true }); grip.addEventListener('pointercancel', up, { once: true }); });

let pin = null;
function ask(x, y, targets, kind) {
  over.querySelector('.pop')?.remove(); const r = host.getBoundingClientRect(), edge = side.getBoundingClientRect(), room = S.panel && edge.top < r.top + 100 && edge.left - r.left > 320 ? edge.left - r.left : r.width, // beside the panel if both fit, else over it
    names = [...new Set(targets.map((t) => D().parts.find((p) => p.id === t.partId).label))], cancel = () => { pin = null; setTool('turn'); tools(); }, box = h('textarea', { placeholder: 'What should change?', 'aria-label': 'What should change?', onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send(); if (e.key === 'Escape') cancel(); } });
  const send = () => attempt(async () => {
    if (!box.value.trim()) return box.focus();
    const c = document.createElement('canvas'), src = stage.picture(), w = Math.min(1400, src.width); c.width = w; c.height = (src.height * w) / src.width; const g = c.getContext('2d'); g.fillStyle = '#dfe5e3'; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0, c.width, c.height); g.drawImage(ink, 0, 0, c.width, c.height);
    const note = await api.post('feedback', { kind, text: box.value.trim(), targets: targets.map(({ partId, ...t }) => t), joints: stage.values, picture: c.toDataURL('image/png') }); cancel(); noted(note); await extras();
  });
  over.append(h('div', { class: 'pop', style: `left:${Math.max(8, Math.min(room - 300, x - r.left + 16))}px;top:${Math.max(64, Math.min(r.height - 290, y - r.top + 14))}px` }, h('b', {}, names.length > 3 ? `${names.length} parts` : names.join(', ')), box, h('footer', {}, h('button', { onclick: cancel }, 'Cancel'), h('button', { class: 'main', onclick: send }, 'Send')))); box.focus({ preventScroll: true });
}
const target = (p) => ({ part: p.item.id, partId: p.item.part.id, point: p.local.map((v) => +v.toFixed(2)), normal: p.normal.map((v) => +v.toFixed(3)) });
let down = null, look = null; const canvas = stage.renderer.domElement;
canvas.addEventListener('pointerdown', (e) => {
  down = [e.clientX, e.clientY]; hover(null); if (S.tab === 'test' && sim) { grab(e); return; }
  if (S.tool === 'circle' && !over.querySelector('.pop')) { const r = host.getBoundingClientRect(); stroke = [[e.clientX - r.left, e.clientY - r.top]]; canvas.setPointerCapture(e.pointerId); }
}, { capture: true });
canvas.addEventListener('pointerleave', () => hover(null));
canvas.addEventListener('pointermove', (e) => {
  if (held) { held.move(e); return; }
  if (stroke) { const r = host.getBoundingClientRect(); stroke.push([e.clientX - r.left, e.clientY - r.top]); const g = wipe(); g.beginPath(); stroke.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.stroke(); return; }
  if (e.buttons || e.pointerType === 'touch') return; const first = !look; look = [e.clientX, e.clientY]; if (first) requestAnimationFrame(() => { const [x, y] = look; look = null; if (S.tool === 'circle' || stage.flight) return; const p = stage.pick(x, y); host.classList.toggle('over', !!p); hover(S.tab === 'test' ? null : p?.item?.part.id ?? null); });
});
canvas.addEventListener('pointercancel', () => { held?.release(); stroke = null; });
canvas.addEventListener('pointerup', (e) => {
  if (held) { held.release(); return; }
  if (stroke) {
    const s = stroke, r = host.getBoundingClientRect(), xs = s.map((p) => p[0]), ys = s.map((p) => p[1]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys); stroke = null; if (Math.max(b - a, d - c) < 8) return wipe();
    const inside = (x, y) => { let on = false; for (let i = 0, j = s.length - 1; i < s.length; j = i++) if (s[i][1] > y !== s[j][1] > y && x < ((s[j][0] - s[i][0]) * (y - s[i][1])) / (s[j][1] - s[i][1]) + s[i][0]) on = !on; return on; }, hits = {};
    const tryAt = (x, y) => { const p = stage.pick(x + r.left, y + r.top); if (p?.item) (hits[p.item.id] ??= []).push({ p, away: Math.hypot(x - (a + b) / 2, y - (c + d) / 2) }); };
    for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) { const x = a + ((b - a) * i) / 10, y = c + ((d - c) * j) / 10; if (inside(x, y)) tryAt(x, y); } if (!Object.keys(hits).length) for (let i = 1; i < s.length; i++) { const [p, q] = [s[i - 1], s[i]], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 8); for (let k = 1; k <= n; k++) tryAt(p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n); }
    const all = Object.values(hits).sort((p, q) => q.length - p.length).map((l) => target(l.sort((p, q) => p.away - q.away)[0].p)); if (!all.length) { toast('Draw over a part.'); return wipe(); } return ask(e.clientX, e.clientY, all, 'circle');
  }
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5 || S.tab === 'test') return;
  const p = stage.pick(e.clientX, e.clientY);
  if (S.tool === 'turn') choose(p?.item?.part.id ?? null, e.shiftKey || e.metaKey);
  if (S.tool === 'comment' && p && !over.querySelector('.pop')) { pin = p.world; ask(e.clientX, e.clientY, [target(p)], 'comment'); stage.draw(); }
  if (S.tool === 'measure' && p) { if (measure.points.length > 1) measure.points = []; measure.points.push(stage.snap(p, e.clientX, e.clientY)); stage.draw(); }
});
canvas.addEventListener('dblclick', (e) => { if (S.tool !== 'turn' || S.tab === 'test') return; const p = stage.pick(e.clientX, e.clientY); if (p?.item) { S.sel = new Set([p.item.part.id]); stage.selected = S.sel; inspect(); if (S.tab === 'design') designPanel(); stage.look(null, { box: stage.box({ items: [p.item] }), tight: 1.8 }); } else stage.look(null, { box: aim() }); });

/* ---------- test ---------- */
let sim = null, playing = false, poised = false, held = null, RAPIER = null, run = 0;
function startScene() { if (!sim) return; poised = false; playing = true; if (sim.waiting) sim.begin(); tools(); testPanel(); }
/** Let each lamp shine whose circuit is closed. */
function lights() { const d = D(), on = S.tab === 'test' && !!sim; stage.lamps.set(on ? shining(d, S.off) : new Set()); stage.glim.to = on && d.parts.some((p) => p.lamp) ? S.room : 1; for (const i of stage.items) if (i.part.toggle) for (const m of [i.mesh, i.lines]) m.rotation.z = S.off.has(i.id) ? Math.PI : 0; stage.reshade = true; stage.draw(); }
const flip = (id) => { if (S.off.has(id)) S.off.delete(id); else S.off.add(id); lights(); testPanel(); for (const p of pins) if (p.flips) { p.b.textContent = S.off.has(p.flips) ? 'Switch on' : 'Switch off'; p.wide = p.b.offsetWidth; } };
function stopSim() { run++; poised = false; sim?.free(); sim = null; held = null; stage.ontick = null; stage.controls.enabled = true; if (D()) lights(); }
const scenes = () => (Object.keys(D().scenes).length ? D().scenes : { default: SCENE });
function testTab(fresh) { if (S.test && !D().tests[S.test]) S.test = null; testPanel(fresh); if (S.test) { if (S.stress[S.test]) stressView(); else stress(S.test); } else runScene(scenes()[S.scene] ? S.scene : Object.keys(scenes())[0]); }
/** The first book in a scene is about the object itself. */
const scripted = (d, scene) => { const first = (scene.props ?? []).find((p) => p.look === 'book' && !p.title); return first ? { ...scene, props: scene.props.map((p) => (p === first ? { ...p, title: joke(d) } : p)) } : scene; };
// What somebody would draw with there.
const DRAWS = { workshop: ['pencil', '#f0b429', 7.2, 172], desk: ['pencil', '#2f6fd0', 7.2, 172], playroom: ['crayon', '#d8492f', 9, 92], playground: ['chalk', '#ffc2d0', 13, 88], street: ['chalk', '#f3ead8', 13, 88] };
/** What lies about: a book behind the work, something to draw with in front of it, and the maker's own things beside it, unless the design brought its own. */
function desk(d, scene, s) {
  if (placeOf(d, scene) !== 'desk' || scene.floor === false) return []; const has = (look) => (scene.props ?? []).some((p) => p.look === look), view = d.view ?? [1, -1.5, 0.85], n = Math.hypot(view[0], view[1]) || 1, v = [view[0] / n, view[1] / n], r = [-v[1], v[0]], list = [];
  const own = boxOver(s.rest), round = (list) => around([own, ...list.map((p) => { const half = Math.hypot(...(p.size ?? [40])) / 2, c = p.at ?? [0, 0, 0]; return { lo: c.map((q) => q - half), hi: c.map((q) => q + half) }; })]), all = round(scene.props ?? []), main = round((scene.props ?? []).filter((p) => !p.dressing)), reach = (b, a) => (Math.abs(a[0]) * (b.hi[0] - b.lo[0]) + Math.abs(a[1]) * (b.hi[1] - b.lo[1])) / 2, turn = (Math.atan2(r[1], r[0]) * 180) / Math.PI;
  const spot = (b, side, near, z) => [0, 1].map((k) => (b.lo[k] + b.hi[k]) / 2 + r[k] * side + v[k] * near).concat(s.floor + z + 0.3 - s.shift[2]);
  if (litter(d).book && !has('book')) list.push({ id: 'desk book', title: joke(d), dressing: true, shape: 'box', look: 'book', size: [135, 200, 24], mass: 360, turn: [0, 0, turn + 11], at: spot(main, -reach(main, r) * 0.7 - 40, -reach(main, v) - 128, 12), color: '#2f6f7a' });
  const draws = DRAWS[where(d, scene)]; if (draws && !has('pencil')) { const [look, color, w, l] = draws; list.push({ id: 'desk pencil', dressing: true, shape: 'box', look, size: [w, w, l], mass: 5, friction: 0.8, turn: [90, 0, turn + 97], at: spot(all, -reach(own, r) * 0.2 - 50, reach(all, v) + 30, w / 2), color }); }
  const R = reach(all, r), W = reach(all, v), beside = [[1, -44, -24], [-1, W * 0.45, 16], [1, 78, 38]]; (d.desk?.things ?? []).slice(0, ['playground', 'street'].includes(where(d, scene)) ? 2 : 3).forEach(([name, color], i) => { const t = THINGS[name], wide = Math.max(...t.size.slice(0, t.shape === 'cylinder' ? 1 : 2)) / 2, [side, near, lean] = beside[i]; list.push({ id: `thing ${name} ${i}`, dressing: true, look: name, friction: 0.8, ...t, color: color ?? t.color, turn: [0, 0, turn + lean], at: spot(all, side * (R + wide + 26), near, t.shape === 'box' ? t.size[2] / 2 : t.size.at(-1) / 2) }); });
  return list;
}
/** The note and the stickies about this design: on the desk around it, or on the wall beside it. */
function papers(d, kind, main, all, view, z, place) {
  if (kind === 'floor') return []; const n = Math.hypot(view[0], view[1]) || 1, v = [view[0] / n, view[1] / n], r = [-v[1], v[0]], reach = (b, a) => (Math.abs(a[0]) * (b.hi[0] - b.lo[0]) + Math.abs(a[1]) * (b.hi[1] - b.lo[1])) / 2, words = litter(d), size = [0, 1, 2].map((k) => main.hi[k] - main.lo[k]), sticks = words.stickies.map((t, i) => sticky(t, STICKY[i % 3]));
  const page = words.note && note(d, { lines: words.note, view: d.view ?? [1, -1.5, 0.85], size }), turn = Math.atan2(r[1], r[0]);
  if (kind === 'wall') {
    const face = stage.world.near[1], a = face.rotation.z, x = new THREE.Vector3(Math.cos(a), Math.sin(a), 0), out = new THREE.Vector3(Math.sin(a), -Math.cos(a), 0), mid = (main.lo[2] + main.hi[2]) / 2, half = reach(main, [x.x, x.y]);
    const pin = (m, side, up, lean) => { m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new THREE.Vector3(0, 0, 1), out)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), lean)); m.position.copy(face.position).addScaledVector(x, side).addScaledVector(out, 0.4); m.position.z = mid + up; };
    if (page) pin(page, half + 118, 20, -0.03); sticks.forEach((m, i) => pin(m, i === 2 ? half + 80 : -half - 56, i === 1 ? -52 : i ? -95 : 40, [0.05, -0.06, 0.04][i])); return page ? [page, ...sticks] : sticks;
  }
  const lay = (m, side, near, up, lean) => { const b = [0, 1].map((k) => (all.lo[k] + all.hi[k]) / 2 + r[k] * side + v[k] * near); m.position.set(b[0], b[1], z + up); m.rotation.z = turn + lean; }, R = reach(all, r), V = reach(all, v);
  if (place === 'playground' || place === 'street') {
    const text = words.note ?? (words.stickies[0] ?? '').split(' ').reduce((l, q) => { if (l.length && `${l.at(-1)} ${q}`.length <= 15) l[l.length - 1] += ` ${q}`; else if (q) l.push(q); return l; }, []); if (!text.length) return [];
    const w = Math.min(125, Math.max(56, R * 1.7)), h = text.length * w * 0.24, m = chalk(text, w, h); lay(m, Math.min(R, 60) + w * 0.42, V + w * 0.06 + h / 2, 0.4, -0.06); return [m];
  }
  const book = words.book || Object.values(sim.bodies).some((b) => b.prop?.look === 'book'); if (page) { if (book) lay(page, -R * 0.2 - 60, V + 92, 0.3, 0.07); else lay(page, -R * 0.6 - 44, -V - 84, 0.3, 0.12); } const spots = [[Math.max(80, R * 0.35 + 40), V + 66, -0.12], [Math.max(66, R * 0.35 + 26), V + 152, 0.1], [R * 0.5 + 30, -V - 62, -0.08]]; sticks.forEach((m, i) => lay(m, spots[i][0], spots[i][1], 0.35, spots[i][2])); return page ? [page, ...sticks] : sticks;
}
async function runScene(id, go) {
  stopSim(); stage.clearExtras(); stage.heatOff(); stage.ghosts = null; stage.appear(); unpin(); over.replaceChildren(); const same = S.scene === id && stage.there.to > 0; S.scene = id; S.test = null; const mine = run;
  if (!RAPIER) { work.hidden = false; const m = (await import('@dimforge/rapier3d-compat')).default; await m.init(); RAPIER = m; work.hidden = true; if (mine !== run || S.tab !== 'test') return; }
  const d = D(), scene = scripted(d, scenes()[id]); if (d.parts.some((p) => !p.hulls)) { await shells(); if (mine !== run || S.tab !== 'test') return; } try { sim = createSim(RAPIER, d, scene, { wait: true }); } catch (e) { toast(e.message, 9000); return; }
  // Nothing starts by itself. A scene that would move on its own, or fall over, waits for "Run it"; one at rest can be handled right away.
  poised = sim.waiting; playing = true; { const trial = createSim(RAPIER, d, scene, { wait: true }); for (let n = 0; n < 60; n++) trial.step(); if (Object.values(trial.report()).some((r) => r.moved > 4 || Math.abs(r.dropped) > 4 || r.tilt > 6)) { poised = true; playing = false; } trial.free(); }
  const more = desk(d, scene, sim); if (more.length) { sim.free(); sim = createSim(RAPIER, d, { ...scene, props: [...(scene.props ?? []), ...more] }, { wait: true }); }
  let behind = 0; const at = sim.rest, coils = d.instances.filter((i) => i.stretch), dressed = Object.values(sim.bodies).flatMap((b) => b.members.map((i) => ({ b, id: i.id }))), extra = sim.props.map((p) => ({ p, e: stage.addExtra(p.id, p.prop) })), now = {}, one = new THREE.Vector3(1, 1, 1);
  const place = () => { for (const { b, id: n } of dressed) { const f = sim.frame(b); now[n] = compose(new THREE.Matrix4().compose(new THREE.Vector3(...f.t), new THREE.Quaternion(f.q.x, f.q.y, f.q.z, f.q.w), one).toArray(), at[n]); } if (coils.length) { const drawn = pose(d, { ...sim.start, ...sim.joints() }); for (const { b, id: n } of dressed) if (coils.some((i) => i.id === n)) { const f = sim.frame(b); now[n] = compose(new THREE.Matrix4().compose(new THREE.Vector3(...f.t), new THREE.Quaternion(f.q.x, f.q.y, f.q.z, f.q.w), one).toArray(), drawn[n]); } } for (const { p, e } of extra) { const t = p.body.translation(), q = p.body.rotation(); e.mesh.position.set(t.x / sim.unit, t.y / sim.unit, t.z / sim.unit); e.mesh.quaternion.set(q.x, q.y, q.z, q.w); } };
  // Whatever was falling and stopped short on the surface raises a little dust.
  const loose = Object.values(sim.bodies).filter((b) => b.kind !== 'fixed'), fell = new Map();
  const landed = () => { for (const b of loose) { const v = b.body.linvel().z / sim.unit, was = fell.get(b) ?? 0; fell.set(b, v); if (was > -220 || v - was < 200) continue; place(); let box; if (b.prop) { const e = extra.find((q) => q.p === b)?.e; if (!e) continue; const q = new THREE.Box3().setFromObject(e.mesh); box = { lo: q.min.toArray(), hi: q.max.toArray() }; } else box = boxOver(Object.fromEntries(b.members.map((i) => [i.id, now[i.id]]))); const tall = Math.max(...[0, 1, 2].map((k) => box.hi[k] - box.lo[k])); if (Math.abs(box.lo[2] - sim.floor) > tall * 0.12 + 2) continue; stage.puff([(box.lo[0] + box.hi[0]) / 2, (box.lo[1] + box.hi[1]) / 2, sim.floor], Math.max(4, Math.min(box.hi[0] - box.lo[0], box.hi[1] - box.lo[1]) / 2), Math.min(1, (v - was) / 1800)); } };
  place(); const main = around([boxOver(now)]), box = around([main, ...extra.filter(({ p }) => !p.prop.dressing).map(({ e, p }) => { const r = Math.max(...(p.prop.size ?? [40])) / 2, c = e.mesh.position.toArray(); return { lo: c.map((v) => v - r), hi: c.map((v) => v + r) }; })]); S.aim = () => box;
  stage.layout((i) => now[i.id], { live: true, ms: 650, stagger: 10 }); 
  const view = d.view ?? [1, -1.5, 0.85], flat = Math.hypot(view[0], view[1]) || 1, kind = placeOf(d, scene); S.where = kind;
  if (scene.floor === false) stage.sheets(sim.floor); else { stage.place(kind, sim.floor, box, view, where(d, scene)); stage.papers(papers(d, kind, main, around([main, ...extra.filter(({ p }) => !p.prop.dressing).map(({ e }) => { const q = new THREE.Box3().setFromObject(e.mesh); return { lo: q.min.toArray(), hi: q.max.toArray() }; })]), view, sim.floor, where(d, scene))); } if (!same) stage.look([view[0], view[1], flat * (kind === 'floor' ? 0.32 : kind === 'desk' ? 0.25 : 0.22)], { box, tight: 1.2, ms: 1100 }); label(scene);
  stage.ontick = (t, dt) => { if (!sim) return; if (playing && !stage.settling) { behind = Math.min(0.05, behind + dt); while (behind > sim.world.timestep) { sim.step(); behind -= sim.world.timestep; landed(); } } place(); const read = side.querySelector('#leaning'); if (read) { const r = sim.report().base; for (const [e, text] of [[read, r ? fmt(r.tilt) : '0'], [side.querySelector('#moved'), r ? fmt(r.moved, 0) : '0']]) if (e.textContent !== text) e.textContent = text; } };
  lights(); testPanel(); tools(); if (go && poised) startScene();
}
/** Buttons pinned to the parts they act on. A scene can name its own; otherwise every free joint gets one. */
let pins = []; const unpin = () => { tips.clear(); pins = []; };
function label(scene) {
  const list = (scene.actions ?? []).map((a) => ({ ...a, on: a.part ?? [a.push].flat()[0]?.part ?? Object.keys(a.drive ?? {})[0] }));
  if (!scene.actions) for (const l of sim.links.filter((k) => !k.follows).slice(0, 3)) list.push({ label: l.label, on: l.id, toggle: l });
  for (const i of D().instances) if (D().parts.find((p) => p.id === i.part).toggle && D().parts.some((p) => p.lamp)) list.push({ label: S.off.has(i.id) ? 'Switch on' : 'Switch off', on: i.id, flips: i.id });
  pins = list.map((a) => { const body = sim.bodyOf(a.on), one = body && (body.members.find((i) => i.id === a.on || i.part === a.on) ?? body.members[0]), item = one && stage.items.find((i) => i.id === one.id && !i.gone), extra = stage.extra.find((e) => e.id === a.on); if (!item && !extra) return null; const b = h('button', { onclick: () => { if (a.flips) return flip(a.flips); b.classList.remove('went'); void b.offsetWidth; b.classList.add('went'); if (a.toggle) spinJoint(a.toggle); else sim.act(a); if (!playing) { playing = true; poised = false; if (sim.waiting) sim.begin(); } tools(); if (a.toggle || a.drive) testPanel(); } }, a.label), el = h('div', { class: 'pin' }, b); return { el, b, item, extra, spot: a.at, flips: a.flips }; }).filter(Boolean);
  if (!S.pulled) { const loose = Object.values(sim.bodies).filter((b) => b.kind !== 'fixed' && b.members.length).sort((a, b) => b.body.mass() - a.body.mass())[0], taken = new Set(pins.map((p) => p.item?.id)), one = loose && (loose.members.find((m) => !taken.has(m.id)) ?? loose.members[0]), item = one && stage.items.find((i) => i.id === one.id); if (item) { const el = h('div', { class: 'pin hintpin' }, h('span', {}, icon('hand'), 'Drag')); pins.push({ el, b: el.lastChild, item, low: true }); } }
  over.append(...pins.map((p) => p.el)); tips.set(pins);
}
function spinJoint(l) { if (l.spring) { sim.drive(l.id, l.drive ? null : { to: l.range?.[0] ?? -5 }); return; } if (l.range) { const mid = (l.range[0] + l.range[1]) / 2; sim.drive(l.id, { to: l.now > mid ? l.range[0] : l.range[1] }); } else sim.drive(l.id, l.drive ? null : { speed: l.type === 'hinge' ? 360 : 60 }); }
const boxOver = (at) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const i of stage.items) if (at[i.id]) for (const c of stage.corners(i, at[i.id])) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], c[k]); hi[k] = Math.max(hi[k], c[k]); } return { lo, hi }; };
function grab(e) {
  if (S.pan || e.button || e.shiftKey || e.metaKey || e.ctrlKey) return; // those drags move the camera
  const p = stage.pick(e.clientX, e.clientY); if (!p) return; const body = p.item ? Object.values(sim.bodies).find((b) => b.members.some((i) => i.id === p.item.id)) : sim.bodies[p.extra.id]; if (!body || body.kind === 'fixed') return; if (!playing && poised) startScene();
  e.stopImmediatePropagation(); stage.controls.enabled = false; canvas.setPointerCapture(e.pointerId); host.classList.add('pulling'); S.pulled = true; const hint = pins.find((q) => q.low); if (hint) { tips.remove(hint); pins = pins.filter((q) => q !== hint); }
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(stage.camera.getWorldDirection(new THREE.Vector3()), new THREE.Vector3(...p.world)), hand = sim.hold(body.id, p.world);
  held = { line: hand.line, move: (ev) => { const hit = stage.ray(ev.clientX, ev.clientY).ray.intersectPlane(plane, new THREE.Vector3()); if (hit) hand.move(hit.toArray()); stage.draw(); }, release: () => { if (sim) hand.release(); held = null; stage.draw(); stage.controls.enabled = true; host.classList.remove('pulling'); stage.draw(); } };
}
const verdict = (r) => h('span', { class: r.verdict === 'fail' ? 'fail' : r.verdict === 'unsure' ? 'unsure' : 'pass' }, { fail: 'Fails', unsure: 'Unsure' }[r.verdict] ?? 'Estimated pass');
function testPanel(fresh) {
  const d = D(), tests = Object.entries(d.tests), r = S.test && S.stress[S.test];
  fillPanel([
    ...(Object.keys(scenes()).length > 1 || S.test ? [section('Try it')] : []), ...Object.entries(scenes()).filter((_, n, all) => all.length > 1 || S.test).map(([id, s]) => { const on = !S.test && S.scene === id; return h('button', { class: `card ${on ? 'on' : ''}`, onclick: () => runScene(id, true) }, h('b', {}, s.title ?? id), s.about && h('span', {}, s.about)); }),
    !S.test && sim && h('div', { class: 'readouts' }, readout('Leaning', '0', '°', 'leaning'), readout('Moved', '0', 'mm', 'moved')),
    ...(!S.test && sim && d.parts.some((p) => p.lamp) ? [section('Lights'), ...d.instances.filter((i) => d.parts.find((p) => p.id === i.part).toggle).map((i) => h('label', { class: 'row' }, d.parts.find((p) => p.id === i.part).label, h('input', { type: 'checkbox', class: 'switch', checked: !S.off.has(i.id), onchange: () => flip(i.id) }))), (() => { const n = h('span', { class: 'num' }, `${Math.round(S.room * 100)}%`); return h('div', { class: 'row' }, h('span', {}, 'Light in the room'), n, range({ min: 0.05, max: 1, step: 0.05, value: S.room, 'aria-label': 'Light in the room', oninput: (e) => { S.room = +e.target.value; n.textContent = `${Math.round(S.room * 100)}%`; stage.glim.to = S.room; stage.draw(); } })); })()] : []),
    !S.test && sim && sim.links.some((l) => !l.follows) && section('Speed'), ...(!S.test && sim ? sim.links.filter((l) => !l.follows).map((l) => { const n = h('span', { class: 'num' }, fmt(l.drive?.speed ?? 0, 0), l.type === 'hinge' ? '°/s' : ' mm/s'); return h('div', { class: 'row' }, h('span', {}, l.label), n, range({ min: l.type === 'hinge' ? -720 : -200, max: l.type === 'hinge' ? 720 : 200, step: l.type === 'hinge' ? 45 : 10, value: l.drive?.speed ?? 0, 'aria-label': `Speed of ${l.label}`, oninput: (e) => { n.firstChild.textContent = e.target.value; sim?.drive(l.id, +e.target.value ? { speed: +e.target.value } : null); } })); }) : []),
    tests.length > 0 && section('Will it hold?'), ...tests.map(([id, t]) => { const q = S.stress[id]; return h('button', { class: `card ${S.test === id ? 'on' : ''}`, onclick: () => stress(id) }, h('b', {}, t.title ?? id), h('span', {}, q ? [verdict(q), `. Margin ${fmt(q.margin, 1)}, needs ${q.need}`] : 'Not run yet')); }),
    r && h('div', { class: 'result' }, h('div', { class: 'gauge' }), h('div', { class: 'ends' }, h('span', {}, '0 MPa'), h('span', {}, scaleTop(r) < r.allowed ? `${fmt(scaleTop(r))} MPa, the highest here` : `${fmt(r.allowed)} MPa allowed`)), h('table', {}, [['Highest stress', `${fmt(r.peak)} MPa`], ['Allowed', `${fmt(r.allowed)} MPa`], Number.isFinite(r.layerMargin) && ['Margin between layers', fmt(r.layerMargin, 1)], ['Bends', `${fmt(r.bend, 2)} mm`], ['Load', `${fmt(Math.hypot(...r.force))} N`]].filter(Boolean).map(([a, b]) => h('tr', {}, h('td', {}, a), h('td', {}, b)))), h('div', { class: 'row' }, h('span', {}, 'Exaggerate the bend'), h('span', { class: 'num', id: 'bend' }, ''), range({ min: 0, max: 1, step: 0.01, value: S.bend, 'aria-label': 'Exaggerate the bend', oninput: (e) => { S.bend = +e.target.value; bend(r); } })), ...r.limits.map((t) => h('p', { class: 'fail' }, t)), ...r.doubts.map((t) => h('p', { class: 'unsure' }, t)), r.assumes && h('p', {}, `Assumes: ${r.assumes}`)),
    h('p', { class: 'small' }, 'Estimates, not proof. Stress tests check one part under a steady load. They leave out joints, screws, impact, fatigue and heat.'),
  ], fresh);
}
const stress = (id) => attempt(async () => { stopSim(); stage.clearExtras(); unpin(); over.replaceChildren(); if (stage.there.to) stage.sheets(); S.test = id; stage.layout(null, { ms: 600 }); testPanel(); tools(); if (!S.stress[id]) { if (shared) { S.test = null; throw new Error('This test was not run before sharing.'); } work.hidden = false; const d = D(); try { const r = await api.post('stress', { test: id }); if (d !== D()) return; S.stress[id] = r; } catch (e) { S.test = null; throw e; } finally { work.hidden = true; } } if (S.tab !== 'test' || S.test !== id) return; stressView(); testPanel(); tools(); });
let painted = null;
function stressView() {
  const r = S.stress[S.test]; if (!r?.field) return; const P = r.field.positions, colors = new Float32Array(P.length), c = new THREE.Color();
  r.field.values.forEach((v, i) => { const [a, b, d] = heat(v / scaleTop(r)); c.setRGB(a / 255, b / 255, d / 255, THREE.SRGBColorSpace); colors.set([c.r, c.g, c.b], i * 3); });
  stage.layout(null, { ms: 600 }); stage.sheets(); const item = stage.heatOn(r.part, P.slice(), colors); painted = item; stage.ghosts = new Set([item.id]); stage.appear(); const at = stage.corners(item, item.rest), box = around([{ lo: [0, 1, 2].map((k) => Math.min(...at.map((q) => q[k]))), hi: [0, 1, 2].map((k) => Math.max(...at.map((q) => q[k]))) }]); S.aim = () => box; stage.look(S.facing ?? null, { box, tight: 1.3 }); bend(r);
}
function bend(r) { if (!painted?.heat) return; const b = r.field.positions, m = r.field.moves, size = Math.hypot(...painted.shape.box.size), by = r.bend > 0 ? (S.bend * size * 0.12) / Math.max(1e-9, r.bend) : 0, g = painted.heat.mesh.geometry, a = g.attributes.position; for (let i = 0; i < b.length; i++) a.array[i] = b[i] + m[i] * by; a.needsUpdate = true; g.computeVertexNormals(); const t = side.querySelector('#bend'); if (t) t.textContent = by ? `×${fmt(by, by < 10 ? 1 : 0)}` : 'off'; stage.reshade = true; stage.draw(); }

/* ---------- make ---------- */
const loom = new Loom(stage), shop = new Shop(stage), calm = matchMedia('(prefers-reduced-motion: reduce)'); const F = { film: null, t: 0, on: false, speed: 1, free: false, shot: null, of: null };
stage.ontouch = () => { F.free = true; };
const flags = new Map(); /** Small labels that stay with something in the scene. */
function flag(key, p, text, mark = 'live', sub = '') { let e = flags.get(key); if (!e) { e = h('div', { class: 'flag' }, h('i', {}), h('span', {})); flags.set(key, e); over.append(e); } if (!e.isConnected) over.append(e); if (e.words !== text + sub) { e.words = text + sub; e.lastChild.replaceChildren(text, ...(sub ? [h('small', {}, sub)] : [])); } e.dataset.mark = mark; const [x, y] = stage.project(p); e.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`; e.seen = true; }
const sweepFlags = (keep) => { for (const [k, e] of flags) if (k.startsWith(keep) && !e.seen) { e.remove(); flags.delete(k); } else e.seen = false; };

function makeTab(fresh) {
  const d = D(), plan = S.state.plan, was = F.film && F.of?.title === d.title ? { k: F.film.find(F.t), t: F.t } : null, layout = (S.beds = beds(d, S.state.bed, { supports: !S.bare })); let made = null;
  try { made = film(d, layout, plan.steps); } catch (e) { toast(e.message, 9000); made = film(d, layout, []); } const start = !F.film; Object.assign(F, { film: made, of: d, shot: null, frame: null }); if (!was) F.t = 0; F.t = Math.min(F.t, made.total); if (start) F.on = !calm.matches;
  const first = d.parts.find((p) => p.make === 'print'); shop.open(made, { slings: slings(S.state.setup?.printer), closed: S.state.setup?.printer?.chamber && S.state.setup.printer.chamber !== 'open', color: hex(first?.color ?? '#e0662b') });
  stage.explode(0); stage.only = null; F.place = null;
  const asParts = S.view === 'parts'; if (asParts) F.on = false; else stage.layout(null, { ms: fresh ? 620 : 260 }); if (asParts) layOut(fresh); else { seek(F.t); if (F.free && !fresh) F.shot = made.at(F.t).shotId; else { F.free = false; follow(true); } }
  stage.ontick = (now, dt) => { if (!F.on) return; F.t = Math.min(made.total, F.t + dt * F.speed); if (F.t >= made.total) { F.on = false; reflect(); } seek(F.t); follow(); }; S.aim = () => (S.view === 'parts' ? near() : made.at(F.t).shot.box); makePanel(fresh); tools(); reflect();
}
/** Every part set out on its mat, with nothing else around. */
let laid = null;
function layOut(fresh) {
  const inst = D().instances.map((i) => ({ id: i.id, part: D().parts.find((p) => p.id === i.part), rest: i.matrix })); laid = trayOf(inst, F.film.z); F.on = false; F.frame = null; F.place = null; F.shown = null; stage.only = stage.ghosts = null; stage.grow = null; stage.stands(NONE); stage.slide(0); stage.printing('bench'); stage.appear(); shop.show({}); loom.film = { wires: {}, ties: {} }; pinCard(null);
  stage.layout((i) => laid.at[i.id], { ms: 750, stagger: 9 }); stage.ground(F.film.z, laid.groups.map((g) => g.mat)); zoomIn(fresh ? 900 : 800);
}
/** All the mats, or just the part that is picked. */
function near() { const ids = laid ? D().instances.filter((i) => S.sel.has(i.part)).map((i) => i.id) : []; if (!ids.length) return laid.box; const b = stage.box({ items: stage.items.filter((i) => ids.includes(i.id)).map((i) => ({ ...i, matrix: laid.at[i.id] })) }), room = Math.max(...b.size) * 0.35 + 4; return { ...b, lo: b.lo.map((v) => v - room), hi: b.hi.map((v) => v + room) }; }
const zoomIn = (ms = 700) => stage.look(D().view ?? [1, -1.5, 0.85], { box: near(), ms, tight: 1 });
/** Between the film and the parts laid out. */
function show(view) {
  if ((S.view ?? 'steps') === view) return; S.view = view; if (view === 'parts') layOut(); else { laid = null; for (const i of stage.items) stage.from(i, 700); F.free = false; seek(F.t); F.shot = null; follow(true); } if (deck) deck.of = null; makePanel(true); tools(); reflect();
}
const NONE = [];
/** Show one moment. It only depends on t, so scrubbing back is as good as playing on. */
function seek(t) {
  const m = F.film; F.t = Math.max(0, Math.min(m.total, t)); const f = (F.frame = m.at(F.t)), part = f.show.length < stage.items.length, clear = f.clear ?? [], key = `${part ? f.show.join() : ''}|${clear.join()}`; if (F.shown !== key || stale()) { F.shown = key; stage.only = part ? new Set(f.show) : null; stage.ghosts = clear.length ? new Set(stage.items.map((i) => i.id).filter((id) => !clear.includes(id))) : null; stage.appear(); }
  const kind = m.scenes[f.scene].kind; if (F.place !== kind) { F.place = kind; const grid = Math.max(m.bench.w, m.bench.d), bench = { ...m.bench, minor: grid > 2500 ? 100 : grid > 900 ? 50 : 10, board: true }; stage.ground(m.z, kind === 'bed' ? [{ ...m.bed, bed: true }] : [bench]); }
  stage.grow = f.grow; stage.strata = f.layer; stage.stands(f.stands ?? NONE); stage.printing(kind === 'bed' ? 'bed' : 'bench', f.layer?.high); const by = shop.show(f), on = (q) => [...q.slice(0, 13), q[13] + by, ...q.slice(14)]; stage.slide(by); stage.frameAt(by ? Object.fromEntries(Object.entries(f.at).map(([id, q]) => [id, on(q)])) : f.at); loom.film = { wires: f.wires, ties: f.ties }; pinCard(f.card); reflect();
}
/** While a cable goes in: which pin goes where. */
let carded = null; function pinCard(id) {
  if (carded?.id === id && carded?.of === D()) return; carded?.el?.remove(); carded = null; const w = id && D()?.wires?.find((q) => q.id === id); if (!w) return;
  const el = h('div', { class: 'pincard', role: 'status' }, h('div', { class: 'heads' }, h('span', {}, w.a.label), h('b', {}, w.label), h('span', {}, w.b.label)), w.cores.map((c) => h('div', { class: 'core' }, h('span', {}, c.from), h('i', { style: `--wire:${w.sheath ? w.sheath.color : c.color}` }), h('span', {}, c.to)))); carded = { id, of: D(), el }; host.append(el);
}

const stale = () => (stage.only == null) !== (F.shown === '');
/** Bring the camera along, unless they have taken it themselves. */
function follow(now) {
  const f = F.frame; if (!f || F.free || (!now && F.shot === f.shotId)) return; F.shot = f.shotId; const bed = F.film.scenes[f.scene].kind === 'bed'; let from = bed ? [0.62, -1.15, 0.98] : f.shot.from ?? D().view ?? [1, -1.5, 0.85]; const n = f.shot.face, l = Math.hypot(...from); if (n) { const facing = from.reduce((q, v, k) => q + (v / l) * n[k], 0); if (facing < 0.45) from = from.map((v, k) => v / l + n[k] * (0.55 - facing)); }
  const flat = Math.hypot(from[0], from[1]) || 1; if (from[2] < flat * 0.2) from = [from[0], from[1] || -1e-3, flat * 0.2]; // never from under the bench
  stage.look(from, { box: f.shot.box, tight: f.shot.tight * (bed ? 1.02 : 1), ms: 1100 / Math.max(1, F.speed * 0.8) });
}
/** Go to a step. Parts slide over from wherever they are. */
function jump(k, play = F.on) { const m = F.film; k = Math.max(0, Math.min(m.scenes.length - 1, k)); for (const i of stage.items) stage.from(i, 300); F.free = false; F.on = play && !calm.matches; seek(m.scenes[k].t0 + (calm.matches ? m.scenes[k].length : 0)); F.shot = null; follow(true); reflect(); }
const back = () => { const m = F.film, k = m.find(F.t); jump(F.t - m.scenes[k].t0 > 0.9 ? k : k - 1); }, onward = () => jump(F.film.find(F.t) + 1), playPause = () => { if (F.on) F.on = false; else { if (F.t >= F.film.total - 0.02) { jump(0, true); return; } F.on = true; F.free = false; F.shot = null; } reflect(); };
let deck = null;
function player() {
  const m = F.film, segs = m.scenes.map((s) => h('span', { class: 'cell', title: s.title, 'data-join': s.join?.with }, h('i', {}))), track = h('div', { class: 'reel', role: 'slider', tabindex: 0, 'aria-label': 'Where in the build', 'aria-valuemin': 0, 'aria-valuemax': m.scenes.length }, segs);
  const to = (e) => { const x = e.clientX; let k = segs.findIndex((s) => x < s.getBoundingClientRect().right + 2); if (k < 0) k = segs.length - 1; const r = segs[k].getBoundingClientRect(), s = m.scenes[k], was = F.frame?.scene; seek(s.t0 + s.length * Math.max(0, Math.min(1, (x - r.left) / r.width)) - (k < segs.length - 1 && x >= r.right ? 1e-3 : 0)); if (was !== F.frame.scene) F.free = false; follow(); };
  track.addEventListener('pointerdown', (e) => { track.setPointerCapture(e.pointerId); track.held = F.on ? 'play' : 'still'; F.on = false; to(e); }); track.addEventListener('pointermove', (e) => { if (track.held) to(e); }); for (const t of ['pointerup', 'pointercancel']) track.addEventListener(t, () => { if (track.held === 'play' && F.t < m.total) F.on = true; track.held = null; reflect(); });
  const go = h('button', { class: 'round', onclick: playPause }), name = h('b', {}), count = h('small', {}), prev = h('button', { class: 'only-icon', 'aria-label': 'Previous step', title: 'Previous step (left arrow)', onclick: back }, icon('left')), next = h('button', { class: 'only-icon', 'aria-label': 'Next step', title: 'Next step (right arrow)', onclick: onward }, icon('right')), speed = h('button', { class: 'pace', title: 'Speed', onclick: () => { F.speed = F.speed === 1 ? 2 : F.speed === 2 ? 0.5 : 1; reflect(); } });
  deck = { of: m, segs, track, go, name, count, prev, next, speed, el: h('div', { class: 'deck' }, go, h('div', { class: 'now', 'aria-live': 'polite' }, name), track, prev, count, next, speed) }; return deck.el;
}
function reflect() {
  if (S.tab !== 'make' || !deck || deck.of !== F.film || !F.frame) return; const m = F.film, k = F.frame.scene, s = m.scenes[k], ended = F.t >= m.total - 0.02 && !F.on, face = F.on ? 'pause' : ended ? 'again' : 'play';
  deck.segs.forEach((e, n) => { e.classList.toggle('cur', n === k); e.firstChild.style.transform = `scaleX(${n < k ? 1 : n > k ? 0 : F.frame.s / s.length})`; }); if (deck.face !== face) { deck.face = face; deck.go.replaceChildren(icon(face)); deck.go.setAttribute('aria-label', { pause: 'Pause', play: 'Play', again: 'Play again' }[face]); deck.go.title = `${{ pause: 'Pause', play: 'Play', again: 'Play again' }[face]} (Space)`; }
  deck.speed.textContent = `${F.speed}×`; const pct = s.kind === 'bed' ? `, ${F.frame.percent}%` : ''; deck.count.textContent = `${k + 1} / ${m.scenes.length}`; deck.count.setAttribute('aria-label', `Step ${k + 1} of ${m.scenes.length}${pct}`); const mark = `${k}${ended}`; if (deck.k === mark) return; deck.k = mark; deck.name.textContent = deck.name.title = s.title; deck.prev.disabled = false; deck.next.disabled = k === m.scenes.length - 1; deck.track.setAttribute('aria-valuenow', k + 1); deck.track.setAttribute('aria-valuetext', `Step ${k + 1}, ${s.title}`);
  for (const g of side.querySelectorAll('[data-from]')) { g.classList.toggle('open', k >= +g.dataset.from && k <= +g.dataset.to); g.classList.toggle('done', k > +g.dataset.to || (ended && k === +g.dataset.to)); }
  for (const c of side.querySelectorAll('[data-scene]')) { const on = +c.dataset.scene === k; c.classList.toggle('on', on); c.setAttribute('aria-pressed', on); if (on && !pressed && !still) { const r = c.getBoundingClientRect(), q = scroll.getBoundingClientRect(); if (r.top < q.top + 8 || r.bottom > q.bottom - 8) c.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } }
}
const HOLDS = { glue: 'Glue', epoxy: 'Epoxy', screw: 'Screws', press: 'Press fit', snap: 'Snaps in', slide: 'Slides in', heat: 'Heat' };
let still = false; // redrawing the panel must not scroll it
/** The stages of making it, each with what you need at that moment. The one being played is open. */
function makePanel(fresh) {
  const d = D(), plan = S.state.plan, layout = S.beds, m = F.film, on = S.state.setup?.printer, open = (S.open ??= new Set()), many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`, flip = (k) => () => { if (!open.delete(k)) open.add(k); makePanel(); };
  const view = segments( { class: 'seg views2', 'aria-label': 'Show' }, [['steps', 'Steps'], ['parts', 'Parts']].map(([v, n]) => h('button', { 'aria-pressed': (S.view ?? 'steps') === v, onclick: () => show(v) }, n)));
  const beds2 = m.scenes.map((q, k) => [q, k]).filter(([q]) => q.kind === 'bed'), rest = m.scenes.map((q, k) => [q, k]).filter(([q]) => q.kind !== 'bed'), printed = d.parts.filter((p) => p.make === 'print').sort((a, b) => b.mass - a.mass), n = printed.reduce((q, p) => q + p.count, 0);
  const row = ([q, k]) => h('button', { class: 'step', 'data-scene': k, onclick: () => jump(k, true) }, h('em', {}, k + 1), h('span', { class: 'grow' }, h('b', {}, q.title), q.text && h('p', {}, q.text), (q.tool || q.join) && h('p', { class: 'with' }, q.tool ? TOOLS[q.tool].list : HOLDS[q.join.with]))), leadsOf = ([q, k]) => q.wires?.length > 0 && h('div', { class: 'leads' }, q.wires.map((w) => { const c = d.wires.find((x) => x.id === w.id); return h('button', { onpointerenter: () => { loom.lit = w.id; stage.draw(); }, onpointerleave: () => { loom.lit = null; stage.draw(); }, onclick: () => { F.free = false; F.shot = null; F.on = !calm.matches; seek(q.t0 + w.t); follow(true); } }, h('span', { class: 'dots' }, c.cores.slice(0, 6).map((x) => h('i', { style: `background:${c.sheath?.color ?? x.color}` }))), w.label); }));
  const stageOf = (list, name, extra) => list.length > 0 && h('section', { class: 'stage', 'data-from': list[0][1], 'data-to': list.at(-1)[1] }, h('button', { class: 'top2', onclick: () => jump(list[0][1], true) }, h('b', { class: 'grow' }, name), h('small', { 'aria-label': many(list.length, 'step') }, list.length), h('i', { class: 'tick' }, icon('tick'))), extra, h('div', { class: 'steps' }, list.map((q) => [row(q), leadsOf(q)])));
  const fold = (k, name, count, body) => h('section', { class: 'stage fold' }, h('button', { class: 'top2', 'aria-expanded': open.has(k), onclick: flip(k) }, h('b', { class: 'grow' }, name), h('small', {}, count), icon(open.has(k) ? 'down' : 'right')), open.has(k) && h('div', { class: 'body' }, body));
  // Wiring steps are a stage of their own, wherever they come in the build.
  const groups = []; for (const q of rest) { const kind = q[0].wires?.length ? 'wire' : 'build'; if (groups.at(-1)?.[0] === kind) groups.at(-1)[1].push(q); else groups.push([kind, [q]]); }
  const pins = () => d.wires.map((w) => `${w.label}: ${w.a.label} to ${w.b.label}, ${lengthNote(w)}\n${w.cores.map((c) => `    ${c.from} to ${c.to}`).join('\n')}`).join('\n');
  const wiring = () => [h('div', { class: 'does' }, h('button', { class: 'ink', 'aria-expanded': open.has('pins'), onclick: flip('pins') }, open.has('pins') ? 'Hide wiring list' : 'Wiring list'), h('button', { class: 'link', onclick: () => attempt(async () => { await copy(pins()); toast('Wiring list copied'); }) }, 'Copy')), open.has('pins') && h('div', { class: 'body pins' }, (d.power ?? []).map((p) => h('p', { class: p.amps && p.draw > p.amps ? 'fail' : '' }, `${fmt(p.volts, 1)} V: up to ${fmt(p.draw, 1)} A${p.amps ? ` of ${fmt(p.amps, 1)} A` : ''}`)), d.wires.map((w) => h('div', { class: 'cable', onpointerenter: () => { loom.lit = w.id; stage.draw(); }, onpointerleave: () => { loom.lit = null; stage.draw(); } }, h('b', {}, w.label), h('small', {}, `${w.a.label} to ${w.b.label}`), h('small', {}, lengthNote(w)), h('table', {}, w.cores.map((c) => h('tr', {}, h('td', {}, h('i', { style: `background:${w.sheath?.color ?? c.color}` }), c.from), h('td', {}, c.to)))))))];
  const propping = (m) => layout.plates.flatMap((p) => p.items).reduce((s, i) => s + (i.support && i.part.material === m ? (i.support.volume * i.part.density) / 1000 : 0), 0), spools = plan.filament.map((q) => ({ item: `${q.material} filament`, count: `${fmt(q.grams + propping(q.material), 0)} g`, note: 'If printed solid; usually less' })), buy = [...plan.shopping.map((q) => ({ ...q, count: `× ${q.count}` })), ...spools], copy = () => attempt(async () => { await copy([d.title, ...buy.map((q) => `- ${q.item}, ${q.count}`), ...(plan.tools.length ? ['', 'Tools', ...plan.tools.map((t) => `- ${t}`)] : [])].join('\n')); toast('List copied'); });
  const standing = S.bare ? beds(d, S.state.bed).plates.some((p) => p.items.some((i) => i.support)) : layout.plates.some((p) => p.items.some((i) => i.support));
  const spoolsHow = [...new Set(printed.map((p) => p.material))].map((id) => [id, S.state.filaments[id]]).filter(([, q]) => q?.nozzle);
  const printing = [h('div', { class: 'does' }, h('span', { class: 'split' }, h('button', { class: 'ink', onclick: () => save('3mf') }, 'Download'), h('button', { class: 'ink', 'aria-label': 'Other formats', 'aria-expanded': open.has('files'), onclick: flip('files') }, icon('down'))), h('button', { class: 'link', 'aria-expanded': open.has('how'), onclick: flip('how') }, 'How to print')),
    standing && h('label', { class: 'row', title: 'Thin walls that hold what would hang in the air. Turn them off to use your slicer’s own.' }, 'Supports', h('input', { type: 'checkbox', class: 'switch', checked: !S.bare, onchange: (e) => { S.bare = !e.target.checked; S.state.sliced = null; makeTab(); } })),
    open.has('files') && h('div', { class: 'does small2' }, h('button', { onclick: () => save('3mf') }, '3MF, laid out'), S.state.slices && h('button', { onclick: () => save('bambu') }, 'Bambu Studio'), h('button', { onclick: () => save('stl') }, 'STL'), !shared && h('button', { onclick: () => save('step') }, 'STEP')),
    S.state.slices && reckoned(),
    open.has('how') && h('div', { class: 'body' }, h('p', {}, on ? `Laid out for your ${on.name}.` : `Laid out for a ${layout.printer.size.slice(0, 2).join(' × ')} mm bed.`), h('p', {}, layout.plates.some((p) => p.items.some((i) => i.support)) ? 'Open the 3MF in your slicer and keep each part the way it lies. The supports are already in it, so leave the slicer’s own supports off, print in layers of 0.2 mm or finer with a brim so they stay put, and snap them away once the print is cool.' : S.bare && standing ? 'Open the 3MF in your slicer, keep each part the way it lies, and turn on supports there: some of these need them.' : 'Open the 3MF in your slicer and keep each part the way it lies. Nothing here needs support.'), ...spoolsHow.map(([id, q]) => h('p', {}, `${q.label ?? id}: about ${q.nozzle} °C nozzle, ${q.bed} °C bed${q.dry ? '. Dry it first' : ''}. The label on the spool wins.`)))];
  // Parts someone else makes, or that are cut from sheet: the files to send off.
  const filesFor = (m) => MAKES[m].file && h('button', { class: 'ink', onclick: () => save(shared ? 'stl' : MAKES[m].file, { make: m }) }, `${shared ? 'STL' : MAKES[m].file.toUpperCase()} file${d.parts.filter((p) => p.make === m).length > 1 ? 's' : ''}`);
  const away = ['order', 'machine', 'laser'].map((m) => [m, d.parts.filter((p) => p.make === m)]).filter(([, l]) => l.length), sent = away.map(([m, l]) => fold(`away-${m}`, `${{ order: 'Order', machine: 'Have machined', laser: 'Laser cut' }[m]}: ${l.length === 1 ? l[0].label.toLowerCase() : many(l.length, 'part')}`, l.reduce((s, p) => s + p.count, 0), [h('p', {}, MAKES[m].about), ...l.map((p) => h('p', { class: 'dark' }, `${p.count > 1 ? `${p.count} × ` : ''}${p.label}, ${p.material}${m === 'laser' && p.flat ? `, ${fmt(p.flat)} mm sheet` : ''}`)), filesFor(m)]));
  if (S.view === 'parts') {
    const cutting = plan.cuts.length > 0 && fold('cuts', 'Cut list', many(plan.cuts.reduce((q, c) => q + c.pieces.length, 0), 'piece'), plan.cuts.flatMap((c) => [h('p', { class: 'dark' }, `${c.boards.length} × ${c.name}, ${c.length} mm`), ...c.boards.map((b) => h('div', { class: 'board', title: b.cuts.map((x) => `${x.label} ${fmt(x.length)} mm`).join(', ') }, b.cuts.map((x) => h('span', { style: `width:${(x.length / c.length) * 100}%` }, fmt(x.length, 0))))), h('table', {}, Object.values(c.pieces.reduce((q, p) => { (q[p.part] ??= { ...p, n: 0 }).n++; return q; }, {})).map((p) => h('tr', { onpointerenter: () => hover(p.part), onpointerleave: () => hover(null) }, h('td', {}, `${p.n} × ${p.label}`), h('td', {}, `${fmt(p.length)} × ${fmt(p.width)} mm`)))), ...c.tooLong.map((t) => h('p', { class: 'fail' }, `${t.label} is longer than the stock`))]));
    const piece = (p) => h('button', { class: `piece ${S.sel.has(p.id) ? 'on' : ''}`, 'aria-pressed': S.sel.has(p.id), onpointerenter: () => hover(p.id), onpointerleave: () => hover(null), onclick: (e) => choose(p.id, e.shiftKey || e.metaKey) }, thumbOf([p.id]), h('span', { class: 'grow' }, h('b', {}, p.label, p.count > 1 && h('span', { class: 'muted' }, ` × ${p.count}`)), h('small', {}, [p.make !== 'buy' && p.material, `${grams(p.mass)}${p.count > 1 ? ' each' : ''}`].filter(Boolean).join(', '))));
    const more = buy.filter((q) => !d.parts.some((p) => p.make === 'buy' && (p.buy ?? p.label) === q.item)), extra = (q) => h('div', { class: 'plainrow' }, h('b', {}, q.item), h('span', {}, q.count), q.note && h('small', {}, q.note));
    const way = (g) => h('section', { class: 'way' }, h('div', { class: 'head2' }, h('b', {}, h('i', { style: `background:${g.tint}` }), g.label), g.make === 'print' && [h('button', { onclick: () => { show('steps'); jump(0, false); seek(F.film.scenes[0].length - 0.05); } }, 'View bed'), h('button', { class: 'ink', onclick: () => save('3mf') }, 'Download')], g.make === 'buy' && h('button', { class: 'ink', onclick: copy }, 'Copy list'), filesFor(g.make)), d.parts.filter((p) => p.make === g.make).map(piece), g.make === 'buy' && more.length > 0 && [h('p', { class: 'also' }, 'Also needed'), more.map(extra)]);
    const ways = laid.groups.map(way); if (!laid.groups.some((g) => g.make === 'buy') && buy.length) ways.push(h('section', { class: 'way' }, h('div', { class: 'head2' }, h('b', {}, 'Buy'), h('button', { class: 'ink', onclick: copy }, 'Copy list')), buy.map(extra)));
    fillPanel([view, h('div', { class: 'ways' }, ways), h('div', { class: 'stages' }, cutting, plan.tools.length > 0 && fold('tools', 'Tools', plan.tools.length, h('ul', {}, plan.tools.map((t) => h('li', {}, t)))))], fresh); return;
  }
  fillPanel([view, h('div', { class: 'stages' }, ...sent,
    printed.length > 0 && stageOf(beds2, `Print the ${printed[0].label.toLowerCase()}${n > 1 ? ` and ${n - 1} more` : ''}`, printing), layout.tooBig.length > 0 && h('p', { class: 'fail' }, `Too big for ${on ? `your ${on.name}` : 'this bed'}: ${layout.tooBig.join(', ')}`),
    m.guessed && rest.length > 0 && h('p', { class: 'unsure' }, 'These steps are worked out from the shapes. Ask your agent to write the real ones.'),
    ...groups.map(([kind, list], n) => (kind === 'wire' ? stageOf(list, list.length > 1 ? 'Wire it up' : list[0][0].title, groups.findIndex(([k]) => k === 'wire') === n && wiring()) : stageOf(list, !n ? 'Put it together' : groups.slice(n + 1).some(([k]) => k === 'build') ? 'Build on' : 'Finish it'))))], fresh); if (deck) deck.k = null; still = !fresh; reflect(); still = false;
}
/** What the slicer on this computer says it takes, or the button that asks it. */
function reckoned() {
  const r = S.state.sliced; if (!r) return h('div', { class: 'does' }, h('button', { class: 'link', disabled: S.slicing, onclick: () => attempt(async () => { S.slicing = true; makePanel(); try { S.state.sliced = await api.post('slice', { supports: !S.bare }); } finally { S.slicing = false; if (S.tab === 'make') makePanel(); } }) }, S.slicing ? 'Slicing…' : 'Real time and filament'));
  return h('div', { class: 'body cut' }, h('p', { class: 'dark' }, `${clock(r.seconds)}, ${grams(r.grams)}`), h('table', {}, r.plates.map((p, i) => h('tr', { title: p.layers ? `${p.layers} layers` : '' }, h('td', {}, h('i', { style: `background:${hex(r.spools[p.spool]?.color)}` }), `Plate ${i + 1}, ${r.spools[p.spool]?.material ?? ''}`), h('td', {}, `${clock(p.seconds)}, ${grams(p.grams)}`)))),
    r.spools.filter((s) => s.slot).map((s) => h('p', {}, h('i', { class: 'dot', style: `background:${hex(s.color)}` }), s.near ? ` ${s.material} is loaded in ${s.slot}` : [` ${s.material} is not loaded in this colour. Nearest: `, h('i', { class: 'dot', style: `background:${hex(s.loaded)}` }), ` ${s.slot}`])), r.warnings.map((w) => h('p', { class: 'fail' }, w)), h('p', {}, `Worked out by Bambu Studio for the ${r.printer}.`));
}
/** Named sets of sizes: the design's own, and those the person kept. */
function presets(d) {
  const own = d.presets ?? [], mine = S.state.presets, can = !shared && mine, all = [...own, ...(mine ?? []).filter((p) => !own.some((q) => q.name === p.name)).map((p) => ({ ...p, mine: true }))]; if (shared || !d.params.length || (!all.length && !can)) return [];
  const now = Object.fromEntries(d.params.map((p) => [p.id, p.value])), at = (p) => d.params.every((q) => (q.id in p.values ? p.values[q.id] : q.initial) === now[q.id]);
  const change = (body) => attempt(async () => { S.state.presets = (await api.post('preset', body)).presets; S.naming = false; designPanel(); });
  return [all.length > 0 && h('div', { class: 'presets', role: 'group', 'aria-label': 'Presets' }, all.map((p) => h('span', { class: at(p) ? 'on' : '' }, h('button', { 'aria-pressed': at(p), onclick: () => { S.edits = {}; push({ ...p.values }); } }, p.name), p.mine && h('button', { class: 'only-icon', 'aria-label': `Forget ${p.name}`, onclick: () => change({ name: p.name, drop: true }) }, icon('close'))))),
    can && (S.naming ? h('form', { class: 'row naming', onsubmit: (e) => { e.preventDefault(); const name = e.target.elements.name.value.trim(); if (name) change({ name, values: now }); } }, h('input', { name: 'name', placeholder: 'Name these sizes', maxlength: 40, 'aria-label': 'Name these sizes', autofocus: '', onkeydown: (e) => { if (e.key === 'Escape') { S.naming = false; designPanel(); } } }), h('button', { class: 'ink' }, 'Keep')) : !all.some(at) && Object.keys(values()).length > 0 && h('button', { class: 'link', onclick: () => { S.naming = true; designPanel(); side.querySelector('.naming input')?.focus(); } }, 'Keep these sizes'))].filter(Boolean);
}
/** Little pictures of parts, drawn once and kept until the part changes. */
const thumbs = new Map();
function thumbOf(ids) {
  const items = stage.items.filter((i) => !i.gone && (ids ? ids.includes(i.part.id) : true)), one = ids ? items.slice(0, 1) : items, key = `${dusky()}|${one.map((i) => `${i.id}:${i.part.key ?? ''}:${i.part.color}:${i.part.box.flat().map((v) => v.toFixed(1))}`).join('|')}`; let url = thumbs.get(key); if (!url) { url = stage.portrait(one, D().view); if (thumbs.size > 150) thumbs.clear(); thumbs.set(key, url); } return h('img', { src: url, alt: '', class: 'pic' });
}
const dusky = () => matchMedia('(prefers-color-scheme: dark)').matches;

/* ---------- the first rough idea ---------- */
const draft = new Draft(stage);
/** Shown while the agent is still thinking in shapes. The real parts take its place. */
function sketching(first) {
  const s = S.state.sketch, on = !!s?.shapes?.length && S.tab === 'design' && (!D() || !s.over || s.at); if (!on) { if (draft.on) { draft.clear(); stage.drift(false); stage.ghosts = null; stage.appear(); } return; } const began = !draft.on; draft.show(s.shapes, s.part); S.doing = s.doing || 'Sketching';
  stage.hidden = s.over ? stage.hidden : new Set(D()?.parts.map((p) => p.id)); stage.ghosts = s.over ? new Set() : null; stage.appear(); const box = draft.box(), key = box.size.map((v) => Math.round(v / 5)).join(); if (began || key !== S.framed) { S.framed = key; stage.look(began ? [1, -1.5, 0.75] : null, { box, ms: first ? 0 : 900, tight: 1.35 }); if (began) { stage.rule.mesh.lay(box.lo[2], box); stage.drift(true); } } stage.draw();
}

/* ---------- live ---------- */
const extras = async () => { if (shared || !S.state) return; const more = await api.get('extras'); Object.assign(S.state, more); head(); if (S.tab === 'design' && D()) quietly(() => designPanel()); sketching(); news(); };
if (!shared) {
  live({ building: (e) => { if (e.by !== me) busy(true); }, state: (e) => { if (e?.by !== me) attempt(() => load()); }, checked: (e) => { if (!D() || S.state.turn !== e.turn || JSON.stringify(D().clashes) === JSON.stringify(e.clashes)) return; D().clashes = e.clashes; if (S.tab === 'design') quietly(() => designPanel()); }, extras: () => attempt(extras) });
  if (!local) { host.addEventListener('dragover', (e) => { e.preventDefault(); host.classList.add('drop'); }); host.addEventListener('dragleave', () => host.classList.remove('drop'));
  host.addEventListener('drop', (e) => { e.preventDefault(); host.classList.remove('drop'); const f = e.dataTransfer.files[0]; if (f) attempt(async () => { const r = await api.upload(f); if (within) noted(r); else toast(`Added ${r.file}. Tell your agent to bring it in.`, 8000); }); }); }
}
addEventListener('keydown', (e) => {
  if (e.target.matches('input:not([type=range]), textarea, select') || e.metaKey || e.ctrlKey || e.altKey || !D()) return; if (S.tab === 'make' && S.view !== 'parts' && F.film && [' ', 'ArrowRight', 'ArrowLeft'].includes(e.key) && !e.target.matches('input')) { if (e.key === ' ' && e.target.matches('button')) return; e.preventDefault(); if (e.key === ' ') playPause(); else if (e.key === 'ArrowRight') onward(); else back(); return; } const k = e.key.toLowerCase(), design = S.tab === 'design', tool = (t) => setTool(S.tool === t ? 'turn' : t);
  if (k === 'escape') { if (document.querySelector('.menu > div')) closeMenus(); else if (S.pan) setPan(false); else if (S.tool !== 'turn') { pin = null; setTool('turn'); } else if (S.sel.size) choose(null); }
  else if (k === 'v') setPan(!S.pan); else if (k === '1' || k === '2' || k === '3') go(TABS[k - 1][0]); else if (k === 'f') stage.look(null, { box: S.sel.size && S.tab !== 'test' ? boxFor([...S.sel]) : aim(), tight: S.sel.size ? 1.6 : 1.13 });
  else if (design && k === 'c' && !shared) tool('comment'); else if (design && k === 'o' && !shared) tool('circle'); else if (design && k === 'm') tool('measure'); else if (design && k === 's') toggleSection(); else if (design && k === 'e' && D().instances.length > 1) toggleExplode(); else if (design && k === 'h' && S.sel.size) hide([...S.sel], true);
  else if (S.tab === 'test' && k === ' ' && sim && !e.target.matches('button')) { e.preventDefault(); if (poised) startScene(); else playing = !playing; } else return;
  tools();
});
window.makeathing = { S, F, follow, stage, go, seek, jump, draft, get sim() { return sim; } };
attempt(() => load(true));
