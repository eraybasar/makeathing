// Labels for what you can do in Try it. Each has a line in the scene itself: it leaves the part square to its surface, bends clear of the
// work and ends at the words. Being real geometry, it goes behind whatever stands in front of it.
import * as THREE from 'three';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { Glide } from './glide.js';
import { hull, spot } from './spots.js';
const DIRS = []; for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) DIRS.push(new THREE.Vector3(x, y, z).normalize());
const BALL = new THREE.SphereGeometry(1, 20, 14), flat = (color, more) => new THREE.MeshBasicMaterial({ color, toneMapped: false, ...more });

export class Tips {
  constructor(stage) { this.stage = stage; this.scene = new THREE.Scene(); this.pins = []; this.ray = new THREE.Raycaster(); this.at = performance.now(); stage.tips = this; }
  /** pins: { el, b, item | extra, spot?, low? }. low: only words under the work, without a line. */
  set(pins) {
    this.clear(); this.pins = pins; this.pose = null; for (const p of pins) {
      p.wide = p.b.offsetWidth; p.tall = p.b.offsetHeight || 30; p.seen = new Glide(0, 0.3); p.el.style.opacity = 0; if (p.low) continue;
      const line = (color, linewidth, opacity, order) => { const g = new LineGeometry(); g.setPositions(new Array(12).fill(0)); const l = new Line2(g, new LineMaterial({ color, linewidth, opacity, transparent: true, depthWrite: false, toneMapped: false })); l.frustumCulled = false; l.renderOrder = order; l.most = opacity; return l; };
      p.lines = [line('#0b1416', 3.8, 0.3, 0), line('#ffffff', 1.7, 1, 2)]; p.ball = new THREE.Mesh(BALL, flat('#ffffff', { transparent: true })); p.rim = new THREE.Mesh(BALL, flat('#0b1416', { transparent: true, opacity: 0.3, depthWrite: false })); p.ball.renderOrder = 3; p.rim.renderOrder = 1; this.scene.add(...p.lines, p.ball, p.rim);
    }
    this.stage.draw();
  }
  /** Panels and buttons that a label must not cover. */
  stands() { const o = this.stage.host.getBoundingClientRect(); return (this.others?.() ?? []).map((e) => e.getBoundingClientRect()).filter((q) => q.width).map((q) => ({ x: q.x - o.x + q.width / 2, y: q.y - o.y + q.height / 2, w: q.width, h: q.height })); }
  remove(p) { p.el.remove(); this.pins = this.pins.filter((q) => q !== p); for (const m of [...(p.lines ?? []), p.ball, p.rim]) if (m) { this.scene.remove(m); if (m.geometry !== BALL) m.geometry.dispose(); m.material.dispose(); } }
  clear() { for (const p of this.pins) this.remove(p); }

