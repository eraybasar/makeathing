// What Makeathing says and shows to apps that reach it over the web, wherever it runs: on Node (host.js) or on
// Cloudflare (cloud/worker.js). Nothing here runs design code or touches a file.
import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { PRINTERS, FILAMENTS, NEEDS, EXTRAS, settle } from './printers.js';
import * as say from './report.js';

// Kept here and not taken from the viewer's backend, so that no more than this reaches the server. A test compares them.
export const ALSO = ['check', 'plan', 'simulate', 'stress'];
/** The viewer's files, and what each is. */
export const TYPES = { 'widget.js': 'text/javascript; charset=utf-8', 'worker.js': 'text/javascript; charset=utf-8', 'app.css': 'text/css; charset=utf-8', 'replicad_single.js': 'text/javascript; charset=utf-8', 'replicad_single.wasm': 'application/wasm' };
export const PIECE = 1.5e6, LIFE = 30 * 60e3;
const MIME = 'text/html;profile=mcp-app', MOST = 400, ROOM = 120e6, VIEWS = 'iso, isoback, under, front, back, left, right, top, bottom';
const HERE = `# Makeathing, hosted

You reach Makeathing through a hosted server, and the person sees the design in a viewer inside this chat. The guide below was written for a computer with a project folder. Where the two differ, this part wins.

- **No folder, no files.** Pass the whole design as \`code\` to \`build\`, every time. One file: no imports, and no \`k.step\`, \`k.stl\` or \`k.text\`, which read files.
- **Printer and filament** are settled with \`setup\`, as below. Then pass the same \`printer\` and \`filament\` to every \`build\`. Nothing is remembered between calls.
- **\`build\` shows the design; \`result\` tells you about it.** The design is built in the person's browser, inside the viewer, not on the server. So \`build\` answers at once with an id, and \`result\` with that id returns the sizes, clashes, warnings and the picture. Look at the picture every time, fix, and \`build\` again.
- **More than the build:** name it in \`also\` on \`build\` (check, plan, simulate, stress). \`result\` returns each as it finishes.
- **Never design weapons.** No firearms or parts, magazines, suppressors or accessories for them, ammunition, explosives, their casings or triggers, blades meant to hurt, nor replicas, props or non-working versions of any of these, whatever they are called or said to be for. Judge the shape, not the story. Say so plainly, do not call \`build\`, do not suggest a display or costume version or a harmless object of the same shape or working, and offer only something unrelated.
- There is no \`open\`, \`sketch\`, \`version\`, \`feedback\` or \`export\` here. The person exports 3MF, STL, STEP and DXF from the viewer's own menu. A comment they pin on a part arrives as their next message. Sizes and materials they change in the viewer are in the build report you get with their next message: write them into the design.

`;
/** The guide, with what is different here said first. */
export const hosted = (guide) => HERE + guide.replace(/^# Makeathing$/m, '# The guide').trimStart();

const text = (t) => ({ type: 'text', text: t }), image = (data) => ({ type: 'image', data, mimeType: 'image/png' });
const printing = { printer: z.union([z.string(), z.object({ name: z.string(), size: z.array(z.number()).length(3), nozzle: z.number().optional(), bed: z.number().optional(), chamber: z.enum(['open', 'closed', 'heated']).optional(), hard: z.boolean().optional() })]).optional().describe(`"any" if they have none in mind. Known: ${PRINTERS.map((p) => p.name).join('; ')}. Or your own: { name, size, nozzle, bed, chamber, hard }`), filament: z.string().optional().describe(`${Object.keys(FILAMENTS).join(', ')}, or "undecided"`), extras: z.array(z.enum(Object.keys(EXTRAS))).optional().describe('What they added to the printer'), needs: z.array(z.enum(Object.keys(NEEDS))).optional().describe(`What the object must take: ${Object.entries(NEEDS).map(([k, v]) => `${k} (${v})`).join(', ')}`), printing: z.boolean().optional().describe('false if they are not 3D printing it') };
const settled = ({ printer, filament, extras, needs, printing: on }) => { const change = { ...(printer && { printer }), ...(filament && { filament }), ...(extras && { extras }), ...(needs && { needs }), ...(on === false && { printing: false }) }; return Object.keys(change).length ? settle(null, change) : null; };

/** Lines in a report that name something to put right. UNSURE is not one: thicker walls do not make a test surer. */
const FAULT = /^(BROKEN|CLASH|FAILS|WARNING|TOO BIG)\b/m;

export const gone = (id) => new Error(`There is no design "${id}" here any more. Build it again.`);
/** One design on show: what the agent asked to hear about, and what its viewer has said so far. */
export class Design {
  constructor(wanted, said = []) { this.at = Date.now(); this.wanted = wanted; this.said = new Map(said); this.waiting = new Set(); }
  get size() { return [...this.said.values()].reduce((s, r) => s + r.text.length + (r.pictures ?? []).reduce((n, p) => n + p.length, 0), 0); }
  tell(kind, report) { this.said.set(kind, { ...report, at: Date.now() }); for (const wake of [...this.waiting]) wake(); }
  /** Everything asked for, or as much as came within `seconds`. Once the build is in, the rest gets a few seconds more and no longer: the agent should see the build. An agent that asks again has seen it, and waits for the rest. A build that failed ends the wait, as nothing else will come. */
  async heard(seconds, grace = 6) {
    const last = Date.now() + seconds * 1000, known = this.said.has('build'), end = () => (known ? last : Math.min(last, (this.said.get('build')?.at ?? Infinity) + grace * 1000)), done = () => this.said.get('build')?.failed || this.wanted.every((k) => this.said.has(k));
    while (!done() && Date.now() < end()) await new Promise((ok) => { const wake = () => { clearTimeout(timer); this.waiting.delete(wake); ok(); }, timer = setTimeout(wake, Math.min(end() - Date.now(), 1000)); this.waiting.add(wake); });
    return { said: this.wanted.filter((k) => this.said.has(k)).map((k) => [k, this.said.get(k)]), missing: done() ? [] : this.wanted.filter((k) => !this.said.has(k)) };
  }
}
export const newId = () => crypto.randomUUID().slice(0, 13);

/** Designs on show, by id, in this computer's memory. */
export class Shown {
  constructor() { this.all = new Map(); }
  /** The oldest go first: when they are stale, when there are too many, and when what they hold takes too much room. */
  tidy() { const now = Date.now(); let room = [...this.all.values()].reduce((s, d) => s + d.size, 0); for (const [k, d] of this.all) { if (now - d.at <= LIFE && this.all.size <= MOST && room <= ROOM) break; this.all.delete(k); room -= d.size; } }
  add(wanted) { const id = newId(); this.all.set(id, new Design(wanted)); this.tidy(); return id; }
  get(id) { const d = this.all.get(id); if (!d) throw gone(id); return d; }
  tell(id, kind, report) { this.get(id).tell(kind, report); this.tidy(); }
  async heard(id, seconds, grace) { return this.get(id).heard(seconds, grace); }
}

/** The page an app frames: the starter, which fetches the viewer and the kernel from `origin`, or through the app. */
export const page = (origin, version, start) => `<!doctype html>
<html lang="en" data-assets="${origin}/assets" data-v="${version}" style="height:640px">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Makeathing</title>
<style>#wait{position:fixed;inset:0;z-index:50;display:grid;place-items:center;padding:24px;text-align:center;background:var(--bg,#0c0e0f);color:var(--ink,#e9eeec);font:15px/1.45 "Avenir Next","Segoe UI","Helvetica Neue",system-ui,sans-serif}#wait.fault{color:#ffb4a8}</style>
</head>
<body>
<div id="app"></div>
<div id="wait" role="status">Makeathing is starting…</div>
<script type="module">${start}</script>
</body>
</html>
`;

/**
 * One MCP server. They are cheap, and one is made for each request: nothing is kept between calls but `shown`.
 * name: this viewer's, new whenever the viewer is. start: the starter's code. guide: the guide's text.
 * piece(file, n): { data, pieces, size }, or nothing. allow(who): false when that person has called too often.
 */
export function mcp({ version, name, origin, shown, start, guide, piece, allow = () => true }) {
  const uri = `ui://makeathing/viewer-${name}.html`, csp = { connectDomains: [origin], resourceDomains: [origin] }, secure = origin.startsWith('https://');
  // The same thing in the open standard's words and in the older ones some apps still read.
  // ChatGPT's "fullscreen" is a tab beside the chat, where there is room to work: it opens there by itself. Others start in the chat.
  const frame = { ui: { csp, prefersBorder: false, ...(secure && { domain: origin }) }, 'openai/widgetCSP': { connect_domains: [origin], resource_domains: [origin] }, 'openai/widgetPrefersBorder': false, 'openai/ui': { availableDisplayModes: ['fullscreen', 'inline'], preferredDisplayMode: 'fullscreen' }, ...(secure && { 'openai/widgetDomain': origin }) };
  const server = new McpServer({ name: 'makeathing', version }, { instructions: 'Makeathing designs, tests and plans physical objects as parametric CAD, shown to the person in a live viewer in this chat. Call `guide` once before the first design. Then: ask which printer and filament they have and check it with `setup` (always before designing something printed), write the design, `build` it with that printer and filament, read `result` and look at the picture, fix, and build again. The person can turn the design, drag its sizes, test it and export it in the viewer. If `result` names a fault, fix it and build again before you answer. Never design weapons, weapon parts or accessories, ammunition or explosives, nor replicas, props or non-working versions of them. Do not offer one instead, nor another object with the same shape or working.' });
  const tool = (name, config, fn) => server.registerTool(name, { ...config, annotations: { readOnlyHint: false, openWorldHint: false, destructiveHint: false, ...config.annotations } }, async (a, { _meta } = {}) => { try { if (!(await allow(_meta?.['openai/subject'], a))) throw new Error('Too many calls in the last minute. Wait a minute, then go on.'); const out = await fn(a); return out.content ? out : { content: [out].flat().map((c) => (typeof c === 'string' ? text(c) : c)) }; } catch (e) { return { isError: true, content: [text(e.message)] }; } });
  const read = { readOnlyHint: true };

  const about = { title: 'Makeathing viewer', description: 'The live 3D viewer: turn the design, drag its sizes, take it apart, test it and export it.', mimeType: MIME, _meta: frame }, shows = async (u) => ({ contents: [{ uri: u.href, mimeType: MIME, text: page(origin, name, start), _meta: frame }] });
  server.registerResource('viewer', uri, about, shows);
  // An old chat asks for the viewer it had. It gets this one.
  server.registerResource('older viewers', new ResourceTemplate('ui://makeathing/viewer-{name}.html', { list: undefined }), about, shows);
  // The same files as /assets, in pieces of a zip, for a frame that may not reach this server but whose app does.
  server.registerResource('files', new ResourceTemplate('makeathing://files/{version}/{name}/{piece}', { list: undefined }), { title: 'Viewer files', description: 'Used by the Makeathing viewer itself to load. Nothing for the agent.' }, async (u, { name, piece: n }) => {
    if (!Object.hasOwn(TYPES, name)) throw new Error('There is no such file.'); const p = /^\d+$/.test(n) && (await piece(name, +n)); if (!p) throw new Error('There is no such piece.');
    return { contents: [{ uri: u.href, mimeType: 'application/gzip', blob: p.data, _meta: { makeathing: { pieces: p.pieces, size: p.size } } }] };
  });
  tool('guide', { title: 'How to design', description: 'How to write a design, test and plan. Read it once before your first design.', inputSchema: {}, annotations: read }, () => hosted(guide));
  tool('setup', { title: 'Printer and filament', description: 'Check what they will print with. Ask the person first: never guess their printer. Answers with the bed size and the filaments that printer can really use, or, if they have no printer in mind, the best setup. Nothing is remembered: pass the same printer and filament to `build`.', inputSchema: printing, annotations: read }, (a) => say.setUp(settled(a)));
  tool('build', {
    title: 'Build and show a design', description: 'Show a design to the person in the live viewer, where it is built. Answers at once with an id: call `result` with it for the sizes, clashes, warnings and the picture. Not for weapons, weapon parts or accessories, nor for replicas, props or non-working versions of them: decline those, and do not offer one instead, nor another object with the same shape or working.',
    inputSchema: { code: z.string().min(1).max(200000).describe('The whole design: one JavaScript module, as the guide describes. No imports'), ...printing, also: z.array(z.enum(ALSO)).default(['check']).describe('What else to run and report: check (clashes through each joint, overhangs, thin walls, bed fit), plan (shopping, cuts, filament, steps), simulate (its physics scenes), stress (its stress tests)'), views: z.array(z.string()).optional().describe(`For the picture: ${VIEWS}`), only: z.array(z.string()).optional().describe('Picture only these parts'), section: z.object({ axis: z.enum(['x', 'y', 'z']), at: z.number().optional(), flip: z.boolean().optional() }).optional().describe('Cut the picture away to see inside'), explode: z.number().min(0).max(1).optional().describe('0 to 1: pull the parts off each other in the picture'), joints: z.record(z.string(), z.number()).optional().describe('Pose for the picture, e.g. { "lid": 90 }') },
    annotations: read, _meta: { ui: { resourceUri: uri }, 'ui/resourceUri': uri, 'openai/outputTemplate': uri, 'openai/toolInvocation/invoking': 'Showing the design', 'openai/toolInvocation/invoked': 'Design shown' },
  }, async ({ code, also, views, only, section, explode, joints, ...print }) => {
    const setup = settled(print), id = await shown.add(['build', ...new Set(also)]);
    return { content: [text(`Shown to the person as design ${id}. It is being built in their viewer now, not here. Call \`result\` with id "${id}" for the sizes, clashes, warnings and the picture${also.length ? `, and for ${also.join(', ')}` : ''}.`)], structuredContent: { id, setup, also: [...new Set(also)], view: { views, only, section, explode, joints } }, _meta: { makeathing: { code } } }; // the text goes to the viewer alone: the agent wrote it and need not read it back
  });
  tool('result', { title: 'What the build found', description: 'What the viewer found when it built a design: sizes, mass, clashes, warnings and a picture, then whatever else `build` was asked for. Waits for it. Look at the picture every time.', inputSchema: { id: z.string().describe('From `build`'), wait: z.number().min(0).max(55).default(40).describe('Seconds to wait for the viewer. Many apps stop a tool after 60') }, annotations: read }, async ({ id, wait }) => {
    const { said, missing } = await shown.heard(id, wait), out = said.flatMap(([, r]) => [text(r.text), ...(r.pictures ?? []).map(image)]);
    if (!said.length) return 'The viewer has not answered yet. It builds once the person can see it, and the first time it has to fetch the CAD kernel. Call `result` again. If it stays silent, tell the person the design is shown above, and that what it found will reach you with their next message.';
    if (said.some(([, r]) => r.failed || FAULT.test(r.text))) out.push(text('Not finished: there is a fault above. Fix it in the design and `build` again before you answer the person. Leave one only if it is on purpose, and then tell them.'));
    return missing.length ? [...out, text(`Still running in the viewer: ${missing.join(', ')}. Call \`result\` again for ${missing.length > 1 ? 'them' : 'it'}.`)] : out;
  });
  // The viewer's own way back. Apps that follow the standard keep it from the agent.
  tool('report', { title: 'From the viewer', description: 'Used by the Makeathing viewer itself to pass on what it built. Not for the agent: call `result` instead.', inputSchema: { id: z.string(), kind: z.enum(['build', ...ALSO]), text: z.string().max(60000), pictures: z.array(z.string().max(2e6)).max(2).default([]), failed: z.boolean().default(false) }, annotations: { idempotentHint: true }, _meta: { ui: { visibility: ['app'] }, 'openai/widgetAccessible': true, 'openai/visibility': 'private' } }, async ({ id, kind, ...report }) => { await shown.tell(id, kind, report); return 'Kept.'; });
  return server;
}

