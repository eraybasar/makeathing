// Remembers solids between rebuilds, so changing one size only redoes the work that size touches.
// Every solid carries a name made from the operation and the names of what went in. If anything about an
// operation cannot be named for certain (a callback that measures, an unusual object), it is simply done again.
import { createHash } from 'node:crypto';
import { statSync } from 'node:fs';
import path from 'node:path';
import { missed } from './several.js';

const KEEP = 500;
const short = (s) => createHash('sha256').update(s).digest('base64url').slice(0, 24);
class Unknown extends Error {}

export function remember({ R, k }, dir) {
  const names = new WeakMap(), kept = new Map(), facts = new Map(), said = new Map(); // said: what was noted while a solid was made, to be noted again when it is only looked up
  const put = (map, key, value) => { map.delete(key); map.set(key, value); if (map.size > KEEP) { const [old, v] = map.entries().next().value; map.delete(old); if (v instanceof R.Shape) v.delete(); } };
  const get = (map, key) => { const v = map.get(key); if (v !== undefined) { map.delete(key); map.set(key, v); } return v; };
  const nameOf = (shape) => { let n = names.get(shape); if (!n) names.set(shape, n = short(`solid ${shape.constructor.name} ${shape.serialize()}`)); return n; };

  /** Edge and face pickers are named by what they ask for. */
  const picker = (fn) => {
    if (fn.length > 1) throw new Unknown();
    const said = [], ask = new Proxy({}, { get(_, what) { if (typeof what !== 'string' || ['when', 'then', 'find', 'shouldKeep'].includes(what)) throw new Unknown(); return (...a) => { said.push(`${what}(${a.map(text)})`); return ask; }; } });
    if (fn(ask) !== ask) throw new Unknown();
    return `pick:${said.join('.')}`;
  };
  function text(v) {
    if (v === undefined) return '~'; if (v === null || typeof v === 'boolean' || typeof v === 'string') return JSON.stringify(v);
    if (typeof v === 'number') { if (!Number.isFinite(v)) throw new Unknown(); return String(v); }
    if (typeof v === 'function') return picker(v);
    if (v instanceof R.Shape) return nameOf(v);
    if (v instanceof R.Drawing) return short(v.serialize());
    if (Array.isArray(v)) return `[${v.map(text)}]`;
    const proto = typeof v === 'object' ? Object.getPrototypeOf(v) : 0;
    if (proto !== Object.prototype && proto !== null) throw new Unknown();
    return `{${Object.keys(v).sort().map((q) => `${JSON.stringify(q)}:${text(v[q])}`)}}`;
  }
  const label = (make) => { try { return short(make()); } catch { return null; } };
  const once = (key, make) => {
    const had = key && get(kept, key); if (had) { missed.push(...(said.get(key) ?? [])); return had.clone(); } const from = missed.length;
    const done = (s) => { if (key && s instanceof R.Shape) { names.set(s, key); put(kept, key, s.clone()); if (missed.length > from) said.set(key, missed.slice(from)); } return s; };
    const out = make(); return typeof out?.then === 'function' ? out.then(done) : done(out);
  };

  const holder = (name) => { let p = R.Solid.prototype; while (p && !Object.hasOwn(p, name)) p = Object.getPrototypeOf(p); return p; };
  const wrap = (name, make) => { const p = holder(name); if (!p) return; const own = p[name]; p[name] = make(own); };
  wrap('clone', (own) => function () { const s = own.call(this), n = names.get(this); if (n) names.set(s, n); return s; });
  // Slow to do: look them up first.
  for (const op of ['fuse', 'cut', 'intersect', 'fillet', 'chamfer', 'shell', 'draft', 'simplify']) wrap(op, (own) => function (...a) { return once(label(() => `${op} ${nameOf(this)} ${a.map(text)}`), () => own.apply(this, a)); });
  // Quick to do, and they use up the original: just carry the name along.
  for (const op of ['translate', 'rotate', 'mirror', 'scale']) wrap(op, (own) => function (...a) { const n = names.get(this), key = n && label(() => `${op} ${n} ${a.map(text)}`), s = own.apply(this, a); if (key) names.set(s, key); return s; });
  for (const op of ['box', 'cylinder', 'tube', 'sphere', 'plate', 'lathe', 'gear', 'hole', 'thread', 'threadHole']) { const own = k[op]; k[op] = (...a) => once(label(() => `k.${op} ${a.map(text)}`), () => own(...a)); }
  const stamp = (file) => { const s = statSync(path.resolve(dir, file)); return `${file} ${s.mtimeMs} ${s.size}`; };
  for (const op of ['step', 'stl']) { const own = k[op]; k[op] = async (file) => once(label(() => `k.${op} ${stamp(file)}`), () => own(file)); }
  { const own = k.text; k.text = async (string, o = {}) => once(label(() => `k.text ${text(string)} ${text(o)} ${stamp(o.font)}`), () => own(string, o)); }

  return { name: nameOf, fact(key, make) { let v = get(facts, key); if (v === undefined) put(facts, key, v = make()); return v; } };
}
