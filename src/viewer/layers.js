// The layer being printed: walls, infill and solid skin, cut from the real part at that height.
import * as THREE from 'three';
import { slicer } from '../slices.js';

const WALL = 1.25, RIB = 0.7, GAP = 4.2, LINE = 0.9;
/** One picture holds the layer of every part. Red: there is plastic at the top. Green: inside the part. Blue: the groove between two lines. The shader looks down into what is open. */
export class Layers {
  constructor(anisotropy = 8) { this.group = new THREE.Group(); this.kits = new Map(); this.made = [0, 1, 2].map(() => document.createElement('canvas')); this.map = null; this.anisotropy = anisotropy; this.shared = { mask: { value: null }, size: { value: new THREE.Vector2(1, 1) }, deep: { value: 1 }, high: { value: 0.4 } }; }
  hide() { this.group.visible = false; }
  /** items: [{ id, mesh, matrix, color, roughness, box }], z the top, layer { high, base }. */
  show(items, z, { high, base }) {
    this.group.visible = true; const key = items.map((i) => `${i.id}:${i.matrix.map((v) => v.toFixed(2)).join()}`).join('|'); if (key !== this.key || items.some((i) => this.kits.get(i.id)?.mesh !== i.mesh)) this.lay(items, key);
    const T = Math.max(1, high * 3), path = (h) => { const p = new Path2D(); for (const i of items) for (const l of this.kits.get(i.id).cut.at(h)) { l.forEach(([x, y], n) => (n ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); } return p; };
    const now = path(z - high / 2), [main, skin, core] = this.made.map((c) => c.getContext('2d')), { width: w, height: h } = this.made[0], s = this.scale, b = this.box, fresh = (g, back) => { g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, h); if (back) { g.fillStyle = back; g.fillRect(0, 0, w, h); } g.setTransform(s, 0, 0, -s, -b[0] * s, b[3] * s); g.lineJoin = 'round'; }, whole = (g, c) => { g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, 0, 0); };
    fresh(core); if (z - T > base) { core.fill(path(z + T), 'evenodd'); core.globalCompositeOperation = 'destination-in'; core.fill(path(z - T), 'evenodd'); }
    fresh(skin); skin.fillStyle = '#ff0'; skin.fill(now, 'evenodd'); skin.globalCompositeOperation = 'source-atop'; skin.strokeStyle = '#fff'; skin.lineWidth = 0.26; skin.stroke(this.lines); skin.globalCompositeOperation = 'destination-out'; whole(skin, this.made[2]);
    fresh(main, '#000'); main.fillStyle = '#0f0'; main.fill(now, 'evenodd'); main.save(); main.clip(now, 'evenodd'); main.strokeStyle = '#ff0'; main.lineWidth = RIB; main.stroke(this.ribs); main.save(); whole(main, this.made[1]); main.restore(); for (const [c, q] of [['#ff0', WALL], ['#fff', WALL / 2 + 0.12], ['#ff0', WALL / 2 - 0.12]]) { main.strokeStyle = c; main.lineWidth = q * 2; main.stroke(now); } main.restore();
    this.map.needsUpdate = true; this.shared.deep.value = Math.max(0.05, Math.min(12, z - base - T)); this.shared.high.value = high;
    for (const i of items) { const k = this.kits.get(i.id); k.sheet.visible = k.cut.hi > z - high / 2; k.sheet.position.z = z; k.sheet.material.color.copy(i.color); k.sheet.material.roughness = i.roughness; }
  }
  lay(items, key) {
    this.clear(); this.key = key; const P = 2, b = (this.box = [0, 1].map((k) => Math.min(...items.map((i) => i.box.lo[k])) - P).concat([0, 1].map((k) => Math.max(...items.map((i) => i.box.hi[k])) + P))), W = b[2] - b[0], H = b[3] - b[1], s = (this.scale = Math.min(18, 2560 / Math.max(W, H))); for (const c of this.made) { c.width = Math.ceil(W * s); c.height = Math.ceil(H * s); }
    this.map = new THREE.CanvasTexture(this.made[0]); this.map.anisotropy = this.anisotropy; this.shared.mask.value = this.map; const size = this.shared.size.value.set(this.made[0].width / s, this.made[0].height / s);
    const slant = (gap, both) => { const p = new Path2D(), n = W + H; for (let v = Math.floor((b[1] - b[2]) / gap) * gap; v < b[3] - b[0]; v += gap) { p.moveTo(b[0], b[0] + v); p.lineTo(b[2], b[2] + v); } if (both) for (let v = Math.floor((b[0] + b[1]) / gap) * gap; v < b[0] + b[1] + n; v += gap) { p.moveTo(b[0], v - b[0]); p.lineTo(b[2], v - b[2]); } return p; }; this.lines = slant(LINE * Math.SQRT2); this.ribs = slant(GAP * Math.SQRT2, true);
    for (const i of items) { const [x0, y0] = i.box.lo, [x1, y1] = i.box.hi, u = (x) => (x - b[0]) / size.x, v = (y) => 1 - (b[3] - y) / size.y, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([u(x0), v(y0), u(x1), v(y0), u(x1), v(y1), u(x0), v(y1)], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); const sheet = new THREE.Mesh(g, this.look()); sheet.receiveShadow = true; this.group.add(sheet); this.kits.set(i.id, { cut: slicer(i.mesh, i.matrix), mesh: i.mesh, sheet }); }
  }
  look() {
    const m = new THREE.MeshStandardMaterial({ metalness: 0 }); m.customProgramCacheKey = () => 'layer'; m.onBeforeCompile = (s) => { Object.assign(s.uniforms, this.shared);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt; varying vec3 vSpot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = uv; vSpot = (modelMatrix * vec4(position, 1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt; varying vec3 vSpot; uniform sampler2D mask; uniform vec2 size; uniform float deep, high;').replace('#include <color_fragment>', `#include <color_fragment>
{ vec4 k = texture2D(mask, vAt); if (k.g < .5) discard; vec2 gx = dFdx(vAt), gy = dFdy(vAt); float top = smoothstep(.3, .7, k.r), shade = .24;
  if (top < 1.) { vec3 d = normalize(vSpot - cameraPosition); vec2 run = d.xy / max(-d.z, .12) / size; float t0 = 0.;
    for (int n = 1; n <= 22; n++) { float t = deep * pow(float(n) / 22., 1.4); vec4 q = textureGrad(mask, vAt + run * t, gx, gy); if (q.r > .5 || q.g < .5) { t = mix(t0, t, .5); shade = mix(.78, .3, sqrt(t / deep)); shade *= 1. - .16 * smoothstep(.55, .9, abs(fract(t / high) * 2. - 1.)); break; } t0 = t; } }
  diffuseColor.rgb *= mix(shade, 1. - .2 * k.b, top); }`); }; return m;
  }
  clear() { for (const k of this.kits.values()) { this.group.remove(k.sheet); k.sheet.geometry.dispose(); k.sheet.material.dispose(); } this.kits.clear(); this.map?.dispose(); this.map = null; this.key = null; }
}
