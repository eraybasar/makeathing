// The cables. They are redrawn from wherever their parts are, so they follow a joint, a drag, or the film.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { apply, cross, turn } from '../math.js';
import { course, plugBoxes, strands, tube } from '../wiring.js';

const band = (w, h) => { const box = (x, y, r) => { const s = new THREE.Shape(), a = x / 2, b = y / 2; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b); return s; }, out = box(w + 1.4, h + 1.4, 1.4); out.holes.push(box(w, h, 0.8)); return new THREE.ExtrudeGeometry(out, { depth: 2.4, bevelEnabled: false }).translate(0, 0, -1.2); };
const V = (a) => new THREE.Vector3(...a), SIDES = 8, clear = (g) => { g.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); g.clear(); };
export class Loom {
  constructor(stage) { this.stage = stage; this.group = new THREE.Group(); stage.scene.add(this.group); stage.aside.push(this.group); this.film = null; this.lit = null; this.looms = []; this.ties = []; stage.loom = this; }
  skin(color, o = {}) { return new THREE.MeshStandardMaterial({ color, roughness: 0.5, clippingPlanes: [this.stage.plane], clipShadows: true, ...o }); }
  open(design) {
    clear(this.group); this.of = design; this.key = null; this.looms = (design.wires ?? []).map((w) => { const g = new THREE.Group(); this.group.add(g); const ends = [w.a, w.b].map((e) => { const o = new THREE.Group(); for (const b of plugBoxes(w, e)) { const m = new THREE.Mesh(b.round ? new THREE.CylinderGeometry(b.w / 2, b.w / 2, b.len, 20).rotateX(Math.PI / 2) : new RoundedBoxGeometry(b.w, b.d, b.len, 2, Math.min(b.d, 2) * 0.16), this.skin(b.color, /ferrule|bare/.test(e.plug) ? { metalness: 0.8, roughness: 0.35 } : {})); m.position.set(b.x, 0, b.len / 2); m.castShadow = true; o.add(m); } o.matrixAutoUpdate = false; g.add(o); return o; }); return { w, g, ends, cores: null }; });
    this.ties = (design.guides ?? []).filter((q) => q.tie && q.count).map((q) => { const m = new THREE.Group(), skin = this.skin('#2a2e30'), wide = Math.max(3, q.wide), deep = 3.4, ring = new THREE.Mesh(band(wide + 1.4, deep + 1 + q.grip), skin); ring.position.y = -q.grip / 2; ring.castShadow = true; const head = new THREE.Mesh(new RoundedBoxGeometry(3.4, 2.6, 3.6, 2, 0.4), skin); head.position.set(wide / 2 - 0.5, deep / 2 + 1.2, 0); const tail = new THREE.Mesh(new RoundedBoxGeometry(2.4, 15, 1, 2, 0.3), skin); tail.position.set(wide / 2 - 0.5, deep / 2 + 9, 0); m.add(ring, head, tail); m.tail = tail; m.matrixAutoUpdate = false; this.group.add(m); return { q, m }; });
  }
  /** Called every frame. Returns true when something had to be redrawn. */
  update() {
    const st = this.stage; if (st.design && st.design !== this.of) this.open(st.design); if (!this.looms.length) return false; const M = {}, fade = {}; for (const i of st.items) if (!i.gone) { M[i.id] = i.matrix; fade[i.id] = i.alpha.v; }
    const seen = (e) => (e.inst ? fade[e.inst] ?? 0 : 1), key = `${Object.values(M).map((m) => m.map((v) => Math.round(v * 200)).join()).join()}|${Object.values(fade).map((v) => v.toFixed(2)).join()}|${this.lit}|${JSON.stringify(this.film)}`; if (key === this.key) return false; this.key = key;
    for (const l of this.looms) {
      const { w, g } = l, f = this.film ? this.film.wires?.[w.id] : { e: 1, a: 0, b: 0 }, a = w.via.every((v) => !v.on || fade[v.on] > 0.02) ? Math.min(seen(w.a), seen(w.b)) : 0; g.visible = !!f && a > 0.02; if (!g.visible) continue; const c = course(w, M, { pull: { a: f.a, b: f.b }, step: 2.6 }), S = strands(w, c);
      if (!l.cores) { l.cores = S.map((s) => { const m = new THREE.Mesh(new THREE.BufferGeometry(), this.skin(s.color, { roughness: 0.42 })); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); return m; }); }
      S.forEach((s, k) => { const t = tube(s.points, s.r, SIDES), G = l.cores[k].geometry, P = G.getAttribute('position'); if (P?.array.length === t.positions.length) { P.array.set(t.positions); P.needsUpdate = true; const N = G.getAttribute('normal'); N.array.set(t.normals); N.needsUpdate = true; } else { G.dispose(); const n = (l.cores[k].geometry = new THREE.BufferGeometry()); n.setAttribute('position', new THREE.BufferAttribute(t.positions, 3)); n.setAttribute('normal', new THREE.BufferAttribute(t.normals, 3)); n.setIndex(new THREE.BufferAttribute(t.indices, 1)); } l.cores[k].geometry.setDrawRange(0, f.e >= 1 ? Infinity : Math.max(1, Math.round(f.e * (s.points.length - 1))) * SIDES * 6); });
      const set = (o, p, out, across) => { const y = cross(out, across); o.matrix.makeBasis(V(across), V(y), V(out)).setPosition(...p); }; set(l.ends[0], c.A.mouth, c.A.out, c.A.across);
      if (f.e >= 1) set(l.ends[1], c.B.mouth, c.B.out, c.B.across); else { const n = c.points.length - 1, k = Math.min(n, Math.max(1, Math.round(f.e * n))), t = c.points[k].map((v, x) => v - c.points[k - 1][x]), z = Math.hypot(...t) || 1, back = t.map((v) => -v / z), len = Math.max(0, ...plugBoxes(w, w.b).map((b) => b.len)), s = c.sides[k]; set(l.ends[1], c.points[k].map((v, x) => v - back[x] * len), back, s); }
      l.ends.forEach((o, k) => { o.visible = !f.hide?.[k] && (k === 0 || f.e > 0.3 || !!plugBoxes(w, w.b)[0] && !/tab|ferrule|bare/.test(w.b.plug)); });
      for (const m of [...l.cores, ...l.ends.flatMap((o) => o.children)]) { const q = m.material; if (q.transparent !== a < 0.99) { q.transparent = a < 0.99; q.needsUpdate = true; } q.opacity = a; q.emissive.set(this.lit === w.id ? q.color : '#000').multiplyScalar(0.55); }
    }
    for (const { q, m } of this.ties) { const e = this.film ? this.film.ties?.[q.id] ?? 0 : 2, a = q.on ? fade[q.on] ?? 0 : 1; m.visible = e > 0 && a > 0.02 && !!q.side; if (!m.visible) continue; const T = q.on ? M[q.on] : null, p = T ? apply(T, q.at) : q.at, o = T ? turn(T, q.out) : q.out, s = T ? turn(T, q.side) : q.side, z = cross(s, o), k = 1 + Math.max(0, 1 - e) * 0.9; m.tail.visible = e < 1.5; m.matrix.makeBasis(V(s), V(o), V(z)).scale(new THREE.Vector3(k, k, 1)).setPosition(...p); }
    return true;
  }
}
