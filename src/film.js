// Making it, as one film: print the beds, set the parts out, then join them step by step.
// Everything is worked out up front, so any moment can be asked for in any order. That is what lets people scrub.
import { add, apply, compose, cross, dot, invert, mul, placement, rotation, translation, turn, unit, IDENTITY } from './math.js';
import { explosion, instancesOf } from './explode.js';
import { contact, lengthOf } from './contact.js';
import { areaOf, slicer, trace } from './slices.js';
import { course, FIX, PLUGS } from './wiring.js';
import { above, clearest, driveOf, hits, roomy, sideOf, solid } from './hand.js';

const UP = { '+z': IDENTITY, '-z': rotation([1, 0, 0], 180), '+y': rotation([1, 0, 0], 90), '-y': rotation([1, 0, 0], -90), '+x': rotation([0, 1, 0], -90), '-x': rotation([0, 1, 0], 90) };
const SIDE = { '+x': [1, 0, 0], '-x': [-1, 0, 0], '+y': [0, 1, 0], '-y': [0, -1, 0], '+z': [0, 0, 1], '-z': [0, 0, -1] };
export const JOINS = { glue: 'Glue', epoxy: 'Epoxy', screw: 'Screw', press: 'Press', snap: 'Snap', slide: 'Slide', heat: 'Melt in' };
/** Every tool a step can show at work. list: its name under Tools; word: how to spot that somebody listed it already. move: how the hand moves it. */
export const TOOLS = {
  glue: { list: 'Glue', word: 'glue' }, epoxy: { list: 'Two-part epoxy', word: 'epoxy' }, screwdriver: { list: 'Screwdriver', word: 'screwdriver', move: 'spin' }, flat: { list: 'Small flat screwdriver', word: 'flat screwdriver', move: 'spin' }, hex: { list: 'Hex key', word: 'hex', move: 'spin' }, wrench: { list: 'Spanner', word: 'spanner', move: 'spin' },
  iron: { list: 'Soldering iron and solder', word: 'solder', move: 'push' }, pliers: { list: 'Pliers', word: 'pliers', move: 'push' }, tweezers: { list: 'Tweezers', word: 'tweezers', move: 'push' }, mallet: { list: 'Rubber mallet', word: 'mallet', move: 'tap' }, clamp: { list: 'Clamps', word: 'clamp', move: 'hold' }, drill: { list: 'Drill', word: 'drill', move: 'spin' },
  stripper: { list: 'Wire stripper', word: 'stripper', move: 'squeeze' }, crimper: { list: 'Crimping pliers', word: 'crimp', move: 'squeeze' }, cutters: { list: 'Side cutters', word: 'cutters', move: 'squeeze' },
};
const SAID = [['hex', /\b(hex|allen)( key)?\b/i], ['wrench', /\b(spanner|wrench)\b/i], ['mallet', /\b(mallet|hammer|tap it (in|home))\b/i], ['pliers', /\bpliers\b/i], ['tweezers', /\btweezers\b/i], ['clamp', /\bclamp(s|ed)?\b/i], ['drill', /\bdrill\b/i]];
/** The tool in hand for a step: what it says, what its words mention, or what that kind of joint needs. Null: bare hands. */
export function toolOf(join, step = {}) { const t = join?.tool ?? step.tool; if (t) { if (!TOOLS[t]) throw new Error(`A step's tool is ${Object.keys(TOOLS).join(', ')}, not "${t}".`); return t; } if (WET.includes(join?.with)) return join.with; if (!join) return null; return SAID.find(([, re]) => re.test(`${step.title ?? ''} ${step.text ?? ''}`))?.[0] ?? { screw: 'screwdriver', heat: 'iron' }[join.with] ?? null; }
/** Steps run this much slower than their own clock: a hand needs time, and so does the eye. */
const PACE = 1.35, TURNS = 3, STROKES = 4, TWIST = ['screwdriver', 'flat', 'hex', 'wrench', 'drill'];
/** How a driven piece goes in for this tool. e: 0 to 1. left: how much is still out. angle: degrees still to turn, clockwise as you look at the head. */
function working(tool, e) {
  if (tool === 'wrench') { const x = Math.min(STROKES - 1e-6, e * STROKES), k = Math.floor(x), f = x - k, go = smooth(over(f, 0, 0.62)), back = smooth(over(f, 0.66, 1)); return { left: 1 - (k + go) / STROKES, angle: (STROKES - k - go) * 60, hand: 30 - 60 * go + 60 * back, lift: Math.sin(Math.PI * over(f, 0.64, 1)) }; }
  if (tool === 'mallet') { const x = Math.min(3 - 1e-6, e * 3), k = Math.floor(x), f = x - k; return { left: 1 - (k + smooth(over(f, 0.8, 1))) / 3, angle: 0, hand: 0, lift: Math.sin(Math.PI * Math.min(1, f / 0.8)) }; }
  if (TWIST.includes(tool)) { const p = smooth(e) * 0.5 + e * 0.5, a = (1 - p) * 360 * TURNS; return { left: 1 - p, angle: a, hand: a, lift: 0 }; }
  return { left: 1 - smooth(e), angle: 0, hand: 0, lift: 0 };
}
const WET = ['glue', 'epoxy'], list = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
const smooth = (t) => t * t * (3 - 2 * t), clamp = (t) => Math.max(0, Math.min(1, t)), over = (s, a, b) => clamp((s - a) / Math.max(1e-6, b - a));

/* ---------- moving between two places ---------- */
function split(m) { // a rigid matrix as a turn and a spot
  const t = m[0] + m[5] + m[10]; let q;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(m[6] - m[9]) / s, (m[8] - m[2]) / s, (m[1] - m[4]) / s, s / 4]; }
  else if (m[0] > m[5] && m[0] > m[10]) { const s = Math.sqrt(1 + m[0] - m[5] - m[10]) * 2; q = [s / 4, (m[4] + m[1]) / s, (m[8] + m[2]) / s, (m[6] - m[9]) / s]; }
  else if (m[5] > m[10]) { const s = Math.sqrt(1 + m[5] - m[0] - m[10]) * 2; q = [(m[4] + m[1]) / s, s / 4, (m[9] + m[6]) / s, (m[8] - m[2]) / s]; }
  else { const s = Math.sqrt(1 + m[10] - m[0] - m[5]) * 2; q = [(m[8] + m[2]) / s, (m[9] + m[6]) / s, s / 4, (m[1] - m[4]) / s]; }
  return q;
}
/** Part of the way from a to b, turning about the part's own middle and rising in between. */
export function blend(a, b, e, mid = [0, 0, 0], lift = 0) {
  if (e <= 0 || a === b) return a; if (e >= 1) return b;
  const p = split(a), q = split(b); let c = p.reduce((s, v, i) => s + v * q[i], 0); const sign = c < 0 ? -1 : 1; c = Math.min(1, c * sign);
  const th = Math.acos(c), s = Math.sin(th), f = s < 1e-4 ? 1 - e : Math.sin((1 - e) * th) / s, g = (s < 1e-4 ? e : Math.sin(e * th) / s) * sign, r = p.map((v, i) => v * f + q[i] * g), n = Math.hypot(...r), [x, y, z, w] = r.map((v) => v / n);
  const m = [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0, 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0, 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0, 0, 0, 0, 1];
  const A = apply(a, mid), B = apply(b, mid), t = turn(m, mid); for (let k = 0; k < 3; k++) m[12 + k] = A[k] + (B[k] - A[k]) * e - t[k]; m[14] += Math.sin(Math.PI * e) * lift; return m;
}

