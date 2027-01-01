// Linear elastic stress test on equal 8-node bricks with incompatible bending modes,
// solved by a preconditioned conjugate gradient. Units: N, mm, MPa.
import { voxelize } from './voxel.js';

const CORNER = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];

function solveDense(A, B) { // A n*n, B n*m -> A^-1 B
  const n = A.length, M = A.map((r, i) => [...r, ...B[i]]);
  for (let i = 0; i < n; i++) {
    let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;
    [M[i], M[p]] = [M[p], M[i]];
    const k = M[i][i]; for (let c = i; c < M[i].length; c++) M[i][c] /= k;
    for (let r = 0; r < n; r++) if (r !== i && M[r][i]) { const f = M[r][i]; for (let c = i; c < M[i].length; c++) M[r][c] -= f * M[i][c]; }
  }
  return M.map((r) => r.slice(n));
}

function brick(d, E, nu) {
  const l = (E * nu) / ((1 + nu) * (1 - 2 * nu)), g = E / (2 * (1 + nu));
  const D = Array.from({ length: 6 }, (_, i) => Array.from({ length: 6 }, (_, j) => (i < 3 && j < 3 ? l + (i === j ? 2 * g : 0) : i === j ? g : 0)));
  const strain = (grads) => { // columns for each (shape, axis)
    const B = Array.from({ length: 6 }, () => new Array(grads.length * 3).fill(0));
    grads.forEach(([x, y, z], a) => {
      const c = a * 3;
      B[0][c] = x; B[1][c + 1] = y; B[2][c + 2] = z;
      B[3][c] = y; B[3][c + 1] = x; B[4][c + 1] = z; B[4][c + 2] = y; B[5][c] = z; B[5][c + 2] = x;
    });
    return B;
  };
  const at = (r, s, t) => ({
    B: strain(CORNER.map(([a, b, c]) => [(a * (1 + b * s) * (1 + c * t)) / 8 * (2 / d[0]), (b * (1 + a * r) * (1 + c * t)) / 8 * (2 / d[1]), (c * (1 + a * r) * (1 + b * s)) / 8 * (2 / d[2])])),
    G: strain([[-2 * r * (2 / d[0]), 0, 0], [0, -2 * s * (2 / d[1]), 0], [0, 0, -2 * t * (2 / d[2])]]),
  });
  const quad = (P, Q, w, out) => { // out += w * P^T D Q
    const DQ = D.map((row) => Q[0].map((_, j) => row.reduce((s, v, k) => s + v * Q[k][j], 0)));
    for (let i = 0; i < P[0].length; i++) for (let j = 0; j < Q[0].length; j++) { let s = 0; for (let k = 0; k < 6; k++) s += P[k][i] * DQ[k][j]; out[i][j] += w * s; }
  };
  const zero = (r, c) => Array.from({ length: r }, () => new Array(c).fill(0));
  const Kuu = zero(24, 24), Kau = zero(9, 24), Kaa = zero(9, 9), q = 1 / Math.sqrt(3), w = (d[0] * d[1] * d[2]) / 8;
  for (const [r, s, t] of CORNER) { const { B, G } = at(r * q, s * q, t * q); quad(B, B, w, Kuu); quad(G, B, w, Kau); quad(G, G, w, Kaa); }
  const X = solveDense(Kaa, Kau);
  const K = new Float64Array(576);
  for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) { let v = Kuu[i][j]; for (let k = 0; k < 9; k++) v -= Kau[k][i] * X[k][j]; K[i * 24 + j] = v; }
  const S = CORNER.map(([r, s, t]) => { // stress at each corner from the 24 displacements
    const { B, G } = at(r, s, t), out = new Float64Array(144);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 24; j++) {
      let v = 0;
      for (let k = 0; k < 6; k++) { let e = B[k][j]; for (let m = 0; m < 9; m++) e -= G[k][m] * X[m][j]; v += D[i][k] * e; }
      out[i * 24 + j] = v;
    }
    return out;
  });
  return { K, S };
}

const SIDES = { '-x': [0, 0], '+x': [0, 1], '-y': [1, 0], '+y': [1, 1], '-z': [2, 0], '+z': [2, 1] };