  /** Places on a part's surface that can be reached from outside, with the way out from each. In the part's own coordinates. */
  reach(p) {
    const st = this.stage, items = st.items.filter((i) => !i.gone), it = p.item, m = it.o.matrixWorld, back = m.clone().invert(), { min, max } = it.shape.box, mid = new THREE.Vector3(...(p.spot ?? [0, 1, 2].map((k) => (min[k] + max[k]) / 2))).applyMatrix4(m), far = Math.hypot(...st.box().size) * 1.5, meshes = items.map((i) => i.hit), out = [];
    const first = (from, dir, most) => { this.ray.set(from, dir); this.ray.far = most; return this.ray.intersectObjects(meshes, false)[0]; };
    const keep = (at, n) => { const to = n.clone().transformDirection(back); out.push({ at: at.clone().applyMatrix4(back), n: to }); }, square = (h, d) => { const n = h.face.normal.clone().transformDirection(m); if (n.dot(d) < 0) n.negate(); return n.dot(d) > 0.3 && !first(h.point.clone().addScaledVector(n, far * 1e-3), n, far) ? n : d; };
    for (const d of DIRS) { const h = first(mid.clone().addScaledVector(d, far), d.clone().negate(), far * 2); if (h?.object === it.hit) keep(h.point, square(h, d)); }
    if (!out.length) { // tucked in somewhere: look out from the surface instead
      const g = it.shape.g, pos = g.attributes.position, ix = g.index, count = (ix ? ix.count : pos.count) / 3, [a, b, c] = [0, 0, 0].map(() => new THREE.Vector3()), v = (q, n) => q.fromBufferAttribute(pos, ix ? ix.getX(n) : n).applyMatrix4(m);
      for (let k = 0; k < 90; k++) { const t = Math.floor(((k + 0.5) / 90) * count) * 3; v(a, t); v(b, t + 1); v(c, t + 2); const at = a.clone().add(b).add(c).divideScalar(3), n = b.sub(a).cross(c.sub(a)).normalize(); if (n.lengthSq() > 0.5 && !first(at.clone().addScaledVector(n, far * 1e-3), n, far)) keep(at, n); }
    }
    if (!out.length) { const n = mid.clone().sub(new THREE.Vector3(...st.box().mid)); keep(mid, n.lengthSq() > 1e-6 ? n.normalize() : new THREE.Vector3(0, 0, 1)); }
    return out;
  }
  /** Which of them to use from where the camera is: one that faces it at a slant, else whatever the part has. */
  choose(p, eye, mid) {
    const m = p.item.o.matrixWorld, at = new THREE.Vector3(), n = new THREE.Vector3(); let best = null, most = -Infinity;
    for (const q of p.ways) { at.copy(q.at).applyMatrix4(m); n.copy(q.n).transformDirection(m); const c = eye.clone().sub(at).normalize(), f = n.dot(c), off = at.clone().sub(mid).normalize(), s = (f > 0.1 ? 1 - Math.abs(f - 0.5) * 0.7 : f - 0.6) + 0.35 * n.dot(off) - (n.z < -0.4 ? 0.6 : 0) + (q === p.way ? 0.22 : 0) - (q.hid ? 0.8 : 0); if (s > most) { most = s; best = q; } }
    return best;
  }
  /** See whether one more of a part's places is hidden behind another part. One a frame, so that turning the camera stays quick. */
  peek(p, eye) {
    const q = p.ways[(p.next = ((p.next ?? -1) + 1) % p.ways.length)], m = p.item.o.matrixWorld, at = q.at.clone().applyMatrix4(m), to = eye.clone().sub(at), far = to.length(); if (q.n.clone().transformDirection(m).dot(to) <= 0) { q.hid = false; return; } to.divideScalar(far);
    this.ray.set(at.addScaledVector(to, far * 2e-3), to); this.ray.far = far; q.hid = this.ray.intersectObjects(this.stage.items.filter((i) => !i.gone && i.o.visible).map((i) => i.hit), false).length > 0;
  }