/* ---------- boxes ---------- */
const boxOf = (points) => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const p of points) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); } return { lo, hi, mid: lo.map((v, k) => (v + hi[k]) / 2), size: hi.map((v, k) => v - lo[k]) }; };
const corners = (part, m) => Array.from({ length: 8 }, (_, c) => apply(m, [0, 1, 2].map((k) => part.box[(c >> k) & 1][k])));

/** What holds a step's new parts: what the design says, or what its title says. */
export function joinOf(step) {
  const j = step.join ? (typeof step.join === 'string' ? { with: step.join } : step.join) : null; if (j) { if (!JOINS[j.with]) throw new Error(`A step is joined with ${Object.keys(JOINS).join(', ')}, not "${j.with}".`); return j; }
  const t = `${step.title ?? ''}`.toLowerCase(), more = `${step.text ?? ''}`.toLowerCase(), is = /\bepoxy\b/.test(t) || (/\bglue\b/.test(t) && /\bepoxy\b/.test(more)) ? 'epoxy' : /\bglue\b/.test(t) ? 'glue' : /\bscrew\b/.test(t) ? 'screw' : /\b(press|push)\b/.test(t) ? 'press' : /\b(snap|click)\b/.test(t) ? 'snap' : /\bslide\b/.test(t) ? 'slide' : null;
  const hold = more.match(/\bhold (?:it |them )?(?:still )?for (\d+ ?(?:s|sec|seconds|min|minutes))\b/); return is ? { with: is, ...(hold && { hold: hold[1] }) } : null;
}
/** With no steps written, build outwards from the part everything sits on. */
export function guess(design) {
  const plan = explosion(instancesOf(design)), depth = {}; for (const i of design.instances) depth[i.part] = Math.max(depth[i.part] ?? 0, plan[i.id].depth);
  const [first, ...rest] = [...design.parts].sort((a, b) => depth[a.id] - depth[b.id] || b.mass - a.mass), done = first ? [first.id] : [];
  return rest.map((p) => { const s = { title: `Add ${p.count > 1 ? `the ${p.count} × ` : 'the '}${p.label}`, text: '', show: [...done], add: [p.id], guessed: true }; done.push(p.id); return s; });
}

