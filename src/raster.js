// A small software renderer, so an agent can see its work with no browser or GPU.
import { deflateSync } from 'node:zlib';
import { apply, turn, unit, cross, dot, sub, compose, bounds, pose, translation, IDENTITY } from './math.js';
import { explosion, apart } from './explode.js';
import { wireMeshes } from './wiring.js';

const FONT = { A: '757557', B: '656567', C: '744447', D: '655567', E: '746447', F: '746444', G: '745557', H: '557555', I: '722227', J: '111157', K: '556655', L: '444447', M: '577555', N: '677555', O: '755557', P: '757444', Q: '755761', R: '756655', S: '743117', T: '722222', U: '555557', V: '555552', W: '555775', X: '552255', Y: '557222', Z: '712447', 0: '755557', 1: '262227', 2: '717447', 3: '717117', 4: '557111', 5: '747117', 6: '747557', 7: '711222', 8: '757557', 9: '757117', '.': '000002', '-': '007000', '+': '027200', '#': '575575', '/': '112244', ':': '020020', '%': '512245', '(': '244442', ')': '211112', ',': '000024', '=': '070700' };
export const VIEWS = {
  iso: [[1, -1.3, 0.8], [0, 0, 1]], back: [[0, 1, 0], [0, 0, 1]], front: [[0, -1, 0], [0, 0, 1]], left: [[-1, 0, 0], [0, 0, 1]], right: [[1, 0, 0], [0, 0, 1]], top: [[0, 0, 1], [0, 1, 0]], bottom: [[0, 0, -1], [0, 1, 0]], isoback: [[-1, 1.3, 0.8], [0, 0, 1]], under: [[1, -1.3, -0.8], [0, 0, 1]],
};

