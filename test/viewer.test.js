import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { Project } from '../src/project.js';
import { share } from '../src/server.js';
import { decode } from '../src/codec.js';
import { explosion, apart, instancesOf } from '../src/explode.js';
import { createSim, hulls, stands } from '../src/sim.js';
import { motions, apply, pose } from '../src/math.js';

const make = (source) => new Project(realpathSync(mkdtempSync(path.join(os.tmpdir(), 'makeathing-')))).create(source);
const PEG = `export default (p, k) => ({ title: 'Peg', parts: { base: { shape: k.box(40, 40, 20).cut(k.cylinder(5.2, 30, { at: [0, 0, 5] })), material: 'PLA', make: 'print' }, peg: { shape: k.cylinder(5, 40), at: [0, 0, 5], material: 'PLA', make: 'print', color: '#cc3300' } } });`;

test('materials picked in the viewer change the part, are reported, and can be taken back', async () => {
  const p = make(PEG), before = (await p.build()).parts.find((q) => q.id === 'base');
  p.setLooks({ base: { material: 'PETG', color: '#112233' } }); const d = await p.build(), after = d.parts.find((q) => q.id === 'base');
  assert.equal(after.material, 'PETG'); assert.equal(after.color, '#112233'); assert.ok(after.mass > before.mass); assert.equal(after.drawn.material, 'PLA'); assert.equal(d.warnings.length, 0);
  p.setLooks({ base: { material: 'Oak' } }); assert.ok((await p.build()).warnings.some((w) => /3D printed/.test(w) && /Oak/.test(w)));
  p.setLooks({ base: null }); assert.equal((await p.build()).parts.find((q) => q.id === 'base').material, 'PLA');
  assert.throws(() => p.setLooks({ base: { material: 'Cheese' } })); assert.throws(() => p.setLooks({ base: { color: 'red;}' } }));
});

test('a peg comes straight out of its hole, and nothing sinks through the table', async () => {
  const d = await make(PEG).build(), plan = explosion(instancesOf(d)), id = d.instances.find((i) => i.part === 'peg').id;
  assert.ok(plan[id].dir[2] > 0.99, `peg leaves along ${plan[id].dir}`);
  const none = apart(plan, 0), full = apart(plan, 1); assert.ok(Object.values(none).every((v) => Math.hypot(...v) < 1e-9)); assert.ok(full[id][2] >= 15, 'peg is clear of the hole');
  assert.ok(Object.values(full).every((v) => v[2] > -1e-6));
});

test('shared pages carry the physics pieces and nothing private', async () => {
  const page = await share(make(PEG)), data = decode(page.match(/id="shared">(.*?)<\/script>/s)[1]);
  assert.ok(data.design.parts.every((p) => p.hulls?.length && p.hulls[0].length >= 12)); assert.ok(data.materials && data.kinds && data.shared); assert.ok(!page.includes(os.homedir()));
});

test('hollow parts keep their hollow in physics, and their mass', async () => {
  const R = (await import('@dimforge/rapier3d-compat')).default; await R.init();
  const d = await make(`export default (p, k) => ({ parts: { cup: { shape: k.box(60, 60, 40).cut(k.box(50, 50, 40, { at: [0, 0, 5] })), material: 'PLA' } } });`).build();
  assert.ok(hulls(R, d.parts[0]).length > 1); const sim = createSim(R, d); const m = Object.values(sim.bodies)[0].body.mass() * 1000; sim.free();
  assert.ok(Math.abs(m - d.parts[0].mass) < 0.01 * d.parts[0].mass, `mass ${m}, expected ${d.parts[0].mass}`);
});