/** One mesh out of two, the second placed by m. */
const joined = (a, b, m) => { const n = a.positions.length, P = new Float32Array(n + b.positions.length), I = new Uint32Array(a.indices.length + b.indices.length); P.set(a.positions); for (let i = 0; i < b.positions.length; i += 3) P.set(apply(m, b.positions.subarray(i, i + 3)), n + i); I.set(a.indices); for (let i = 0; i < b.indices.length; i++) I[a.indices.length + i] = b.indices[i] + n / 3; return { positions: P, indices: I }; };
export function film(design, layout, written = design.plan?.steps ?? []) {
  const all = design.instances.map((i) => { const part = design.parts.find((p) => p.id === i.part); return { id: i.id, part, rest: i.matrix, mid: part.box[0].map((v, k) => (v + part.box[1][k]) / 2) }; }), by = Object.fromEntries(all.map((i) => [i.id, i]));
  const box = (ids, at) => boxOf(ids.flatMap((id) => corners(by[id].part, at(id)))), rest = (id) => by[id].rest, whole = box(all.map((i) => i.id), rest), z0 = whole.lo[2], span = Math.hypot(...whole.size), ids = (names) => { const n = new Set(list(names)); return all.filter((i) => n.has(i.id) || n.has(i.part.id)).map((i) => i.id); };
  let steps = written.length ? [...written] : guess(design), printing = ''; const beds = layout.plates;
  while ((beds.length || design.parts.some((p) => p.drawn?.make === 'print')) && steps.length && !list(steps[0].add).length && steps[0].show && /print/i.test(steps[0].title)) { printing = [printing, steps[0].text].filter(Boolean).join(' '); steps.shift(); }

  const wires = design.wires ?? [], guides = design.guides ?? [], told = new Set(steps.flatMap((s) => list(s.wire))), loose = wires.filter((w) => !told.has(w.id)); if (loose.length) steps.push({ title: 'Wire it up', text: '', wire: loose.map((w) => w.id), guessed: !written.length });
  /* where each part waits: big ones behind the work, small ones in front of it */
  const turned = steps.some((s) => s.up && s.up !== '+z'), gap = Math.max(4, span * 0.06), half = turned ? [0, 1].map(() => Math.max(...whole.size) / 2) : [whole.size[0] / 2, whole.size[1] / 2], slots = {};
  const lying = all.map((i) => { let m = i.part.make === 'print' ? placement({ rotate: i.part.printRotate ?? [0, 0, 0] }) : [...i.rest.slice(0, 12), 0, 0, 0, 1], b = boxOf(corners(i.part, m)); if (b.size[1] > b.size[0]) { m = compose(rotation([0, 0, 1], 90), m); b = boxOf(corners(i.part, m)); } return { i, m, b, big: b.size[2] > whole.size[2] * 0.3 || b.size[1] > whole.size[1] * 0.45 }; });
  for (const side of [1, -1]) {
    const mine = lying.filter((l) => l.big === (side > 0)).sort((a, b) => b.b.size[1] - a.b.size[1]), wide = Math.max(half[0] * 3.2, ...mine.map((l) => l.b.size[0])), rows = [];
    for (const l of mine) { let r = rows.find((q) => q.w + l.b.size[0] <= wide); if (!r) rows.push((r = { w: 0, d: 0, list: [] })); r.list.push([l, r.w + l.b.size[0] / 2]); r.w += l.b.size[0] + gap; r.d = Math.max(r.d, l.b.size[1]); }
    let y = half[1] + gap * 1.4; for (const r of rows) { for (const [l, x] of r.list) { const c = [whole.mid[0] + x - (r.w - gap) / 2, whole.mid[1] + side * (y + r.d / 2)]; slots[l.i.id] = { c, m: compose(translation([c[0] - l.b.mid[0], c[1] - l.b.mid[1], z0 - l.b.lo[2]]), l.m) }; } y += r.d + gap; }
  }
  const spread = boxOf([...all.flatMap((i) => corners(i.part, slots[i.id].m)), [whole.mid[0] - half[0], whole.mid[1] - half[1], z0], [whole.mid[0] + half[0], whole.mid[1] + half[1], z0 + whole.size[2]]]), pad = Math.max(12, span * 0.1);
  const bench = { x: spread.mid[0], y: spread.mid[1], w: spread.size[0] + pad * 2, d: spread.size[1] + pad * 2 }, [W, D] = layout.printer.size, bed = { x: bench.x - bench.w / 2 - W / 2 - Math.max(70, W * 0.35), y: bench.y, w: W, d: D };

  const scenes = []; let t0 = 0; const put = (s) => { scenes.push({ ...s, t0 }); t0 += s.length; }, slow = (s) => { const state = s.state; put({ ...s, length: s.length * PACE, still: s.still * PACE, shots: s.shots.map((x) => ({ ...x, s: x.s * PACE })), wires: s.wires.map((w) => ({ ...w, t: w.t * PACE })), works: s.works.map((w) => ({ ...w, a: w.a * PACE, b: w.b * PACE })), state: (q) => state(q / PACE) }); };
  // Hand tools have a real size; on something tiny or huge they are drawn to suit it.
  const real = Math.max(0.4, Math.min(1.6, span / 200)), PULL = Math.max(16, span * 0.09), rise = 16 * real, stuck = [];
  /* ---------- printing ---------- */
  beds.forEach((p, n) => {
    const at = {}, used = {}, stands = [], under = {}; for (const i of p.items) { const before = beds.slice(0, n).reduce((s, q) => s + q.items.filter((x) => x.part.id === i.part.id).length, 0), k = before + (used[i.part.id] = (used[i.part.id] ?? 0) + 1) - 1, inst = all.filter((x) => x.part.id === i.part.id)[k]; if (inst) { const on = translation([bed.x - W / 2, bed.y - D / 2, z0]); at[inst.id] = compose(on, i.matrix); if (i.support) stands.push((under[inst.id] = { id: `${inst.id} support`, mesh: i.support.mesh, matrix: compose(on, i.support.matrix), color: i.part.color })); } }
    const names = Object.keys(at), tall = names.length ? box(names, (id) => at[id]).size[2] : 1, spots = names.map((id) => boxOf(corners(by[id].part, at[id])));
    // Layers are drawn thicker than they are, so that they can be seen. The nozzle goes round the parts that still grow, nearest next, and follows the real outline of each at that height. It never jumps.
    const cuts = names.map((id) => { let c; return new Proxy({}, { get: (_, k) => (c ??= slicer(under[id] ? joined(by[id].part.mesh, under[id].mesh, compose(invert(at[id]), under[id].matrix)) : by[id].part.mesh, at[id]))[k] }); }), round = [], left = spots.map((b, i) => ({ b, i })); while (left.length) { const from = round.at(-1)?.b.mid ?? [bed.x - W / 2, bed.y - D / 2], far = (q) => Math.hypot(q.b.mid[0] - from[0], q.b.mid[1] - from[1]); left.sort((p, q) => far(p) - far(q)); round.push(left.shift()); }
    const rows = Math.max(4, Math.min(80, Math.round(tall / 0.4))), high = tall / rows, grown = Math.min(13, Math.max(6, round.length * 0.8)), length = grown + 0.9, visits = Math.max(1, Math.round(grown / 1.15)), GO = 0.32, MOST = 380, ways = [];
    // A layer takes as long as there is plastic to lay: slow while many parts grow, quick once only a tall one is left.
    let spent = null; const clock = () => { if (spent) return spent; const laid = Array.from({ length: rows }, (_, r) => cuts.reduce((q, c) => q + Math.abs(c.at(z0 + (r + 0.5) * high).reduce((v, l) => v + areaOf(l), 0)), 0)), most = Math.max(...laid, 1); spent = [0]; for (const v of laid) spent.push(spent.at(-1) + v + most * 0.1); return spent; };
    const row = (e) => { if (e <= 0) return 1; const c = clock(), r = c.findIndex((v) => v > e * c[rows]); return r < 0 ? rows : Math.max(1, r); };
    const visit = (n) => { for (let k = ways.length, turn = k ? ways[k - 1].turn : -1; k <= n; k++) { const z = z0 + (row(k / visits) - 0.5) * high; let next = null; for (let j = 1; j <= round.length && !next; j++) { const q = round[(turn + j) % round.length]; if (cuts[q.i].hi > z) { next = q; turn = (turn + j) % round.length; } } const from = k ? ways[k - 1].way(1) : [bed.x, bed.y]; ways.push({ turn, from, way: (next && trace(cuts[next.i].at(z), from, MOST)) || (() => from) }); } return ways[n]; };
    const drawn = (k) => { const n = Math.min(visits - 1, Math.floor(k)), f = k - n, v = visit(n); if (f >= GO) return v.way((f - GO) / (1 - GO)); const to = v.way(0), t = smooth(f / GO); return to.map((q, i) => v.from[i] + (q - v.from[i]) * t); };
    put({ kind: 'bed', bed: n, lies: at, title: beds.length > 1 ? `Print bed ${n + 1} of ${beds.length}${beds.some((q) => q.material !== beds[0].material) ? `, ${beds[n].material}` : ''}` : `Print ${names.length === 1 ? 'the part' : `${names.length} parts`}`, text: [n ? (beds[n].material !== beds[n - 1].material ? `Change the filament to ${beds[n].material}.` : '') : printing, stands.length ? 'The pale walls are supports: snap them off once it is cool.' : ''].filter(Boolean).join(' '), length, still: length,
      shots: [{ s: 0, box: spots.length ? boxOf([[-1, 'lo'], [1, 'hi']].map(([q, e]) => [0, 1, 2].map((k) => { const v = q * Math.max(...spots.map((b) => b[e][k] * q)); return k === 2 ? (q < 0 ? z0 : z0 + Math.max(tall, 30)) : q * Math.min(q * v + [W, D][k] * 0.16, q * [bed.x, bed.y][k] + [W, D][k] / 2); }))) : whole, tight: 1.15 }],
      state(s) {
        const e = over(s, 0.15, grown), on = e < 1, up = z0 + (on ? row(e) * high : tall), last = drawn(visits - 1e-6), away = smooth(over(s, grown, grown + 0.6)), park = [bed.x + W * 0.42, bed.y + D * 0.42], p = on ? drawn(e * visits) : last.map((v, k) => v + (park[k] - v) * away);
        return { at, show: names, stands, grow: on ? up : null, layer: { high, base: z0, row: on ? row(e) : rows, rows }, nozzle: { x: p[0], y: p[1], z: up + (on ? 0 : 12 * away + over(s, grown, length) * 20), hot: on, turn: s * 0.5 }, wires: {}, ties: {}, percent: Math.round(e * 100) };
      } });
  });
  /* ---------- putting together ---------- */
  const nothing = [], group = Object.fromEntries(all.map((i) => [i.id, new Set([i.id])])), done = new Set(); let before = Object.fromEntries(all.map((i) => [i.id, slots[i.id].m])); const plugged = new Set(), tied = new Set(); // cables in place so far
  // Straight off the last bed, parts fly to the bench.
  const off = {}; for (const s of scenes) Object.assign(off, s.lies);
  /** The tool at this moment: at work, on its way to the next place, or coming and going. */
  function holding(works, q) {
    const pose = (j, t) => { const e = over(t, j.a, j.b), w = working(j.kind, e), r = j.run, n = j.n, off = r ? r.dig * w.left : j.kind === 'drill' ? -j.deep * smooth(over(e, 0.05, 0.75)) + 0 : 0, lift = j.kind === 'wrench' ? w.lift * j.d * 0.45 : j.kind === 'mallet' ? w.lift * j.d * 2.2 : 0; return { ...j, run: !!r, who: r?.id, spot: j.p, p: add(j.p, mul(n, off + lift)), turn: r?.twist === false ? 0 : j.turns ? (1 - e) * 360 * j.turns : j.kind === 'drill' && !r ? (1 - e) * 1440 : TWIST.includes(j.kind) ? w.hand : 0, squeeze: ['pliers', 'tweezers'].includes(j.kind) ? smooth(over(t, j.a - 0.15, j.a)) * (1 - smooth(over(t, j.b, j.b + 0.12))) : j.kind === 'clamp' ? smooth(over(e, 0, 0.8)) : Math.sin(Math.PI * e) ** 0.6 || 0, e }; };
    const at5 = works.findIndex((j) => q >= j.a && q <= j.b); if (at5 >= 0) return pose(works[at5], q); const next = works.find((j) => j.a > q), last = [...works].reverse().find((j) => j.b < q), away = 34 * real, move = (g, d) => ({ ...g, say: null, p: add(g.p, mul(g.n, d)) });
    if (last && last.kind === 'clamp') return pose(last, last.b);
    if (last && next && last.kind === next.kind && next.a - last.b < 0.9) { const e = smooth(over(q, last.b, next.a)), a = pose(last, last.b), b = pose(next, next.a), n = unit(add(mul(a.n, 1 - e), mul(b.n, e))), up = Math.sin(Math.PI * e) * Math.max(8 * real, Math.hypot(...a.p.map((v, k) => v - b.p[k])) * 0.25, (b.run ? 0 : 0)); return { ...(e < 0.5 ? a : b), say: null, reach: (a.reach ?? 0) + ((b.reach ?? 0) - (a.reach ?? 0)) * e, turn: 0, n, x: unit(add(mul(a.x, 1 - e), mul(b.x, e + 1e-4))), p: a.p.map((v, k) => v + (b.p[k] - v) * e + n[k] * up) }; }
    if (next && next.a - q < 0.4) { const e = smooth(over(q, next.a - 0.4, next.a)); return { ...move(pose(next, next.a), away * (1 - e)), fade: over(q, next.a - 0.4, next.a - 0.25) }; } if (last && q - last.b < 0.35) { const e = smooth(over(q, last.b, last.b + 0.35)); return { ...move(pose(last, last.b), away * e), fade: 1 - over(q, last.b + 0.2, last.b + 0.35) }; } return null;
  }
  steps.forEach((step, n) => {
    const shown = step.show && new Set(ids(step.show)); // a part put together earlier, but not shown here, was laid aside and comes back now
    const adds = ids(step.add).filter((id) => step.again || !done.has(id) || (shown && !shown.has(id))); if (step.add && !adds.length && ids(step.add).length) nothing.push(step.title ?? `Step ${n + 1}`);
    const here = step.show ? ids(step.show).filter((id) => !adds.includes(id)) : [...done], clearly = ids(step.seeThrough), cabling = list(step.wire).map((id) => wires.find((w) => w.id === id)).filter(Boolean), idle = !adds.length && !step.up && !step.join && !cabling.length; if (!here.length && !n && adds.length > 1 && !step.show) { here.push(adds.reduce((a, b) => (by[b].part.mass > by[a].part.mass ? b : a))); adds.splice(adds.indexOf(here[0]), 1); }
    if (typeof step.from === 'string' && !SIDE[step.from]) throw new Error(`Step "${step.title}": from is ${Object.keys(SIDE).join(', ')}, or [x, y, z].`); const join = joinOf(step), hand = toolOf(join, step), wet = join && WET.includes(join.with), R = UP[step.up ?? '+z']; if (!R) throw new Error(`Step "${step.title}": up is ${Object.keys(UP).join(', ')}, the side to turn upwards.`);
    const at = here.length ? here : adds, together = [...new Set([...here, ...adds])], b = together.length ? box(together, (id) => compose(R, by[id].rest)) : whole, A = compose(translation([whole.mid[0] - b.mid[0], whole.mid[1] - b.mid[1], z0 - b.lo[2] + (hand === 'clamp' ? rise : 0)]), R), final = (id) => compose(A, by[id].rest);
    const set = {}; for (const i of all) {
      if (idle) { set[i.id] = before[i.id]; continue; } if (here.includes(i.id)) { set[i.id] = final(i.id); continue; }
      const mates = [...group[i.id]]; if (mates.length === 1) { set[i.id] = slots[i.id].m; continue; } // still on its own
      const lead = mates.reduce((p, q) => (by[q].part.mass > by[p].part.mass ? q : p)), g = box(mates, rest), c = slots[lead].c; set[i.id] = compose(translation([c[0] - g.mid[0], c[1] - g.mid[1], z0 - g.lo[2]]), by[i.id].rest);
    }
    const start = before, moved = all.some((i) => start[i.id].some((v, k) => Math.abs(v - set[i.id][k]) > 0.05)), fly = n === 0 && beds.length > 0; let s = moved || fly ? (fly ? 1.05 : 0.7) : 0.15; const ready = s, runs = [];
    // How each new part goes in. A part with others already on it brings them along.
    const plan = adds.length ? explosion(together.map((id) => ({ id, mesh: by[id].part.mesh, matrix: by[id].rest, mass: here.includes(id) ? by[id].part.mass * 1e6 : by[id].part.mass }))) : {}, base = here.length ? here : [], screw = (id) => /\b(screw|bolt|nut|insert)\b/i.test(by[id].part.label), rank = (id) => (plan[id]?.depth ?? 0) + (screw(id) ? 50 : 0), driven = adds.some(screw) ? screw : () => true;
    const ride = {}, order = [...adds].sort((a, q) => rank(a) - rank(q) || by[a].part.id.localeCompare(by[q].part.id)), bunches = []; for (const id of order) { const lead = order.slice(0, order.indexOf(id)).find((q) => group[q].has(id)); if (lead) { ride[id] = ride[lead] ?? lead; continue; } const last = bunches.at(-1); if (last && (by[last[0]].part.id === by[id].part.id || (!wet && rank(last[0]) === rank(id)))) last.push(id); else bunches.push([id]); }
    const solids = (ids2, not) => ids2.filter((id) => id !== not).map((id) => solid(by[id].part, final(id))), works = [], fixed = [...base]; for (const bunch of bunches) {
      const ways = Object.fromEntries(bunch.map((id) => { const p = plan[id], tip = hand && !wet && driven(id) && (screw(id) || by[id].part.drive) ? driveOf(by[id].part) : null, own = tip && turn(final(id), tip.out), guess2 = turn(R, step.from ? (typeof step.from === 'string' ? SIDE[step.from] : unit(step.from)) : p?.dir ?? [0, 0, 1]), dir = own ? (tip.sure || dot(own, guess2) >= 0 ? own : mul(own, -1)) : guess2; if (!own) return [id, { dir, far: Math.min(p?.clear ?? 0, span) + Math.max(10, span * 0.13) }];
        const m = final(id), at3 = add(apply(m, tip.at), mul(dir, dot(own, dir) < 0 ? tip.long : 0)), walls = solids(fixed, id), up = above(walls, at3, dir, [tip.d / 2]), dig = by[id].part.drive?.dig ?? Math.max(tip.d * 0.4, (tip.sure ? tip.long - tip.head : tip.long) * 0.9); return [id, { dir, dig, tip, at: at3, far: Math.max(dig + tip.d * 2.5, up + tip.long + 4) }]; }));
      let glue = null; if (wet && fixed.length) {
        const runsOf = bunch.flatMap((id) => { const c = contact({ mesh: by[id].part.mesh, matrix: final(id) }, fixed.map((f) => ({ mesh: by[f].part.mesh, matrix: final(f) })), ways[id].dir.map((v) => -v)); return (c.paths.length ? c.paths : [[apply(final(id), by[id].mid)]]).map((path) => ({ id, path, normal: c.normal })); });
        const total = runsOf.reduce((q, r) => q + lengthOf(r.path), 0), time = Math.max(0.7, Math.min(2.2, 0.55 + total / span * 0.45 + bunch.length * 0.12)), beads = []; const size = Math.max(0.7, Math.min(span * 0.011, 4));
        for (const r of runsOf) { let last = null; for (const p of r.path) if (!last || Math.hypot(...p.map((v, k) => v - last[k])) > size * 0.62) { beads.push({ p, n: r.normal, id: r.id }); last = p; } }
        while (beads.length > 700) for (let q = beads.length - 1; q > 0; q -= 2) beads.splice(q, 1); glue = { a: s + 0.15, b: s + 0.15 + time, beads, size }; { const g = beads[beads.length >> 1]; glue.x = g ? roomy(solids(fixed), add(g.p, mul(g.n, 3)), g.n, 2, 40 * real) : [1, 0, 0]; } s = glue.b + 0.05;
      }
      const lag = bunch.length > 1 ? Math.min(0.14, 1.6 / bunch.length) : 0, worked = driven(bunch[0]), tooled = worked && hand && !wet && hand !== 'clamp';
      if (tooled) {
        // Each piece is set in place by hand first. Then the tool goes round and works them one at a time.
        const time = { mallet: 1.5, wrench: 2.2, iron: 1.5, pliers: 0.9, tweezers: 0.9 }[hand] ?? (bunch.length > 3 ? 1.15 : 1.45), first = s, mine = []; bunch.forEach((id, k) => { const a = s + k * Math.min(0.2, 1.2 / bunch.length), w = ways[id]; mine.push({ id, a, near: a + 0.65, sit: a + 1, dir: w.dir, far: w.far, dig: Math.min(w.dig ?? (hand === 'mallet' || hand === 'iron' ? 0.45 * (() => { const h = corners(by[id].part, final(id)).map((q) => dot(q, w.dir)); return Math.max(...h) - Math.min(...h); })() : w.far), w.far), way: w, worked, glue: null, twist: join?.with === 'screw' && TWIST.includes(hand) && !!w.tip }); }); s = mine.at(-1).sit + 0.15;
        const all2 = [...fixed, ...bunch]; for (const r of mine) { s += r === mine[0] ? 0.4 : 0.5; r.go = s; s += time; r.push = s; const w = r.way, m = final(r.id), part = by[r.id].part, walls = solids(all2, r.id), c = apply(m, by[r.id].mid), top = w.at ?? add(c, mul(r.dir, Math.max(...corners(part, m).map((q) => dot(q, r.dir))) - dot(c, r.dir))), tip = w.tip, job = { kind: hand, a: r.go, b: r.push, n: r.dir, d: tip?.d ?? Math.min(...part.box[1].map((v, k) => v - part.box[0][k])), run: r };
          const long = { screwdriver: 1.7, flat: 1.7, drill: 4 }[hand], wide = (k) => Math.max(3, Math.min(13, job.d * k));
          if (hand === 'wrench') { job.p = add(top, mul(r.dir, -(tip ? Math.min(tip.head, tip.d * 0.4) : 0) / 2)); job.x = roomy(walls, job.p, r.dir, job.d * 1.3, job.d * 8); }
          else if (hand === 'mallet') { job.p = top; job.x = roomy(walls, add(top, mul(r.dir, 14 * real)), r.dir, 4, 90 * real); job.d = 20 * real; }
          else if (hand === 'pliers' || hand === 'tweezers') { const x = turn(m, [1, 0, 0]), y = turn(m, [0, 1, 0]), z = turn(m, [0, 0, 1]), size = part.box[1].map((v, k) => v - part.box[0][k]), [w2, dir2] = [[size[0], x], [size[1], y], [size[2], z]].filter(([, v]) => Math.abs(dot(v, r.dir)) < 0.5).sort((p, q) => p[0] - q[0])[0]; job.x = dir2; job.gap = w2; const deep2 = Math.max(...corners(part, m).map((q) => dot(q, r.dir))) - Math.min(...corners(part, m).map((q) => dot(q, r.dir))); job.p = add(top, mul(r.dir, -Math.min(deep2 * 0.6, 14 * real))); }
          else { const x = turn(m, [1, 0, 0]); job.x = Math.abs(dot(x, r.dir)) > 0.9 ? turn(m, [0, 1, 0]) : x; job.p = add(top, mul(r.dir, -(tip?.deep && tip.deep < tip.long * 0.95 ? tip.deep : hand === 'iron' && tip ? Math.min(tip.long * 0.5, 4) : 0)));
            if (long || hand === 'hex') { const shaft = above(walls, top, r.dir, [job.d * 0.3]); if (shaft > 0) stuck.push({ step: step.title, part: r.id, tool: hand }); job.reach = above(walls, top, r.dir, hand === 'hex' ? [job.d, job.d * 3, job.d * 6] : hand === 'drill' ? [6 * real, 22 * real] : [wide(long)]) + 3; } }
          works.push(job); runs.push(r); }
        s += 0.3;
      } else { const push = 0.55; bunch.forEach((id, k) => { const a = s + k * lag, near = a + 0.7; runs.push({ id, a, near, sit: near, go: near, push: near + push, dig: ways[id].far, dir: ways[id].dir, far: ways[id].far, worked, glue }); }); s += (bunch.length - 1) * lag + 0.7 + push; }
      if (glue) { glue.end = s; } if (join) { runs.at(-1).hold = [s, s + (wet ? 1 : 0.35)]; s = runs.at(-1).hold[1]; } fixed.push(...bunch);
    }
    for (const [id, lead] of Object.entries(ride)) { const r = { ...runs.find((q) => q.id === lead), hold: null, glue: null }; runs.push({ ...r, id, lead, twist: false }); }
    // Things already joined turn and travel as one, about their shared middle.
    const hub = {}; for (const i of all) hub[i.id] = [...group[i.id]].length > 1 ? box([...group[i.id]], rest).mid : apply(i.rest, i.mid); const undo = Object.fromEntries(all.map((i) => [i.id, invert(i.rest)])), glide = (id, a, b, e, lift) => (e <= 0 ? a : e >= 1 ? b : compose(blend(compose(a, undo[id]), compose(b, undo[id]), e, hub[id], lift), by[id].rest));
    // Cables: each is plugged in at one end, led along its way, and plugged in at the other. Ties close once everything in them is there.
    const settled = (id) => (adds.includes(id) ? final(id) : set[id]), rested = Object.fromEntries(all.map((i) => [i.id, settled(i.id)])), leads = []; if (runs.length && cabling.length) s += 0.35;
    const here2 = [...new Set([...here, ...adds])], around = solids(here2);
    for (const w of cabling) {
      const c = course(w, rested), l = { w, c, a: s, bare: {} }; s += 0.2; const at4 = (e, side, i2) => add(side.mouth, mul(side.across, e.offs?.[i2] ?? (i2 - (w.cores.length - 1) / 2) * w.gauge));
      // One end: strip it, crimp what goes on it, put it in, then fasten each core.
      const finish = (e, key) => {
        const side = c[key], out = course(w, rested, { pull: { a: key === 'A' ? PULL : 0, b: key === 'B' ? PULL : 0 } })[key], kinds = e.loose || e.raw ? [] : ['tab', 'ferrule'].includes(e.plug) ? ['stripper', 'crimper'] : e.plug === 'bare' ? ['stripper'] : [], spot = add(out.mouth, mul(out.out, PLUGS[e.plug].len * 0.5)), ways2 = [[0, 0, 1], out.across, mul(out.across, -1), [0, 0, 1].map((v, k) => v + out.across[k]), [0, 0, 1].map((v, k) => v - out.across[k])].map((v) => add(v, mul(out.out, -dot(v, out.out)))).filter((v) => Math.hypot(...v) > 0.3), n2 = clearest(around, spot, ways2, 130 * real);
        kinds.forEach((kind, k) => { s += k ? 0.55 : 0.35; works.push({ kind, a: s, b: (s += 0.8), p: spot, n: n2, x: cross(out.out, n2), gap: kind === 'crimper' ? Math.max(1.2, PLUGS[e.plug].d) : w.gauge }); if (kind === 'stripper') l.bare[key] = s - 0.1; }); if (kinds.length) s += 0.35;
        l[`in${key}`] = s; s += PLUGS[e.plug].len ? 0.5 : 0.05; l[`done${key}`] = s; if (e.fix === 'plug' || e.loose) return;
        w.cores.forEach((_, i2) => { s += i2 ? 0.5 : 0.4; const p = at4(e, side, i2); if (e.fix === 'screw') { const m = rested[e.inst], n = e.drive ? turn(m, e.drive.out) : clearest(around, p, [[0, 0, 1], side.across, mul(side.across, -1)], 90 * real), q = e.drive ? add(apply(m, e.drive.at), mul(side.across, e.offs?.[i2] ?? 0)) : p, d = e.drive?.d ?? 3; works.push({ kind: 'flat', a: s, b: (s += 1.1), p: q, n, x: side.across, d, reach: above(around, add(q, mul(n, 1.5)), n, [Math.max(3, d * 1.7)]) + 3, say: FIX.screw, turns: 1.5 }); }
          else { const n = clearest(around, p, [[0, 0, 1.2], [0, 0, 1], side.across, mul(side.across, -1)].map((v) => add(unit(add(v, mul(side.out, -dot(v, side.out)))), mul(side.out, 0.45))), 150 * real); works.push({ kind: 'iron', a: s, b: (s += 1.2), p, n, x: sideOf(n), say: FIX.solder, wire: unit(add(mul(n, 0.5), mul(cross(n, side.out), 1))) }); } }); s += 0.35;
      };
      finish(w.a, 'A'); l.go = s; s += Math.max(1, Math.min(2.6, 0.6 + (c.length / span) * 0.9)); l.there = s; finish(w.b, 'B'); l.end = s; s += 0.3; leads.push(l);
    }
    const after = new Set([...plugged, ...cabling.map((w) => w.id)]), ties = guides.filter((g) => g.tie && g.count && !tied.has(g.id) && wires.filter((w) => w.via.some((v) => v.guide === g.id)).every((w) => after.has(w.id))).map((g) => { const m = g.on ? rested[g.on] : null, o = m ? turn(m, g.out) : g.out, x = m ? turn(m, g.side) : g.side, t = { g, a: s, b: s + 1.5, p: m ? apply(m, g.at) : g.at }, tail = add(t.p, add(mul(x, Math.max(3, g.wide) / 2 - 0.5), mul(o, 1.7 + 2.9))); works.push({ kind: 'cutters', a: s + 0.75, b: s + 1.35, p: tail, n: clearest(around, tail, [x, add(x, mul(cross(x, o), 0.8)), add(x, mul(cross(x, o), -0.8)), cross(x, o), mul(cross(x, o), -1)], 130 * real), gap: 0, say: 'Pull tight and trim', tail: o }); { const w3 = works.at(-1); w3.x = cross(o, w3.n); } s += 1.6; return t; }), old = [...plugged], bound = [...tied];
    // Places the design names for a tool: a hole to drill, a clamp, a joint to solder.
    for (const v of list(step.spots)) { const on = v.on ? ids(v.on)[0] : null; if (v.on && !on) throw new Error(`Step "${step.title}": a spot is on "${v.on}", which is not a part.`); if (!hand) throw new Error(`Step "${step.title}" has spots, so say its tool.`); const m = on ? rested[on] : IDENTITY, p = apply(m, v.at), n = unit(turn(m, v.out ?? [0, 0, 1])), d = v.d ?? 3, swing = ['mallet', 'wrench'].includes(hand), jaw = ['pliers', 'cutters', 'crimper', 'stripper', 'tweezers'].includes(hand); s += 0.5; works.push({ kind: hand, a: s, b: (s += hand === 'clamp' ? 1.6 : 1.3), p, n, d: hand === 'mallet' ? 20 * real : d, deep: v.depth ?? 0, x: v.across ? unit(turn(m, v.across)) : swing || jaw || hand === 'clamp' ? roomy(around, add(p, mul(n, swing ? 6 : 2)), n, 4, 80 * real) : sideOf(n), gap: v.wide ?? 0, reach: above(around, p, n, [Math.max(4, d * 1.7)]) + 3, ...(hand === 'clamp' && grips(around, p, n)) }); s += 0.35; }
    if (hand === 'clamp' && runs.length && !list(step.spots).length) { const r = runs.filter((q) => !q.lead).at(-1), m = final(r.id), c = apply(m, by[r.id].mid), p = add(c, mul(r.dir, Math.max(...corners(by[r.id].part, m).map((q) => dot(q, r.dir))) - dot(c, r.dir))); s += 0.4; const g = grips(around, p, r.dir); works.push({ kind: 'clamp', a: s, b: (s += 1.6), p, n: r.dir, ...g, stay: true }); }
    works.sort((a, b) => a.a - b.a); for (const j of works) if (j.reach) j.reach = Math.max(...works.filter((x) => x.kind === j.kind).map((x) => x.reach ?? 0)); const run = Object.fromEntries(runs.map((r) => [r.id, r])), length = Math.max(1.6, s + 0.7), end = { ...set }; for (const id of adds) end[id] = final(id); const from = { ...start }; if (fly) Object.assign(from, off);
    // A part whose straight way to its place crosses the work goes over the top instead.
    const hop = {}; for (const r of runs) { const p = apply(set[r.id], by[r.id].mid), o = apply(end[r.id], by[r.id].mid).map((v, k) => v + r.dir[k] * r.far), w = here.length ? box(here, final) : null, s2 = boxOf(corners(by[r.id].part, set[r.id])).size, inside = (e) => [0, 1].every((k) => { const v = p[k] + (o[k] - p[k]) * e; return v > w.lo[k] - s2[k] / 2 && v < w.hi[k] + s2[k] / 2; }); hop[r.id] = w && [0.3, 0.4, 0.5, 0.6, 0.7].some(inside) ? Math.max(span * 0.1, (w.hi[2] - Math.min(p[2], o[2]) + s2[2] / 2) * 1.12) : span * 0.1; }
    const place = (id, q) => {
      const i = by[id], e = smooth(over(q, 0, ready)), m = glide(id, from[id], set[id], e, (from[id] !== set[id] && moved) || fly ? span * (fly ? 0.3 : 0.12) : 0), r = run[id]; if (!r || q <= r.a) return m; const F = end[id], out = compose(translation(r.dir.map((v) => v * r.far)), F);
      if (q < r.near) return glide(id, set[id], out, smooth(over(q, r.a, r.near)), hop[r.lead ?? id] ?? span * 0.1); if (q >= r.push) return F; const slot = (d) => compose(translation(mul(r.dir, d)), F);
      if (!r.way) { const p = over(q, r.near, r.push); return slot(r.far * (1 - smooth(p))); } const w = working(hand, over(q, r.go, r.push)), out2 = q < r.go ? r.far + (r.dig - r.far) * smooth(over(q, r.near, r.sit)) : r.dig * w.left; if (!r.twist) return slot(out2);
      const m2 = slot(out2), c = apply(m2, r.way.tip.at); return compose(translation(c), compose(rotation(r.dir, w.angle), compose(translation(mul(c, -1)), m2)));
    };
    const area = together.length ? box(together, final) : spread, arriving = runs.length ? boxOf([area.lo, area.hi, ...runs.flatMap((r) => [...corners(by[r.id].part, set[r.id]), ...corners(by[r.id].part, compose(translation(r.dir.map((v) => v * r.far)), end[r.id]))])]) : area, shots = [{ s: 0, box: idle ? spread : arriving, tight: 1.12 }];
    for (const g of new Set(runs.map((r) => r.glue).filter(Boolean))) { const near = boxOf(g.beads.map((x) => x.p)), grow = Math.max(span * 0.16, Math.max(...near.size) * 0.12); shots.push({ s: g.a - 0.15, face: g.beads[0]?.n, box: { ...boxOf([near.lo.map((v) => v - grow), near.hi.map((v) => v + grow)]) }, tight: 1.15 }, { s: g.b, box: boxOf([area.lo, area.hi, ...runs.filter((r) => r.glue === g).flatMap((r) => corners(by[r.id].part, compose(translation(r.dir.map((v) => v * r.far)), end[r.id])))]), tight: 1.12 }); }
    { const bits = hand && !wet ? runs.filter((r) => r.way && !r.lead) : []; if (bits.length) { const near = box(bits.map((r) => r.id), final), room = Math.max(span * 0.11, Math.max(...near.size) * 0.15); shots.push({ s: bits[0].sit - 0.1, face: bits[0].dir, box: boxOf([near.lo.map((v) => v - room), near.hi.map((v) => v + room)]), tight: 1.15 }); } }
    if (runs.length) shots.push({ s: runs.at(-1).push, box: area, tight: 1.25 });
    for (const l of leads) { const b2 = boxOf([...l.c.points, l.c.A.mouth, l.c.B.mouth]), room = Math.max(span * 0.09, 14), was = shots.at(-1), near = boxOf([b2.lo.map((v) => v - room), b2.hi.map((v) => v + room)]); if (!was.cable || Math.hypot(...was.box.mid.map((v, k) => v - near.mid[k])) > span * 0.12 || Math.max(...near.size) > Math.max(...was.box.size) * 1.25 || Math.max(...near.size) < Math.max(...was.box.size) * 0.7) shots.push({ s: l.a, box: near, tight: 1.12, cable: true }); }
    if (ties.length) { const pad2 = span * 0.18; shots.push({ s: ties[0].a, box: boxOf(ties.flatMap((t) => [t.p.map((v) => v - pad2), t.p.map((v) => v + pad2)])), tight: 1.15 }); } if (leads.length) shots.push({ s: length - 0.5, box: area, tight: 1.2 }); if (step.view) for (const q of shots) q.from = step.view;
    slow({ kind: 'step', works, step: n, tool: hand, wires: leads.map((l) => ({ id: l.w.id, label: l.w.label, t: l.a })), title: step.title ?? `Step ${n + 1}`, text: step.text ?? '', join, guessed: !!step.guessed, length, still: length, shots, adds, here: at,
      state(q) {
        const M = {}; for (const i of all) M[i.id] = place(i.id, q); const beads = [], tags = []; let tool = null;
        for (const g of new Set(runs.map((r) => r.glue).filter(Boolean))) if (q > g.a && q < g.end + 0.12) { const n2 = Math.ceil(over(q, g.a, g.b) * g.beads.length), squash = 1 - over(q, g.end - 0.1, g.end + 0.1); for (let x = 0; x < n2; x++) beads.push({ ...g.beads[x], size: g.size * squash }); if (q < g.b && n2) { const b2 = g.beads[n2 - 1]; tool = { kind: join.with, p: b2.p, n: b2.n, x: g.x }; tags.push({ p: b2.p, text: join.name ?? { glue: 'Glue', epoxy: 'Epoxy' }[join.with] }); } }
        for (const r of runs) {
          if (r.hold && q > r.push - 0.12 && q < r.hold[1] + 0.3) tags.push({ p: apply(M[r.id], by[r.id].mid), text: join.hold ? `Hold for ${join.hold}` : { glue: 'Press and hold', epoxy: 'Press together', screw: 'Tight, not forced', press: 'Press home', snap: 'Click', slide: 'Slides in', heat: 'Let it cool' }[join.with], done: true }); }
        const cables = Object.fromEntries(old.map((id) => [id, { e: 1, a: 0, b: 0 }])), bands = Object.fromEntries(bound.map((id) => [id, 2])); let card = null;
        for (const l of leads) { if (q < l.a) continue; const { w, c } = l, e = smooth(over(q, l.go, l.there)), out = (k) => (PLUGS[w[k.toLowerCase()].plug].len ? PULL * (1 - smooth(over(q, l[`in${k}`], l[`done${k}`]))) : 0); cables[w.id] = { e: Math.max(0.22 * over(q, l.a, l.a + 0.2), e, 0.02), a: out('A'), b: w.b.loose ? 0 : out('B'), hide: [q < (l.bare.A ?? 0), q < (l.bare.B ?? 0)] }; if (q > l.end + 0.3) continue; card = w.id;
          if (works.some((x) => x.say && q > x.a - 0.1 && q < x.b)) continue; const head = c.points[Math.min(c.points.length - 1, Math.round(e * (c.points.length - 1)))]; if (q < l.go) tags.push({ p: c.A.p, text: w.a.label, done: q > l.doneA }); else if (q < l.there) tags.push({ p: head, text: w.label }); else tags.push({ p: c.B.mouth, text: w.b.label, done: q > l.doneB }); }
        for (const t of ties) if (q > t.a) bands[t.g.id] = over(q, t.a, t.a + 0.6) + (q > t.a + 1.15 ? 1 : 0);
        const hold = holding(works, q); if (hold) { tool = hold; if (hold.say) tags.push({ p: hold.spot, text: hold.say }); }
        if (join?.cure && q > length - 0.5) tags.splice(0, 9, { p: area.mid, text: `Leave it for ${join.cure}`, done: true });
        return { at: M, show: all.map((i) => i.id), grow: null, beads, tool, tags, wires: cables, ties: bands, card, clear: clearly };
      } });
    for (const id of adds) done.add(id); for (const id of here) done.add(id); for (const w of cabling) plugged.add(w.id); for (const t of ties) tied.add(t.g.id); if (adds.length) { const one = new Set(together.flatMap((id) => [...group[id]])); for (const id of one) group[id] = one; } before = end;
  });
  function grips(walls, p, n) { let best = null; const x = sideOf(n), y = cross(n, x); for (let i = 0; i < 16; i++) { const a = (i / 16) * 2 * Math.PI, w = add(mul(x, Math.cos(a)), mul(y, Math.sin(a))), throat = Math.max(0, ...hits(walls, add(p, mul(n, -0.5)), w)) - w[2] * 1e-3; if (!best || throat < best.throat) best = { x: w, throat }; } return { x: best.x, throat: best.throat + 5 * real, thick: Math.max(2, ...hits(walls, add(p, mul(n, 0.5)), mul(n, -1)).map((t) => t - 0.5)) }; }
  const total = t0, find = (t) => { let k = scenes.length - 1; while (k > 0 && t < scenes[k].t0 - 1e-9) k--; return k; };
  return { scenes, stuck, idle: nothing, total, bench, bed, z: z0, span, size: layout.printer.size, guessed: !written.length && steps.length > 0, find,
    at(t) { const k = find(Math.max(0, Math.min(total, t))), sc = scenes[k], s = Math.max(0, Math.min(sc.length, t - sc.t0)); let shot = 0; sc.shots.forEach((x, n) => { if (s >= x.s - 1e-6) shot = n; }); return { scene: k, s, shot: sc.shots[shot], shotId: `${k}.${shot}`, ...sc.state(s) }; } };
}
