// The idea on the drawing board: see-through shapes that draw themselves in, with the part being worked on lit up.
import * as THREE from 'three';
const dusk = matchMedia('(prefers-color-scheme: dark)'), calm = matchMedia('(prefers-reduced-motion: reduce)'), AX = { x: [0, 0, -Math.PI / 2], y: [0, 0, 0], z: [Math.PI / 2, 0, 0] };
function solid(s) {
  const v = s.v; let g;
  if (s.kind === 'box') { const [w, d, h] = v.slice(3), r = Math.min(s.round ?? 0, w / 2.01, d / 2.01); if (r > 0) { const o = new THREE.Shape(), x = -w / 2, y = -d / 2; o.moveTo(x + r, y).lineTo(x + w - r, y).absarc(x + w - r, y + r, r, -Math.PI / 2, 0).lineTo(x + w, y + d - r).absarc(x + w - r, y + d - r, r, 0, Math.PI / 2).lineTo(x + r, y + d).absarc(x + r, y + d - r, r, Math.PI / 2, Math.PI).lineTo(x, y + r).absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); g = new THREE.ExtrudeGeometry(o, { depth: h, bevelEnabled: false, curveSegments: 8 }); } else g = new THREE.BoxGeometry(w, d, h).translate(0, 0, h / 2); g.translate(v[0], v[1], v[2]); }
  else if (s.kind === 'cylinder') { g = new THREE.CylinderGeometry(v[3] / 2, v[3] / 2, v[4], 40).translate(0, v[4] / 2, 0).rotateX(AX[s.axis ?? 'z'][0]).rotateZ(AX[s.axis ?? 'z'][2]).translate(v[0], v[1], v[2]); }
  else if (s.kind === 'ball') g = new THREE.SphereGeometry(v[3] / 2, 32, 20).translate(v[0], v[1], v[2]);
  else if (s.kind === 'ring') { g = new THREE.TorusGeometry((v[3] - v[4]) / 2, v[4] / 2, 14, 48); if (s.axis === 'x') g.rotateY(Math.PI / 2); if (s.axis === 'y') g.rotateX(Math.PI / 2); g.translate(v[0], v[1], v[2]); }
  else { const a = new THREE.Vector3(...v.slice(0, 3)), b = new THREE.Vector3(...v.slice(3, 6)), l = Math.max(0.01, a.distanceTo(b)); g = new THREE.CylinderGeometry(v[6] / 2, v[6] / 2, l, 24).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())).translate(...a.add(b).multiplyScalar(0.5).toArray()); }
  return s.mirror ? [g, g.clone().scale(...(s.mirror === 'x' ? [-1, 1, 1] : [1, -1, 1]))] : [g];
}
export class Draft {
  constructor(stage) { this.stage = stage; this.group = new THREE.Group(); stage.scene.add(this.group); stage.aside.push(this.group); stage.layers.push(this); this.parts = new Map(); }
  get on() { return this.parts.size > 0; }
  /** Parts whose lines did not change stay as they are; new or changed ones draw in. */
  show(shapes, doing) {
    const by = new Map(); for (const s of shapes) { if (!by.has(s.part)) by.set(s.part, []); by.get(s.part).push(s); }
    for (const [name, p] of this.parts) if (!p.leaving && JSON.stringify(by.get(name)) !== p.key) this.leave(p, name);
    let n = 0; for (const [name, list] of by) { if (this.parts.has(name)) continue; const group = new THREE.Group(), line = new THREE.LineBasicMaterial({ transparent: true, opacity: 0 }), fill = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), lines = []; line.toneMapped = false;
      for (const s of list) for (const g of solid(s)) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(g, s.kind === 'ball' || s.kind === 'ring' ? 14 : 24), line); if (['ball', 'ring'].includes(s.kind)) e.visible = false; lines.push(e); const m = new THREE.Mesh(g, fill); m.renderOrder = 2; group.add(m, e); }
      this.group.add(group); this.parts.set(name, { group, line, fill, lines, key: JSON.stringify(list), t0: performance.now() + (calm.matches ? -5000 : 90 * n++), lit: 0, box: new THREE.Box3().setFromObject(group) }); }
    this.doing = doing; this.stage.draw();
  }
  leave(p, name) { p.leaving = performance.now(); this.parts.delete(name); (this.old ??= []).push(p); }
  clear() { for (const [name, p] of this.parts) this.leave(p, name); this.stage.draw(); }
  tick(now, dt) {
    if (!this.on && !this.old?.length) return false; const tone = dusk.matches ? '#7db4ff' : '#2468d8', hot = dusk.matches ? '#ffc07a' : '#d2591a';
    for (const [name, p] of this.parts) { const t = Math.max(0, Math.min(1, (now - p.t0) / 750)), want = this.doing === name ? 1 : 0; p.lit += (want - p.lit) * Math.min(1, dt * 7); const beat = 0.5 + 0.5 * Math.sin(now / 420); p.line.color.set(tone).lerp(new THREE.Color(hot), p.lit); p.fill.color.copy(p.line.color); p.line.opacity = Math.min(1, t * 3) * (0.62 + p.lit * 0.38); p.fill.opacity = Math.max(0, t - 0.35) * (0.1 + p.lit * (0.15 + 0.08 * beat)); for (const l of p.lines) { const c = l.geometry.attributes.position.count; l.geometry.setDrawRange(0, Math.ceil((t * c) / 2) * 2); } }
    this.old = (this.old ?? []).filter((p) => { const t = (now - p.leaving) / 260; if (t >= 1) { this.group.remove(p.group); p.group.traverse((o) => o.geometry?.dispose()); p.line.dispose(); p.fill.dispose(); return false; } p.line.opacity = 0.6 * (1 - t); p.fill.opacity = 0.12 * (1 - t); return true; }); return true;
  }
  box(name) { const b = new THREE.Box3(); if (name) { const p = this.parts.get(name); if (!p) return null; b.copy(p.box); } else for (const p of this.parts.values()) b.union(p.box); if (b.isEmpty()) return null; const lo = b.min.toArray(), hi = b.max.toArray(); return { lo, hi, mid: lo.map((v, k) => (v + hi[k]) / 2), size: hi.map((v, k) => v - lo[k]) }; }
}
