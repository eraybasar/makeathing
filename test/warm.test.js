import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Project } from '../src/project.js';
import { serve } from '../src/server.js';

const make = (source) => new Project(realpathSync(mkdtempSync(path.join(os.tmpdir(), 'makeathing-')))).create(source);
const same = (a, b) => { assert.deepEqual(a.parts.map((p) => p.id), b.parts.map((p) => p.id)); a.parts.forEach((p, i) => { const q = b.parts[i]; assert.ok(Math.abs(p.volume - q.volume) < 1e-6 * q.volume, `${p.id}: ${p.volume} is not ${q.volume}`); p.box.flat().forEach((v, k) => assert.ok(Math.abs(v - q.box.flat()[k]) < 1e-3, `${p.id} box`)); }); };
// Every way a remembered solid could be mixed up: pickers that differ only by a captured value, a picker that measures,
// a radius from a function, moved copies, and state that must not carry over from one build to the next.
const TRICKY = `let runs = 0;
export const params = { h: { value: 10, min: 5, max: 20 }, r: { value: 1, min: 0.5, max: 3 }, top: { value: true } };
export default ({ h, r, top }, k) => { runs++; const b = k.box(30, 20, h); return { title: 'T' + runs, parts: {
  a: { shape: b.clone().fillet(r, (e) => e.inPlane('XY', top ? h : 0)).cut(k.cylinder(6, 50, { at: [top ? 5 : -5, 0, -1] })) },
  b: { shape: b.clone().chamfer(r, (e) => e.when(({ element }) => element.length > (top ? 25 : 15))), at: [60, 0, 0] },
  c: { shape: b.clone().fillet((e) => (e.length < h + 1 ? r : 0)).translate([0, 0, h]).rotate(30), at: [0, 60, 0] },
  d: { shape: b.shell(1.5, (f) => f.inPlane('XY', h)), at: [0, -60, 0] },
} }; };`;

test('a warm rebuild gives the same solids as a clean one, whatever changes', async (t) => {
  const p = make(TRICKY); t.after(() => p.rest());
  for (const v of [{}, { top: false }, { r: 2 }, { h: 14 }, { h: 14, r: 2, top: false }, {}]) { p.setValues(v); const [fast, clean] = [await p.rebuild({ quick: true }), await p.build()]; same(fast, clean); assert.equal(fast.title, 'T1'); }
  p.setValues({ h: 14 }); const a = await p.rebuild(), b = await p.rebuild(); assert.deepEqual(a.parts.map((q) => q.key), b.parts.map((q) => q.key));
  writeFileSync(path.join(p.dir, 'design.mjs'), TRICKY.replace('30, 20', '40, 20')); same(await p.rebuild(), await p.build()); // edited source, same process
});

test('a cut that misses is told again when the solid is only remembered', async (t) => {
  const p = make("export const params = { far: { value: 30, min: 0, max: 30 } }; export default ({ far }, k) => ({ parts: { a: { shape: k.box(20, 20, 10).cut(k.cylinder(4, 20, { at: [far, 0, -5] })) } } });"); t.after(() => p.rest());
  const told = async (far) => { p.setValues({ far }); return (await p.rebuild()).warnings.length; }; assert.deepEqual([await told(30), await told(30), await told(0), await told(30), await told(0)], [1, 1, 0, 1, 0]);
});

const LOCKED = `export const params = { gap: { value: 5, min: -5, max: 5 }, bad: { value: false } };
export default ({ gap, bad }, k) => { if (bad) throw new Error('no such size'); return { title: 'Two', parts: { a: { shape: k.box(10, 10, 10) }, b: { shape: k.box(10, 10, 10), at: [10 + gap, 0, 0] } } }; };`;
test('sizes come back with the answer, overlaps follow, and a bad size does no harm', async (t) => {
  const p = make(LOCKED), s = await serve(p, { port: 4890 }); t.after(() => s.close());
  const post = async (v) => (await fetch(`${s.url}/api/values?by=me`, { method: 'POST', headers: { origin: s.url, 'x-makeathing': '1' }, body: JSON.stringify(v) })).json(), state = async () => (await fetch(`${s.url}/api/state`)).json();
  assert.equal((await state()).design.clashes.length, 0);
  const now = await post({ gap: -3 }); assert.equal(now.design.params[0].value, -3); assert.equal(now.error, null);
  let clash = []; for (let i = 0; i < 40 && !clash.length; i++) { await new Promise((r) => setTimeout(r, 100)); clash = (await state()).design.clashes; }
  assert.equal(clash.length, 1); assert.ok(Math.abs(clash[0].volume - 300) < 1);
  assert.match((await post({ gap: -3, bad: true })).error, /no such size/); const ok = await post({ gap: 2 }); assert.equal(ok.error, null); assert.equal(ok.design.params[0].value, 2);
  const all = await Promise.all([1, 2, 3, 4].map((gap) => post({ gap }))); assert.equal((await state()).design.params[0].value, JSON.parse(JSON.stringify(p.values)).gap); assert.ok(all.every((r) => !r.error));
});

test('the warm process is as locked down as the clean one', async (t) => {
  for (const [name, line] of [['program', "await import('node:child_process')"], ['process', 'process.exit()'], ['network', "await fetch('http://127.0.0.1')"]]) {
    const p = make(`export default async (p, k) => { ${line}; return { parts: { a: { shape: k.box(1, 1, 1) } } }; };`); t.after(() => p.rest());
    await assert.rejects(p.rebuild(), undefined, name);
  }
});
