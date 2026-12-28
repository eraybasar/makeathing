// The 3D view. One set of parts lives here across every tab: tabs only say where parts belong, and everything glides there from wherever it is.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { apply, bounds, compose, translation, invert, turn, pose, placement } from '../math.js';
import { explosion, apart, instancesOf } from '../explode.js';
import { surface, printed } from './surface.js';
import { Layers } from './layers.js';
import { faceted, pale } from '../plate.js';
import { Contact, grid, boards } from './land.js';
import { scenery } from './places.js';
import { Dust } from './dust.js';
import { Lens } from './lens.js';
import { Pace, STEPS } from './pace.js';
import { Glide } from './glide.js';
import { Lamps, glowing } from './lamps.js';
import { prop } from './props.js';

const dusk = matchMedia('(prefers-color-scheme: dark)'), still = matchMedia('(prefers-reduced-motion: reduce)');
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const V = (a) => new THREE.Vector3(...a), AXIS = { x: 0, y: 1, z: 2 };

export class Stage {
  constructor(host) {
    Object.assign(this, { host, items: [], extra: [], mats: [], values: {}, hidden: new Set(), ghosts: null, selected: new Set(), hovered: null, section: null, live: false, clock: performance.now(), dirty: true });
    this.layers = []; this.aside = []; this.grow = null; this.apart = new Glide(0, 0.3); this.cut = new Glide(0, 0.26); this.inset = { left: new Glide(0, 0.2), right: new Glide(0, 0.2), top: new Glide(0, 0.2), bottom: new Glide(0, 0.2) };
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, stencil: true })); r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.localClippingEnabled = true; r.toneMapping = THREE.NeutralToneMapping; r.autoClear = false;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; host.append(r.domElement);
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(30, 1, 1, 20000); this.camera.up.set(0, 0, 1); this.camera.position.set(200, -300, 170);
    const pm = new THREE.PMREMGenerator(r); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.scene.environmentIntensity = 0.55; this.scene.environmentRotation.set(Math.PI / 2, 0, 0); this.studio = this.scene.environment; this.pm = pm;
    this.sun = new THREE.DirectionalLight('#fff4e6', 2.5); this.sun.castShadow = true; { const n = matchMedia('(pointer: coarse)').matches ? 2048 : 4096; this.sun.shadow.mapSize.set(n, n); } this.sun.shadow.radius = 5; const fill = (this.fill = new THREE.DirectionalLight('#dbe9ff', 0.5)); fill.position.set(-2, -1, 1); this.scene.add(this.sun, this.sun.target, fill);
    this.controls = new OrbitControls(this.camera, r.domElement); Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.12, zoomToCursor: true, rotateSpeed: 0.85 }); this.controls.addEventListener('change', () => this.draw()); this.controls.addEventListener('start', () => { this.flight = this.framed = null; this.drift(false); this.ontouch?.(); });
    this.plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e9); // always present, usually far away, so nothing recompiles when a cut starts
    this.model = new THREE.Group(); this.scene.add(this.model); this.frame = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([V([-0.5, -0.5, 0]), V([0.5, -0.5, 0]), V([0.5, 0.5, 0]), V([-0.5, 0.5, 0])]), new THREE.LineBasicMaterial({ color: '#2f7be6', transparent: true, opacity: 0.9 })); this.frame.visible = false; this.scene.add(this.frame);
    // The half a cut takes away stays as a grey ghost. It is painted before everything else, so it never veils the cut face.
    this.beyond = new THREE.Plane(); this.faint = new THREE.Group(); this.faint.visible = false; this.scene.add(this.faint); const under = { clippingPlanes: [this.beyond], depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };
    this.haze = new THREE.MeshBasicMaterial(under); this.wisps = new THREE.LineBasicMaterial(under); const tint = () => { const d = dusk.matches; this.haze.color.set(d ? '#c9d2d2' : '#5b686b'); this.haze.opacity = d ? 0.06 : 0.08; this.wisps.color.set(d ? '#dfe6e6' : '#1a2629'); this.wisps.opacity = d ? 0.22 : 0.27; this.draw(); }; dusk.addEventListener('change', tint); dusk.addEventListener('change', () => { if (this.there.to > 0 && this.placed) { this.place(...this.placed); this.mood(); } }); tint();
    this.land = new THREE.Group(); this.scene.add(this.land); this.dust = new Dust(this.land); this.sheetsOut = []; this.contact = new Contact(r); this.lens = new Lens(r); this.lamps = new Lamps(this); this.glim = new Glide(1, 0.3); this.rule = grid(this.contact); this.rule.mesh.changed = () => this.draw(); this.land.add(this.rule.mesh, this.rule.shade); this.ruled = new Glide(0, 0.24); this.there = new Glide(0, 0.34); this.inked = 1;
    this.deposit = new Layers(r.capabilities.getMaxAnisotropy()); this.scene.add(this.deposit.group); this.aside.push(this.deposit.group); this.stood = { list: null, group: new THREE.Group() }; this.scene.add(this.stood.group); this.aside.push(this.stood.group); this.hatch = hatch(); this.sheet = new THREE.PlaneGeometry(1, 1); this.outline = outline();
    new ResizeObserver(() => this.resize()).observe(host); this.resize();
    this.light = STEPS[0]; this.turn = 0; this.pace = new Pace((step) => this.lighten(step));
    const loop = (now) => { requestAnimationFrame(loop); this.tick(now); this.pace.see(now, this.there.to > 0); }; requestAnimationFrame(loop);
  }
  draw() { this.dirty = true; }
  /** Give up a little of the picture, or take it back. */
  lighten(step) { this.light = step; this.lamps.every = step.haze; const full = Math.min(devicePixelRatio, 2); this.renderer.setPixelRatio(step.sharp === 1 ? full : Math.max(Math.min(full, 0.8), full * step.sharp)); this.resize(); this.onlight?.(step); }
  /** What a plain drag does: slide the camera, or turn it. */
  panning(on) { const c = this.controls; c.mouseButtons.LEFT = on ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE; c.touches.ONE = on ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE; }
  /** In a room, keep what the camera looks at above the ground and within reach of the work. */
  within() { if (!(this.there.to > 0) || !this.world) return; const t = this.controls.target, was = t.clone(), s = this.world.scale * 900, m = this.box().mid, low = (this.spot?.z ?? -Infinity) - t.z; if (low > 0) { const d = this.camera.position.clone().sub(t), flat = Math.hypot(d.x, d.y) || 1, by = (low * Math.min(6, flat / Math.max(1, d.z))) / flat; t.x += d.x * by; t.y += d.y * by; } // the table stops it going lower: carry on along the top
    t.set(Math.max(m[0] - s, Math.min(m[0] + s, t.x)), Math.max(m[1] - s, Math.min(m[1] + s, t.y)), Math.max(this.spot?.z ?? -Infinity, Math.min(m[2] + s, t.z))); if (!t.equals(was)) this.camera.position.add(t).sub(was); }
  /** Circle slowly round the work, until someone takes hold of it. */
  drift(on) { this.controls.autoRotate = on && !still.matches; this.controls.autoRotateSpeed = 0.9; this.draw(); }
  resize() {
    const { clientWidth: w, clientHeight: h } = this.host; if (!w || !h) return; const size = `${w} ${h}`, other = this.sized !== size;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; const s = this.renderer.getDrawingBufferSize(new THREE.Vector2()); this.outline.target.setSize(s.x, s.y); this.lens.size(s.x, s.y); this.lamps.size(s.x, s.y); this.outline.uniforms.px.value.set(1 / s.x, 1 / s.y).multiplyScalar(this.renderer.getPixelRatio());
    this.offset(); this.sized = size; if (other) this.reframe();
    this.tick(performance.now(), true);
  }
  /** Another size, or panels in other places, show more or less of the work: frame it again, or, where someone placed the camera, step back by as much. */
  reframe() {
    if (!this.host.clientWidth || !this.host.clientHeight) return; const room = Math.min(...this.slopes()), was = this.room; this.room = room;
    if (this.framed) { const { direction, box, tight, ms, t0, seen } = this.framed; this.look(this.flight || !seen ? direction : null, { box, tight, ms: Math.max(0, t0 + ms - performance.now()) }); } else if (was) { this.camera.position.sub(this.controls.target).multiplyScalar(was / room).add(this.controls.target); this.draw(); }
  }
  /** How much of the view, as a slope from the camera, is free of panels: up and across. */
  slopes() { const { clientWidth: w, clientHeight: h } = this.host, i = this.inset, v = Math.tan((this.camera.fov * Math.PI) / 360); return [(v * Math.max(120, h - i.top.to - i.bottom.to)) / h, (v * Math.max(120, w - i.left.to - i.right.to)) / h]; }
  offset() { const { clientWidth: w, clientHeight: h } = this.host, i = this.inset; this.camera.setViewOffset(w, h, (i.right.v - i.left.v) / 2, (i.bottom.v - i.top.v) / 2, w, h); }
  /** Space taken by panels, so the work stays centred in what is left. */
  margins(m, now) { for (const [k, v] of Object.entries(m)) { if (now) this.inset[k].jump(v); else this.inset[k].to = v; } if (now) this.offset(); this.room = Math.min(...this.slopes()); this.draw(); }

  /* ---------- one frame ---------- */
  tick(now, force) {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.clock) / 1000)); this.clock = now; let moved = false, shade = false;
    if (Object.values(this.inset).map((g) => g.step(dt)).some(Boolean)) { this.offset(); moved = true; }
    if (this.flight) { this.fly(now); moved = true; } else { this.controls.update(dt); this.within(); }
    this.ontick?.(now, dt); for (const l of this.layers) if (l.tick(now, dt)) moved = true;
    if (this.dust.list.length) { this.dust.tick(dt, this.renderer.domElement.height); moved = true; } if (this.apart.step(dt)) shade = true;
    if (this.live || shade || this.items.some((i) => i.from)) { if (this.arrange(now)) shade = true; } // in Try it this runs all the time, and mostly nothing has moved
    for (const i of [...this.items]) {
      if (i.alpha.step(dt)) { shade = true; this.fade(i); if (i.gone && !i.alpha.moving) this.drop(i); }
      if (i.tint) { i.mix = Math.min(1, i.mix + dt / 0.28); i.mesh.material.color.lerpColors(i.tint[0], i.tint[1], ease(i.mix)); i.cap.material.color.copy(i.mesh.material.color).multiplyScalar(0.8); if (i.mix === 1) i.tint = null; moved = true; }
      if (i.heat && i.heat.alpha.step(dt)) { shade = true; const m = i.heat.mesh.material; m.opacity = i.heat.alpha.v; i.heat.mesh.visible = m.opacity > 0.01; this.fade(i); if (i.heat.gone && !i.heat.alpha.moving) { i.o.remove(i.heat.mesh); i.heat.mesh.geometry.dispose(); m.dispose(); i.heat = null; this.fade(i); } }
    }
    for (const m of [...this.mats]) if (m.alpha.step(dt)) { moved = true; m.mesh.material.opacity = m.alpha.v; if (m.board) m.board.material.opacity = m.alpha.v; if (m.gone && !m.alpha.moving) { this.land.remove(m.mesh); if (m.board) { this.land.remove(m.board); m.board.geometry.dispose(); m.board.material.dispose(); } m.mesh.geometry.dispose(); m.mesh.material.map?.dispose(); m.mesh.material.dispose(); this.mats.splice(this.mats.indexOf(m), 1); } }
    if (this.loom?.update()) shade = true; if (this.slice(dt)) shade = true;
    if (this.ruled.step(dt)) moved = true; this.rule.mesh.show(this.ruled.v * (1 - this.there.v)); if (this.lamps.tick(dt)) moved = true; const dimmed = this.glim.step(dt); if (this.there.step(dt) || dimmed) { this.mood(); moved = shade = true; }
    if (!(moved || shade || this.dirty || force)) return;
    this.dirty = false; if (shade || force || this.reshade) { const due = force || ++this.turn % this.light.shadows === 0; if (due) this.renderer.shadowMap.needsUpdate = true; this.reshade = this.dirty = !due; }
    this.render(); this.onframe?.(now);
  }
  render() {
    const r = this.renderer, c = this.camera, d = c.position.distanceTo(this.controls.target); c.near = d / 60; c.far = d * 12 + (this.reachOf ?? 1000) * 6; c.updateProjectionMatrix();
    if (r.shadowMap.needsUpdate) this.press(); r.setRenderTarget(null); r.setClearColor(0, 0); r.clear(); if (this.world && this.there.v > 0.004) this.lens.draw(this.world, c, this.there.v, c.near, 9000 * this.world.scale + d); r.render(this.scene, c); this.tips?.draw(r, c); this.lamps.bloom(r, c);
    const on = this.items.filter((i) => i.alpha.v > 0.3 && this.selected.has(i.part.id)), over = this.items.filter((i) => i.alpha.v > 0.3 && i.part.id === this.hovered && !this.selected.has(i.part.id)); if (!on.length && !over.length) return;
    // Draw just those silhouettes off screen, then lay their edges over the picture.
    const o = this.outline, lit = this.model.children.map((g) => g.visible); r.setRenderTarget(o.target); r.setClearColor(0, 0); r.clear(); r.shadowMap.needsUpdate = false;
    for (const [list, color] of [[over, '#00ff00'], [on, '#ff0000']]) { if (!list.length) continue; o.flat.color.set(color); o.flat.clippingPlanes = [this.plane]; for (const i of this.items) { i.o.visible = list.includes(i); i.keep = [i.lines.visible, i.cap.visible]; i.lines.visible = i.cap.visible = false; } this.land.visible = false; const f = this.frame.visible, h = this.faint.visible, s = this.aside.map((g) => g.visible); this.frame.visible = this.faint.visible = false; for (const g of this.aside) g.visible = false; for (const e of this.extra) e.mesh.visible = false;
      this.scene.overrideMaterial = o.flat; r.render(this.scene, c); this.scene.overrideMaterial = null; this.aside.forEach((g, n) => { g.visible = s[n]; }); this.land.visible = true; this.frame.visible = f; this.faint.visible = h; for (const e of this.extra) e.mesh.visible = true; for (const i of this.items) [i.lines.visible, i.cap.visible] = i.keep; }
    this.model.children.forEach((g, n) => { g.visible = lit[n]; }); r.setRenderTarget(null); r.render(o.scene, o.camera);
  }

  /* ---------- parts ---------- */
  /** Show a design. Parts that were already here keep their place and glide; new ones fade in; missing ones fade out. */
  show(design) {
    if (this.design === design) return; const first = !this.design; this.design = design; this.plan = null; this.home = null; const shared = {}, keep = new Set();
    for (const e of design.instances) {
      const part = design.parts.find((p) => p.id === e.part), old = this.items.find((i) => i.id === e.id && !i.gone); keep.add(e.id);
      const same = part.key && this.items.find((i) => i.part.id === part.id && i.part.key === part.key && !i.gone); const s = (shared[part.id] ??= same?.shape ?? { g: geometry(part.mesh), e: new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(part.edges, 3)), box: bounds(part.mesh.positions), users: 0 }); s.users++;
      if (old) { this.free(old); old.rest = e.matrix; old.part = part; old.shape = s; for (const m of [old.mesh, old.hit, old.inner, old.outer]) m.geometry = s.g; old.lines.geometry = s.e; old.ghost.children[0].geometry = s.g; old.ghost.children[1].geometry = s.e; if (old.look !== part.material || old.lookOf !== s || old.colour !== part.color) this.paint(old, part.material, part.color); this.from(old, 420); continue; }
      const mesh = new THREE.Mesh(s.g), lines = new THREE.LineSegments(s.e, new THREE.LineBasicMaterial({ color: '#0d1a1b', transparent: true, opacity: 0.38, clippingPlanes: [this.plane] }));
      const hit = new THREE.Mesh(s.g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); hit.visible = false; mesh.castShadow = mesh.receiveShadow = true;
      const count = (side, op) => { const m = new THREE.Mesh(s.g, new THREE.MeshBasicMaterial({ side, colorWrite: false, depthWrite: false, depthTest: false, stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilFail: op, stencilZFail: op, stencilZPass: op, clippingPlanes: [this.plane] })); m.visible = false; return m; };
      const inner = count(THREE.BackSide, THREE.IncrementWrapStencilOp), outer = count(THREE.FrontSide, THREE.DecrementWrapStencilOp);
      const cap = new THREE.Mesh(this.sheet, new THREE.MeshStandardMaterial({ map: this.hatch, roughness: 0.9, side: THREE.DoubleSide, stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc, stencilFail: THREE.ZeroStencilOp, stencilZFail: THREE.ZeroStencilOp, stencilZPass: THREE.ZeroStencilOp })); cap.visible = false; cap.matrixAutoUpdate = false;
      const o = new THREE.Group(); o.matrixAutoUpdate = false; o.add(mesh, lines, hit, inner, outer); this.model.add(o); this.scene.add(cap); const ghost = new THREE.Group(); ghost.matrixAutoUpdate = false; ghost.add(new THREE.Mesh(s.g, this.haze), new THREE.LineSegments(s.e, this.wisps)); for (const g of ghost.children) g.renderOrder = -5; this.faint.add(ghost);
      const item = { id: e.id, part, rest: e.matrix, matrix: e.matrix, o, mesh, lines, hit, inner, outer, cap, ghost, shape: s, alpha: new Glide(0, 0.16) }; item.alpha.to = 1; this.items.push(item); this.paint(item, part.material, part.color, true);
    }
    for (const i of this.items) if (!keep.has(i.id)) { i.gone = true; i.alpha.to = 0; }
    this.items.forEach((i, n) => { for (const m of [i.inner, i.outer]) m.renderOrder = 10 + n + 0.1; i.cap.renderOrder = 10 + n + 0.2; });
    if (first) for (const i of this.items) i.alpha.time = 0.3; this.appear(); this.arrange(performance.now()); this.lamps.open(design); this.reachOf = Math.hypot(...this.box().size); this.reshade = true; this.draw();
  }
  free(i) { if (--i.shape.users === 0) { i.shape.g.dispose(); i.shape.e.dispose(); } }
  drop(i) { this.free(i); this.model.remove(i.o); this.scene.remove(i.cap); this.faint.remove(i.ghost); for (const m of [i.mesh, i.lines, i.hit, i.inner, i.outer, i.cap]) m.material.dispose(); this.items.splice(this.items.indexOf(i), 1); }
  /** Dress a part in a material. The colour blends across. */
  paint(i, material, color, now) {
    i.colour = color;
    const to = new THREE.Color(color), from = i.mesh.material?.color?.clone() ?? to; const made = `${material}|${i.part.make}`; if (i.made !== made || i.lookOf !== i.shape) { const old = i.mesh.material, size = i.shape.box.size, m = i.part.make === 'print' ? placement({ rotate: i.part.printRotate ?? [0, 0, 0] }) : null; i.made = made; i.mesh.material = surface(material, size, m && [0, 1, 2, 4, 5, 6, 8, 9, 10].map((k) => m[k])); Object.assign(i.mesh.material, { clippingPlanes: [this.plane], clipShadows: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }); if (i.part.lamp || i.part.translucent) { glowing(i.mesh.material, !!i.part.lamp); i.mesh.material.userData.clear = i.part.lamp ? 1 : 0.86; } old?.dispose(); i.look = material; i.lookOf = i.shape; }
    i.mesh.material.color.copy(now ? to : from); i.cap.material.color.copy(i.mesh.material.color).multiplyScalar(0.8); if (!now && !from.equals(to)) { i.tint = [from, to]; i.mix = 0; } this.fade(i); this.draw();
  }
  dress(partId, material, color) { for (const i of this.items) if (i.part.id === partId) this.paint(i, material, color); }
  fade(i) {
    const under = i.heat ? 1 - i.heat.alpha.v : 1, a = i.alpha.v * under, m = i.mesh.material, glass = m.userData.clear ?? 1, see = a * glass < 0.995; if (m.transparent !== see) { m.transparent = see; m.needsUpdate = true; } m.opacity = a * glass; m.depthWrite = a > 0.3;
    i.o.visible = i.alpha.v > 0.01; i.mesh.visible = a > 0.01; i.mesh.castShadow = i.alpha.v > 0.5 && !i.part.lamp && !i.part.translucent; i.lines.material.opacity = 0.38 * a * this.inked * (this.ink ?? 1); i.lines.visible = a * this.inked > 0.02; this.draw();
  }
  /** Which parts are fully shown, faded back, or hidden. */
  appear() { for (const i of this.items) if (!i.gone) i.alpha.to = this.hidden.has(i.part.id) || this.only?.has(i.id) === false ? 0 : this.ghosts && !this.ghosts.has(i.id) ? 0.1 : 1; this.draw(); }

  /* ---------- where parts belong ---------- */
  /** `where(item)` returns a matrix, or nothing for the assembled place. live: ask again every frame. */
  layout(where, { live = false, ms = 700, stagger = 0, lift = 0 } = {}) { this.where = where; this.live = live; this.items.forEach((i, n) => this.from(i, ms, Math.min(260, stagger * n), lift)); this.arrange(performance.now()); this.draw(); }
  from(i, ms, wait = 0, lift = 0) { if (still.matches || !this.design) { i.from = null; return; } const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); new THREE.Matrix4().fromArray(i.matrix).decompose(p, q, s); i.from = { p, q, s, t0: performance.now() + wait, ms, lift }; }
  get settling() { return this.items.some((i) => i.from); }
  posed() { return pose(this.design, this.values); }
  /** Put every part where it belongs now. Answers whether anything moved enough to see since it was last drawn. */
  arrange(now) {
    if (!this.design) return false; let changed = false; const see = (o, key, list) => { const was = o[key]; if (was && list.every((v, k) => Math.abs(v - was[k]) < (Math.abs(v) > 1.001 || Math.abs(was[k]) > 1.001 ? 4e-3 : 1e-4))) return; o[key] = [...list]; changed = true; }; const at = this.posed(); let off = null;
    if (this.apart.v > 1e-4 || this.apart.to > 0) { this.plan ??= explosion(instancesOf(this.design, at)); off = apart(this.plan, this.apart.v); }
    for (const i of this.items) {
      let want = i.gone ? i.matrix : this.where?.(i, at) ?? at[i.id] ?? i.rest; if (off?.[i.id] && !i.gone) want = compose(translation(off[i.id]), want);
      if (i.from) {
        const t = Math.max(0, Math.min(1, (now - i.from.t0) / i.from.ms)); if (t >= 1) i.from = null; else { const e = ease(t), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); new THREE.Matrix4().fromArray(want).decompose(p, q, s); const a = i.from.p.clone().lerp(p, e); a.z += Math.sin(Math.PI * e) * i.from.lift * Math.min(1, i.from.p.distanceTo(p) / (this.reachOf || 1)); want = new THREE.Matrix4().compose(a, i.from.q.clone().slerp(q, e), i.from.s.clone().lerp(s, e)).toArray(); }
      }
      see(i, 'shown', want); i.matrix = want; i.o.matrix.fromArray(want); i.o.matrixWorldNeedsUpdate = true;
    }
    for (const e of this.extra) see(e, 'shown', [...e.mesh.position.toArray(), e.mesh.quaternion.x, e.mesh.quaternion.y, e.mesh.quaternion.z, e.mesh.quaternion.w]);
    if (changed) this.reshade = this.dirty = true; return changed;
  }
  joint(id, v) { this.values[id] = v; this.arrange(performance.now()); this.draw(); }
  explode(to, quick) { this.apart.time = quick ? 0.07 : 0.34; this.apart.to = to; this.draw(); }

  corners(i, m = i.matrix) { const { min, max } = i.shape.box, out = []; for (let c = 0; c < 8; c++) out.push(apply(m, [0, 1, 2].map((k) => ((c >> k) & 1 ? max : min)[k]))); return out; }
  /** Space taken now, or where things are heading. at: 'rest' | 'now' | 'apart'. */
  box({ at = 'now', items = this.items.filter((i) => !i.gone && !this.hidden.has(i.part.id)) } = {}) {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], place = at === 'now' ? null : this.design && this.posed(); let off = null; if (at === 'apart') { this.plan ??= explosion(instancesOf(this.design, place)); off = apart(this.plan, this.apart.to); }
    for (const i of items) for (const c of this.corners(i, place ? place[i.id] ?? i.rest : i.matrix)) for (let k = 0; k < 3; k++) { const v = c[k] + (off?.[i.id]?.[k] ?? 0); if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
    return items.length ? boxOf(lo, hi) : boxOf([-50, -50, 0], [50, 50, 50]);
  }

  /* ---------- section ---------- */
  /** { axis, at: 0 to 1, flip } or null. The cut always sweeps in from outside, and back out. */
  slicer(spec, quick) { this.section = spec; this.cut.time = quick ? 0.05 : 0.3; this.draw(); }
  slice(dt) {
    const want = this.section, now = this.cutting; if (!want && !now) return this.layer();
    const b = this.box({ items: this.items.filter((i) => i.alpha.v > 0.3) }), pad = Math.max(...b.size) * 0.03 + 0.5, dir = (s) => (s.axis === 'y' ? 1 : -1) * (s.flip ? -1 : 1), out = (s) => { const k = AXIS[s.axis]; return dir(s) > 0 ? b.lo[k] - pad : b.hi[k] + pad; };
    if (!now) { this.cutting = { axis: want.axis, flip: want.flip }; this.cut.jump(out(want)); }
    const c = this.cutting, same = want && c.axis === want.axis && !!c.flip === !!want.flip, k = AXIS[c.axis];
    this.cut.to = same ? b.lo[k] - pad * 0.2 + (b.size[k] + pad * 0.4) * want.at : out(c); const moving = this.cut.step(dt);
    if (!same && Math.abs(this.cut.v - this.cut.to) < pad * 0.5) { this.cutting = null; if (want) return this.slice(dt); this.plane.constant = 1e9; this.faint.visible = false; for (const i of this.items) i.cap.visible = i.inner.visible = i.outer.visible = false; this.frame.visible = false; this.draw(); return true; }
    const n = [0, 0, 0]; n[k] = dir(c); const key = `${this.cut.v}|${n}|${this.reshade}`; if (!moving && key === this.cutKey && !this.reshade) return false; this.cutKey = key;
    this.plane.normal.set(...n); this.plane.constant = -n[k] * this.cut.v; this.beyond.copy(this.plane).negate(); this.faint.visible = true; for (const i of this.items) { i.ghost.visible = i.alpha.v > 0.3; i.ghost.matrix.copy(i.o.matrix); i.ghost.matrixWorldNeedsUpdate = true; }
    const wide = Math.max(...b.size) * 1.4, mid = [...b.mid]; mid[k] = this.cut.v; const turned = new THREE.Quaternion().setFromUnitVectors(V([0, 0, 1]), V(n)), sheet = new THREE.Matrix4().compose(V(mid), turned, V([wide, wide, 1])); this.hatch.repeat.setScalar(48);
    for (const i of this.items) { const z = this.corners(i).map((p) => p[k]), on = i.alpha.v > 0.5 && !i.heat && Math.min(...z) < this.cut.v && Math.max(...z) > this.cut.v; i.cap.visible = i.inner.visible = i.outer.visible = on; if (on) { i.cap.matrix.copy(sheet); i.cap.matrixWorldNeedsUpdate = true; } }
    const u = [[1, 2], [0, 2], [0, 1]][k], flat = this.frame; flat.visible = true; flat.quaternion.copy(turned); flat.position.set(...mid); const side = V([1, 0, 0]).applyQuaternion(turned), a = Math.abs(side.getComponent(u[0])) > 0.5 ? b.size[u[0]] : b.size[u[1]], d = Math.abs(side.getComponent(u[0])) > 0.5 ? b.size[u[1]] : b.size[u[0]]; flat.scale.set(a + pad * 3, d + pad * 3, 1);
    return true;
  }
  /** Show parts only up to a height, filled in like a print half done. */
  layer() {
    const h = this.grow, l = this.strata; if (h === this.grown && (h == null || !this.reshade)) return false; this.grown = h; if (h == null || !l) { this.plane.constant = 1e9; this.deposit.hide(); for (const i of this.items) i.cap.visible = i.inner.visible = i.outer.visible = false; return true; }
    const by = this.slid ?? 0, at = (m) => (by ? [...m.slice(0, 13), m[13] - by, ...m.slice(14)] : m); this.plane.normal.set(0, 0, -1); this.plane.constant = h;
    const list = this.items.filter((i) => i.alpha.v > 0.3 && i.part.mesh).map((i) => { const matrix = at(i.matrix), p = this.corners(i), box = { lo: [0, 1].map((k) => Math.min(...p.map((q) => q[k])) - k * by), hi: [0, 1].map((k) => Math.max(...p.map((q) => q[k])) - k * by) }; return { id: i.id, mesh: i.part.mesh, matrix, box, color: i.mesh.material.color, roughness: i.mesh.material.roughness }; }); if (list.length) this.deposit.show(list, h, l); this.deposit.group.position.y = by; return true;
  }
  /** Whether a printer is at work: then the drawn edges step back, and the lines of the print show instead. */
  printing(on, high) { printed.on.value = on ? 1 : 0; if (high) printed.high.value = high; const ink = on === 'bed' ? 0.25 : 1; if (ink !== this.ink) { this.ink = ink; for (const i of this.items) this.fade(i); } this.draw(); }
  /** Where the cut stands in millimetres, and the setting that puts it at a given place. */
  get cutAt() { return this.cutting && this.section ? this.cut.to : null; }
  cutFor(axis, mm) { const b = this.box({ items: this.items.filter((i) => i.alpha.v > 0.3) }), pad = Math.max(...b.size) * 0.03 + 0.5, k = AXIS[axis]; return Math.max(0, Math.min(1, (mm - b.lo[k] + pad * 0.2) / (b.size[k] + pad * 0.4))); }
  /** Where to grab the cut on screen, and which way it slides. */
  get grip() { const c = this.cutting; if (!c || !this.section) return null; const k = AXIS[c.axis], b = this.box({ items: this.items.filter((i) => i.alpha.v > 0.3) }), p = [...b.mid]; p[k] = this.cut.v; const u = k === 2 ? 0 : 2; p[u] = b.hi[u] + Math.max(...b.size) * 0.035; const q = [...p]; q[k] += b.size[k] * 0.1 || 1; return { at: this.project(p), along: this.project(q).map((v, n) => v - this.project(p)[n]), share: 0.1 }; }

  /* ---------- ground ---------- */
  /** mats: [{ x, y, w, d, bed }] with x, y the centre. Old ones fade as new ones arrive. */
  ground(z, list) {
    const keys = list.map((m) => [m.x, m.y, m.w, m.d, m.tint ?? !!m.bed, z].map((v) => (typeof v === 'number' ? Math.round(v) : v)).join());
    for (const m of this.mats) if (!keys.includes(m.key)) { m.gone = true; m.alpha.to = 0; } else { m.gone = false; m.alpha.to = 1; }
    list.forEach((m, n) => { if (this.mats.some((q) => q.key === keys[n])) return; const mesh = mat(m, this.renderer); mesh.position.set(m.x, m.y, z - 0.08); mesh.material.opacity = 0; this.land.add(mesh); let board = null; if (m.board) { const t = Math.max(m.w, m.d) * 0.035, over = Math.max(m.w, m.d) * 0.07, size = [m.w + over, m.d + over, t]; board = new THREE.Mesh(new RoundedBoxGeometry(...size, 3, t * 0.18), surface('Birch', size)); board.material.color.set('#d9b384'); board.material.transparent = true; board.material.opacity = 0; board.position.set(m.x, m.y, z - 0.16 - t / 2); board.receiveShadow = true; board.renderOrder = -2; this.land.add(board); } const alpha = new Glide(0, 0.22); alpha.to = 1; this.mats.push({ mesh, board, alpha, key: keys[n] }); });
    this.ruled.to = list.length ? 0 : 1; this.there.to = 0; this.limits(); if (list.length) this.rule.mesh.lay(z - (list[0].bed ? 0.3 : 0), this.box({ at: 'rest' }));
    if (!list.length) { const b = this.box({ at: 'rest' }); list = [{ x: b.mid[0], y: b.mid[1], w: b.size[0] * 2, d: b.size[1] * 2 }]; }
    const lo = [Math.min(...list.map((m) => m.x - m.w / 2)), Math.min(...list.map((m) => m.y - m.d / 2))], hi = [Math.max(...list.map((m) => m.x + m.w / 2)), Math.max(...list.map((m) => m.y + m.d / 2))], b = this.box({ at: 'rest' }), r = Math.max(hi[0] - lo[0], hi[1] - lo[1], b.size[2]) * 0.85; this.spot = { x: (lo[0] + hi[0]) / 2, y: (lo[1] + hi[1]) / 2, z, size: Math.max(hi[0] - lo[0], hi[1] - lo[1]) * 1.15, reach: Math.max(4, Math.hypot(...b.size) * 0.16) }; this.aim(lo, hi, z, r, this.sunny ?? DAY);
  }
  /** The mats lie on a bed that moves: shift them along Y with it. */
  /** Break-away supports on the bed: [{ mesh, matrix, color }]. They grow with the parts. */
  stands(list = []) {
    const s = this.stood; if (s.list === list || (!list.length && !s.group.children.length)) return; s.list = list; for (const m of s.group.children) { m.geometry.dispose(); m.material.dispose(); } s.group.clear();
    for (const e of list) { const flat = faceted(e.mesh), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(flat.positions, 3)); g.setAttribute('normal', new THREE.BufferAttribute(flat.normals, 3)); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: pale(e.color), roughness: 0.85, side: THREE.DoubleSide, clippingPlanes: [this.plane], clipShadows: true })); m.matrixAutoUpdate = false; m.matrix.fromArray(e.matrix); m.castShadow = m.receiveShadow = true; s.group.add(m); }
    this.reshade = true; this.draw();
  }
  slide(by) { this.slid = by; this.deposit.group.position.y = this.stood.group.position.y = by; for (const m of this.mats) if (!m.gone) { m.home ??= m.mesh.position.y; m.mesh.position.y = m.home + by; } }
  /** Point the sun, and fit its shadow to the space in use. */
  aim(lo, hi, z, r, from) {
    const p = V([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, z]);
    this.sun.position.set(p.x + r * from[0], p.y + r * from[1], z + r * from[2]); this.sun.target.position.copy(p); this.sun.target.updateMatrixWorld(); this.sun.shadow.normalBias = r / 900; Object.assign(this.sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: r * 0.05, far: r * 5 }); this.sun.shadow.camera.updateProjectionMatrix(); this.reshade = true; this.draw();
  }
  /** The usual cutting mat under the assembled work. */
  bench(z, b = this.box({ at: 'rest' })) {
    const span = Math.max(b.size[0], b.size[1]) * 1.7, minor = span > 2500 ? 100 : span > 900 ? 50 : span > 300 ? 10 : 5, step = minor * 5, long = (s) => Math.ceil((s * 1.4 + step) / step / 2) * 2 * step;
    this.ground(z ?? b.lo[2], [{ x: Math.round(b.mid[0] / step) * step, y: Math.round(b.mid[1] / step) * step, w: long(b.size[0]), d: long(b.size[1]), minor, board: true }]);
  }
  /** The endless grid, for designing. */
  sheets(z) { const b = this.box({ at: 'rest' }); this.rule.mesh.lay(z ?? b.lo[2], b); this.sunny = DAY; this.ground(z ?? b.lo[2], []); }
  /** Make the room and its shaders while nothing else is going on, so that opening it does not stutter. */
  warm(kind, view, setting) {
    if (this.world || this.there.to) return; const b = this.box({ at: 'rest' }); this.build(kind, b.lo[2], b, view, setting); const c = this.camera; this.renderer.compile(this.scene, c); this.lens.draw(this.world, c, 0, c.near, 9000 * this.world.scale); this.draw();
  }
  /** Stand the work in a real place: desk, floor or wall. */
  build(kind, z, box, view, setting = 'workshop') {
    const reach = Math.hypot(...box.size), scale = kind === 'floor' ? Math.max(1, reach / 900) : Math.max(1, Math.min(4, reach / 210)); let a = Math.atan2(-view[1], -view[0]) - Math.PI / 2; if (kind === 'wall') a = Math.round(a / (Math.PI / 2)) * (Math.PI / 2);
    const out = [-Math.sin(a), Math.cos(a)], mid = box.mid, bulk = (i) => { const { min, max } = i.shape.box; return (max[0] - min[0]) * (max[1] - min[1]) * (max[2] - min[2]); }, rest = this.box({ at: 'rest', items: [this.items.filter((i) => !i.gone).sort((p, q) => bulk(q) - bulk(p))[0]] }), back = kind === 'wall' ? Math.max(...[0, 1, 2, 3].map((n) => ((n & 1 ? rest.hi : rest.lo)[0] - mid[0]) * out[0] + ((n & 2 ? rest.hi : rest.lo)[1] - mid[1]) * out[1])) : 0, night = dusk.matches, key = [kind, setting, scale, z, ...mid, a, back, night].map((v) => (typeof v === 'number' ? v.toFixed(2) : v)).join();
    if (this.world?.key !== key) {
      const before = this.world, w = scenery(kind, { scale, back, night, setting }), at = new THREE.Vector4(Math.cos(a), Math.sin(a), mid[0], mid[1]); w.group.rotation.z = a; w.group.position.set(mid[0], mid[1], z); const lean = kind === 'wall' ? 1.15 : 0.42, sun = [-1 * at.x - lean * out[0], -1 * at.y - lean * out[1], 1.25]; w.sun.position.set(mid[0] + sun[0] * 1e3, mid[1] + sun[1] * 1e3, z + sun[2] * 1e3); w.sun.target.position.set(mid[0], mid[1], z); w.scene.updateMatrixWorld(true);
      for (const m of [w.top, w.face]) if (m) m.uniforms2.turn.value.copy(at); w.env = this.pm.fromScene(w.scene, 0.02, 1, 12000 * scale, { position: new THREE.Vector3(mid[0], mid[1], z + Math.max(box.size[2] * 0.6, 40 * scale)) }); w.scene.environment = w.env.texture; w.scene.environmentIntensity = night ? 0.7 : 0.55; w.turn = a;
      const near = (kindOf, mesh) => { const m = boards(kindOf, { scale, contact: this.contact, sharp: true, night, setting }); m.uniforms2.turn.value.copy(at); m.uniforms2.edge.value.set(reach * 0.75, reach * 1.9); m.uniforms2.amount.value = 0; mesh.material = m; mesh.receiveShadow = true; mesh.renderOrder = -4; mesh.visible = false; this.land.add(mesh); return mesh; };
      w.near = [near(kind === 'floor' ? 'floor' : 'desk', new THREE.Mesh(new THREE.PlaneGeometry(reach * 4, reach * 4)))]; w.near[0].position.set(mid[0], mid[1], z - reach * 2e-4); if (kind === 'wall') { const f = near('wall', new THREE.Mesh(new THREE.PlaneGeometry(reach * 4, reach * 4).rotateX(Math.PI / 2))); f.rotation.z = a; f.position.set(mid[0] + out[0] * (back + 0.05), mid[1] + out[1] * (back + 0.05), z + reach * 2 - 1); w.near.push(f); }
      Object.assign(w, { key, kind, scale, from: sun, z }); this.world = w; if (before) this.leave(before); if (this.there.v > 0.5) this.mood();
    }
    return reach;
  }
  place(kind, z, box, view, setting = 'workshop') {
    this.placed = [kind, z, box, view, setting]; const reach = this.build(kind, z, box, view, setting), under = UNDER[setting], mid = box.mid;
    for (const m of this.mats) { m.gone = true; m.alpha.to = 0; }
    if (kind === 'desk' && under !== null) { const step = [1, 2, 5, 10, 20, 50, 100].find((q) => Math.max(box.size[0], box.size[1]) / q < 34) ?? 200, five = step * 5, wide = (v) => Math.ceil((v * 1.18 + five) / five / 2) * 2 * five, m = { x: mid[0], y: mid[1], w: Math.max(wide(box.size[0]), wide(box.size[1]) * 1.3), d: Math.max(wide(box.size[1]), wide(box.size[0]) * 0.7), minor: step, tint: under }, key = `play${setting}${[m.x, m.y, m.w, m.d, z].map(Math.round).join()}`, old = this.mats.find((q) => q.key === key); if (old) { old.gone = false; old.alpha.to = 1; } else { const mesh = mat(m, this.renderer); mesh.position.set(m.x, m.y, z - 0.05); mesh.rotation.z = this.world.turn; mesh.material.opacity = 0; this.land.add(mesh); const alpha = new Glide(0, 0.3); alpha.to = 1; this.mats.push({ mesh, board: null, alpha, key }); } }
    this.there.to = 1; this.sunny = this.world.from; const r = Math.max(...box.size) * 1.35; this.spot = { x: mid[0], y: mid[1], z, size: Math.max(box.size[0], box.size[1]) * 1.7, reach: Math.max(3, reach * 0.14) }; this.aim(box.lo, box.hi, z, r, this.sunny); this.limits(); this.draw();
  }
  /** You cannot look up through a table. */
  limits() { const on = this.there.to > 0; this.controls.maxPolarAngle = on ? Math.PI / 2 - 0.03 : Math.PI; this.controls.maxDistance = on ? 2400 * this.world.scale : Infinity; }
  /** Cross from the drawing board to the room: light, surfaces and outlines together. */
  mood() {
    const v = this.there.v, real = v > 0.5 && this.world, dip = 0.45 + 0.55 * Math.abs(2 * v - 1); this.scene.environment = real ? this.world.env.texture : this.studio; this.scene.environmentRotation.set(real ? 0 : Math.PI / 2, 0, 0); this.scene.environmentIntensity = (real ? (this.world.night ? 1.1 : 0.95) : 0.55) * dip; this.sun.color.set('#fff4e6').lerp(new THREE.Color(this.world?.night ? '#ffdcb4' : '#ffe4bd'), v); this.sun.intensity = (2.5 + v * (this.world?.night ? 0.2 : 1.3)) * (0.7 + 0.3 * Math.abs(2 * v - 1)); this.sun.shadow.radius = 5 - v * 1.5; this.inked = 1 - v; for (const i of this.items) this.fade(i);
    { const k = 1 + (this.glim.v - 1) * v; this.scene.environmentIntensity *= k; this.sun.intensity *= k; this.fill.intensity = 0.5 * k; this.lens.lay.uniforms.gain.value = k; } // the room's own light, turned down
    if (this.world) for (const m of this.world.near) { m.visible = v > 0.004; m.material.uniforms2.amount.value = v; }
  }
  leave(w) { for (const m of w.near) { this.land.remove(m); m.geometry.dispose(); m.material.dispose(); } w.env.dispose(); w.scene.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } }); }
  /** Refresh the soft darkening under whatever is close to the ground. */
  press() {
    if (!this.spot) return; const keep = this.items.map((i) => [i.o.visible, i.lines.visible, i.cap.visible, i.inner.visible, i.outer.visible]), f = this.frame.visible, h = this.faint.visible, s = this.aside.map((g) => g.visible); for (const g of this.aside) g.visible = false; this.land.visible = this.frame.visible = this.faint.visible = false; for (const i of this.items) { if (i.alpha.v < 0.5) i.o.visible = false; i.lines.visible = i.cap.visible = i.inner.visible = i.outer.visible = false; }
    this.contact.draw(this.scene, this.spot, [this.plane]); this.aside.forEach((g, n) => { g.visible = s[n]; }); this.land.visible = true; this.frame.visible = f; this.faint.visible = h; this.items.forEach((i, n) => { [i.o.visible, i.lines.visible, i.cap.visible, i.inner.visible, i.outer.visible] = keep[n]; });
  }

  /* ---------- camera ---------- */
  get facing() { return this.camera.position.clone().sub(this.controls.target).normalize().toArray(); }
  /** Frame a box from a direction. The camera swings round the work instead of cutting through it. */
  look(direction, { box = this.box(), ms = 800, tight = 1.13 } = {}) {
    const d = V(direction ?? this.facing).normalize(), { clientWidth: w, clientHeight: h } = this.host; this.framed = { direction, box, tight, ms, t0: performance.now(), seen: w > 0 && h > 0 };
    if (!w || !h) return; const [tv, th] = this.slopes(); // no size yet, while an app lays its panes out: framed as soon as there is one
    const x = new THREE.Vector3(0, 0, 1).cross(d); if (x.length() < 1e-3) x.set(1, 0, 0); x.normalize(); const y = d.clone().cross(x), c = V(box.mid); let dist = 1;
    for (let n = 0; n < 8; n++) { const q = V([0, 1, 2].map((k) => ((n >> k) & 1 ? box.hi : box.lo)[k])).sub(c), z = q.dot(d); dist = Math.max(dist, z + (Math.abs(q.dot(x)) / th) * tight, z + (Math.abs(q.dot(y)) / tv) * tight); }
    const to = new THREE.Spherical().setFromVector3(flip(d)), from = new THREE.Spherical().setFromVector3(flip(this.camera.position.clone().sub(this.controls.target))); to.phi = Math.max(0.001, Math.min(Math.PI - 0.001, to.phi)); to.radius = dist;
    if (to.phi < 0.01 || to.phi > Math.PI - 0.01) to.theta = from.phi < 0.01 ? from.theta : Math.round(from.theta / (Math.PI / 2)) * (Math.PI / 2); if (from.phi < 0.01) from.theta = Math.abs(from.theta) > 1e-6 ? from.theta : to.theta;
    let swing = (to.theta - from.theta) % (2 * Math.PI); if (swing > Math.PI) swing -= 2 * Math.PI; if (swing < -Math.PI) swing += 2 * Math.PI;
    this.controls.enableDamping = false; this.controls.update(); this.controls.enableDamping = true;
    this.flight = { from, to, swing, a: this.controls.target.clone(), b: c, t0: performance.now(), ms: still.matches ? 1 : ms }; if (ms === 0) this.fly(performance.now() + 1e6); this.draw();
  }
  fly(now) {
    const f = this.flight, t = Math.min(1, Math.max(0, (now - f.t0) / f.ms)), e = ease(t), s = new THREE.Spherical(Math.exp(Math.log(f.from.radius) + (Math.log(f.to.radius) - Math.log(f.from.radius)) * e), f.from.phi + (f.to.phi - f.from.phi) * e, f.from.theta + f.swing * e);
    this.controls.target.lerpVectors(f.a, f.b, e); this.camera.position.copy(this.controls.target).add(unflip(new THREE.Vector3().setFromSpherical(s))); this.camera.lookAt(this.controls.target); this.camera.updateMatrixWorld(); if (t === 1) { this.flight = null; this.controls.update(); }
  }

  /* ---------- pointing ---------- */
  ray(x, y) { const r = this.host.getBoundingClientRect(), c = new THREE.Raycaster(); c.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), this.camera); return c; }
  /** What is under the pointer, in world and in the part's own axes. A cut face counts as its part. */
  pick(x, y) {
    const ray = this.ray(x, y), open = this.items.filter((i) => i.alpha.v > 0.3), hit = ray.intersectObjects([...open.map((i) => i.hit), ...this.extra.flatMap((e) => e.mesh.children)], false).find((h) => this.plane.distanceToPoint(h.point) > -1e-4); if (!hit) return null;
    const item = open.find((i) => i.hit === hit.object); if (!item) return { extra: this.extra.find((e) => e.mesh === hit.object.parent), world: hit.point.toArray(), distance: hit.distance };
    let world = hit.point, facing = V(turn(item.matrix, hit.face.normal.toArray())); if (this.cutting && facing.dot(ray.ray.direction) > 0) { const cut = ray.ray.intersectPlane(this.plane, new THREE.Vector3()); if (cut) { world = cut; facing = this.plane.normal.clone().negate(); } }
    const back = invert(item.matrix); return { item, world: world.toArray(), local: apply(back, world.toArray()), normal: turn(back, facing.toArray()), facing: facing.toArray(), distance: ray.ray.origin.distanceTo(world) };
  }
  project(p) { const v = V(p).project(this.camera), { clientWidth: w, clientHeight: h } = this.host; return [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h]; }
  /** The nearest corner within a few pixels, for measuring. */
  snap(hit, x, y) {
    const r = this.host.getBoundingClientRect(), E = hit.item.part.edges; let best = 12, at = hit.world;
    for (let i = 0; i < E.length; i += 3) { const w = apply(hit.item.matrix, [E[i], E[i + 1], E[i + 2]]); if (this.plane.distanceToPoint(V(w)) < -1e-3) continue; const [px, py] = this.project(w), d = Math.hypot(px - (x - r.left), py - (y - r.top)); if (d < best && Math.hypot(...w.map((v, k) => v - hit.world[k])) < hit.distance * 0.05) { best = d; at = w; } }
    return at;
  }
  addExtra(id, spec) {
    const mesh = prop(spec); this.scene.add(mesh); const e = { id, mesh }; this.extra.push(e); return e;
  }
  /** Something landed here. */
  puff(at, wide, force) { if (still.matches || !this.world || this.there.to < 1) return; this.dust.puff(at, wide, force, this.world.night ? '#ffd9ad' : '#fff6e6'); this.draw(); }
  /** Flat things that only lie or hang there: not part of the physics. */
  papers(list) { for (const m of list) { this.land.add(m); this.sheetsOut.push(m); } this.reshade = true; this.draw(); }
  clearExtras() { this.dust.clear(); for (const m of this.sheetsOut) { this.land.remove(m); m.geometry.dispose(); m.material.map.dispose(); m.material.dispose(); } this.sheetsOut = []; for (const e of this.extra) { this.scene.remove(e.mesh); for (const m of e.mesh.children) { m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); } } this.extra = []; this.reshade = true; this.draw(); }
  /** Lay stress colours over a part. The colours fade in. */
  heatOn(partId, positions, colors) {
    this.heatOff(); const item = this.items.find((i) => i.part.id === partId && !i.gone); if (item.heat) { item.o.remove(item.heat.mesh); item.heat.mesh.geometry.dispose(); item.heat = null; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(positions, 3)); g.setAttribute('color', new THREE.BufferAttribute(colors, 3)); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, flatShading: true, transparent: true, opacity: 0 })), alpha = new Glide(0, 0.22); mesh.castShadow = true; alpha.to = 1; item.o.add(mesh); item.heat = { mesh, alpha }; this.draw(); return item;
  }
  heatOff() { for (const i of this.items) if (i.heat) { i.heat.alpha.to = 0; i.heat.gone = true; } this.draw(); }
  /** Every part exactly where a film frame puts it. */
  frameAt(at) { this.where = (i) => at[i.id]; this.live = false; this.arrange(performance.now()); this.draw(); }
  /** A small picture of a few parts on their own, on a clear ground. */
  portrait(items, view, size = 112) {
    const r = this.renderer, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 1, 1e5), sun = new THREE.DirectionalLight('#fff', 2), box = new THREE.Box3(), dir = V(view ?? [1, -1.5, 0.85]).normalize(), made = []; scene.environment = this.studio; scene.environmentIntensity = 0.7; scene.environmentRotation.set(Math.PI / 2, 0, 0); sun.position.set(-0.6, -1.1, 1.7); scene.add(sun);
    for (const i of items) { const m = new THREE.Mesh(i.shape.g, new THREE.MeshStandardMaterial({ color: i.part.color, roughness: 0.6 })); m.matrixAutoUpdate = false; m.matrix.fromArray(i.rest); m.matrixWorldNeedsUpdate = true; m.updateMatrixWorld(true); made.push(m); scene.add(m); box.expandByObject(m); }
    const ball = box.getBoundingSphere(new THREE.Sphere()); cam.up.set(0, 0, 1); cam.position.copy(ball.center).addScaledVector(dir, (ball.radius / Math.sin((12 * Math.PI) / 180)) * 0.94); cam.near = ball.radius * 0.1; cam.far = ball.radius * 20; cam.updateProjectionMatrix(); cam.lookAt(ball.center);
    const px = r.getPixelRatio(), dom = r.domElement, c = document.createElement('canvas'); c.width = c.height = size; r.setRenderTarget(null); r.setViewport(0, 0, size / px, size / px); r.setClearColor(0, 0); r.clear(); r.shadowMap.needsUpdate = false; r.render(scene, cam); c.getContext('2d').drawImage(dom, 0, dom.height - size, size, size, 0, 0, size, size);
    r.setViewport(0, 0, dom.width / px, dom.height / px); for (const m of made) m.material.dispose(); this.reshade = true; this.dirty = true; this.tick(performance.now(), true); return c.toDataURL();
  }
  picture() { this.dirty = true; this.tick(performance.now(), true); return this.renderer.domElement; }
}

