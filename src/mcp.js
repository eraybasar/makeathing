import fs from 'node:fs';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { Project } from './project.js';
import { running, serve, share } from './server.js';
import { PRINTERS, FILAMENTS, NEEDS, EXTRAS, findPrinter } from './printers.js';
import * as say from './report.js';
import { guide } from './guide.js';

export async function startMcp({ version }) {
  let current = null; const servers = new Map();
  const server = new McpServer({ name: 'makeathing', version }, { instructions: 'Makeathing designs, tests and plans physical objects as parametric CAD. Call `guide` once before the first design. Then: `open` a project folder, ask which printer and filament they have and record it with `setup` (always before designing something printed), write its design.mjs (with your own file tools, or `write`), `build` and look at the picture, fix, `check`, `simulate`, `stress`, save a `version`. Give the person the viewer link early: they can turn it, drag sizes, and pin comments, which `feedback` brings back.' });
  const text = (t) => ({ type: 'text', text: t }), image = (b) => ({ type: 'image', data: b.toString('base64'), mimeType: 'image/png' });
  const get = (dir) => { const p = dir ? new Project(dir) : current; if (!p) throw new Error('Open a project first: call `open` with a folder.'); if (dir && !path.isAbsolute(dir)) throw new Error('dir must be an absolute path.'); return (current = p); };
  const tool = (name, description, shape, fn, hints = {}) => server.registerTool(name, { description, inputSchema: shape, annotations: { openWorldHint: false, ...hints } }, async (a) => { try { return { content: [await fn(a)].flat().map((c) => (typeof c === 'string' ? text(c) : c)) }; } catch (e) { return { isError: true, content: [text(e.message)] }; } });
  const dir = z.string().optional().describe('Absolute project folder. Defaults to the last one used.');
  const read = { readOnlyHint: true };

  tool('guide', 'How to write a design, test and plan. Read it once before your first design.', {}, () => guide(), read);
  tool('open', 'Open a project folder, or start one, and get the live viewer link to give the person.', { dir: z.string().describe('Absolute folder path') }, async ({ dir: d }) => {
    const p = get(d), fresh = !p.exists; if (fresh) p.create();
    // A viewer another process served may have ended since: then serve it here.
    const had = servers.get(p.dir); if (!had || (had.reused && !(await running(p)))) servers.set(p.dir, await serve(p));
    const s = p.setup; return `${fresh ? 'Started a new project with a placeholder' : 'Opened'}: ${path.join(p.dir, 'design.mjs')}\nLive viewer: ${servers.get(p.dir).url}\n\n${say.setUp(s, { usual: Project.usual() })}`;
  });
  tool('setup', 'What they will print with. Call it with nothing to see what is settled, or with their answers to record them. Ask the person first: never guess their printer. It answers with the filaments that printer can really use, or, if they have no printer in mind, the best setup.', {
    dir, printer: z.union([z.string(), z.object({ name: z.string(), size: z.array(z.number()).length(3), nozzle: z.number().optional(), bed: z.number().optional(), chamber: z.enum(['open', 'closed', 'heated']).optional(), hard: z.boolean().optional() })]).optional().describe(`"any" if they have none in mind. Known: ${PRINTERS.map((p) => p.name).join('; ')}. Or your own: { name, size, nozzle, bed, chamber, hard }`),
    filament: z.string().optional().describe(`${Object.keys(FILAMENTS).join(', ')}, or "undecided"`), extras: z.array(z.enum(Object.keys(EXTRAS))).optional().describe('What they added to the printer'), needs: z.array(z.enum(Object.keys(NEEDS))).optional().describe(`What the object must take: ${Object.entries(NEEDS).map(([k, v]) => `${k} (${v})`).join(', ')}`), printing: z.boolean().optional().describe('false if they are not 3D printing it'),
  }, async ({ dir: d, ...change }) => { const p = get(d); if (Object.keys(change).length) p.setUp(change); return say.setUp(p.setup, { usual: Project.usual(), size: p.setup?.any ? await largest(p) : undefined }); });
  tool('sketch', 'Show them the idea within seconds, before any real geometry: rough see-through shapes in the live viewer, with the part you are on lit up. Send one as soon as the setup is settled, then again as you settle each part. It goes away when the first real build of design.mjs arrives, or with clear.', { dir, text: z.string().optional().describe('One item a line, mm. "part NAME" starts a part, then its shapes: "box x y z width depth height [round r]" (x y centre, z base), "cylinder x y z diameter height [axis x|y|z]", "ball x y z diameter", "rod x y z x y z diameter", "ring x y z diameter thickness". "mirror x|y" adds a mirrored copy. "drop NAME" removes a part. Parts not named stay'), doing: z.string().max(60).optional().describe('Up to six words, e.g. "Fitting the drawer"'), part: z.string().optional().describe('The part you are on now'), clear: z.boolean().optional() }, ({ dir: d, text, doing, part, clear }) => { const p = get(d); if (clear) { p.clearSketch(); return 'Sketch cleared.'; } const s = p.sketch({ text, doing, part }); if (!s.shapes.length) throw new Error('Nothing to show yet: give text, such as "part body" and then "box 0 0 0 40 30 20".'); return `Showing ${s.shapes.length} shapes${s.doing ? `: ${s.doing}` : ''}.`; });
  tool('write', 'Write a design file, for hosts with no file tools of their own. Builds nothing.', { dir, file: z.string().default('design.mjs').describe('A .mjs file in the project'), content: z.string() }, ({ dir: d, file, content }) => {
    const p = get(d), to = path.resolve(p.dir, file); if (!to.startsWith(p.dir + path.sep) || !/\.mjs$/.test(to) || to.includes(`${path.sep}.makeathing${path.sep}`)) throw new Error('Only .mjs files inside the project.');
    fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, content); return `Wrote ${to}`;
  });
  tool('build', 'Build the design. Returns sizes, mass, clashes and a picture. Look at the picture every time.', {
    dir, views: z.array(z.string()).optional().describe('iso, isoback, under, front, back, left, right, top, bottom'), only: z.array(z.string()).optional().describe('Show only these parts'),
    section: z.object({ axis: z.enum(['x', 'y', 'z']), at: z.number().optional(), flip: z.boolean().optional() }).optional().describe('Cut away to see inside'), explode: z.number().min(0).max(1).optional().describe('0 to 1: pull the parts off each other in the order they come apart'), joints: z.record(z.string(), z.number()).optional().describe('Pose, e.g. { "lid": 90 }'),
  }, async ({ dir: d, ...view }) => { const p = get(d), b = await p.build(); return [say.built(b, p.setup), image(p.look(b, view))]; }, read);
  tool('check', 'Slower checks: broken geometry (zero width, gaps, crumbs, walls too thin), clashes at rest and through each joint, how each part lies on the bed, the supports it needs, bed fit.', { dir, printer: z.string().optional().describe(PRINTERS.map((p) => p.name).join('; ')) }, async ({ dir: d, printer }) => say.checked(await get(d).check(printer ? find(printer) : undefined)), read);
  tool('simulate', 'Run physics scenes with nobody watching: standing, rolling, tipping, joints, dropped objects.', { dir, scene: z.string().optional() }, async ({ dir: d, scene }) => say.simulated(await get(d).simulate(scene)), read);
  tool('stress', 'Estimate whether a part holds a steady load. Returns margin, bend and a coloured picture.', { dir, test: z.string(), cells: z.number().int().min(500).max(80000).optional().describe('Finer is slower. Default 16000, and by itself 40000 if that is too coarse') }, async ({ dir: d, test, cells }) => { const r = await get(d).stress(test, { cells, field: true }); return [say.stressed(r), image(say.stressPicture(r))]; }, read);
  tool('plan', 'Shopping list, cut list, filament and assembly steps.', { dir }, async ({ dir: d }) => { const p = get(d); return say.planned(p.plan(await p.build())); }, read);
  tool('slice', 'What the print really takes: time, layers and grams for each plate, from Bambu Studio on this computer. Catches parts that do not slice. Can take a minute. Sends nothing to a printer.', { dir, printer: z.string().optional() }, async ({ dir: d, printer }) => say.sliced(await get(d).slice({ printer: printer ? find(printer) : undefined })), read);
  tool('export', 'Write files for making or sharing: step, stl, 3mf (print beds), bambu (one Bambu Studio project: every bed a named plate, filaments and settings in; needs Bambu Studio on this computer), dxf or svg (laser, knife), html (the whole viewer in one file). With make, only the parts made that way, one file each: order, machine, laser and so on. Printed parts come out lying the way they print, with break-away supports where they need them; supports: false leaves those out.', { dir, format: z.enum(['step', 'stl', '3mf', 'bambu', 'dxf', 'svg', 'html']), part: z.string().optional(), make: z.string().optional(), printer: z.string().optional(), supports: z.boolean().optional() }, async ({ dir: d, format, part, make, printer, supports }) => say.exported(await write(get(d), format, { part, make, supports, printer: printer ? find(printer) : undefined })));
  tool('version', 'Save the design as a version, list versions, or go back to one. Going back saves the current state first.', { dir, action: z.enum(['save', 'list', 'restore']), title: z.string().optional().describe('What changed, in a few words'), reason: z.string().optional(), n: z.number().int().optional() }, ({ dir: d, action, title, reason, n }) => {
    const p = get(d); if (action === 'list') return p.versions().map((v) => `v${v.n} ${v.at.slice(0, 16)} ${v.title}${v.reason ? `: ${v.reason}` : ''}`).join('\n') || 'No versions yet.';
    const v = action === 'save' ? p.commit(title, reason) : p.restore(n); return v.unchanged ? `Nothing changed since v${v.n}.` : `Saved v${v.n}: ${v.title}`;
  });
  tool('feedback', 'Read what the person pinned, circled or asked for in the viewer. `wait` holds until something arrives. Mark items done with `done` once you have dealt with them.', { dir, wait: z.number().min(0).max(300).default(0).describe('Seconds. Many hosts stop a tool after 60'), done: z.array(z.string()).optional(), reply: z.string().optional().describe('A short answer the person sees in the viewer') }, async ({ dir: d, wait, done, reply }) => {
    const p = get(d); if (done?.length) { p.resolve(done, reply); if (!wait) return `Marked ${done.length} done.`; }
    const open = await p.waitForFeedback(wait); return [say.comments(open), ...open.filter((f) => f.picture).slice(-3).map((f) => image(fs.readFileSync(f.picture)))];
  });
  const stop = () => { for (const s of servers.values()) s.close(); process.exit(0); };
  process.on('SIGINT', stop); process.on('SIGTERM', stop); process.stdin.on('end', stop);
  await server.connect(new StdioServerTransport());
}
export const find = findPrinter;
/** The size of the largest printed part so far, or nothing if there is no design yet. */
export async function largest(p) { try { const d = await p.build(), list = d.parts.filter((q) => q.make === 'print'); return list.length ? [0, 1, 2].map((k) => Math.max(...list.map((q) => q.box[1][k] - q.box[0][k]))) : undefined; } catch { return undefined; } }
export async function write(project, format, options, out = path.join(project.dir, 'exports')) {
  const files = format === 'html' ? [{ name: 'design.html', data: await share(project) }] : await project.export(format, options);
  fs.mkdirSync(out, { recursive: true }); return files.map((f) => { const to = path.join(out, f.name); fs.writeFileSync(to, f.data); return { file: to, size: f.data.length, note: f.note }; });
}
