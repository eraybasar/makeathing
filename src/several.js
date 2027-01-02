// Lets a solid or a drawing be joined with, or cut by, several at once, and notes every cut that took nothing away.
// replicad takes one and quietly ignores the rest: a hole and a whole lip once went missing that way. Browser-safe.

/** Cuts that removed nothing since this was last emptied, in words. */
export const missed = [];
const done = Symbol('several');

export function several(R) {
  const holder = (from, name) => { let p = from; while (p && !Object.hasOwn(p, name)) p = Object.getPrototypeOf(p); return p; };
  const mm = (v) => +v.toFixed(1) || 0, spans = ([lo, hi]) => ['x', 'y', 'z'].map((n, k) => `${n} ${mm(lo[k])} to ${mm(hi[k])}`).join(', ');
  /** Did this cut leave everything as it was? The cheap questions first. */
  const same = (before, tool, after) => {
    const [a, b] = [before.boundingBox.bounds, tool.boundingBox.bounds]; if ([0, 1, 2].some((k) => a[0][k] >= b[1][k] || b[0][k] >= a[1][k])) return [a, b];
    if (before.faces.length !== after.faces.length) return null; const was = R.measureVolume(before); return Math.abs(was - R.measureVolume(after)) < Math.max(1e-3, was * 1e-9) ? [a, b] : null;
  };
  for (const [type, kind] of [[R.Solid, R.Shape], [R.Drawing, R.Drawing]]) for (const op of ['fuse', 'cut', 'intersect']) {
    const p = holder(type.prototype, op); if (!p || p[op][done]) continue; const own = p[op], solid = kind === R.Shape;
    p[op] = function (...given) {
      const all = given.flat(), last = all.at(-1), options = all.length > 1 && last && !(last instanceof kind) && Object.getPrototypeOf(last) === Object.prototype ? all.pop() : undefined;
      if (!all.length || all.some((s) => !(s instanceof kind))) throw new Error(`.${op}() takes ${solid ? 'solids' : 'drawings'}, one or several: .${op}(a, b). ${all.some((s) => s instanceof Promise) ? 'One of these still needs an await.' : 'One of these is something else.'}`);
      return all.reduce((body, tool) => { const out = options ? own.call(body, tool, options) : own.call(body, tool); if (solid && op === 'cut') { const at = same(body, tool, out); if (at) missed.push(`A cut took nothing away: its tool spans ${spans(at[1])}, and what it was to cut spans ${spans(at[0])}.`); } return out; }, this);
    };
    p[op][done] = true;
  }
}