test('a joint nobody drives settles, a stiff one stays put, a free one keeps going', async () => {
  const R = (await import('@dimforge/rapier3d-compat')).default; await R.init();
  const spin = async (more) => { const d = await make(`export default (p, k) => ({ parts: { base: { shape: k.box(80, 80, 10) }, arm: { shape: k.box(60, 8, 4), at: [0, 0, 20] } }, joints: { t: { type: 'hinge', moves: 'arm', at: [0, 0, 20], axis: [0, 0, 1]${more} } } });`).build(), sim = createSim(R, d, { anchor: true }); sim.bodies.t.body.setAngvel({ x: 0, y: 0, z: 10 }, true); for (let i = 0; i < 480; i++) sim.step(); const s = Math.abs(sim.bodies.t.body.angvel().z), a = Math.abs(sim.joints().t); sim.free(); return { s, a }; };
  const [normal, stiff, free] = await Promise.all([spin(''), spin(', friction: 200'), spin(', friction: 0')]);
  assert.ok(normal.s < 0.6, `still turning at ${normal.s}`); assert.ok(stiff.a < 6, `slipped ${stiff.a} degrees`); assert.ok(free.s > 6, `slowed to ${free.s}`);
  await assert.rejects(make(`export default (p, k) => ({ parts: { a: { shape: k.box(9, 9, 9) }, b: { shape: k.box(9, 9, 9), at: [20, 0, 0] } }, joints: { t: { type: 'hinge', moves: 'b', axis: [0, 0, 1], friction: -1 } } });`).build(), /friction/);
});

test('a small screw told to stay at an angle stays there', async () => {
  const R = (await import('@dimforge/rapier3d-compat')).default; await R.init();
  const d = await make(`export default (p, k) => ({ parts: { base: { shape: k.box(80, 60, 40) }, screw: { shape: k.cylinder(16, 6).fuse(k.cylinder(8, 34)), at: [0, 0, -40], material: 'PETG' }, pad: { shape: k.cylinder(18, 4), at: [0, 0, -4], material: 'PETG' } }, joints: { turn: { type: 'hinge', moves: 'screw', at: [0, 0, -40], axis: [0, 0, 1], range: [-90, 60], on: 'advance' }, advance: { type: 'slide', moves: 'pad', axis: [0, 0, 1], range: [-1.5, 1], follows: { joint: 'turn', ratio: 1 / 60 } } } });`).build();
  for (const to of [0, 45]) { const sim = createSim(R, d, { anchor: true, drive: { turn: { to } } }); for (let i = 0; i < 600; i++) sim.step(); const a = sim.joints().turn; sim.free(); assert.ok(Math.abs(a - to) < 1, `at ${a}, told ${to}`); }
});

test('scenes take turned and compound props, and actions somebody presses', async () => {
  const R = (await import('@dimforge/rapier3d-compat')).default; await R.init(); const d = await make(PEG).build();
  const scene = { props: [{ id: 'pen', shape: 'box', look: 'pencil', size: [7, 7, 120], turn: [90, 0, 0], at: [0, 80, 3.6], mass: 5 }, { id: 'stool', at: [100, 0, 15], mass: 90, shapes: [{ size: [40, 40, 4], at: [0, 0, 13] }, { shape: 'cylinder', size: [10, 26], at: [0, 0, -2] }] }], actions: [{ label: 'Kick', push: { part: 'stool', force: [6, 0, 0], for: 0.2 } }] };
  const sim = createSim(R, d, scene), run = (s) => { for (const end = sim.time + s; sim.time < end;) sim.step(); };
  run(1); const still = sim.report(); assert.ok(still.pen.dropped < 1 && still.pen.moved < 1, 'the pencil lies still'); assert.ok(still.stool.moved < 1 && still.stool.tilt < 1, 'the stool stands'); assert.ok(Math.abs(sim.bodies.stool.body.mass() - 0.09) < 1e-4);
  sim.act(scene.actions[0]); run(1); assert.ok(sim.report().stool.moved > 10, 'the kick moves it'); sim.free();
  assert.throws(() => createSim(R, d, { actions: [{ label: 'Open', drive: { lid: 5 } }] }), /not a joint/); assert.throws(() => createSim(R, d, { props: [{ id: 'x', at: [0, 0, 0] }] }), /needs a size/);
});

