// Surfaces you could touch, worked out in the shader from the position in mm: book cloth, foil on it, page edges, writing paper. Whatever is too fine to see from here fades to its average instead of shimmering.
import * as THREE from 'three';
const NOISE = `varying vec3 vMm, vFace; uniform vec3 half_; uniform float seed;
float gh(vec2 p){ p = fract(p * vec2(.1031, .1137) + .19); p += dot(p, p.yx + 27.7); return fract((p.x + p.y) * p.x * 9.7); }
float gn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }
float gf(vec2 p){ return gn(p) * .55 + gn(p * 2.1 + 5.) * .28 + gn(p * 4.3 + 9.) * .17; }
float fine(vec2 p){ return 1. - smoothstep(.35, .9, max(fwidth(p.x), fwidth(p.y))); }`;
const KIND = {
  // Woven threads over and under, faded patches, pale rubbed edges.
  cloth: `vec2 t = m / 1.15; float seen = fine(t); vec2 c = fract(t) - .5; float over = mod(floor(t.x) + floor(t.y), 2.); float thread = over > .5 ? cos(c.y * 3.1416) * (.65 + .35 * cos(c.x * 3.1416)) : cos(c.x * 3.1416) * (.65 + .35 * cos(c.y * 3.1416)); float slub = gn(vec2(m.x * .22, m.y * 2.6)) * .5 + gn(vec2(m.x * 2.6, m.y * .22)) * .5, patch_ = gf(m * .035);
    high = (thread * seen * .16 + slub * .16 + gn(m * .9) * .12); tone = .78 + thread * seen * .2 + (slub - .5) * .34 + (patch_ - .5) * .42 + (1. - seen) * .13;
    vec3 far = half_ - abs(vMm); float edge = min(min(max(far.x, far.y), max(far.y, far.z)), max(far.x, far.z)); worn = (1. - smoothstep(.1, .7 + gn(m * .12) * 1.3, edge)) * (.35 + .65 * gn(m * .16 + 3.)) * .28; rough = .16;`,
  // Fibres, faint clouds, a little tooth.
  paper: `float fibre = gn(vec2(m.x * .5 + gn(m * .3) * 3., m.y * 2.4)) * .5 + gn(vec2(m.x * 2.4, m.y * .6 + gn(m * .25) * 3.)) * .5, tooth = gn(m * 2.7), cloud = gf(m * .06), fleck = smoothstep(.86, .93, gn(m * vec2(1.1, 2.9) + 31.)); high = fibre * .11 + tooth * .07 * fine(m * 2.7) + gf(m * .05) * .5; tone = 1. + (fibre - .5) * .13 + (cloud - .5) * .12 - fleck * .1; rough = .05;`,
  // The cut edges of many pages.
  pages: `float z = vMm.z * 1.9 + gn(vec2((vMm.x + vMm.y) * .05, vMm.z * .5)) * .9, seen = 1. - smoothstep(.3, .8, fwidth(z)), leaf = abs(fract(z) - .5) * 2.; high = leaf * .16 * seen; tone = .9 + (leaf - .5) * .26 * seen + (gn(vec2(floor(z) * 3.7, (vMm.x + vMm.y) * .06)) - .5) * .22; rough = .05;`,
};
/** Give a material one of the surfaces above. half: half the size of the thing in mm. foil: let the cloth show through worn print. */
export function grain(material, kind, { half = [1e6, 1e6, 1e6], foil = false } = {}) {
  const uniforms = { half_: { value: new THREE.Vector3(...half) }, seed: { value: Math.random() * 90 } }; material.customProgramCacheKey = () => `grain-${kind}-${foil}`;
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMm, vFace;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMm = position; vFace = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE}\nfloat high = 0., tone = 1., worn = 0., rough = 0.;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 n = abs(vFace); vec2 m = (n.z > .6 ? vMm.xy : n.x > .6 ? vMm.yz : vMm.xz) + seed; ${KIND[kind]} ${foil ? 'diffuseColor.a *= smoothstep(.2, .5, .34 + gn(m * 1.5) * .45 + gf(m * .16) * .4 + (tone - .9) * .5); diffuseColor.rgb *= .8 + .35 * gn(m * .8);' : 'diffuseColor.rgb = mix(diffuseColor.rgb * tone, vec3(.86, .78, .66), worn);'} }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + rough * (1. - high * 3.), .05, 1.);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1) * faceDirection; vec3 g = sign(det) * (dFdx(high) * r1 + dFdy(high) * r2); normal = normalize(abs(det) * normal - g); }`);
  };
  return material;
}