/** Region of the surface: '+z', { box: [[x,y,z],[x,y,z]] }, { near: [x,y,z], radius }, any with optional side. */
function selector(region, grid) {
  const r = typeof region === 'string' ? { side: region, extreme: true } : region;
  if (!r || (r.side && !SIDES[r.side]) || (!r.side && !r.box && !r.near)) throw new Error(`Bad region ${JSON.stringify(region)}. Use '+z' (or another side), { box: [min, max] } or { near: point, radius }.`);
  return (c, axis, dir) => {
    if (r.side) { const [a, s] = SIDES[r.side]; if (axis !== a || dir !== s) return false; if (r.extreme && Math.abs(c[a] - (s ? grid.max : grid.min)[a]) > grid.d[a] * 0.6) return false; }
    if (r.box) for (let k = 0; k < 3; k++) if (c[k] < Math.min(r.box[0][k], r.box[1][k]) - grid.d[k] * 0.51 || c[k] > Math.max(r.box[0][k], r.box[1][k]) + grid.d[k] * 0.51) return false;
    if (r.near && Math.hypot(c[0] - r.near[0], c[1] - r.near[1], c[2] - r.near[2]) > (r.radius ?? 5) + Math.max(...grid.d) * 0.5) return false;
    return true;
  };
}

export function stressTest({ mesh, volume, material, fix, loads, printUp, cells = 16000 }) {
  const grid = voxelize(mesh, cells, volume), { n, d, min, fill } = grid;
  if (!grid.count) throw new Error('The part is too thin to test at this resolution.');
  const nx = n[0] + 1, ny = n[1] + 1, node = (x, y, z) => (z * ny + y) * nx + x;
  const ids = new Int32Array(nx * ny * (n[2] + 1)).fill(-1), els = new Int32Array(grid.count * 8), coords = [];
  let nodes = 0, e = 0;
  for (let z = 0; z < n[2]; z++) for (let y = 0; y < n[1]; y++) for (let x = 0; x < n[0]; x++) {
    if (!fill[(z * n[1] + y) * n[0] + x]) continue;
    for (const [a, b, c] of CORNER) {
      const X = x + (a > 0), Y = y + (b > 0), Z = z + (c > 0), g = node(X, Y, Z);
      if (ids[g] < 0) { ids[g] = nodes++; coords.push(min[0] + X * d[0], min[1] + Y * d[1], min[2] + Z * d[2]); }
      els[e++] = ids[g];
    }
  }
  const solid = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < n[0] && y < n[1] && z < n[2] && fill[(z * n[1] + y) * n[0] + x];
  const faces = []; // exposed cell faces: centre, axis, side, four nodes, area
  for (let z = 0; z < n[2]; z++) for (let y = 0; y < n[1]; y++) for (let x = 0; x < n[0]; x++) {
    if (!solid(x, y, z)) continue;
    for (let axis = 0; axis < 3; axis++) for (let dir = 0; dir < 2; dir++) {
      const o = [0, 0, 0]; o[axis] = dir ? 1 : -1;
      if (solid(x + o[0], y + o[1], z + o[2])) continue;
      const c = [x + 0.5, y + 0.5, z + 0.5]; c[axis] += dir ? 0.5 : -0.5;
      const u = (axis + 1) % 3, v = (axis + 2) % 3, q = [];
      for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const p = [x, y, z]; p[axis] += dir; p[u] += a; p[v] += b; q.push(ids[node(...p)]); }
      faces.push({ c: c.map((k, i) => min[i] + k * d[i]), axis, dir, q, area: d[u] * d[v] });
    }
  }
  const held = new Uint8Array(nodes), near = new Uint8Array(nodes), f = new Float64Array(nodes * 3);
  const pick = (region) => { const s = selector(region, grid); return faces.filter((k) => s(k.c, k.axis, k.dir)); };
  const fixed = (Array.isArray(fix) ? fix : [fix]).flatMap((r) => { const k = pick(r); if (!k.length) throw new Error(`Nothing on the part's surface is inside fix region ${JSON.stringify(r)}.`); return k; });
  for (const k of fixed) for (const i of k.q) held[i] = near[i] = 1;
  const holds = [0, 1].map((s) => [0, 1, 2].map((a) => fixed.reduce((m, k) => (s ? Math.max : Math.min)(m, k.c[a]), s ? -Infinity : Infinity))); let apart = Infinity; // where it is held, and how near the closest load is
  for (const load of loads) {
    const k = pick(load.at); if (!k.length) throw new Error(`Nothing on the part's surface is inside load region ${JSON.stringify(load.at)}.`);
    const area = k.reduce((s, a) => s + a.area, 0); for (const a of k) for (const b of fixed) { const q = (a.c[0] - b.c[0]) ** 2 + (a.c[1] - b.c[1]) ** 2 + (a.c[2] - b.c[2]) ** 2; if (q < apart) apart = q; }
    for (const a of k) for (const i of a.q) { near[i] = 1; for (let c = 0; c < 3; c++) f[i * 3 + c] += (load.force[c] * a.area) / area / 4; }
  }
  // Pieces of the grid that touch no support would drift; they carry nothing, so refuse if they are loaded.
  const reach = new Uint8Array(held), count = els.length / 8;
  for (let grew = true; grew;) {
    grew = false;
    for (let i = 0; i < count; i++) { let any = 0, all = 1; for (let k = 0; k < 8; k++) { if (reach[els[i * 8 + k]]) any = 1; else all = 0; } if (any && !all) { for (let k = 0; k < 8; k++) reach[els[i * 8 + k]] = 1; grew = true; } }
  }
  for (let i = 0; i < nodes; i++) if (!reach[i]) { if (f[i * 3] || f[i * 3 + 1] || f[i * 3 + 2]) throw new Error('A load acts on a piece that is not connected to the fixed region.'); held[i] = 1; }

  const { K, S } = brick(d, material.E, Math.min(material.nu, 0.45));
  const N = nodes * 3, u = new Float64Array(N), diag = new Float64Array(N), ue = new Float64Array(24);
  for (let i = 0; i < count; i++) for (let a = 0; a < 8; a++) for (let c = 0; c < 3; c++) diag[els[i * 8 + a] * 3 + c] += K[(a * 3 + c) * 25];
  const times = (p, out) => {
    out.fill(0);
    for (let i = 0; i < count; i++) {
      const o = i * 8;
      for (let a = 0; a < 8; a++) { const g = els[o + a] * 3; ue[a * 3] = p[g]; ue[a * 3 + 1] = p[g + 1]; ue[a * 3 + 2] = p[g + 2]; }
      for (let r = 0; r < 24; r++) { let s = 0; const q = r * 24; for (let c = 0; c < 24; c++) s += K[q + c] * ue[c]; out[els[o + ((r / 3) | 0)] * 3 + (r % 3)] += s; }
    }
    for (let i = 0; i < nodes; i++) if (held[i]) out[i * 3] = out[i * 3 + 1] = out[i * 3 + 2] = 0;
  };
  const r = Float64Array.from(f, (v, i) => (held[(i / 3) | 0] ? 0 : v)), z = new Float64Array(N), p = new Float64Array(N), Ap = new Float64Array(N);
  let rz = 0, r0 = 0, steps = 0, residual = 1;
  for (let i = 0; i < N; i++) { z[i] = r[i] / diag[i]; p[i] = z[i]; rz += r[i] * z[i]; r0 += r[i] * r[i]; }
  if (!r0) throw new Error('The loads act only on the fixed region.');
  for (; steps < 6000 && residual > 1e-6; steps++) {
    times(p, Ap);
    let pAp = 0; for (let i = 0; i < N; i++) pAp += p[i] * Ap[i];
    const a = rz / pAp; let rr = 0, next = 0;
    for (let i = 0; i < N; i++) { u[i] += a * p[i]; r[i] -= a * Ap[i]; rr += r[i] * r[i]; z[i] = r[i] / diag[i]; next += r[i] * z[i]; }
    const b = next / rz; rz = next; residual = Math.sqrt(rr / r0);
    for (let i = 0; i < N; i++) p[i] = z[i] + b * p[i];
  }
  // Average corner stresses at each node.
  const stress = new Float64Array(nodes * 6), share = new Uint8Array(nodes);
  for (let i = 0; i < count; i++) {
    for (let a = 0; a < 8; a++) { const g = els[i * 8 + a] * 3; for (let c = 0; c < 3; c++) ue[a * 3 + c] = u[g + c]; }
    for (let a = 0; a < 8; a++) { const g = els[i * 8 + a]; share[g]++; for (let k = 0; k < 6; k++) { let s = 0; for (let c = 0; c < 24; c++) s += S[a][k * 24 + c] * ue[c]; stress[g * 6 + k] += s; } }
  }
  const vm = new Float32Array(nodes), move = new Float32Array(nodes);
  // Stress right at a clamp or load patch is an artefact of the idealised contact, so it is reported apart.
  const skip = new Uint8Array(near);
  for (let i = 0; i < count; i++) for (let k = 0; k < 8; k++) if (near[els[i * 8 + k]]) { for (let m = 0; m < 8; m++) skip[els[i * 8 + m]] = 1; break; }
  let peak = 0, where = 0, contact = 0, layer = 0, sag = 0, up = printUp;
  for (let i = 0; i < nodes; i++) {
    const [xx, yy, zz, xy, yz, xz] = stress.subarray(i * 6, i * 6 + 6).map((v) => v / share[i]);
    vm[i] = Math.sqrt(0.5 * ((xx - yy) ** 2 + (yy - zz) ** 2 + (zz - xx) ** 2) + 3 * (xy * xy + yz * yz + xz * xz));
    move[i] = Math.hypot(u[i * 3], u[i * 3 + 1], u[i * 3 + 2]); if (move[i] > sag) sag = move[i];
    if (vm[i] > contact) contact = vm[i];
    if (!skip[i]) {
      if (vm[i] > peak) { peak = vm[i]; where = i; }
      if (up) { const s = xx * up[0] ** 2 + yy * up[1] ** 2 + zz * up[2] ** 2 + 2 * (xy * up[0] * up[1] + yz * up[1] * up[2] + xz * up[0] * up[2]); if (s > layer) layer = s; }
    }
  }
  const total = loads.reduce((s, l) => s.map((v, k) => v + l.force[k]), [0, 0, 0]);
  return { grid, ids, node, coords, u, vm, move, peak, peakAt: coords.slice(where * 3, where * 3 + 3).map((v) => +v.toFixed(1)), contact, layer, sag, cells: count, steps, converged: residual <= 1e-6, total, holds, apart: Math.sqrt(apart) };
}

