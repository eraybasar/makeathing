// Draws the room out of focus behind the work: once into a small picture, spread by a round aperture, then laid under everything.
import * as THREE from 'three';
const FULL = 'varying vec2 at; void main(){ at = uv; gl_Position = vec4(position.xy, 0., 1.); }';
export class Lens {
  constructor(renderer) {
    this.r = renderer; const o = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 }); this.sharp = o(); this.sharp.samples = 4; this.a = o(); this.b = o(); this.camera = new THREE.PerspectiveCamera(); this.scene = new THREE.Scene(); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    this.spread = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { map: { value: null }, px: { value: new THREE.Vector2() }, turn: { value: 0 } }, vertexShader: FULL, fragmentShader: 'uniform sampler2D map; uniform vec2 px; uniform float turn; varying vec2 at; void main(){ vec3 s = vec3(0.); float w = 0.; for (int i = 0; i < 44; i++) { float r = sqrt((float(i) + .5) / 44.), a = float(i) * 2.399963 + turn; vec3 c = min(texture2D(map, at + vec2(cos(a), sin(a)) * r * px).rgb, vec3(14.)); float k = 1. + dot(c, vec3(.12)); s += c * k; w += k; } gl_FragColor = vec4(s / w, 1.); }' });
    this.lay = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { map: { value: this.b.texture }, amount: { value: 1 }, gain: { value: 1 } }, vertexShader: FULL, fragmentShader: 'uniform sampler2D map; uniform float amount, gain; varying vec2 at; void main(){ gl_FragColor = vec4(texture2D(map, at).rgb * gain, amount);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  }
  size(w, h) { for (const t of [this.sharp, this.a, this.b]) t.setSize(Math.max(2, Math.round(w / 2)), Math.max(2, Math.round(h / 2))); this.key = null; }
  draw(room, camera, amount, near, far) {
    const r = this.r, c = this.camera, key = [...camera.matrixWorld.elements, ...camera.projectionMatrix.elements, room.key].join();
    if (key !== this.key) {
      this.key = key; c.copy(camera, false); c.near = near; c.far = far; c.updateProjectionMatrix(); c.updateMatrixWorld(); const shadow = r.shadowMap.needsUpdate; r.shadowMap.needsUpdate = false; r.setRenderTarget(this.sharp); r.clear(); r.render(room.scene, c); const h = this.a.height, k = room.night ? 0.0135 : 0.0105;
      for (const [from, to, s, turn] of [[this.sharp, this.a, k, 0], [this.a, this.b, k * 0.32, 1.1]]) { this.spread.uniforms.map.value = from.texture; this.spread.uniforms.px.value.set((s * h) / this.a.width, s); this.spread.uniforms.turn.value = turn; this.quad.material = this.spread; r.setRenderTarget(to); r.clear(); r.render(this.scene, c); }
      r.shadowMap.needsUpdate = shadow;
    }
    this.quad.material = this.lay; this.lay.uniforms.amount.value = amount; r.setRenderTarget(null); r.render(this.scene, c);
  }
}