export function picture(design, { views = ['iso', 'front', 'right', 'top'], only, section, explode = 0, joints = {}, size = 520, plain = false } = {}) {
  if (plain) size *= 1.25; // twice as fine as asked, and no words: shrunk at the end, on nothing
  const cols = views.length > 1 ? 2 : 1, rows = Math.ceil(views.length / cols), S = views.length > 1 ? size : Math.round(size * 1.6), W = cols * S, H = rows * S;
  const rgb = new Uint8Array(W * H * 3).fill(244), depth = new Float32Array(W * H).fill(-Infinity);
  const at = pose(design, joints), shown = design.instances.filter((i) => !only?.length || only.includes(i.id) || only.includes(i.part));
  if (!shown.length) throw new Error(`Nothing to show. Parts: ${design.parts.map((p) => p.id).join(', ')}.`);
  const items = shown.map((i) => { const part = design.parts.find((p) => p.id === i.part); return { id: i.id, part, m: at[i.id], box: bounds(part.mesh.positions, at[i.id]) }; });
  const span = () => { const lo = [0, 1, 2].map((k) => Math.min(...items.map((i) => i.box.min[k]))), hi = [0, 1, 2].map((k) => Math.max(...items.map((i) => i.box.max[k]))); return { lo, hi, mid: lo.map((v, k) => (v + hi[k]) / 2) }; };
  let all = span();
  if (explode) { const off = apart(explosion(items.map((i) => ({ id: i.id, mesh: i.part.mesh, matrix: i.m, mass: i.part.mass }))), Math.min(1, explode)); for (const i of items) { i.m = compose(translation(off[i.id]), i.m); i.box = bounds(i.part.mesh.positions, i.m); } all = span(); }
  { const m = Object.fromEntries(items.map((i) => [i.id, i.m])), seen = (e) => !e.inst || m[e.inst]; for (const c of wireMeshes((design.wires ?? []).filter((w) => seen(w.a) && seen(w.b) && w.via.every((v) => !v.on || m[v.on])), m)) items.push({ id: c.id, part: { mesh: c.mesh, color: c.color, edges: new Float32Array(0) }, m: IDENTITY }); }
  const cut = section ? { axis: 'xyz'.indexOf(section.axis ?? 'y'), at: section.at ?? all.mid['xyz'.indexOf(section.axis ?? 'y')], flip: section.flip ? -1 : 1 } : null;
  if (cut && cut.axis < 0) throw new Error('section.axis must be x, y or z.');
  const gone = (p) => cut && (cut.axis === 1 ? p[1] < cut.at : p[cut.axis] > cut.at) === (cut.flip > 0);
  const put = (x, y, c) => { if (x >= 0 && y >= 0 && x < W && y < H) { const o = (y * W + x) * 3; rgb[o] = c[0]; rgb[o + 1] = c[1]; rgb[o + 2] = c[2]; } };
  const text = (s, x, y, k = 2, c = [40, 48, 50]) => { for (const ch of String(s).toUpperCase()) { const g = FONT[ch]; if (g) for (let r = 0; r < 6; r++) for (let b = 0; b < 3; b++) if ((+g[r] >> (2 - b)) & 1) for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) put(x + b * k + i, y + r * k + j, c); x += 4 * k; } };

  views.forEach((name, v) => {
    const spec = name === 'iso' && design.view ? [design.view, [0, 0, 1]] : Array.isArray(name) ? [name, [0, 0, 1]] : VIEWS[name]; if (!spec) throw new Error(`Unknown view "${name}". Use ${Object.keys(VIEWS).join(', ')} or a direction [x, y, z].`);
    const out = unit(spec[0]), right = unit(cross(spec[1], out)), up = cross(out, right), X = (v % cols) * S, Y = Math.floor(v / cols) * S;
    let hx = 0, hy = 0;
    for (let c = 0; c < 8; c++) { const d = [0, 1, 2].map((k) => ((c >> k) & 1 ? all.hi[k] : all.lo[k]) - all.mid[k]); hx = Math.max(hx, Math.abs(dot(d, right))); hy = Math.max(hy, Math.abs(dot(d, up))); }
    const scale = Math.min((S - 70) / 2 / (hx || 1), (S - 90) / 2 / (hy || 1));
    const project = (p) => { const d = sub(p, all.mid); return [X + S / 2 + dot(d, right) * scale, Y + S / 2 + 8 - dot(d, up) * scale, dot(d, out)]; };
    const lit = unit(out.map((q, k) => q + 0.45 * up[k] - 0.35 * right[k]));
    for (const { part, m } of items) {
      const { positions: P, normals: Nn, indices: I } = part.mesh, base = [1, 3, 5].map((i) => parseInt(part.color.slice(i, i + 2), 16));
      const world = [], screen = [], shade = [];
      for (let i = 0; i < P.length; i += 3) { const w = apply(m, [P[i], P[i + 1], P[i + 2]]); world.push(w); screen.push(project(w)); shade.push(0.42 + 0.58 * Math.max(0, dot(turn(m, [Nn[i], Nn[i + 1], Nn[i + 2]]), lit))); }
      for (let t = 0; t < I.length; t += 3) {
        const [a, b, c] = [I[t], I[t + 1], I[t + 2]], A = screen[a], B = screen[b], C = screen[c], det = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1]);
        if (Math.abs(det) < 1e-9) continue;
        const inner = det > 0; // facing away: only seen through a section, so painted flat as the cut face
        const x0 = Math.max(X, Math.floor(Math.min(A[0], B[0], C[0]))), x1 = Math.min(X + S - 1, Math.ceil(Math.max(A[0], B[0], C[0]))), y0 = Math.max(Y, Math.floor(Math.min(A[1], B[1], C[1]))), y1 = Math.min(Y + S - 1, Math.ceil(Math.max(A[1], B[1], C[1])));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const u = ((B[1] - C[1]) * (x - C[0]) + (C[0] - B[0]) * (y - C[1])) / det, w = ((C[1] - A[1]) * (x - C[0]) + (A[0] - C[0]) * (y - C[1])) / det, q = 1 - u - w;
          if (u < -1e-6 || w < -1e-6 || q < -1e-6) continue;
          const z = u * A[2] + w * B[2] + q * C[2], o = y * W + x; if (z <= depth[o]) continue;
          if (cut && gone(world[a].map((k, i) => u * k + w * world[b][i] + q * world[c][i]))) continue;
          depth[o] = z;
          if (inner && cut) { const s = (x + y) % 8 < 2 ? 0.6 : 0.95; put(x, y, [232 * s, 106 * s, 44 * s]); } else { const s = inner ? 0.4 : u * shade[a] + w * shade[b] + q * shade[c]; const paint = part.mesh.colors ? [0, 1, 2].map((k) => part.mesh.colors[a * 3 + k] * u + part.mesh.colors[b * 3 + k] * w + part.mesh.colors[c * 3 + k] * q) : base; put(x, y, paint.map((k) => Math.min(255, (k * 0.9 + 12) * s))); }
        }
      }
    }
    const eps = (hx + hy) * 0.006;
    for (const { part, m } of items) for (let i = 0; i < part.edges.length; i += 6) {
      const wa = apply(m, part.edges.subarray(i, i + 3)), wb = apply(m, part.edges.subarray(i + 3, i + 6)), a = project(wa), b = project(wb), n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]))));
      for (let s = 0; s <= n; s++) { const f = s / n, x = Math.round(a[0] + (b[0] - a[0]) * f), y = Math.round(a[1] + (b[1] - a[1]) * f); if (x < X || x >= X + S || y < Y || y >= Y + S) continue; if (a[2] + (b[2] - a[2]) * f + eps < depth[y * W + x] || (cut && gone(wa.map((k, j) => k + (wb[j] - k) * f)))) continue; put(x, y, [38, 46, 50]); }
    }
    if (plain) return;
    text(Array.isArray(name) ? name.join(',') : name, X + 14, Y + 14, 3);
    const w = [0, 1, 2].map((k) => (all.hi[k] - all.lo[k]).toFixed(1));
    text(name === 'top' || name === 'bottom' ? `X ${w[0]}  Y ${w[1]}` : name === 'front' || name === 'back' ? `X ${w[0]}  Z ${w[2]}` : name === 'left' || name === 'right' ? `Y ${w[1]}  Z ${w[2]}` : `${w.join(' X ')} MM`, X + 14, Y + S - 26, 2);
    for (let i = 0; i < S; i++) { put(X + S - 1, Y + i, [205, 210, 208]); put(X + i, Y + S - 1, [205, 210, 208]); }
  });
  if (plain) return small(rgb, depth, W, H); return png(rgb, W, H);
}

const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
/** Half the size, smooth, and see-through where nothing is. */
function small(rgb, depth, W, H) {
  const w = W >> 1, h = H >> 1, out = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let n = 0; const c = [0, 0, 0]; for (const o of [0, 1, W, W + 1]) { const q = y * 2 * W + x * 2 + o; if (depth[q] > -Infinity) { n++; for (let k = 0; k < 3; k++) c[k] += rgb[q * 3 + k]; } } if (n) out.set([...c.map((v) => v / n), (n * 255) / 4], (y * w + x) * 4); }
  return png(out, w, h, 4);
}
function png(rgb, w, h, by = 3) {
  const raw = Buffer.alloc((w * by + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(rgb.buffer, y * w * by, w * by).copy(raw, y * (w * by + 1) + 1);
  const chunk = (type, data) => { const b = Buffer.concat([Buffer.from(type), data]); let c = 0xffffffff; for (const v of b) c = CRC[(c ^ v) & 255] ^ (c >>> 8); const o = Buffer.alloc(b.length + 8); o.writeUInt32BE(data.length); b.copy(o, 4); o.writeUInt32BE((c ^ 0xffffffff) >>> 0, b.length + 4); return o; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = by === 4 ? 6 : 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