/** Paint the result onto the part's own surface, split finely enough to show it. */
export function paint(mesh, result, maxTriangles = 60000) {
  const { grid: { n, d, min }, ids, node, u, vm } = result;
  const { positions: P, indices: I } = mesh, limit = Math.max(...d) * 2.2;
  const pos = [], disp = [], val = [];
  const sample = (p) => {
    const g = p.map((v, k) => (v - min[k]) / d[k]), b = g.map((v, k) => Math.max(0, Math.min(n[k] - 1, Math.floor(v))));
    let w = 0, s = 0; const m = [0, 0, 0];
    for (let reach = 0; reach < 3 && !w; reach++) for (let z = b[2] - reach; z <= b[2] + 1 + reach; z++) for (let y = b[1] - reach; y <= b[1] + 1 + reach; y++) for (let x = b[0] - reach; x <= b[0] + 1 + reach; x++) {
      if (x < 0 || y < 0 || z < 0 || x > n[0] || y > n[1] || z > n[2]) continue;
      const i = ids[node(x, y, z)]; if (i < 0) continue;
      const k = 1 / (0.02 + (g[0] - x) ** 2 + (g[1] - y) ** 2 + (g[2] - z) ** 2);
      w += k; s += k * vm[i]; for (let c = 0; c < 3; c++) m[c] += k * u[i * 3 + c];
    }
    pos.push(...p); disp.push(...m.map((v) => (w ? v / w : 0))); val.push(w ? s / w : 0);
  };
  const stack = [];
  for (let t = 0; t < I.length; t += 3) stack.push([0, 1, 2].map((k) => [P[I[t + k] * 3], P[I[t + k] * 3 + 1], P[I[t + k] * 3 + 2]]));
  const mid = (a, b) => a.map((v, k) => (v + b[k]) / 2), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  while (stack.length) {
    const [a, b, c] = stack.pop(), l = [dist(a, b), dist(b, c), dist(c, a)], k = l.indexOf(Math.max(...l));
    if (l[k] > limit && pos.length / 9 + stack.length < maxTriangles) {
      const v = [a, b, c], p = v[k], q = v[(k + 1) % 3], o = v[(k + 2) % 3], m = mid(p, q);
      stack.push([p, m, o], [m, q, o]);
    } else { sample(a); sample(b); sample(c); }
  }
  return { positions: new Float32Array(pos), moves: new Float32Array(disp), values: new Float32Array(val) };
}
