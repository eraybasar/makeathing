// The viewer inside a terminal pane: an installed Chrome draws the page out of sight, its frames are shown with kitty graphics, and the mouse and keys go back to it.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { command, find, mark, markApp, running, start } from './lib.mjs';

const APPS = ['Google Chrome', 'Chromium', 'Brave Browser', 'Microsoft Edge'], NAMES = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'brave-browser', 'microsoft-edge'];
/** A browser that can draw out of sight: MAKEATHING_BROWSER, or an installed one from the Chrome family. */
export const chrome = (env = process.env) => [env.MAKEATHING_BROWSER, ...APPS.flatMap((a) => ['/Applications', path.join(os.homedir(), 'Applications')].map((d) => `${d}/${a}.app/Contents/MacOS/${a}`)), ...(env.PATH ?? '').split(path.delimiter).filter(Boolean).flatMap((d) => NAMES.map((n) => path.join(d, n)))].find((f) => f && fs.existsSync(f));

/** One picture for the terminal, over the one before: by a file it reads and deletes, or in the text itself. Two numbers take turns, so nothing flickers. */
export function frame(data, turn, columns, rows, file, held = true) {
  const id = 7100 + (turn % 2), old = 7100 + ((turn + 1) % 2), parts = file ? [Buffer.from(file).toString('base64')] : data.match(/[^]{1,4096}/g) ?? [];
  return `${held ? '\x1b[?2026h' : ''}\x1b[H${parts.map((p, i) => `\x1b_G${i ? '' : `a=T,f=100,${file ? 't=t,' : ''}i=${id},p=1,c=${columns},r=${rows},C=1,q=2,`}m=${i < parts.length - 1 ? 1 : 0};${p}\x1b\\`).join('')}\x1b_Ga=d,d=I,i=${old},q=2\x1b\\${held ? '\x1b[?2026l' : ''}`;
}
/** A name the graphics protocol lets a terminal delete. */
const passing = (n) => path.join(fs.realpathSync(os.tmpdir()), `tty-graphics-protocol-makeathing-${process.pid}-${n}`);

/** Clears what panes that were closed at once left behind. */
function sweep() { for (const f of fs.readdirSync(os.tmpdir())) { const pid = /^(?:makeathing-view|tty-graphics-protocol-makeathing)-(\d+)-/.exec(f)?.[1]; if (pid) try { process.kill(+pid, 0); } catch (e) { if (e.code === 'ESRCH') fs.rmSync(path.join(os.tmpdir(), f), { recursive: true, force: true }); } } }

