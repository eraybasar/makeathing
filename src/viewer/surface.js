// What each material looks like: plastics, metals, clear sheet, and wood with a grain that runs along the part.
import * as THREE from 'three';

const LOOK = {
  PLA: { roughness: 0.5 }, PETG: { roughness: 0.28, clearcoat: 0.35 }, ABS: { roughness: 0.6 }, ASA: { roughness: 0.62 }, PC: { roughness: 0.25, clearcoat: 0.5 }, PA12: { roughness: 0.85 }, TPU: { roughness: 0.78 }, 'PLA-CF': { roughness: 0.9 }, 'PETG-CF': { roughness: 0.86 }, 'PA-CF': { roughness: 0.92 }, Rubber: { roughness: 0.92 },
  Plywood: { roughness: 0.7, grain: 0.7 }, Pine: { roughness: 0.66, grain: 0.8 }, Oak: { roughness: 0.62, grain: 1 }, Birch: { roughness: 0.66, grain: 0.5 }, MDF: { roughness: 0.88 }, Cardboard: { roughness: 0.95 },
  Aluminium: { metalness: 0.95, roughness: 0.36 }, Steel: { metalness: 0.95, roughness: 0.42 }, Stainless: { metalness: 1, roughness: 0.24 }, Brass: { metalness: 1, roughness: 0.27 },
  Acrylic: { roughness: 0.06, clearcoat: 1, clear: 0.5 },
};

/** Shared by everything printed. on: show the lines the printer leaves; high: how far apart they are. */
export const printed = { on: { value: 0 }, high: { value: 0.4 } };
/** Printed parts carry their layers with them: lines round the sides, strokes at 45 degrees on top. Seen from afar they fade out. lay: 3 × 3, from the part to the way it lies on the bed. */
function lined(m, lay) {
  const turned = { value: new THREE.Matrix3().fromArray(lay) }; m.customProgramCacheKey = () => 'printed'; m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { lay: turned, lineOn: printed.on, lineHigh: printed.high });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat3 lay; varying vec3 vLay, vLaid, vRise;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLay = lay * position; vLaid = lay * normal; vRise = normalMatrix * (transpose(lay) * vec3(0., 0., 1.));');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLay, vLaid, vRise; uniform float lineOn, lineHigh;\nfloat ridge(float x) { return abs(fract(x) * 2. - 1.); }')
      .replace('#include <color_fragment>', `#include <color_fragment>
float flat_ = smoothstep(.9, .98, abs(normalize(vLaid).z)), side = vLay.z / lineHigh, across = (vLay.x - vLay.y) / 1.273; float sideOn = lineOn * (1. - flat_) * (1. - smoothstep(.3, .75, fwidth(side))), topOn = lineOn * flat_ * (1. - smoothstep(.3, .75, fwidth(across)));
diffuseColor.rgb *= 1. - .2 * sideOn * smoothstep(.6, 1., ridge(side)) - .13 * topOn * smoothstep(.62, 1., ridge(across));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
normal = normalize(normal + normalize(vRise) * sideOn * .42 * (fract(side) * 2. - 1.));`); }; return m;
}
export function surface(name, size = [1, 1, 1], lay = null) {
  const { grain, clear, ...look } = LOOK[name] ?? { roughness: 0.6 }, m = new THREE.MeshPhysicalMaterial({ metalness: 0, ...look }); m.userData.clear = clear;
  if (!grain) return lay ? lined(m, lay) : m;
  const order = [0, 1, 2].sort((a, b) => size[b] - size[a]), pick = order.map((k) => 'xyz'[k]).join(''); m.customProgramCacheKey = () => `wood-${pick}-${grain}`;
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWood;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvWood = position.${pick};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWood;
float wh(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float wn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(wh(i), wh(i + vec3(1,0,0)), f.x), mix(wh(i + vec3(0,1,0)), wh(i + vec3(1,1,0)), f.x), f.y), mix(mix(wh(i + vec3(0,0,1)), wh(i + vec3(1,0,1)), f.x), mix(wh(i + vec3(0,1,1)), wh(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 q = vWood; float bend = wn(vec3(q.x * .006, q.yz * .02)) * 26.; float ring = length(vec2(q.y * .55 + bend, q.z + 38.)); float late = smoothstep(.35, .95, .5 + .5 * sin(ring * 1.05)); float pore = wn(vec3(q.x * .05, q.yz * 2.6)); float g = (late * .2 + (pore - .5) * .16) * ${grain.toFixed(2)}; diffuseColor.rgb *= 1.05 - g; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1., .9, .76), late * .35 * ${grain.toFixed(2)}); }`);
  };
  return m;
}
/** A small round sample for buttons. */
export function sample(name, color) {
  const l = LOOK[name] ?? {}; if (l.metalness) return `linear-gradient(135deg, #fff9 5%, transparent 38%, #0004 62%, #fff7 88%), ${color}`; if (l.grain) return `repeating-linear-gradient(96deg, #0000 0 3px, #4a2a0a33 3px 4px, #0000 4px 7px), ${color}`;
  return `radial-gradient(circle at 34% 28%, #fff${l.clear ? 'd' : '9'}, transparent 46%), ${color}`;
}