  draw(r, camera) {
    if (!this.pins.length) return; const st = this.stage, now = performance.now(), dt = Math.min(0.05, (now - this.at) / 1000); this.at = now; if (st.settling) { st.draw(); return; }
    const { clientWidth: w, clientHeight: h } = st.host, box = st.box(), size = Math.hypot(...box.size), mid = new THREE.Vector3(...box.mid), eye = camera.position, px = (2 * Math.tan((camera.fov * Math.PI) / 360)) / h, look = new THREE.Vector3(); camera.getWorldDirection(look);
    const flatOf = (v) => st.project(v.toArray()), deep = (v) => v.clone().sub(eye).dot(look), lift = (x, y, d) => { const q = new THREE.Vector3((x / w) * 2 - 1, 1 - (y / h) * 2, 0.5).unproject(camera).sub(eye).normalize(); return q.multiplyScalar(d / q.dot(look)).add(eye); };
    // Where the words go is worked out some twenty times a second at most, and not at all once everything rests. They glide there on every frame.
    const pose = [...camera.matrixWorld.elements, ...camera.projectionMatrix.elements, w, h, ...Object.values(st.inset).map((g) => g.v), ...this.pins.flatMap((p) => p.item?.o.matrix.elements ?? p.extra?.mesh.position.toArray() ?? [])].map((v) => v.toFixed(2)).join(); if (pose !== this.pose) { this.pose = pose; this.left = 30; }
    let moving = this.left > 0; const think = this.pins.some((p) => !p.box) || (moving && now - (this.thought ?? 0) > 45); if (think) { this.thought = now; if (this.left > 0) this.left--; }
    const parts = !think ? [] : st.items.filter((i) => !i.gone && i.o.visible).map((i) => hull(st.corners(i).map((q) => st.project(q)))), round = think ? [hull(parts.flat())] : [], over = new Map(); for (const p of this.pins) if (p.extra) { const b = new THREE.Box3().setFromObject(p.extra.mesh), c = []; for (let n = 0; n < 8; n++) c.push([n & 1 ? b.max.x : b.min.x, n & 2 ? b.max.y : b.min.y, n & 4 ? b.max.z : b.min.z]); over.set(p, b); if (think) round.push(hull(c.map((q) => st.project(q)))); }
    const i = st.inset, room = { x0: i.left.v + 10, y0: 76, x1: w - i.right.v - 10, y1: h - i.bottom.v - 10 }, blocks = think ? this.stands() : [], taken = [], floor = st.spot?.z ?? -Infinity;
    if (think) for (const p of this.pins) if (p.low) { const ys = round[0].map((q) => q[1]), [x] = flatOf(mid), b = { x: Math.max(room.x0 + p.wide / 2, Math.min(room.x1 - p.wide / 2, x)), y: Math.min(blocks[0] ? blocks[0].y - blocks[0].h / 2 - 22 : room.y1 - 22, Math.max(...ys) + 26), w: p.wide, h: p.tall }; p.box = b; taken.push({ box: b, line: [[x, b.y], [x, b.y]] }); }
    const placed = this.pins.filter((p) => !p.low).map((p) => {
      const root = new THREE.Vector3(), n = new THREE.Vector3(0, 0, 1); if (p.item) { p.ways ??= this.reach(p); if (think) this.peek(p, eye); const q = think || !p.way ? this.choose(p, eye, mid) : p.way; if (!p.a) { p.a = q.at.clone(); p.n = q.n.clone(); } p.way = q; const k = 1 - Math.exp(-dt / 0.09); if (p.a.distanceToSquared(q.at) > size * size * 1e-8) { p.a.lerp(q.at, k); p.n.lerp(q.n, k).normalize(); moving = true; } root.copy(p.a).applyMatrix4(p.item.o.matrixWorld); n.copy(p.n).transformDirection(p.item.o.matrixWorld); } else { const b = over.get(p); b.getCenter(root); root.z = b.max.z; }
      const bend = root.clone().addScaledVector(n, Math.max(size * 0.07, deep(root) * px * 16)); if (bend.z < floor + size * 0.02) bend.z = floor + size * 0.02; return Object.assign(p, { root, bend, r2: flatOf(root), b2: flatOf(bend), d: deep(bend) });
    }).sort((a, b) => a.b2[1] - b.b2[1]);
    if (think) for (const p of placed) {
      const q = spot({ from: p.b2, lean: [p.b2[0] - p.r2[0], p.b2[1] - p.r2[1]], size: [p.wide, p.tall], round, parts, taken, blocks, room, was: p.went, sunk: ([x, y]) => lift(x, y, p.d).z < floor }); p.went = q.way; p.box = q.box; taken.push({ box: q.box, line: [p.b2, [q.box.x, q.box.y]] });
      const side = Math.abs(q.c) > 0.45, s = Math.sign(side ? q.c : q.s) || 1, want = [q.box.x, q.box.y, side ? (-s * p.wide) / 2 : 0, side ? 0 : (-s * p.tall) / 2, side ? -s * 16 : 0, side ? 0 : -s * 10];
      if (!p.go) p.go = want.map((v) => new Glide(v, 0.16)); else p.go.forEach((g, k) => { g.to = want[k]; });
    }
    for (const p of this.pins) {
      const gone = !p.low && (p.r2[0] < -40 || p.r2[0] > w + 40 || p.r2[1] < -40 || p.r2[1] > h + 40 || p.d <= 0); p.seen.to = gone ? 0 : 1; if (p.seen.step(dt)) moving = true; p.el.style.opacity = p.seen.v.toFixed(3); p.el.classList.toggle('away', gone); let { x, y } = p.box;
      if (!p.low) {
        for (const g of p.go) if (g.step(dt)) moving = true; const [gx, gy, ax, ay, sx, sy] = p.go.map((g) => g.v); x = gx; y = gy; const pts = [p.root, p.bend, lift(x + ax + sx, y + ay + sy, p.d), lift(x + ax, y + ay, p.d)];
        for (const l of p.lines) { const data = l.geometry.attributes.instanceStart.data, a = data.array; for (let k = 0; k < 3; k++) { pts[k].toArray(a, k * 6); pts[k + 1].toArray(a, k * 6 + 3); } data.needsUpdate = true; l.material.opacity = l.most * p.seen.v; }
        const k = deep(p.root) * px; p.ball.position.copy(p.root); p.rim.position.copy(p.root); p.ball.scale.setScalar(k * 4.2); p.rim.scale.setScalar(k * 5.6); p.ball.material.opacity = p.seen.v; p.rim.material.opacity = 0.3 * p.seen.v;
      }
      p.el.style.transform = `translate(${(x - p.wide / 2).toFixed(1)}px, ${(y - p.tall / 2).toFixed(1)}px)`;
    }
    const fresh = r.shadowMap.needsUpdate; r.shadowMap.needsUpdate = false; r.render(this.scene, camera); r.shadowMap.needsUpdate = fresh; if (moving) st.draw();
  }
}