const BUTTONS = ['left', 'middle', 'right'];
/** What was typed or done with the mouse, as calls to the page. at: turns the terminal's place into the page's. */
export function read(text, at) {
  const calls = [];
  for (const [, code, x, y, end, key] of text.matchAll(/\x1b\[<(\d+);(\d+);(\d+)([Mm])|(\x1b\[[\d;]*[A-Za-z~]|\x1b|[^\x1b])/gu)) {
    if (key) { calls.push({ key }); continue; }
    const c = +code, b = c & 3, spot = at(+x, +y), modifiers = (c & 4 ? 8 : 0) | (c & 8 ? 1 : 0) | (c & 16 ? 2 : 0);
    if (c & 64) calls.push({ mouse: { type: 'mouseWheel', ...spot, modifiers, deltaX: b > 1 ? (b === 2 ? -40 : 40) : 0, deltaY: b < 2 ? (b ? 40 : -40) : 0 } });
    else if (c & 32) calls.push({ mouse: { type: 'mouseMoved', ...spot, modifiers, button: BUTTONS[b] ?? 'none', buttons: [1, 4, 2][b] ?? 0 } });
    else calls.push({ mouse: { type: end === 'M' ? 'mousePressed' : 'mouseReleased', ...spot, modifiers, button: BUTTONS[b] ?? 'left', buttons: end === 'M' ? [1, 4, 2][b] ?? 0 : 0, clickCount: 1 } });
  }
  return calls;
}
const KEYS = { '\r': ['Enter', 13, '\r'], '\t': ['Tab', 9], '\x7f': ['Backspace', 8], '\x1b': ['Escape', 27], '\x1b[A': ['ArrowUp', 38], '\x1b[B': ['ArrowDown', 40], '\x1b[C': ['ArrowRight', 39], '\x1b[D': ['ArrowLeft', 37], '\x1b[3~': ['Delete', 46], '\x1b[H': ['Home', 36], '\x1b[F': ['End', 35] };

/** Whether this terminal shows pictures. It is asked for one, for its size in pixels, and for its kind: every terminal answers that, so nothing before it is a no. With pictures turned off, terminal Herdr still says yes to the first and leaves out the size. With them on it says yes for any terminal, so the one that has none is known by name. The Herdr app knows no size yet in a tab that was just made, so only terminal Herdr is held to it. */
export const draws = (input = process.stdin, out = process.stdout) => new Promise((ok) => {
  if (!input.isTTY || !out.isTTY || (process.env.HERDR_PANE_ID && process.env.TERM_PROGRAM === 'Apple_Terminal')) { ok(false); return; } let said = ''; const end = () => { clearTimeout(late); input.off('data', hear); input.setRawMode(false); input.pause(); ok(/\x1b_Gi=7098;OK/.test(said) && (!process.env.HERDR_PANE_ID || /\x1b\[4;[1-9]\d*;[1-9]\d*t/.test(said))); }, late = setTimeout(end, 2000), hear = (d) => { said += d; if (/\x1b\[\?[\d;]*c/.test(said)) end(); };
  input.setRawMode(true); input.resume(); input.on('data', hear); out.write('\x1b_Gi=7098,a=q,f=24,s=1,v=1;AAAA\x1b\\\x1b[14t\x1b[c');
});

/** Shows a page in this terminal until it is closed. */
export async function show(url, { program = chrome(), opening = 'Opening the viewer', onQuit = () => {} } = {}) {
  if (!program) throw new Error('This needs Chrome, Chromium, Brave or Edge.');
  sweep(); const home = fs.mkdtempSync(path.join(os.tmpdir(), `makeathing-view-${process.pid}-`)), out = process.stdout;
  // A pipe, not a port, so no other program can drive this browser.
  const c = spawn(program, ['--headless=new', `--user-data-dir=${home}`, '--no-first-run', '--no-default-browser-check', '--mute-audio', '--use-mock-keychain', '--force-device-scale-factor=2', '--remote-debugging-pipe', 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  out.write(`\x1b]2;Makeathing\x07\x1b[?1049h\x1b[?25l\x1b[2J\x1b[H${opening}`);
  let n = 0, rest = '', session, turn = 0, size = null, pixels = false, files = false, late; const asked = new Map(), news = new Map();
  const ask = (method, params = {}) => new Promise((ok, no) => { const id = ++n; asked.set(id, [ok, no]); c.stdio[3].write(`${JSON.stringify({ id, method, params, ...(session && { sessionId: session }) })}\0`); });
  c.stdio[3].on('error', () => {});
  c.stdio[4].setEncoding('utf8').on('data', (t) => { const all = (rest + t).split('\0'); rest = all.pop(); for (const m of all) { const d = JSON.parse(m), a = asked.get(d.id); asked.delete(d.id); if (a) { if (d.error) a[1](new Error(d.error.message)); else a[0](d.result); } else news.get(d.method)?.(d.params); } });
  let over = false; const quit = (code = 0) => { if (over) return; over = true; for (const n of ['try', 0, 1, 2, 3, 4, 5, 6, 7]) fs.rmSync(passing(n), { force: true }); out.write('\x1b_Ga=d,d=A,q=2\x1b\\\x1b[?1003l\x1b[?1006l\x1b[?1016l\x1b[?25h\x1b[?1049l'); c.kill(); c.once('exit', () => { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 }); onQuit(); process.exit(code); }); setTimeout(() => process.exit(code), 2000); };
  c.on('exit', () => quit(1)); for (const s of ['SIGHUP', 'SIGTERM', 'SIGINT']) process.on(s, () => quit());

  const { targetInfos } = await ask('Target.getTargets'); session = (await ask('Target.attachToTarget', { targetId: targetInfos.find((t) => t.type === 'page').targetId, flatten: true })).sessionId;
  // Terminal Herdr tells the true number of pixels, and passes every picture on uncompressed: more than those would only be slow. It also shows nothing while updates marked as held together keep coming.
  const exact = !!process.env.HERDR_PANE_ID;
  let full = true, when = 0, busy = 0, still;
  /** Frames at full size are sharp but slow, so they are half as wide and high while something moves. Starting again sends one at once. */
  const cast = async (whole) => { full = whole; const k = (whole ? 2 : 1) / (exact ? 2 : size.sharp); await ask('Page.stopScreencast').catch(() => {}); await ask('Page.startScreencast', { format: 'png', maxWidth: Math.round(size.w * k), maxHeight: Math.round(size.h * k) }); };
  /** The page takes the pane's real pixels, so text stays sharp. */
  const fit = async (w, h) => {
    const sharp = h / out.rows >= 26 ? 2 : 1; size = { w, h, sharp }; // some terminals count in points, half as many as the pixels of a sharp screen
    await ask('Emulation.setDeviceMetricsOverride', { width: Math.round(w / sharp), height: Math.round(h / sharp), deviceScaleFactor: 2, mobile: false });
    await cast(true);
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  /** Draws one picture, and is done once the terminal has taken it, so a slow terminal never falls behind. */
  const draw = async (data) => {
    const mine = turn++, file = files && passing(mine % 8);
    if (file) { fs.writeFileSync(file, Buffer.from(data, 'base64'), { mode: 0o600 }); out.write(frame('', mine, out.columns, out.rows, file, !exact)); for (let i = 0; i < 100 && fs.existsSync(file); i++) await wait(4); }
    else if (!out.write(frame(data, mine, out.columns, out.rows, null, !exact))) await new Promise((r) => out.once('drain', r));
  };
  news.set('Page.screencastFrame', async ({ data, sessionId }) => {
    const gap = Date.now() - when; when = Date.now(); clearTimeout(still); await draw(data); ask('Page.screencastFrameAck', { sessionId }).catch(() => {});
    if (!full) still = setTimeout(() => cast(true).catch(() => {}), 250); else if (gap < 300 && gap > 0 && ++busy > 2) { busy = 0; cast(false).catch(() => {}); } else if (gap >= 300) busy = 0; // three in a row is movement, one is the blinking cursor
  });
  const at = (x, y) => (pixels ? { x: x / size.sharp, y: y / size.sharp } : { x: ((x - 0.5) * size.w) / out.columns / size.sharp, y: ((y - 0.5) * size.h) / out.rows / size.sharp });
  const press = (k) => { const s = KEYS[k]; if (!s) return /^\P{Cc}$/u.test(k) ? ask('Input.dispatchKeyEvent', { type: 'keyDown', text: k, key: k }).then(() => ask('Input.dispatchKeyEvent', { type: 'keyUp', key: k })) : null; const e = { key: s[0], code: s[0], windowsVirtualKeyCode: s[1] }; return ask('Input.dispatchKeyEvent', { type: 'keyDown', ...e, ...(s[2] && { text: s[2] }) }).then(() => ask('Input.dispatchKeyEvent', { type: 'keyUp', ...e })); };
  process.stdin.setRawMode?.(true); process.stdin.resume().setEncoding('utf8').on('data', (text) => {
    // Answers from the terminal come in with the keys: its size in pixels, and whether it can tell the mouse to the pixel and read a picture from a file.
    text = text.replace(/\x1b\[4;(\d+);(\d+)t/g, (_, h, w) => { clearTimeout(late); if (+w && +h) fit(+w, +h).catch(() => {}); return ''; }).replace(/\x1b\[\?1016;(\d)\$y/g, (_, v) => { pixels = !exact && (v === '1' || v === '2'); return ''; }).replace(/\x1b_Gi=7099;([^\x1b]*)\x1b\\/g, (_, v) => { files = v === 'OK'; return ''; });
    if (/[\x03\x11]/.test(text)) return quit(); if (!size) return;
    // Terminal Herdr says pixels and sends cells. One past the last cell is a pixel after all.
    if (exact && !pixels) pixels = [...text.matchAll(/\x1b\[<\d+;(\d+);(\d+)[Mm]/g)].some(([, x, y]) => +x > out.columns || +y > out.rows);
    for (const { mouse, key } of read(text, at)) (mouse ? ask('Input.dispatchMouseEvent', mouse) : press(key))?.catch(() => {});
  });
  const measure = () => { clearTimeout(late); late = setTimeout(() => fit(out.columns * 9, out.rows * 18).catch(() => {}), 700); out.write('\x1b[14t'); };
  out.write('\x1b[?1003h\x1b[?1006h\x1b[?1016h\x1b[?1016$p');
  fs.writeFileSync(passing('try'), Buffer.alloc(3), { mode: 0o600 }); out.write(`\x1b_Gi=7099,a=q,t=t,f=24,s=1,v=1;${Buffer.from(passing('try')).toString('base64')}\x1b\\`); out.on('resize', measure);
  await ask('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: path.join(os.homedir(), 'Downloads') }).catch(() => {});
  await ask('Page.enable'); await ask('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {}); await ask('Page.navigate', { url }); measure(); return { go: (to) => ask('Page.navigate', { url: to }) };
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === import.meta.filename) try {
  const asked = process.argv[2] ?? '.', here = /^http:\/\/127\.0\.0\.1:\d+$/.test(asked), dir = here ? null : find(asked); let own = null;
  if (!here && !dir) throw new Error(`No design in ${path.resolve(asked)} yet.`);
  /** The viewer's address, from a server already there or one of our own. */
  const reach = async () => { const on = await running(dir); if (on) return on.url; const begun = await start(dir, command()).ready; if (!begun) throw new Error('Makeathing started, but does not answer.'); own = begun.pid; return begun.url; };
  // In the Herdr app there is no status pane that passes comments on, so this does.
  if (dir && process.env.HC_TERMINAL_ID && !process.env.HERDR_PANE_ID) { markApp(mark(dir)); (await import('./agents.mjs')).opened({ folder: dir }); }
  if (dir) console.log('Starting Makeathing. The first time takes a minute.');
  const view = await show(here ? asked : await reach(), { onQuit: () => { if (own) try { process.kill(own, 'SIGTERM'); } catch { /* gone */ } } });
  // The server may belong to another pane, and end with it.
  while (dir) { await new Promise((r) => setTimeout(r, 3000)); if (await running(dir)) continue; try { await view.go(await reach()); } catch { /* tried again soon */ } }
} catch (e) { console.error(e.message); process.exit(1); }