test('joints: what a knob moves, how far it goes, and what rides on what', async () => {
  const source = `export default (p, k) => ({ parts: { base: { shape: k.box(20, 20, 5) }, arm: { shape: k.box(40, 5, 5), at: [20, 0, 10] }, hand: { shape: k.box(5, 5, 5), at: [42, 0, 16] }, gear: { shape: k.box(5, 5, 5), at: [0, 40, 0] } },
    joints: { arm: { type: 'hinge', moves: 'arm', axis: [0, 0, 1], range: [-30, 90] }, hand: { type: 'slide', on: 'arm', moves: 'hand', axis: [1, 0, 0] }, gear: { type: 'hinge', moves: 'gear', at: [0, 40, 0], axis: [0, 0, 1], follows: { joint: 'arm', ratio: -2 } } } });`;
  const d = await make(source).build(), m = motions(d, { arm: 90, hand: 10 }), near = (a, b) => a.forEach((v, k) => assert.ok(Math.abs(v - b[k]) < 1e-6, `${a} is not ${b}`));
  assert.equal(m.value('gear'), -180); near(apply(m.motion('hand'), [42, 0, 16]), [0, 52, 16]); near(apply(m.motion(null), [1, 2, 3]), [1, 2, 3]);
  near(apply(pose(d, { arm: 90, hand: 10 }).hand, [0, 0, 0]), [0, 52, 16]);
});

test('joint friction holds a load up to a point, and a standing figure does not creep', async () => {
  const R = (await import('@dimforge/rapier3d-compat')).default; await R.init();
  const arm = async (friction, from) => { const d = await make(`export default (p, k) => ({ parts: { base: { shape: k.box(20, 20, 10) }, arm: { shape: k.box(8, 8, 60), at: [0, 20, -60] } }, joints: { t: { type: 'hinge', moves: 'arm', at: [0, 20, 0], axis: [0, 1, 0], friction: ${friction} } } });`).build(), sim = createSim(R, d, { anchor: true, floor: false, start: { t: from } }); for (let i = 0; i < 600; i++) sim.step(); const v = sim.joints().t; sim.free(); return v; };
  // Its weight acts halfway along, so half of "carries it held straight out" is where it starts to slip.
  const [less, more, over] = await Promise.all([arm(8, 90), arm(12, 90), arm(12, -179)]);
  assert.ok(less < 80, `held at ${less}`); assert.ok(Math.abs(more - 90) < 1, `sagged to ${more}`); assert.ok(Math.abs(Math.abs(over) - 179) < 1, `went to ${over}`);
  const robot = await new Project(new URL('../examples/robot', import.meta.url).pathname).build(), sim = createSim(R, robot, robot.scenes.stand); for (let i = 0; i < 1200; i++) sim.step();
  const r = sim.report().base; assert.ok(r.moved < 1.5 && r.tilt < 2, `moved ${r.moved}, leans ${r.tilt}`);
  sim.act({ drive: { left: { to: 150 } } }); for (let i = 0; i < 360; i++) sim.step(); assert.ok(Math.abs(sim.joints().left - 150) < 1); assert.ok(sim.report().base.tilt < 6); sim.free();
});

test('what a scene does by itself can wait until somebody starts it', async () => {
  const R = (await import('@dimforge/rapier3d-compat')).default; await R.init();
  const d = await new Project(new URL('../examples/windmill', import.meta.url).pathname).build(), sim = createSim(R, d, d.scenes.crank, { wait: true }), go = () => { for (let i = 0; i < 240; i++) sim.step(); return sim.joints().crank; };
  assert.ok(sim.waiting); assert.ok(Math.abs(go()) < 2); sim.begin(); assert.ok(!sim.waiting); assert.ok(go() > 600); sim.free();
});

