#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { writeFileSync, readFileSync, mkdirSync, cpSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { Project } from '../src/project.js';
import * as say from '../src/report.js';

const shelf = new URL('../examples/', import.meta.url), examples = readdirSync(shelf, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
const HELP = `makeathing <command> [folder]    (folder defaults to here)

  new               start a design                       --from windmill (or another example: ${examples.join(', ')})
  serve             open the live viewer                 --port 4870
  studio            all projects and printers           --port 4890
  setup             what they will print with           --printer a1 (or any) --filament petg (or undecided) --extras enclosure,hardened --needs sun,tough --not-printing
  sketch            show a rough idea at once           --text "box ..." or --file idea.txt --doing "Fitting the drawer" --part drawer --clear
  build             build, report, and draw a picture    --views iso,top --only a,b --section x[:mm] --explode 0.5 --pose lid=90 --picture file.png
  check             clashes, motion and printability     --printer mk4
  simulate          run physics scenes                   --scene name
  stress            run a stress test                    --test name --cells 16000 --picture file.png
  plan              shopping list, cut list, steps
  slice             real time, layers and grams           --printer p1s   (needs Bambu Studio on this computer)
  export            write files                          --format step|stl|3mf|bambu|dxf|svg|html --part name --make order|machine|laser --no-supports --out folder
  save              keep a version                       --title "Thicker hook" --reason "It bent"
  versions          list them
  restore           go back                              --n 3
  feedback          comments from the viewer             --wait 50 --done id,id --reply "Thickened it"
  say               show progress in the viewer          --text "Reworking the hinge"
  guide             how to write a design (for agents)
  skill             install the agent skill              --to ~/.claude/skills (or .agents/skills)
  mcp               run as an MCP server over stdio
  host              serve it to apps over the web        --port 8787 --host 0.0.0.0 --origin https://your.address`;

const { values: o, positionals: [command, folder = '.'] } = parseArgs({ allowPositionals: true, options: Object.fromEntries(['port', 'views', 'only', 'section', 'explode', 'pose', 'picture', 'printer', 'scene', 'test', 'cells', 'format', 'part', 'out', 'title', 'reason', 'n', 'wait', 'done', 'reply', 'text', 'to', 'filament', 'extras', 'needs', 'file', 'doing', 'from', 'origin', 'host', 'with'].map((k) => [k, { type: 'string' }]).concat([['help', { type: 'boolean', short: 'h' }], ['version', { type: 'boolean', short: 'v' }], ['json', { type: 'boolean' }], ['not-printing', { type: 'boolean' }], ['no-supports', { type: 'boolean' }], ['clear', { type: 'boolean' }]])) });
const version = JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version;
const split = (v) => v?.split(',').map((s) => s.trim()).filter(Boolean), project = new Project(folder);
const slim = (d) => JSON.stringify(d, (k, v) => (['mesh', 'edges', 'field'].includes(k) ? undefined : v), 1);
const draw = (buffer, name) => { const to = path.resolve(o.picture ?? project.file(name)); mkdirSync(path.dirname(to), { recursive: true }); writeFileSync(to, buffer); return `Picture: ${to}`; };

const commands = {
  async new() { if (o.from != null && !examples.includes(o.from)) throw new Error(`No example called "${o.from}". There are: ${examples.join(', ')}.`); project.create(o.from != null ? readFileSync(new URL(`${o.from}/design.mjs`, shelf), 'utf8') : undefined); return `Started ${path.join(project.dir, 'design.mjs')}\nNext: makeathing serve ${folder}\n\n${say.setUp(project.setup, { usual: Project.usual() })}`; },
  async setup() { const c = { ...(o.printer && { printer: o.printer }), ...(o.filament && { filament: o.filament }), ...(o.extras != null && { extras: split(o.extras) }), ...(o.needs != null && { needs: split(o.needs) }), ...(o['not-printing'] && { printing: false }) }; if (Object.keys(c).length) project.setUp(c); const { largest } = await import('../src/mcp.js'); return say.setUp(project.setup, { usual: Project.usual(), size: project.setup?.any ? await largest(project) : undefined }); },
  async sketch() { if (o.clear) { project.clearSketch(); return 'Sketch cleared.'; } const s = project.sketch({ text: o.file ? readFileSync(o.file, 'utf8') : o.text, doing: o.doing, part: o.part }); return `Showing ${s.shapes.length} shapes${s.doing ? `: ${s.doing}` : ''}.`; },
  async serve() { const { serve } = await import('../src/server.js'), s = await serve(project, { port: +(o.port ?? 4870) }); if (!s.reused) { const stop = () => { s.close(); process.exit(0); }; process.on('SIGINT', stop); process.on('SIGTERM', stop); } return `Viewer: ${s.url}${s.reused ? ' (already running)' : ''}`; },
  // --with: a module that can start agents where this runs, such as Herdr's. See src/studio-page.js.
  async studio() { const { studio } = await import('../src/studio-page.js'), host = o.with ? await import(pathToFileURL(path.resolve(o.with))) : null, s = await studio({ port: +(o.port ?? 4890), host, folders: project.exists ? [project.dir] : [] }), stop = () => s.close().then(() => process.exit(0)); process.on('SIGINT', stop); process.on('SIGTERM', stop); return `Studio: ${s.url}`; },
  async build() {
    const d = await project.build(), [axis, at] = (o.section ?? '').split(':');
    const image = project.look(d, { views: split(o.views), only: split(o.only), section: axis ? { axis, at: at ? +at : undefined } : undefined, explode: +(o.explode ?? 0), joints: Object.fromEntries((split(o.pose) ?? []).map((s) => { const [k, v] = s.split('='); return [k, +v]; })) });
    return `${o.json ? slim(d) : say.built(d, project.setup)}\n${draw(image, 'look.png')}`;
  },
  async check() { const { find } = await import('../src/mcp.js'), r = await project.check(o.printer ? find(o.printer) : undefined); return o.json ? slim(r) : say.checked(r); },
  async simulate() { const r = await project.simulate(o.scene); if (r.some((x) => x.verdict === 'fail')) process.exitCode = 2; return o.json ? slim(r) : say.simulated(r); },
  async stress() {
    const tests = o.test ? [o.test] : Object.keys((await project.build()).tests); if (!tests.length) return 'This design has no stress tests.';
    const out = await Promise.all(tests.map(async (t) => { const r = await project.stress(t, { field: true, cells: o.cells ? +o.cells : undefined }); if (r.verdict !== 'estimated pass') process.exitCode = 2; return `${o.json ? slim(r) : say.stressed(r)}\n${draw(say.stressPicture(r), `stress-${t}.png`)}`; }));
    return out.join('\n\n');
  },
  async plan() { return say.planned(project.plan(await project.build())); },
  async slice() { const { find } = await import('../src/mcp.js'), r = await project.slice({ supports: !o['no-supports'], printer: o.printer ? find(o.printer) : undefined }); return o.json ? slim(r) : say.sliced(r); },
  async export() { const { write, find } = await import('../src/mcp.js'); return say.exported(await write(project, o.format ?? 'step', { part: o.part, make: o.make, supports: !o['no-supports'], printer: o.printer ? find(o.printer) : undefined }, o.out)); },
  async save() { await project.build(); const v = project.commit(o.title, o.reason); return v.unchanged ? `Nothing changed since v${v.n}.` : `Saved v${v.n}: ${v.title}`; },
  async versions() { return project.versions().map((v) => `v${v.n} ${v.at.slice(0, 16)} ${v.title}${v.reason ? `: ${v.reason}` : ''}`).join('\n') || 'No versions yet.'; },
  async restore() { const v = project.restore(o.n); return `Saved v${v.n}: ${v.title}`; },
  async feedback() { if (o.done) { project.resolve(split(o.done), o.reply); if (!o.wait) return 'Marked done.'; } return say.comments(await project.waitForFeedback(+(o.wait ?? 0))); },
  async say() { project.save('status.json', { text: o.text ?? '', at: new Date().toISOString() }); return 'Shown in the viewer.'; },
  async guide() { return (await import('../src/guide.js')).guide(); },
  async skill() { const to = path.join((o.to ?? '~/.claude/skills').replace(/^~/, os.homedir()), 'makeathing'); if (existsSync(path.join(to, 'SKILL.md')) && !readFileSync(path.join(to, 'SKILL.md'), 'utf8').startsWith('---\nname: makeathing\n')) throw new Error(`${to} holds another skill.`); cpSync(new URL('../skill', import.meta.url), to, { recursive: true }); return `Installed the skill in ${to}`; },
  async mcp() { await (await import('../src/mcp.js')).startMcp({ version }); },
  async host() { const s = await (await import('../src/host.js')).startHost({ version, port: +(o.port ?? 8787), host: o.host, origin: o.origin }), stop = () => s.close().then(() => process.exit(0)); process.on('SIGINT', stop); process.on('SIGTERM', stop); return `Makeathing for apps: ${s.mcp}\nIt runs no design code: each viewer builds its own design, in the person's browser.${o.origin ? '' : '\nApps on other machines need --origin, the https address they reach this at.'}`; },
};
if (o.version) console.log(version);
else if (o.help || !command) console.log(HELP);
else if (!Object.hasOwn(commands, command)) { console.error(`Unknown command "${command}".\n\n${HELP}`); process.exitCode = 1; } else try { const out = await commands[command](); if (out) console.log(out); if (!['serve', 'studio', 'mcp', 'host'].includes(command)) setImmediate(() => process.exit()); } catch (e) { console.error(e.message); process.exit(1); }
