// A breath of dust where something lands: soft specks thrown outwards along the surface, gone in under a second.
import * as THREE from 'three';
const N = 34, LIFE = 0.75;
export class Dust {
  constructor(land) { this.land = land; this.list = []; }
  /** at: where it landed (mm). wide: half the width of what landed. force: 0 to 1. */
  puff(at, wide, force, light) {
    if (this.list.length > 8) this.drop(this.list[0]);
    const g = new THREE.BufferGeometry(), seed = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) seed[i] = Math.random(); g.setAttribute('position', new THREE.BufferAttribute(seed, 3));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, wide: { value: wide }, force: { value: force }, tall: { value: 1 }, ink: { value: new THREE.Color(light) } },
      vertexShader: `uniform float t, wide, force, tall; varying float a; void main(){ float turn = position.x * 6.2832, out1 = 1. - pow(1. - t, 3.), r = wide * (.8 + (.35 + position.y * .9) * force * out1); vec3 p = vec3(cos(turn) * r, sin(turn) * r, wide * (.04 + position.z * .34 * force * out1));
        vec4 v = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = wide * (.16 + .3 * position.y) * (.6 + out1) * projectionMatrix[1][1] * tall * .5 / -v.z; a = (1. - t) * (1. - t) * smoothstep(0., .06, t) * (.25 + .75 * force); }`,
      fragmentShader: 'uniform vec3 ink; varying float a; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(ink, a * .5 * pow(max(0., 1. - d), 1.6));\n#include <colorspace_fragment>\n}' });
    const p = new THREE.Points(g, m); p.position.set(...at); p.frustumCulled = false; p.renderOrder = 5; this.land.add(p); this.list.push({ p, t: 0 });
  }
  tick(dt, tall) { for (const q of [...this.list]) { q.t += dt / LIFE; if (q.t >= 1) this.drop(q); else { q.p.material.uniforms.t.value = q.t; q.p.material.uniforms.tall.value = tall; } } return this.list.length > 0; }
  drop(q) { this.land.remove(q.p); q.p.geometry.dispose(); q.p.material.dispose(); this.list.splice(this.list.indexOf(q), 1); }
  clear() { while (this.list.length) this.drop(this.list[0]); }
}