test('a stiff arm follows a hand and stays where it was left', async () => {
  const R = (await import('@dimforge/rapier3d-compat')).default; await R.init();
  const d = await new Project(new URL('../examples/robot', import.meta.url).pathname).build(), sim = createSim(R, d, { anchor: true }), run = (n) => { for (let i = 0; i < n; i++) sim.step(); }; run(200);
  const [x, y, z] = d.joints.find((j) => j.id === 'left').at, at = (a) => [x + 23, y - 25 * Math.sin(a), z + sim.lift - 25 * Math.cos(a)], hand = sim.hold('left', at(0));
  let last = 0, jump = 0; for (let i = 0; i < 360; i++) { hand.move(at(Math.min(1, i / 240) * 1.7)); run(1); const v = sim.joints().left; jump = Math.max(jump, Math.abs(v - last)); last = v; }
  assert.ok(last > 45, `only reached ${last}`); assert.ok(jump < 5, `jumped ${jump} degrees in one step`);
  hand.release(); run(600); const left = sim.joints().left; assert.ok(Math.abs(left - last) < 3, `was left at ${last}, went to ${left}`); sim.free();
});

test('a sprung joint sinks by weight over rate, bounces, and squashes its coil', async () => {
  const R = (await import('@dimforge/rapier3d-compat')).default; await R.init();
  const src = (more = '') => `export default (p, k) => ({ parts: { base: { shape: k.box(80, 80, 20) }, coil: { shape: k.spring({ diameter: 16, wire: 1, turns: 5, height: 20 }), at: [0, 0, 20], material: 'Steel', make: 'buy', stretch: 'up' }, load: { shape: k.box(20, 20, 20), at: [0, 0, 40] } }, joints: { up: { type: 'slide', moves: 'load', axis: [0, 0, 1], range: [-14, 10], spring: 0.03${more} } }, touching: [['coil', 'base'], ['coil', 'load']] });`;
  const d = await make(src()).build(), load = d.parts.find((p) => p.id === 'load'), sag = (-9.81 * load.mass) / 1000 / 0.03, sim = createSim(R, d), at = () => sim.joints().up, run = (n) => { const seen = []; for (let i = 0; i < n; i++) { sim.step(); seen.push(at()); } return seen; };
  assert.ok(Math.abs(sim.start.up - sag) < 0.01); assert.ok(run(240).every((v) => Math.abs(v - sag) < 0.4), 'still when nobody touches it');
  sim.act({ push: { part: 'load', at: [0, 0, 60], force: [0, 0, -0.05], for: 0.05 } }); const after = run(240), turns = after.filter((v, i) => i && i < 239 && (v - after[i - 1]) * (after[i + 1] - v) < 0 && Math.abs(v - sag) > 0.2).length;
  assert.ok(turns >= 4, `turned ${turns} times`); run(960); assert.ok(Math.abs(at() - sag) < 0.4); sim.free();
  const top = (v) => apply(pose(d, { up: v }).coil, [0, 0, 20])[2], foot = (v) => apply(pose(d, { up: v }).coil, [0, 0, 0])[2]; assert.ok(Math.abs(top(-8) - 32) < 0.05); assert.ok(Math.abs(foot(-8) - 20) < 0.05);
  await assert.rejects(make(src().replace('spring: 0.03', 'spring: -1')).build(), /spring is its rate/); await assert.rejects(make(src().replace("stretch: 'up'", "stretch: 'no'")).build(), /not a slide joint/);
});