const DAY = [-0.55, -1.1, 1.7]; // where the sun stands over the drawing board
const boxOf = (lo, hi) => ({ lo, hi, mid: lo.map((v, k) => (v + hi[k]) / 2), size: hi.map((v, k) => v - lo[k]) });
export const around = (boxes) => boxOf([0, 1, 2].map((k) => Math.min(...boxes.map((b) => b.lo[k]))), [0, 1, 2].map((k) => Math.max(...boxes.map((b) => b.hi[k]))));
const flip = (v) => new THREE.Vector3(v.x, v.z, -v.y), unflip = (v) => new THREE.Vector3(v.x, -v.z, v.y); // three's spherical has Y up; the work has Z up
function geometry(mesh) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3)); g.setAttribute('normal', new THREE.BufferAttribute(mesh.normals, 3)); g.setIndex(new THREE.BufferAttribute(mesh.indices, 1)); return g; }

function hatch() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64); g.strokeStyle = '#7d8486'; g.lineWidth = 7; for (const o of [-64, 0, 64]) { g.beginPath(); g.moveTo(o - 8, 72); g.lineTo(o + 72, -8); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function outline() {
  const target = new THREE.WebGLRenderTarget(4, 4, { samples: 4 }), uniforms = { map: { value: target.texture }, px: { value: new THREE.Vector2() } };
  const material = new THREE.ShaderMaterial({ uniforms, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 at; void main(){ at = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform sampler2D map; uniform vec2 px; varying vec2 at;
      void main(){ vec2 c = texture2D(map, at).rg, near = vec2(0.); for (int i = 0; i < 16; i++) { float a = float(i) * .3927; vec2 d = vec2(cos(a), sin(a)); near = max(near, max(texture2D(map, at + d * px * 2.2).rg, texture2D(map, at + d * px * 1.1).rg)); }
        vec2 e = near * (1. - c); float on = e.r, over = e.g * .8; vec3 tone = mix(vec3(.55, .75, 1.), vec3(.184, .482, .902), step(over, on)); gl_FragColor = vec4(tone, max(on, over) + c.r * .06); }` });
  const scene = new THREE.Scene(); const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material); quad.frustumCulled = false; scene.add(quad); return { target, uniforms, scene, camera: new THREE.Camera(), flat: new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.DoubleSide }) };
}
/** A cutting mat, or a printer's bed, ruled in real millimetres. */
function mat({ w, d, bed, tint, minor = 10 }, renderer) {
  if (tint) { const r = Math.min(w, d, 200) * 0.06, s = new THREE.Shape(); s.absarc(w / 2 - r, d / 2 - r, r, 0, Math.PI / 2); s.absarc(r - w / 2, d / 2 - r, r, Math.PI / 2, Math.PI); s.absarc(r - w / 2, r - d / 2, r, Math.PI, Math.PI * 1.5); s.absarc(w / 2 - r, r - d / 2, r, Math.PI * 1.5, Math.PI * 2); const m = new THREE.Mesh(new THREE.ShapeGeometry(s, 16), new THREE.MeshStandardMaterial({ color: tint, roughness: 0.95, transparent: true, depthWrite: false, envMapIntensity: 0.6 })); m.receiveShadow = true; m.renderOrder = -1; return m; }
  if (bed) return plate(w, d, renderer);
  const c = document.createElement('canvas'), s = 2048 / Math.max(w, d), step = minor * 5; c.width = w * s; c.height = d * s; const g = c.getContext('2d'), r = Math.min(w, d) * 0.035 * s; g.beginPath(); g.roundRect(0, 0, c.width, c.height, r); g.clip();
  g.fillStyle = '#47625f'; g.fillRect(0, 0, c.width, c.height); const ox = (w / 2) % step, oy = (d / 2) % step;
  for (const [axis, len] of [[0, w], [1, d]]) for (let v = 0, n = 0; v <= len; v = ++n * minor) { const big = Math.round((v - (axis ? oy : ox)) / minor) % 5 === 0, t = big ? 2.4 : 1.4; g.fillStyle = big ? '#dfeace66' : '#dfeace22'; if (axis) g.fillRect(0, v * s - t / 2, c.width, t); else g.fillRect(v * s - t / 2, 0, t, c.height); }
  g.fillStyle = '#e6eed6b0'; const f = Math.min(30, step * s * 0.24); g.font = `600 ${f}px system-ui, sans-serif`;
  for (let v = step; v < w - step / 2; v += step) g.fillText(v, v * s + 6, c.height - f * 0.5); for (let v = step; v < d - step / 2; v += step) g.fillText(v, 9, c.height - v * s - 7);
  g.strokeStyle = '#ffffff30'; g.lineWidth = 5; g.beginPath(); g.roundRect(2, 2, c.width - 4, c.height - 4, r); g.stroke();
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = renderer.capabilities.getMaxAnisotropy(); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map, roughness: 0.96, transparent: true, depthWrite: false, envMapIntensity: 0.6 })); m.receiveShadow = true; m.renderOrder = -1; return m;
}
/** A print bed: textured spring steel, with a mark at each corner of the space it can print. */
function plate(w, d, renderer) {
  const c = document.createElement('canvas'), s = 2048 / Math.max(w, d); c.width = w * s; c.height = d * s; const g = c.getContext('2d'); g.fillStyle = '#a58b52'; g.fillRect(0, 0, c.width, c.height); let n = 7; const luck = () => (n = (n * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 70000; i++) { g.fillStyle = luck() > 0.5 ? '#d9c08533' : '#4f3f1c33'; const r = 1 + luck() * 3; g.fillRect(luck() * c.width, luck() * c.height, r, r); }
  g.strokeStyle = '#f4ecd6b0'; g.lineWidth = Math.max(2, 0.5 * s); const m = 7 * s, l = 11 * s; for (const [x, y, a, b] of [[m, m, 1, 1], [c.width - m, m, -1, 1], [m, c.height - m, 1, -1], [c.width - m, c.height - m, -1, -1]]) { g.beginPath(); g.moveTo(x + a * l, y); g.lineTo(x, y); g.lineTo(x, y + b * l); g.stroke(); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = renderer.capabilities.getMaxAnisotropy(); const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map, roughness: 0.62, metalness: 0.25, transparent: true, depthWrite: false })); o.receiveShadow = true; o.renderOrder = -1; return o;
}
export { THREE };

// What lies under small work: a cutting mat in the workshop, a pad, a board or a cloth elsewhere. Null: the bare ground.
const UNDER = { desk: '#3f5a52', kitchen: '#b98350', home: '#e6dcc6', playroom: null, playground: null, street: null };
