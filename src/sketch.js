// The first rough idea, as a few see-through shapes. Quick to write, quick to draw, thrown away when the real parts arrive.
const FORMS = { box: [6, 'box x y z width depth height [round r]'], cylinder: [5, 'cylinder x y z diameter height [axis x|y|z]'], ball: [4, 'ball x y z diameter'], rod: [7, 'rod x y z x y z diameter'], ring: [5, 'ring x y z diameter thickness [axis x|y|z]'] };
export function readSketch(text, old = []) {
  let part = 'body'; const seen = new Set(), add = []; let dropped = new Set();
  String(text ?? '').split('\n').forEach((raw, n) => {
    const words = raw.replace(/#.*/, '').trim().split(/\s+/).filter(Boolean); if (!words.length) return; const [kind, ...rest] = words, bad = (m) => { throw new Error(`Sketch line ${n + 1}: ${m}`); };
    if (kind === 'part' || kind === 'drop') { if (!/^[\w-]{1,40}$/.test(rest[0] ?? '')) bad(`${kind} needs a name.`); if (kind === 'drop') { dropped.add(rest[0]); return; } part = rest[0]; seen.add(part); return; }
    const form = FORMS[kind]; if (!form) bad(`"${kind}" is not one of part, drop, ${Object.keys(FORMS).join(', ')}.`); const v = rest.slice(0, form[0]).map(Number); if (v.length < form[0] || !v.every(Number.isFinite)) bad(`write ${form[1]}`);
    const s = { part, kind, v }; for (let i = form[0]; i < rest.length; i += 2) { if (rest[i] === 'round' && +rest[i + 1] >= 0) s.round = +rest[i + 1]; else if (rest[i] === 'axis' && ['x', 'y', 'z'].includes(rest[i + 1])) s.axis = rest[i + 1]; else if (rest[i] === 'mirror' && ['x', 'y'].includes(rest[i + 1])) s.mirror = rest[i + 1]; else bad(`did not understand "${rest[i]}".`); }
    const sizes = { box: v.slice(3), cylinder: v.slice(3), ball: v.slice(3), rod: v.slice(6), ring: v.slice(3) }[kind]; if (sizes.some((q) => !(q > 0))) bad('sizes must be above 0.'); seen.add(part); add.push(s);
  });
  // A part named again replaces the one before; parts not mentioned stay.
  const shapes = [...old.filter((s) => !seen.has(s.part) && !dropped.has(s.part)), ...add]; if (shapes.length > 300) throw new Error('A sketch holds up to 300 shapes.'); return shapes;
}