test('a standing figure comes to a full stop after anything done to it', async () => {
  const R = (await import('@dimforge/rapier3d-compat')).default; await R.init();
  const d = await new Project(new URL('../examples/robot', import.meta.url).pathname).build(), scene = d.scenes.stand;
  const cases = { ...Object.fromEntries(scene.actions.map((a) => [a.label, (s) => s.act(a)])), 'set gliding': (s) => s.bodies.base.body.setLinvel({ x: 0.3, y: 0, z: 0 }, true), 'arm against its stop': (s) => s.drive('left', { to: 250 }), 'table tilted a little': (s) => s.lean([0, 5]), 'a hand resting on it': (s) => s.hold('head', [0, 0, 90]) };
  for (const [name, act] of Object.entries(cases)) {
    const sim = createSim(R, d, scene, { wait: true }), run = (n) => { for (let i = 0; i < n; i++) sim.step(); return sim.bodies.base.body.translation(); };
    run(240); act(sim); const a = { ...run(600) }, b = run(600), went = Math.hypot(a.x - b.x, a.y - b.y) / sim.unit; sim.free();
    assert.ok(went < (name.startsWith('a hand') ? 3 : 0.1), `${name}: still went ${went.toFixed(2)} mm in 5 s`);
  }
});

test('a design says what lies on its desk, tidied', async () => {
  const { run } = await import('../src/run.js'), { mkdtempSync, writeFileSync } = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const desk = async (v) => { const dir = mkdtempSync(path.join(os.tmpdir(), 'makeathing-desk-')); writeFileSync(path.join(dir, 'design.mjs'), `export default (p, k) => ({ title: 'T', desk: ${v}, parts: { a: { shape: k.box(9, 9, 9) } } });`); return (await run(dir, { op: 'build' })).desk; };
  assert.deepEqual(await desk("{ books: [['Big Fan', 'A memoir', 'x'], 'Cranky', '', null], note: 'one', stickies: ['a', 4, ' b ', 'c', 'd'] }"), { books: [['Big Fan', 'A memoir'], ['Cranky', '']], note: ['one'], stickies: ['a', 'b', 'c'], things: [] });
  for (const v of ['undefined', "'x'", '[]']) assert.deepEqual(await desk(v), { books: [], note: [], stickies: [], things: [] });
});

test('the sketch on the note shows only the edges you would see', async () => {
  const { run } = await import('../src/run.js'), { mkdtempSync, writeFileSync } = await import('node:fs'), os = await import('node:os'), path = await import('node:path'), { drawn } = await import('../src/viewer/paper.js');
  const dir = mkdtempSync(path.join(os.tmpdir(), 'makeathing-note-')); writeFileSync(path.join(dir, 'design.mjs'), 'export default (p, k) => ({ title: "T", parts: { a: { shape: k.box(20, 20, 20) }, inside: { shape: k.box(5, 5, 5, { at: [0, 0, 7] }) } } });'); const d = await run(dir, { op: 'build' });
  const { lines, w, h } = drawn(d, [1, -1, 1], 300, 300), long = lines.reduce((t, [a, b]) => t + Math.hypot(b[0] - a[0], b[1] - a[1]), 0); assert.ok(Math.max(w, h) > 299 && Math.max(w, h) < 301);
  const side = Math.min(300 / (20 * Math.SQRT2), 300 / (20 * (Math.SQRT2 * Math.sqrt(1 / 3) + Math.sqrt(2 / 3)))) * 20 * Math.sqrt(2 / 3); assert.ok(long > side * 8 && long < side * 10.5, `${long / side} of 9 edges`);
});

