// Column-major 4x4 matrices, the layout three.js uses.
export const RAD = Math.PI / 180;
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(...a);
export const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

export function compose(m, n) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = m[r] * n[c * 4] + m[4 + r] * n[c * 4 + 1] + m[8 + r] * n[c * 4 + 2] + m[12 + r] * n[c * 4 + 3];
  return o;
}
export const apply = (m, p) => [0, 1, 2].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]);
export const turn = (m, p) => [0, 1, 2].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2]);
export const translation = (t) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, t[0], t[1], t[2], 1];
export function rotation(axis, deg) {
  const [x, y, z] = unit(axis), a = deg * RAD, c = Math.cos(a), s = Math.sin(a), t = 1 - c;
  return [t * x * x + c, t * x * y + s * z, t * x * z - s * y, 0, t * x * y - s * z, t * y * y + c, t * y * z + s * x, 0, t * x * z + s * y, t * y * z - s * x, t * z * z + c, 0, 0, 0, 0, 1];
}
/** rotate is degrees about X, then Y, then Z; then the part moves to `at`. */
export function placement({ at = [0, 0, 0], rotate = [0, 0, 0] } = {}) {
  const r = compose(rotation([0, 0, 1], rotate[2]), compose(rotation([0, 1, 0], rotate[1]), rotation([1, 0, 0], rotate[0])));
  return compose(translation(at), r);
}
/** Inverse of a rigid transform. */
export function invert(m) {
  const r = [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0, 0, 0, 0, 1];
  const t = turn(r, [m[12], m[13], m[14]]);
  r[12] = -t[0]; r[13] = -t[1]; r[14] = -t[2];
  return r;
}
export function bounds(positions, m) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    let p = [positions[i], positions[i + 1], positions[i + 2]];
    if (m) p = apply(m, p);
    for (let k = 0; k < 3; k++) { if (p[k] < min[k]) min[k] = p[k]; if (p[k] > max[k]) max[k] = p[k]; }
  }
  return { min, max, size: sub(max, min) };
}

/** What each joint does to the things on it. Returns { value(id), motion(id) }. values: { jointId: degrees or mm }. */
export function motions(design, values = {}) {
  const joints = Object.fromEntries(design.joints.map((j) => [j.id, j]));
  const value = (j, seen = new Set()) => {
    if (!j.follows) return values[j.id] ?? 0;
    if (seen.has(j.id)) throw new Error(`Joint "${j.id}" follows itself`);
    seen.add(j.id);
    return value(joints[j.follows.joint], seen) * (j.follows.ratio ?? 1);
  };
  const cache = {};
  const motion = (id) => {
    if (cache[id]) return cache[id];
    const j = joints[id], parent = j.on ? motion(j.on) : IDENTITY, v = value(j);
    const own = j.type === 'slide' ? translation(mul(j.axis, v)) : compose(translation(j.at), compose(rotation(j.axis, v), translation(mul(j.at, -1))));
    return (cache[id] = compose(parent, own));
  };
  return { value: (id) => value(joints[id]), motion: (id) => (id ? motion(id) : IDENTITY) };
}
/** Where each joint's motion puts every instance. */
export function pose(design, values = {}) {
  const { motion, value } = motions(design, values), out = {};
  for (const i of design.instances) {
    if (!i.stretch) { out[i.id] = i.joint ? compose(motion(i.joint), i.matrix) : i.matrix; continue; }
    const { joint, from, length } = i.stretch, j = design.joints.find((q) => q.id === joint), a = j.axis, grow = Math.max(0.05, 1 + value(joint) / length) - 1;
    // Scaled along the axis only, from the end that stays: p + grow * (p.a - from) * a
    const m = [0, 1, 2].flatMap((c) => [0, 1, 2].map((r) => (r === c ? 1 : 0) + grow * a[c] * a[r]).concat(0)).concat(a.map((v) => -grow * from * v), 1);
    out[i.id] = compose(j.on ? motion(j.on) : IDENTITY, compose(m, i.matrix));
  }
  return out;
}
/** Seconds, as people say them: 2 h 5 min. */
export const clock = (s) => { const m = Math.max(1, Math.round(s / 60)), h = Math.floor(m / 60); return h ? `${h} h ${m % 60} min` : `${m} min`; };
