// Lights that are really on: each lamp throws light with shadows, shines through translucent parts near it, and blooms a little in the eye.
import * as THREE from 'three';
import { Glide } from './glide.js';
const MOST = 6, all = (n, make) => Array.from({ length: n }, make);
/** Shared by every material that glows. */
const U = { lampAt: { value: all(MOST, () => new THREE.Vector3(0, 0, 1e9)) }, lampTint: { value: all(MOST, () => new THREE.Vector3()) }, lampOnly: { value: 0 } };
/** Let a material light up. own: it is the lamp itself; otherwise light comes through it from lamps behind. */
export function glowing(m, own) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m); m.customProgramCacheKey = () => `${key?.() ?? ''}-glow-${own}`;
  m.onBeforeCompile = (s, r) => {
    before?.call(m, s, r); Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLit;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vLit; uniform vec3 lampAt[${MOST}], lampTint[${MOST}]; uniform float lampOnly;`).replace('#include <opaque_fragment>', `{ vec3 sum = vec3(0.); for (int i = 0; i < ${MOST}; i++) { float d = distance(vLit, lampAt[i]); sum += lampTint[i] * ${own ? '4.5 * (1. - smoothstep(4., 9., d))' : '(9. / pow(1. + d * d / 90., 2.) + .3 / (1. + d * d / 700.))'}; }
  ${own ? 'float hot = max(sum.r, max(sum.g, sum.b)); sum += vec3(.22) * hot;' : 'sum *= mix(vec3(.05), sqrt(diffuseColor.rgb), .95); diffuseColor.a = mix(diffuseColor.a, 1., clamp(max(sum.r, max(sum.g, sum.b)), 0., .6));'} outgoingLight = outgoingLight * (1. - lampOnly) + sum; }\n#include <opaque_fragment>`);
  };
  return m;
}
const FULL = 'varying vec2 at; void main(){ at = uv; gl_Position = vec4(position.xy, 0., 1.); }';
export class Lamps {
  constructor(stage) {
    this.stage = stage; this.list = []; this.every = 1; this.turn = 0; this.fresh = false; const o = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }); this.seen = o(); this.seen.depthBuffer = true; this.a = o(); this.b = o(); this.wide = o(); this.black = new THREE.MeshBasicMaterial({ color: '#000' });
    this.soft = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { map: { value: null }, d: { value: new THREE.Vector2() } }, vertexShader: FULL, fragmentShader: 'uniform sampler2D map; uniform vec2 d; varying vec2 at; void main(){ vec3 s = vec3(0.); float w = 0.; for (int i = -9; i <= 9; i++) { float k = exp(-float(i * i) / 26.); s += k * min(texture2D(map, at + d * float(i)).rgb, vec3(12.)); w += k; } gl_FragColor = vec4(s / w, 1.); }' });
    this.lay = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor, uniforms: { near: { value: this.a.texture }, wide: { value: this.wide.texture } }, vertexShader: FULL, fragmentShader: 'uniform sampler2D near, wide; varying vec2 at; void main(){ vec3 c = texture2D(near, at).rgb * .42 + texture2D(wide, at).rgb * .75; gl_FragColor = vec4(1. - exp(-c * 1.15), 0.); }' });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.soft); this.quad.frustumCulled = false; this.flat = new THREE.Scene(); this.flat.add(this.quad); this.camera = new THREE.Camera();
  }
  size(w, h) { this.fresh = false; for (const [t, k] of [[this.seen, 2], [this.a, 4], [this.b, 4], [this.wide, 8]]) t.setSize(Math.max(2, Math.round(w / k)), Math.max(2, Math.round(h / k))); }
  /** One light for each lamp in the design. They stay, dark, so nothing recompiles when a switch is pressed. */
  open(design) {
    if (this.of === design) return; this.of = design; const st = this.stage, want = design.instances.filter((i) => design.parts.find((p) => p.id === i.part).lamp).slice(0, MOST), was = this.list; this.list = want.map((i) => {
      const spec = design.parts.find((p) => p.id === i.part).lamp, old = was.find((l) => l.id === i.id), light = old?.light ?? new THREE.SpotLight('#fff', 0, 0, 1.42, 1, 2); if (!old) { light.castShadow = true; light.shadow.mapSize.set(1024, 1024); light.shadow.bias = -0.0008; light.shadow.normalBias = 0.25; light.shadow.radius = 4; light.shadow.camera.near = 0.8; light.shadow.camera.far = 1500; st.scene.add(light, light.target); }
      light.color.set(spec.color); return { id: i.id, spec, light, tint: new THREE.Color(spec.color), ahead: null, level: old?.level ?? new Glide(0, 0.09) }; });
    for (const l of was) if (!this.list.some((q) => q.light === l.light)) { st.scene.remove(l.light, l.light.target); l.light.dispose(); } st.reshade = true;
  }
  /** Which lamps have current. */
  set(lit) { for (const l of this.list) l.level.to = lit.has(l.id) ? 1 : 0; this.stage.reshade = true; this.stage.draw(); }
  tick(dt) {
    let moved = false; this.on = false; this.list.forEach((l, n) => { if (l.level.step(dt)) moved = true; const v = l.level.v, item = this.stage.items.find((i) => i.id === l.id && !i.gone), { lampAt, lampTint } = U; if (v > 0.002) this.on = true; if (!item) return; const m = new THREE.Matrix4().fromArray(item.matrix), p = new THREE.Vector3(...l.spec.at).applyMatrix4(m), out = new THREE.Vector3(...l.spec.out).transformDirection(m);
      // Behind something translucent the light is scattered there, and sets out again from its face in all directions. Something solid stops it first.
      if (l.ahead === null && v > 0.002) { l.ahead = 0; const ray = new THREE.Raycaster(p, out, 0.1, 70), seen = ray.intersectObjects(this.stage.items.filter((i) => i !== item && !i.gone && (i.part.translucent || (i.mesh.material?.userData.clear ?? 1) > 0.9)).map((i) => i.hit), false), wall = seen.findIndex((h) => !this.stage.items.find((i) => i.hit === h.object).part.translucent), last = (wall < 0 ? seen : seen.slice(0, wall)).at(-1); if (last) { l.ahead = last.distance + 1.2; const part = this.stage.items.find((i) => i.hit === last.object); l.light.color.copy(l.tint).multiply(new THREE.Color(part.part.color).lerp(new THREE.Color('#fff'), 0.35)); } this.stage.reshade = true; }
      l.light.position.copy(p).addScaledVector(out, l.ahead ?? 0); l.light.target.position.copy(l.light.position).addScaledVector(out, 50); l.light.target.updateMatrixWorld(); l.light.intensity = v * 22000 * (l.spec.bright ?? 1); lampAt.value[n].copy(p); const c = l.tint; lampTint.value[n].set(c.r, c.g, c.b).multiplyScalar(v); });
    for (let n = this.list.length; n < MOST; n++) U.lampTint.value[n].set(0, 0, 0); return moved;
  }
  /** The haze round bright things: draw only what glows, blur it, lay it over the picture. */
  bloom(r, camera) {
    if (!this.on) { this.fresh = false; return; } if (!this.fresh || ++this.turn % this.every === 0) this.glow(r, camera); const again = r.shadowMap.needsUpdate; r.shadowMap.needsUpdate = false;
    this.quad.material = this.lay; r.setRenderTarget(null); r.setClearColor(0, 0); r.render(this.flat, this.camera); r.shadowMap.needsUpdate = again;
  }
  glow(r, camera) {
    this.fresh = true; const st = this.stage, glows = (i) => i.part.lamp || i.part.translucent, keep = st.items.map((i) => [i.o.visible, i.lines.visible, i.cap.visible, i.inner.visible, i.outer.visible]), others = [st.land, st.frame, st.faint, ...st.aside], was = others.map((g) => g.visible), fresh = r.shadowMap.needsUpdate; r.shadowMap.needsUpdate = false; for (const g of others) g.visible = false;
    for (const i of st.items) i.lines.visible = i.cap.visible = i.inner.visible = i.outer.visible = false; const show = (on) => st.items.forEach((i, n) => { i.o.visible = keep[n][0] && on(i); });
    r.setRenderTarget(this.seen); r.setClearColor(0, 1); r.clear(); show((i) => !glows(i)); st.scene.overrideMaterial = this.black; r.render(st.scene, camera); st.scene.overrideMaterial = null; const ex = st.extra.map((e) => e.mesh.visible); for (const e of st.extra) e.mesh.visible = false; show(glows); U.lampOnly.value = 1; r.render(st.scene, camera); U.lampOnly.value = 0; st.extra.forEach((e, n) => { e.mesh.visible = ex[n]; });
    st.items.forEach((i, n) => { [i.o.visible, i.lines.visible, i.cap.visible, i.inner.visible, i.outer.visible] = keep[n]; }); others.forEach((g, n) => { g.visible = was[n]; });
    const pass = (from, to, x, y) => { this.quad.material = this.soft; this.soft.uniforms.map.value = from.texture; this.soft.uniforms.d.value.set(x, y); r.setRenderTarget(to); r.clear(); r.render(this.flat, this.camera); }, w = 1 / this.a.width, h = 1 / this.a.height; pass(this.seen, this.b, w, 0); pass(this.b, this.a, 0, h); pass(this.a, this.b, w * 3.2, 0); pass(this.b, this.wide, 0, h * 3.2); r.shadowMap.needsUpdate = fresh;
  }
}