test('a design is tried out in a place that suits it', async () => {
  const { settingOf, SETTINGS, THINGS } = await import('../src/settings.js'), { DRAWN } = await import('../src/viewer/things.js');
  for (const [title, place] of [['Toy robot', 'playroom'], ['Servo robot arm', 'workshop'], ['Phone stand', 'desk'], ['Sand pit sieve', 'playground'], ['Spice jar lid', 'kitchen'], ['Bud vase', 'home'], ['Street artist bobblehead', 'street'], ['Handyhalter für den Schreibtisch', 'desk'], ['Thing', 'desk']]) assert.equal(settingOf({ title }), place, title);
  assert.equal(settingOf({ title: 'Toy robot', setting: 'desk' }), 'desk'); assert.equal(settingOf({ setting: 'desk' }, { setting: 'street' }), 'street'); assert.equal(settingOf({ title: 'Thing', wires: [{}] }), 'workshop'); assert.ok(SETTINGS.includes(settingOf()));
  for (const n of Object.keys(THINGS)) if (n !== 'coffee') assert.ok(DRAWN[n], `${n} has a look`);
  const { run } = await import('../src/run.js'), { mkdtempSync, writeFileSync } = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const made = (more) => { const dir = mkdtempSync(path.join(os.tmpdir(), 'makeathing-place-')); writeFileSync(path.join(dir, 'design.mjs'), `export default (p, k) => ({ title: 'T', ${more} parts: { a: { shape: k.box(9, 9, 9) } } });`); return run(dir, { op: 'build' }); };
  const d = await made("setting: 'kitchen', desk: { things: ['yarn', ['car', '#112233'], ['ball', 'red'], 'keys'] },"); assert.equal(d.setting, 'kitchen'); assert.deepEqual(d.desk.things, [['yarn'], ['car', '#112233'], ['ball']]);
  await assert.rejects(made("setting: 'moon',"), /setting is one of/); await assert.rejects(made("scenes: { a: { setting: 'moon' } },"), /setting is one of/); await assert.rejects(made("desk: { things: ['anvil'] },"), /no "anvil"/);
});

test('a one-piece round base with a springy head stands still, and a wheel still rolls', async () => {
  const R = (await import('@dimforge/rapier3d-compat')).default; await R.init();
  // A base sculpted rather than drawn: round, in one piece, with more corners underneath than the solver looks at.
  const ring = (n, r, z, wave = 0) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI + 0.13 * Math.sin(i * 7), q = r + wave * Math.sin(i * 12.9898); return [q * Math.cos(a), q * Math.sin(a), z]; }).flat();
  const flat = stands(ring(97, 42, 0, 0.4).concat(ring(40, 42.5, 0.4), ring(40, 40, 6))); assert.ok(flat.length >= 6);
  for (let a = 0; a < 6.28; a += 0.1) assert.ok(Math.max(...flat.map((p) => p[0] * Math.cos(a) + p[1] * Math.sin(a))) > 35, `nothing holds it up towards ${a.toFixed(1)}`);
  const wheel = []; for (const y of [-6, 6]) for (let i = 0; i < 120; i++) wheel.push(30 * Math.cos((i / 120) * 2 * Math.PI), y, 30 * Math.sin((i / 120) * 2 * Math.PI)); assert.deepEqual(stands(wheel), []);
  assert.deepEqual(stands([0, 0, 0, 9, 0, 0, 9, 9, 0, 0, 9, 0, 0, 0, 5, 9, 9, 5]), [], 'four corners are all looked at anyway');
  const d = await make(`export default (p, k) => ({ parts: { base: { shape: k.cylinder(42, 6) }, neck: { shape: k.cylinder(12, 60), at: [0, 0, 6] }, ball: { shape: k.sphere(4), at: [0, 0, 70] }, head: { shape: k.sphere(28), at: [3, 0, 95] } }, joints: { nod: { type: 'hinge', moves: 'ball', at: [0, 0, 70], axis: [1, 0, 0], range: [-7, 7], spring: { rate: 1.03, damping: 0.03 } }, sway: { type: 'hinge', on: 'nod', moves: 'head', at: [0, 0, 70], axis: [0, 1, 0], range: [-7, 7], spring: { rate: 1.03, damping: 0.03 } } } });`).build().catch((e) => e); assert.ok(d.parts, d.message);
  for (const drop of [0.1, 0.3, 0.7, 1.5]) { const s = createSim(R, d, { drop }); for (let i = 0; i < 900; i++) s.step(); const q = s.report().base, { nod } = s.joints(); s.free(); assert.ok(Math.abs(nod) < 7.5, `the head turned ${nod.toFixed(0)} degrees, past its stop`); assert.ok(q.moved < 1, `dropped ${drop} mm it went ${q.moved.toFixed(1)} mm`); }
});
