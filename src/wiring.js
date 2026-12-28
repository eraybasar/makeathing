// Electronics: what plugs into what, the way each cable takes, how long it must be, and what somebody forgot.
// Browser-safe. A cable is worked out from where its parts are right now, so it follows a moving joint.
import { add, apply, cross, dot, invert, len, mul, pose, sub, turn, unit } from './math.js';

const list = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]), many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const isPoint = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite), up = [0, 0, 1];
/** Plugs, in mm: len along the cable, d thick, w wide (or by pin count), what they look like, how they are fixed. */
export const PLUGS = {
  dupont: { len: 14, d: 2.6, color: '#23292b', name: 'push-on plug' }, jst: { len: 8, d: 5, extra: 3, color: '#f0ede2', name: 'JST plug' }, usb: { len: 17, w: 11, d: 7, color: '#2b3133', name: 'USB plug' },
  barrel: { len: 20, w: 9.5, d: 9.5, round: true, color: '#23292b', name: 'barrel plug' }, tab: { len: 13, w: 6, d: 3.6, color: '#c8402f', name: 'push-on spade terminal' }, ferrule: { len: 7, w: 2.6, d: 2.6, round: true, color: '#c9ced0', name: 'bare end' }, bare: { len: 4, w: 1.4, d: 1.4, round: true, color: '#c98b4a', name: 'bare end' }, none: { len: 0, w: 0, d: 0, name: 'fixed lead' },
};
export const FIX = { plug: 'Push it on', screw: 'Tighten the screw', solder: 'Solder it' };
const GND = /^(gnd|ground|-|−|0v|com|v-|b-)$/i, HOT = /^(v|\+|b\+|bat|vcc|vdd|vin|vbus|\d+(\.\d+)?v)/i;
const REST = ['#e0a92e', '#3f7fc4', '#3f9a5f', '#8a5fb5', '#e8e6de', '#8b9396'];
export function coreColor(pin, i = 0) { const p = String(pin); return GND.test(p) ? '#2a2d2f' : /^3v3|^3\.3v/i.test(p) ? '#e07a2f' : HOT.test(p) ? '#cf3b2c' : /sda|^dat/i.test(p) ? '#3f7fc4' : /scl|clk/i.test(p) ? '#e3c13a' : /sig|pwm|^ch\d|^in\d?$|^d\d/i.test(p) ? '#e6962c' : REST[i % REST.length]; }

/* ---------- reading a design's wires ---------- */
export function readParts(made, parts) {
  for (const p of parts) {
    const s = made.parts[p.id]; if (s.ports && typeof s.ports !== 'object') throw new Error(`${p.id}: ports is { name: { at, out, pins } }.`); p.ports = {};
    for (const [n, q] of Object.entries(s.ports ?? {})) { if (!isPoint(q.at) || !isPoint(q.out)) throw new Error(`${p.id}.${n}: a port needs at: [x, y, z] and out: [x, y, z], the way its cable leaves, in the part's own axes.`); if (!list(q.pins).length) throw new Error(`${p.id}.${n}: say its pins, such as pins: ['GND', '5V', 'SIG'].`); const plug = q.plug ?? 'dupont'; if (!PLUGS[plug]) throw new Error(`${p.id}.${n}: plug is ${Object.keys(PLUGS).join(', ')}.`); const fix = q.fix ?? 'plug'; if (!FIX[fix]) throw new Error(`${p.id}.${n}: fix is ${Object.keys(FIX).join(', ')}.`);
      p.ports[n] = { at: q.at, out: unit(q.out), across: q.across ? unit(q.across) : null, pins: list(q.pins).map(String), plug, fix, tail: q.tail ?? null, drive: q.drive ? { at: q.drive.at, out: unit(q.drive.out), d: q.drive.d ?? 3 } : null, needs: q.needs ?? null, pitch: q.pitch ?? (plug === 'dupont' ? 2.54 : null), optional: !!q.optional, label: q.label ?? n, carries: q.carries ?? null }; }
    p.gives = s.gives ?? null; p.takes = s.takes ?? null; p.bridges = s.bridges ?? []; p.plain = s.electric === false; p.comes = s.comesWith ?? null; p.nominal = !!s.nominal; p.bites = !!s.bites; p.shank = s.shank ?? null; p.toggle = s.toggle ?? null; p.lamp = s.lamp ? { color: s.lamp.color ?? '#fff1dc', at: s.lamp.at ?? [0, 0, 0], out: unit(s.lamp.out ?? up), bright: s.lamp.bright ?? 1 } : null; if (p.lamp && !(isPoint(p.lamp.at) && isPoint(p.lamp.out))) throw new Error(`${p.id}: lamp is { color, at: [x, y, z], out: [x, y, z] }.`); p.drive = s.drive ? { at: s.drive.at, out: unit(s.drive.out), dig: s.drive.dig } : null;
  }
}
export function readWires(made, parts, instances, joints) {
  const partOf = (id) => parts.find((p) => p.id === id), at = Object.fromEntries(instances.map((i) => [i.id, i.matrix])), guides = {}, inst = (name, who) => { const i = instances.find((q) => q.id === name) ?? instances.find((q) => q.part === name && partOf(name).count === 1); if (!i) throw new Error(`${who}: "${name}" is not a part${partOf(name) ? `, or it is there ${partOf(name).count} times: say which, such as ${name}#1` : ''}.`); return i.id; };
  for (const [id, g] of Object.entries(made.guides ?? {})) { if (!isPoint(g.at)) throw new Error(`Guide "${id}" needs at: [x, y, z].`); guides[id] = { id, on: g.on ? inst(g.on, `Guide "${id}"`) : null, at: g.at, out: unit(g.out ?? up), along: g.along ? unit(g.along) : null, tie: !!g.tie, grip: g.grip ?? 0, users: [] }; }
  const end = (e, id, side) => {
    if (typeof e === 'object' && e) { if (!isPoint(e.at)) throw new Error(`Wire "${id}": a loose end needs at: [x, y, z].`); return { loose: true, at: e.at, out: unit(e.out ?? up), label: e.label ?? 'outside', plug: 'none', fix: 'plug', pins: null }; }
    const [who, port] = String(e ?? '').split('.'), i = inst(who, `Wire "${id}" (${side})`), p = partOf(instances.find((q) => q.id === i).part), q = p.ports[port]; if (!q) throw new Error(`Wire "${id}": ${p.id} has no port "${port}". It has: ${Object.keys(p.ports).join(', ') || 'none'}.`); return { inst: i, part: p.id, port, ...q, label: `${p.label}${Object.keys(p.ports).length > 1 ? `, ${q.label}` : ''}` };
  };
  const wires = Object.entries(made.wires ?? {}).map(([id, w]) => {
    const a = end(w.from, id, 'from'), b = end(w.to, id, 'to'); if (w.legs) for (const e of [a, b]) { e.raw = true; if (e.plug !== 'none') e.plug = 'bare'; } const pa = a.pins ?? b.pins, pb = b.pins ?? a.pins; if (!pa) throw new Error(`Wire "${id}" is loose at both ends.`); let cores;
    if (w.pins) { cores = Object.entries(w.pins); for (const [x, y] of cores) { if (!pa.includes(x)) throw new Error(`Wire "${id}": ${w.from} has no pin ${x}. It has ${pa.join(', ')}.`); if (!pb.includes(y)) throw new Error(`Wire "${id}": ${w.to} has no pin ${y}. It has ${pb.join(', ')}.`); } }
    else if (pa.every((x) => pb.includes(x))) cores = pa.map((x) => [x, x]); else if (pa.length === pb.length) cores = pa.map((x, i) => [x, pb[i]]); else throw new Error(`Wire "${id}": ${w.from} has ${pa.join(', ')} and ${w.to} has ${pb.join(', ')}. Say which goes where: pins: { ${pa[0]}: '${pb[0]}', … }.`);
    const thick = w.gauge ?? (w.sheath ? 1.6 : cores.length > 2 || a.plug === 'dupont' ? 1.25 : 1.9), sheath = w.sheath ? { d: w.sheath === true ? thick * (cores.length > 2 ? 2.8 : 2.4) : w.sheath, color: w.color ?? '#2b3133' } : null;
    const via = list(w.via).map((v) => { if (typeof v === 'string') { const g = guides[v]; if (!g) throw new Error(`Wire "${id}" goes via "${v}", which is not a guide. Guides: ${Object.keys(guides).join(', ') || 'none'}.`); g.users.push(id); return { guide: v, on: g.on, at: g.at, out: g.out, tie: g.tie }; } const q = isPoint(v) ? { at: v } : v; if (!isPoint(q?.at)) throw new Error(`Wire "${id}": via holds guide names, [x, y, z], or { on: 'part', at: [x, y, z], out }.`); return { on: q.on ? inst(q.on, `Wire "${id}"`) : null, at: q.at, out: unit(q.out ?? up), tie: !!q.tie }; });
    // A plug sits on the pins it uses: one block for neighbours, single ones for pins further apart.
    for (const [e, k] of [[a, 0], [b, 1]]) { const used = cores.map((c) => (e.pins ?? pa).indexOf(c[k])); e.used = used; e.offs = null; if (!e.pitch || !e.pins) continue; const n = e.pins.length, x = used.map((u) => (u - (n - 1) / 2) * e.pitch), mid = (Math.min(...x) + Math.max(...x)) / 2, side = e.across ?? acrossOf(e.out); e.across = side; e.at = add(e.at, mul(side, mid)); if (e.drive) e.drive = { ...e.drive, at: add(e.drive.at, mul(side, mid)) }; e.offs = x.map((v) => v - mid); }
    return { id, label: w.label ?? id.replace(/[_-]/g, ' '), a, b, via, gauge: thick, sheath, buy: w.buy ?? null, note: w.note ?? '', wide: sheath ? sheath.d : cores.length * thick, cores: cores.map(([x, y], i) => ({ from: x, to: y, color: list(w.colors)[i] ?? coreColor([x, y].find((p) => /sda|scl/i.test(p)) ?? (GND.test(y) || HOT.test(y) ? y : x), i), swap: pb.indexOf(y) })) };
  });
  // Cables that share a guide lie side by side in it, not inside each other.
  for (const g of Object.values(guides)) {
    const mine = wires.filter((w) => g.users.includes(w.id)); g.wide = mine.reduce((s, w) => s + w.wide + 0.4, 0); if (!mine.length) continue; let side = g.along ? unit(cross(g.out, g.along)) : null;
    if (!side) { const w = mine[0], k = w.via.findIndex((v) => v.guide === g.id), here = (v) => (v.on ?? v.inst ? apply(at[v.on ?? v.inst], v.at) : v.at), before = here(k ? w.via[k - 1] : w.a), after = here(w.via[k + 1] ?? w.b), way = sub(after, before), local = g.on ? turn(invert(at[g.on]), way) : way; side = cross(g.out, local); side = len(side) < 1e-6 ? unit(cross(g.out, Math.abs(g.out[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0])) : unit(side); }
    g.side = side; let x = -g.wide / 2; for (const w of mine) { const v = w.via.find((q) => q.guide === g.id); v.at = add(g.at, mul(side, x + w.wide / 2)); v.side = side; x += w.wide + 0.4; }
  }
  // A point given in the open belongs to the body the cable is fixed to, so it goes along when the whole thing is moved.
  const still = (w) => [w.a, w.b].map((e) => e.inst).find((q) => q && !instances.find((i) => i.id === q).joint), hold = (o, q) => { const m = invert(at[q]); o.at = apply(m, o.at); o.out = turn(m, o.out); if (o.side) o.side = turn(m, o.side); o.on = q; };
  for (const w of wires) { const q = still(w); if (q) for (const v of w.via) if (!v.on) hold(v, q); }
  for (const g of Object.values(guides)) { const w = !g.on && wires.find((x) => g.users.includes(x.id)), q = w && still(w); if (q) hold(g, q); }
  const design = { instances, joints }; for (const w of wires) measure(w, design);
  return { wires, guides: Object.values(guides).map(({ users, along, ...g }) => ({ ...g, count: users.length })) };
}

/* ---------- the way a cable takes ---------- */
const plugOf = (e) => PLUGS[e.plug], put = (m, p) => (m ? apply(m, p) : p), aim = (m, v) => (m ? turn(m, v) : v), flat = (v, t) => { const q = sub(v, mul(t, dot(v, t))); return len(q) < 1e-6 ? null : unit(q); };
const acrossOf = (out) => unit(cross(out, Math.abs(out[2]) > 0.9 ? [0, 1, 0] : up));
function anchors(w, M, pull = {}) {
  const of = (e, off) => { const m = e.inst ? M[e.inst] : null, out = aim(m, e.out), across = aim(m, e.across ?? acrossOf(e.out)), mouth = add(put(m, e.at), mul(out, off)), p = add(mouth, mul(out, plugOf(e).len)); return { p, mouth, out, across, stub: add(p, mul(out, Math.max(2.5, w.wide * 0.8))) }; };
  const A = of(w.a, pull.a ?? 0), B = of(w.b, pull.b ?? 0), mid = w.via.map((v) => { const m = v.on ? M[v.on] : null; return { p: put(m, v.at), out: aim(m, v.out), across: v.side ? aim(m, v.side) : null, on: v.on }; });
  return { A, B, stops: [{ p: A.p, t: A.out, across: A.across, out: A.out, on: w.a.inst }, { p: A.stub, t: A.out, out: A.out, on: w.a.inst }, ...mid, { p: B.stub, t: mul(B.out, -1), out: B.out, on: w.b.inst }, { p: B.p, t: mul(B.out, -1), across: B.across, out: B.out, on: w.b.inst }] };
}
/** Centre line, frame and length. pull: how far each plug is still out of its socket. */
export function course(w, M, { pull, step = 3 } = {}) {
  const { A, B, stops: S } = anchors(w, M, pull), points = [], sides = [], n = S.length;
  S.forEach((s, k) => { if (s.t) return; const t = sub(S[k + 1].p, S[k - 1].p), l = flat(t, s.out); s.t = l && dot(l, t) > 0.2 * len(t) ? l : unit(t); });
  let side = flat(S[0].across, S[0].t), length = 0; const stopAt = [];
  for (let k = 0; k + 1 < n; k++) {
    const a = S[k], b = S[k + 1], d = len(sub(b.p, a.p)), want = w.spans?.[k] ?? 0, L = Math.max(0, want - d), grip = Math.min(d * 0.9, 34 + d * 0.12), count = Math.max(2, Math.min(step < 2 ? 200 : 60, Math.ceil(Math.max(d, want) / step))), chord = unit(sub(b.p, a.p));
    // Slack a joint will need later hangs as a loop, out and away from what it runs along.
    const loop = L > 0.5 ? flat(add(a.out, add(b.out, [0, 0, 0.05])), chord) ?? acrossOf(chord) : null, at = (u, high) => { const u2 = u * u, u3 = u2 * u, h = [2 * u3 - 3 * u2 + 1, u3 - 2 * u2 + u, -2 * u3 + 3 * u2, u3 - u2], hang = high * 16 * u2 * (1 - u) ** 2; return [0, 1, 2].map((x) => h[0] * a.p[x] + h[1] * a.t[x] * grip + h[2] * b.p[x] + h[3] * b.t[x] * grip + (loop ? loop[x] * hang : 0)); }, from = points.length;
    let high = 0; if (loop) { const long = (v) => { let sum = 0, was = at(0, v); for (let i = 1; i <= count; i++) { const q = at(i / count, v); sum += len(sub(q, was)); was = q; } return sum; }; let lo = 0, hi = want; for (let i = 0; i < 12; i++) { high = (lo + hi) / 2; if (long(high) < want) lo = high; else hi = high; } }
    for (let i = k ? 1 : 0; i <= count; i++) points.push(at(i / count, high));
    // Carry the flat of the cable along, then spread the twist it still needs over this stretch.
    const first = Math.max(1, from), run = []; for (let i = first; i < points.length; i++) { const t = unit(sub(points[i], points[i - 1])); side = flat(side, t) ?? acrossOf(t); run.push([t, side]); length += len(sub(points[i], points[i - 1])); }
    if (b.across && run.length) { const [t, s] = run.at(-1); let goal = flat(b.across, t); if (goal) { if (k + 2 < n && dot(goal, s) < 0) goal = mul(goal, -1); const angle = Math.atan2(dot(cross(s, goal), t), dot(s, goal)); run.forEach((r, i) => { const x = angle * ((i + 1) / run.length), [tt, ss] = r; r[1] = add(mul(ss, Math.cos(x)), mul(cross(tt, ss), Math.sin(x))); }); side = run.at(-1)[1]; } }
    if (!k) sides.push(run[0]?.[1] ?? side); for (const r of run) sides.push(r[1]); stopAt.push(length);
  }
  return { points, sides, length, stopAt, A, B };
}
/** How long each stretch between two things on different joints has to be, over everything the joints can do. */
function measure(w, design) {
  const owner = (id) => (id ? design.instances.find((i) => i.id === id)?.joint ?? null : null), chain = (j) => { const o = []; for (let q = j; q; q = design.joints.find((x) => x.id === q)?.on) o.push(q); return o; };
  const rest = pose(design), S = anchors(w, rest).stops, used = new Set(); w.spans = S.slice(1).map(() => 0); w.crosses = [];
  S.slice(1).forEach((b, k) => { const x = chain(owner(S[k].on)), y = chain(owner(b.on)), between = [...x.filter((j) => !y.includes(j)), ...y.filter((j) => !x.includes(j))]; if (!between.length) return; for (const j of between) used.add(j);
    let poses = [{}]; for (const id of between.slice(0, 3)) { const j = design.joints.find((q) => q.id === id); if (j.follows) continue; const [lo, hi] = j.range ?? (j.type === 'hinge' ? [-180, 180] : [0, 0]); poses = poses.flatMap((p) => [0, 0.25, 0.5, 0.75, 1].map((e) => ({ ...p, [id]: lo + (hi - lo) * e }))); }
    let far = 0; for (const p of poses) { const s = anchors(w, pose(design, p)).stops; far = Math.max(far, len(sub(s[k + 1].p, s[k].p))); } w.spans[k] = far * 1.12 + 4; });
  w.crosses = [...used]; w.length = course(w, rest).length + plugOf(w.a).len + plugOf(w.b).len;
}

/* ---------- drawing ---------- */
/** One round tube as a mesh. reveal is handled by the viewer: rings come in order. */
export function tube(points, r, sides = 7) {
  const n = points.length, P = new Float32Array(n * sides * 3), N = new Float32Array(n * sides * 3), I = new Uint32Array((n - 1) * sides * 6); let u = null;
  for (let i = 0; i < n; i++) { const t = unit(sub(points[Math.min(n - 1, i + 1)], points[Math.max(0, i - 1)])); u = (u && flat(u, t)) ?? acrossOf(t); const v = cross(t, u); for (let s = 0; s < sides; s++) { const a = (s / sides) * 2 * Math.PI, c = Math.cos(a), d = Math.sin(a), o = (i * sides + s) * 3; for (let k = 0; k < 3; k++) { N[o + k] = u[k] * c + v[k] * d; P[o + k] = points[i][k] + N[o + k] * r; } } }
  let q = 0; for (let i = 0; i + 1 < n; i++) for (let s = 0; s < sides; s++) { const a = i * sides + s, b = i * sides + ((s + 1) % sides), c = a + sides, d = b + sides; I.set([a, b, c, b, d, c], q); q += 6; }
  return { positions: P, normals: N, indices: I };
}
/** The coloured cores of a cable along its way: [{ points, r, color }]. They fan out onto their pins at each end. */
export function strands(w, c) {
  if (w.sheath) return [{ points: c.points, r: w.sheath.d / 2, color: w.sheath.color }]; const n = w.cores.length, run = [0]; for (let k = 1; k < c.points.length; k++) run.push(run[k - 1] + len(sub(c.points[k], c.points[k - 1])));
  const total = run.at(-1) || 1, fan = Math.min(total * 0.3, 16), ease = (x) => { const e = Math.max(0, Math.min(1, x)); return e * e * (3 - 2 * e); };
  return w.cores.map((core, i) => { const lane = (i - (n - 1) / 2) * w.gauge, a = w.a.offs?.[i] ?? lane, b = w.b.offs?.[i] ?? lane; return { color: core.color, r: w.gauge / 2, points: c.points.map((p, k) => { const ea = ease(run[k] / fan), eb = ease((total - run[k]) / fan); return add(p, mul(c.sides[k], a + (lane - a) * ea + (b - lane) * (1 - eb))); }) }; });
}
/** The plugs on one end: [{ x: along the row of pins, w, d, len, round, color }]. */
export function plugBoxes(w, e) {
  const g = plugOf(e); if (!g.len) return []; const base = { len: g.len, d: g.d, round: !!g.round, color: g.color }; if (!e.offs) { const one = ['ferrule', 'bare', 'tab'].includes(e.plug); return one ? w.cores.map((c, i) => ({ ...base, x: (i - (w.cores.length - 1) / 2) * w.gauge, w: g.w })) : [{ ...base, x: 0, w: g.w ?? (e.pins?.length ?? w.cores.length) * 2.54 + (g.extra ?? 0.2) }]; }
  if (g.w) return e.offs.map((x) => ({ ...base, x, w: g.w })); const out = [], xs = [...e.offs].sort((p, q) => p - q); let from = xs[0], to = xs[0]; const push = () => out.push({ ...base, x: (from + to) / 2, w: to - from + e.pitch + (g.extra ?? 0) - 0.06 }); for (const x of xs.slice(1)) { if (x - to < e.pitch * 1.1) to = x; else { push(); from = to = x; } } push(); return out;
}
/** Everything for the little software renderer. */
export function wireMeshes(wires, M) {
  return wires.flatMap((w) => { const c = course(w, M), out = strands(w, c).map((s) => ({ id: w.id, color: s.color, mesh: tube(s.points, s.r, 6) })); for (const [e, s] of [[w.a, c.A], [w.b, c.B]]) for (const b of plugBoxes(w, e)) out.push({ id: w.id, color: b.color, mesh: brick(b, s) }); return out; });
}
function brick(b, s) { const y = cross(s.out, s.across), P = [], N = [], I = [], at = (i, j, k) => add(s.mouth, add(mul(s.across, b.x + (i * b.w) / 2), add(mul(y, (j * b.d) / 2), mul(s.out, k * b.len)))), face = (q, n) => { const o = P.length / 3; for (const p of q) { P.push(...p); N.push(...n); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  for (const j of [-1, 1]) face(j < 0 ? [at(-1, j, 0), at(1, j, 0), at(1, j, 1), at(-1, j, 1)] : [at(1, j, 0), at(-1, j, 0), at(-1, j, 1), at(1, j, 1)], mul(y, j)); for (const i of [-1, 1]) face(i > 0 ? [at(i, -1, 0), at(i, 1, 0), at(i, 1, 1), at(i, -1, 1)] : [at(i, 1, 0), at(i, -1, 0), at(i, -1, 1), at(i, 1, 1)], mul(s.across, i)); face([at(-1, -1, 1), at(1, -1, 1), at(1, 1, 1), at(-1, 1, 1)], s.out); face([at(-1, 1, 0), at(1, 1, 0), at(1, -1, 0), at(-1, -1, 0)], mul(s.out, -1));
  return { positions: new Float32Array(P), normals: new Float32Array(N), indices: new Uint32Array(I) }; }

/* ---------- did anyone forget something? ---------- */
const ELECTRIC = /\b(servo|stepper|motor|led|leds|sensor|arduino|nano|uno|esp32|esp8266|raspberry|pico|microcontroller|controller|driver|pcb|circuit|battery|batteries|power supply|relay|buzzer|speaker|display|oled|lcd|webcam|camera|solenoid|pump|potentiometer|buck converter|encoder)\b/i;
/** Pins joined by wires, inside parts, and through switches that are on. off: switches that are not. */
function nets({ parts, instances, wires }, off = new Set()) {
  const boss = {}, find = (x) => { boss[x] ??= x; while (boss[x] !== x) x = boss[x] = boss[boss[x]]; return x; }, join = (a, b) => { boss[find(a)] = find(b); }, pin = (i, n) => `${i}:${n}`;
  for (const w of wires) for (const c of w.cores) if (w.a.inst && w.b.inst) join(pin(w.a.inst, c.from), pin(w.b.inst, c.to)); for (const i of instances) if (!off.has(i.id)) for (const b of parts.find((p) => p.id === i.part).bridges) for (const n of b.slice(1)) join(pin(i.id, b[0]), pin(i.id, n)); return { find, pin };
}
/** The lamps that shine: every pin they need has the right voltage, and the current has a way back. */
export function lit(design, off) {
  const { find, pin } = nets(design, off), out = new Set(), of = (i) => design.parts.find((p) => p.id === i.part), ground = (i) => Object.values(of(i).ports).flatMap((q) => q.pins).filter((n) => GND.test(n)).map((n) => find(pin(i.id, n)));
  for (const i of design.instances) { const p = of(i); if (!p.lamp || !p.takes) continue; const mine = ground(i); if (Object.entries(p.takes).every(([n, q]) => { const [lo, hi] = [q.volts].flat().length > 1 ? q.volts : [q.volts, q.volts]; return design.instances.some((g) => g !== i && Object.entries(of(g).gives ?? {}).some(([m, s]) => find(pin(g.id, m)) === find(pin(i.id, n)) && s.volts >= lo && s.volts <= hi) && ground(g).some((x) => mine.includes(x))); })) out.add(i.id); }
  return out;
}
export function audit({ parts, instances, wires, plan }) {
  const out = [], used = new Map(), key = (i, p) => `${i}.${p}`; for (const w of wires) for (const e of [w.a, w.b]) if (e.inst) { const k = key(e.inst, e.port); used.set(k, [...(used.get(k) ?? []), w]); }
  const wired = parts.filter((p) => Object.keys(p.ports).length);
  for (const p of parts) if (!Object.keys(p.ports).length && !p.plain && p.make === 'buy' && ELECTRIC.test(`${p.label} ${p.buy ?? ''}`) && !/\b(screw|horn|bolt|nut|mount|holder|foot)\b/i.test(p.label)) out.push(`${p.id} looks electrical but has no ports. Give it ports and wires so nothing is left unconnected, or electric: false if it really has none.`);
  for (const p of wired) for (const i of instances.filter((q) => q.part === p.id)) for (const [n, q] of Object.entries(p.ports)) { const mine = used.get(key(i.id, n)) ?? []; if (!mine.length && !q.optional) out.push(`NOT CONNECTED: ${i.id}.${n} (${q.pins.join(', ')}). Add a wire, or mark the port optional: true.`); const pins = mine.flatMap((w) => [w.a, w.b].flatMap((e, k) => (e.inst === i.id && e.port === n ? w.cores.map((c) => (k ? c.to : c.from)) : []))), twice = pins.find((x, k) => pins.indexOf(x) !== k);
    if (twice && q.fix === 'plug') out.push(`${i.id}.${n} pin ${twice} has more than one plug on it (${mine.map((w) => w.id).join(', ')}): a pin takes one. Split it at a terminal, or use another pin.`); const short = (q.needs ?? []).filter((x) => !pins.includes(x)); if (mine.length && short.length) out.push(`NOT CONNECTED: ${i.id}.${n} ${short.join(', ')}. The part does not work without ${short.length > 1 ? 'them' : 'it'}.`); }
  if (!wires.length) return { notes: out, power: [] };
  // Pins with one name on one part are joined inside it; wires join the rest.
  const { find, pin } = nets({ parts, instances, wires });
  const nodes = (field) => instances.flatMap((i) => Object.entries(parts.find((p) => p.id === i.part)[field] ?? {}).map(([n, q]) => ({ i: i.id, part: i.part, n, q, net: find(pin(i.id, n)) }))), gives = nodes('gives'), takes = nodes('takes'), ground = (i) => { const p = parts.find((q) => q.id === instances.find((x) => x.id === i).part), n = Object.values(p.ports).flatMap((q) => q.pins).find((x) => GND.test(x)); return n ? find(pin(i, n)) : null; };
  for (const t of takes) { const s = gives.filter((g) => g.net === t.net && g.i !== t.i), [lo, hi] = Array.isArray(t.q.volts) ? t.q.volts : [t.q.volts, t.q.volts]; if (!s.length) { out.push(`NO POWER: nothing feeds ${t.i} ${t.n} (needs ${lo === hi ? lo : `${lo} to ${hi}`} V).`); continue; } for (const g of s) { if (g.q.volts < lo || g.q.volts > hi) out.push(`WRONG VOLTAGE: ${t.i} ${t.n} gets ${g.q.volts} V from ${g.i} and takes ${lo === hi ? lo : `${lo} to ${hi}`} V.`); const a = ground(t.i), b = ground(g.i); if (a && b && a !== b) out.push(`NO COMMON GROUND: ${t.i} and ${g.i} do not share GND, so the current has no way back.`); } }
  const power = gives.map((g) => { const mine = takes.filter((t) => t.net === g.net && t.i !== g.i), draw = mine.reduce((s, t) => s + (t.q.amps ?? 0), 0); if (g.q.amps && draw > g.q.amps + 1e-9) out.push(`TOO MUCH CURRENT: ${mine.map((t) => t.i).join(', ')} can draw ${+draw.toFixed(2)} A at once and ${g.i} ${g.n} gives ${g.q.amps} A.`); return { from: g.i, pin: g.n, volts: g.q.volts, amps: g.q.amps ?? null, draw: +draw.toFixed(2), net: g.net, feeds: mine.map((t) => t.i) }; }).filter((p) => p.feeds.length);
  for (const p of power) for (const i of instances) { const q = parts.find((x) => x.id === i.part), limit = Math.min(...Object.values(q.ports).filter((x) => x.pins.some((n) => find(pin(i.id, n)) === p.net)).map((x) => x.carries ?? Infinity)); if (p.draw > limit + 1e-9) out.push(`TOO MUCH CURRENT: ${i.id} is rated for ${limit} A and up to ${p.draw} A can flow through it. Pick one rated higher.`); }
  for (const g of new Set(gives.filter((x) => gives.some((y) => y !== x && y.net === x.net)).map((x) => x.net))) out.push(`TWO SUPPLIES ON ONE LINE: ${gives.filter((x) => x.net === g).map((x) => `${x.i} ${x.n}`).join(' and ')} are joined. They can fight each other.`);
  const steps = plan?.steps ?? [], said = new Set(steps.flatMap((s) => list(s.wire))); for (const id of said) if (!wires.some((w) => w.id === id)) throw new Error(`A step wires "${id}", which is not a wire. Wires: ${wires.map((w) => w.id).join(', ')}.`);
  { const here = new Set(), of = (n) => String(n).split('#')[0]; for (const s of steps) { for (const n of [...list(s.show), ...list(s.add)]) here.add(of(n)); for (const id of list(s.wire)) { const w = wires.find((q) => q.id === id), late = [w.a, w.b].filter((e) => e.inst && !here.has(e.part)).map((e) => e.part); if (late.length && here.size) out.push(`The step "${s.title}" connects ${id} before ${late.join(' and ')} is in place.`); } } }
  if (steps.length) { const left = wires.filter((w) => !said.has(w.id)); if (left.length) out.push(`${many(left.length, 'wire')} in no step (${left.map((w) => w.id).join(', ')}): put each in a step's wire: [...]. Until then they are shown together at the end.`); }
  return { notes: [...new Set(out)], power: power.map(({ net, ...p }) => p) };
}
/** Parts the written steps never mention. */
export function forgotten({ parts, plan }) { const steps = plan?.steps ?? []; if (!steps.some((s) => list(s.add).length)) return []; const said = new Set(steps.flatMap((s) => [...list(s.add), ...list(s.show)]).map((n) => n.split('#')[0])); return parts.filter((p) => !said.has(p.id)).map((p) => p.id); }

const boundsOf = new WeakMap(), bounds = (mesh) => { let B = boundsOf.get(mesh); if (B) return B; const { positions: P, indices: I } = mesh; B = new Float32Array((I.length / 3) * 5); for (let t = 0, g = 0; t < I.length; t += 3, g += 5) { const at = (k) => [P[I[t] * 3 + k], P[I[t + 1] * 3 + k], P[I[t + 2] * 3 + k]]; B.set([Math.min(...at(0)) - 1e-4, Math.max(...at(0)) + 1e-4, Math.min(...at(1)) - 1e-4, Math.max(...at(1)) + 1e-4, Math.max(...at(2)) + 1e-4], g); } boundsOf.set(mesh, B); return B; };
/** Where a cable runs through something solid. */
export function buried(design, values = {}) {
  const M = pose(design, values), out = [], inside = (mesh, p) => { let n = 0; const { positions: P, indices: I } = mesh, d = [0.0123, 0.0271, 1], B = bounds(mesh); for (let t = 0; t < I.length; t += 3) { const g = (t / 3) * 5, up2 = B[g + 4] - p[2]; if (up2 < 0 || p[0] > B[g + 1] || p[1] > B[g + 3] || p[0] + 0.0123 * up2 < B[g] || p[1] + 0.0271 * up2 < B[g + 2]) continue; const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, v = [P[a], P[a + 1], P[a + 2]], e = [P[b] - v[0], P[b + 1] - v[1], P[b + 2] - v[2]], f = [P[c] - v[0], P[c + 1] - v[1], P[c + 2] - v[2]], h = cross(d, f), det = dot(e, h); if (Math.abs(det) < 1e-12) continue; const s = sub(p, v), u = dot(s, h) / det; if (u < 0 || u > 1) continue; const q = cross(s, e), w = dot(d, q) / det; if (w < 0 || u + w > 1) continue; if (dot(f, q) / det > 1e-6) n++; } return n % 2 === 1; };
  const near = design.instances.map((i) => ({ i, p: design.parts.find((q) => q.id === i.part), inv: invert(M[i.id]) }));
  for (const w of design.wires) { const c = course(w, M, { step: 1.5 }), hits = {}; let run = 0;
    c.points.forEach((p, k) => { if (k) run += len(sub(p, c.points[k - 1])); for (const { i, p: part, inv } of near) { if ((i.id === w.a.inst && run < 5) || (i.id === w.b.inst && c.length - run < 5)) continue; const q = apply(inv, p); if (q.some((v, x) => v < part.box[0][x] + 0.4 || v > part.box[1][x] - 0.4) || !inside(part.mesh, q)) continue; (hits[i.id] ??= []).push(p); } });
    for (const [id, ps] of Object.entries(hits)) out.push({ wire: w.id, part: id, at: ps[ps.length >> 1], points: ps.length }); }
  return out;
}

/* ---------- what to buy ---------- */
const LENGTHS = [100, 150, 200, 300, 400, 500, 600, 1000, 1500, 2000], ready = (mm) => LENGTHS.find((l) => l >= mm) ?? Math.ceil(mm / 500) * 500;
export const lengthNote = (w) => { const tail = w.a.tail ?? w.b.tail; return tail == null ? `${Math.ceil(w.length / 5) * 5} mm` : w.length <= tail ? `${Math.ceil(w.length / 5) * 5} of its ${tail} mm lead` : `${Math.ceil(w.length / 5) * 5} mm: its ${tail} mm lead needs an extension`; };
export function cables({ wires = [], guides = [] }) {
  const all = {}, add2 = (item, note, count = 1) => { const q = (all[`${item}|${note}`] ??= { item, note, count: 0 }); q.count += count; };
  const loose = {}; for (const w of wires) { const tail = w.a.tail ?? w.b.tail, need = w.length;
    if (w.buy) { if (w.buy !== 'included') add2(w.buy, `for ${w.label}`); continue; } if (tail != null) { if (need > tail) add2(`Servo extension lead, ${ready(need - tail + 20)} mm`, `for ${w.label}: it needs ${Math.ceil(need)} mm and comes with ${tail}`); continue; }
    if (w.a.plug === 'dupont' && w.b.plug === 'dupont') add2(`Jumper wires, female to female, ${ready(need)} mm`, 'one for each pin', w.cores.length); else for (const c of w.cores) { const k = `${w.gauge > 1.6 ? 'Thick' : 'Thin'} stranded wire, ${{ '#2a2d2f': 'black', '#cf3b2c': 'red' }[c.color] ?? 'any colour'}`; (loose[k] ??= { mm: 0, thick: w.gauge > 1.6 }).mm += need * 1.15 + 20; } }
  for (const [k, v] of Object.entries(loose)) add2(`${k}, ${(Math.ceil(v.mm / 100) / 10).toFixed(1)} m`, v.thick ? '0.75 mm² (18 AWG) or thicker' : '0.25 mm² (24 AWG)'); const tabs = wires.reduce((s, w) => s + [w.a, w.b].filter((e) => e.plug === 'tab').length * w.cores.length, 0), tips = wires.reduce((s, w) => s + [w.a, w.b].filter((e) => e.plug === 'ferrule').length * w.cores.length, 0), ties = guides.filter((g) => g.tie && g.count).length;
  if (tabs) add2('Push-on spade terminal, 4.8 mm', 'crimped on; check the width of your tabs', tabs); if (tips) add2('Wire end ferrule', 'crimped on, or twist and tin the end', tips); if (ties) add2('Cable tie, 2.5 mm wide', '', ties); return Object.values(all);
}
/** Tools the wires themselves call for. */
export function wireTools({ wires = [], guides = [] }) { const ends = wires.flatMap((w) => [w.a, w.b]), t = []; if (ends.some((e) => !e.raw && ['tab', 'ferrule', 'bare'].includes(e.plug))) t.push('Wire stripper'); if (ends.some((e) => ['tab', 'ferrule'].includes(e.plug))) t.push('Crimping pliers'); if (ends.some((e) => e.fix === 'screw')) t.push('Small flat screwdriver'); if (ends.some((e) => e.fix === 'solder')) t.push('Soldering iron and solder'); if (guides.some((g) => g.tie && g.count)) t.push('Side cutters'); if (wires.length) t.push('Multimeter'); return t; }
