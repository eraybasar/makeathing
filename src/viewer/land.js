// What the work stands on: an endless ruled plane for designing, and a real table top for trying things out.
import * as THREE from 'three';

const dark = matchMedia('(prefers-color-scheme: dark)');
const wide = (mat, order) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); m.renderOrder = order; m.frustumCulled = false; return m; };
const LAY = 'varying vec3 vAt; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';

/** Soft darkening where things come close to the ground, seen from below and blurred. */
export class Contact {
  constructor(renderer) {
    this.r = renderer; const o = { type: THREE.HalfFloatType, depthBuffer: true }; this.a = new THREE.WebGLRenderTarget(384, 384, o); this.b = new THREE.WebGLRenderTarget(384, 384, { ...o, depthBuffer: false });
    this.camera = new THREE.OrthographicCamera(); this.uniforms = { contact: { value: this.a.texture }, spot: { value: new THREE.Vector3(0, 0, 1) } };
    this.near = new THREE.ShaderMaterial({ side: THREE.DoubleSide, clipping: true, uniforms: { z0: { value: 0 }, reach: { value: 1 } }, vertexShader: '#include <clipping_planes_pars_vertex>\nvarying float vz; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vz = w.z; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;\n#include <clipping_planes_vertex>\n}', fragmentShader: '#include <clipping_planes_pars_fragment>\nuniform float z0, reach; varying float vz; void main(){\n#include <clipping_planes_fragment>\nfloat k = clamp(1. - (vz - z0) / reach, 0., 1.); gl_FragColor = vec4(k * k, 0., 0., 1.); }' });
    this.soft = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { map: { value: null }, d: { value: new THREE.Vector2() } }, vertexShader: 'varying vec2 at; void main(){ at = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform sampler2D map; uniform vec2 d; varying vec2 at; void main(){ float s = 0., w = 0.; for (int i = -7; i <= 7; i++) { float k = exp(-float(i * i) / 18.); s += k * texture2D(map, at + d * float(i)).r; w += k; } gl_FragColor = vec4(s / w, 0., 0., 1.); }' });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.soft); this.quad.frustumCulled = false; this.flat = new THREE.Scene(); this.flat.add(this.quad);
  }
  /** scene must show only what should cast. */
  draw(scene, { x, y, z, size, reach }, planes) {
    const c = this.camera, h = size / 2, r = this.r; Object.assign(c, { left: -h, right: h, top: h, bottom: -h, near: 0, far: reach * 1.02 + 1 }); c.position.set(x, y, z - 0.5); c.up.set(0, 1, 0); c.lookAt(x, y, z + 10); c.updateProjectionMatrix(); c.updateMatrixWorld();
    this.near.uniforms.z0.value = z; this.near.uniforms.reach.value = reach; this.near.clippingPlanes = planes; this.uniforms.spot.value.set(x, y, size); const was = scene.overrideMaterial, auto = r.shadowMap.needsUpdate; r.shadowMap.needsUpdate = false;
    r.setClearColor(0, 0); scene.overrideMaterial = this.near; r.setRenderTarget(this.a); r.clear(); r.render(scene, c); scene.overrideMaterial = was;
    for (const k of [1.4, 0.7]) for (const [from, to, d] of [[this.a, this.b, [k, 0]], [this.b, this.a, [0, k]]]) { this.soft.uniforms.map.value = from.texture; this.soft.uniforms.d.value.set(d[0] / 384, d[1] / 384); r.setRenderTarget(to); r.clear(); r.render(this.flat, c); }
    r.setRenderTarget(null); r.shadowMap.needsUpdate = auto;
  }
}
const CONTACT = 'uniform sampler2D contact; uniform vec3 spot; float touch(vec2 p){ vec2 u = vec2(.5 - (p.x - spot.x) / spot.z, .5 + (p.y - spot.y) / spot.z); vec2 e = smoothstep(vec2(0.), vec2(.06), u) * smoothstep(vec2(0.), vec2(.06), 1. - u); return texture2D(contact, u).r * e.x * e.y; }';

/** Lines every `minor` and ten times that, two axes through the origin, all fading with distance. Finer lines step aside before they shimmer. */
export function grid(contact) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, uniforms: { ...contact.uniforms, minor: { value: 1 }, mid: { value: new THREE.Vector2() }, reach: { value: 100 }, ink: { value: new THREE.Color() }, axis: { value: new THREE.Color('#2f7be6') }, weight: { value: new THREE.Vector3() }, amount: { value: 0 } }, vertexShader: LAY,
    fragmentShader: `${CONTACT} varying vec3 vAt; uniform float minor, reach, amount; uniform vec2 mid; uniform vec3 ink, axis, weight;
      float rule(vec2 p, float step, float px){ vec2 q = p / step, w = fwidth(q); vec2 a = abs(fract(q - .5) - .5) / max(w, 1e-6); vec2 l = 1. - smoothstep(vec2(px - .5), vec2(px + .5), a); l *= 1. - smoothstep(vec2(.18), vec2(.5), w); return max(l.x, l.y); }
      void main(){ vec2 p = vAt.xy; float d = length(p - mid) / reach, near = 1. - smoothstep(.12, 1., d), far = 1. - smoothstep(.3, 1.35, d);
        float a = max(rule(p, minor, .45) * weight.x * near, rule(p, minor * 10., .5) * weight.y * near); a = max(a, rule(p, minor * .1, .45) * weight.x * near); // the finest lines surface when you zoom in
        a = max(a, rule(p, minor * 100., .7) * weight.y * 1.5 * near);
        vec2 w = fwidth(p); float ax = 1. - smoothstep(.25, 1.1, min(abs(p.x) / w.x, abs(p.y) / w.y)); 
        vec2 q = abs(fract(p / (minor * 10.) - .5) - .5) * minor * 10. / w; float tick = max((1. - smoothstep(.4, 1.4, q.x)) * (1. - smoothstep(3.5, 4.5, abs(p.y) / w.y)), (1. - smoothstep(.4, 1.4, q.y)) * (1. - smoothstep(3.5, 4.5, abs(p.x) / w.x)));
        ax = max(ax * .85, tick) * far; float s = touch(p) * weight.z; vec3 c = mix(ink, axis, ax); float line = max(a, ax); float all = line + s * (1. - line); gl_FragColor = vec4(c * line / max(all, 1e-4), all * amount);
        #include <colorspace_fragment>
      }` });
  const mesh = wide(m, -3); const theme = () => { m.uniforms.ink.value.set(dark.matches ? '#ffffff' : '#101a1c'); m.uniforms.weight.value.set(dark.matches ? 0.07 : 0.085, dark.matches ? 0.17 : 0.2, dark.matches ? 0.7 : 0.42); mesh.changed?.(); }; dark.addEventListener('change', theme); theme();
  const shade = wide(new THREE.ShadowMaterial({ opacity: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide }), -2); shade.receiveShadow = true;
  /** minor in mm, a round number that gives about eighty fine lines across the work. */
  mesh.lay = (z, box) => { const span = Math.max(20, Math.hypot(box.size[0], box.size[1], box.size[2] * 0.7)), rough = span / 80, ten = 10 ** Math.floor(Math.log10(rough)), minor = ten * [1, 2, 5, 10].reduce((a, b) => (Math.abs(Math.log(b * ten / rough)) < Math.abs(Math.log(a * ten / rough)) ? b : a)), reach = span * 2.7; for (const q of [mesh, shade]) { q.position.set(box.mid[0], box.mid[1], z - span * 2e-4); q.scale.setScalar(reach * 3); } Object.assign(m.uniforms.minor, { value: minor }); m.uniforms.mid.value.set(box.mid[0], box.mid[1]); m.uniforms.reach.value = reach; mesh.square = minor * 10; };
  mesh.show = (v) => { mesh.visible = shade.visible = v > 0.005; m.uniforms.amount.value = v; shade.material.opacity = v * (dark.matches ? 0.5 : 0.13); };
  return { mesh, shade };
}

/** The colour of the walls. */
export const PAINT = { workshop: ['#5f8c86', '#4d7672'], desk: ['#b9775a', '#80503f'], playroom: ['#86bcd4', '#4c6f96'], playground: ['#86bcd4', '#4c6f96'], kitchen: ['#e9dfc8', '#a8916f'], home: ['#8c9f7c', '#5f7059'], street: ['#a45c46', '#6d4238'] };
/** What covers the ground in each place, in real millimetres. `g` is where, in mm; gives a colour. The rest have timber. */
const COVERS = {
  // Foam tiles that lock into each other.
  playroom: `vec2 T = g / 300. + .5, wob = .055 * vec2(sin(T.y * 25.13), sin(T.x * 25.13)); vec2 t = T + wob * smoothstep(.13, .05, abs(fract(T + .5) - .5)); vec2 id = floor(t); float k = mod(id.x + id.y * 2., 4.); vec3 c = k < .5 ? vec3(.93, .47, .12) : k < 1.5 ? vec3(.10, .45, .50) : k < 2.5 ? vec3(.95, .68, .16) : vec3(.80, .20, .17); vec2 e = abs(fract(t + .5) - .5) * 300.; float px = fwidth(g.y); c *= 1. - .42 * (1. - smoothstep(.7, 1.6 + px, min(e.x, e.y))); c *= .95 + .1 * mix(.5, n2(g * .9), 1. - smoothstep(.3, 1.2, px)) + .04 * (fb(g * .02) - .5);`,
  // Rubber crumb with painted rings.
  playground: `float px = fwidth(g.y), near = 1. - smoothstep(.5, 2.2, px), crumb = mix(.5, n2(g * .62) * .6 + n2(g.yx * .97 + 31.) * .4, near), light = near * smoothstep(.86, .92, n2(g * .43 + 90.)); vec2 m = g - vec2(-60., 140.); float d = length(m) + 5. * fb(g * .02); vec3 c = d < 430. ? vec3(.10, .36, .52) : d < 520. ? vec3(.90, .86, .76) : d < 1050. ? vec3(.93, .60, .13) : vec3(.70, .22, .15); c *= .62 + .76 * crumb; c = mix(c, vec3(.93, .9, .82), light * .45);`,
  // Pale stone with chips.
  kitchen: `float px = fwidth(g.y); vec2 q = floor(g / 9.), f = fract(g / 9.) - .5; vec2 o = vec2(h1(q), h1(q + 5.)) * .5 - .25; float chip = 1. - smoothstep(.10 + .16 * h1(q + 2.), .16 + .16 * h1(q + 2.) + px / 9., length((f - o) * vec2(1., 1. + h1(q + 8.)))); float w = h1(q + 13.); vec3 tint = w < .3 ? vec3(.62, .36, .24) : w < .55 ? vec3(.24, .30, .30) : w < .8 ? vec3(.74, .58, .36) : vec3(.42, .46, .44); vec3 c = mix(vec3(.74, .70, .62) * (.95 + .1 * fb(g * .03)), tint, chip * step(.42, h1(q + 21.)) * (1. - smoothstep(2., 8., px)));`,
  // Paving with grit, stains and old paint.
  street: `float px = fwidth(g.y); vec2 t = g / 420. + vec2(.5, .42), id = floor(t), e = abs(fract(t + .5) - .5) * 420.; float grit = mix(.5, n2(g * .75), 1. - smoothstep(.4, 1.5, px)); vec3 c = vec3(.40, .39, .38) * (.8 + .22 * h1(id) + .34 * (fb(g * .013) - .4) + .3 * (grit - .5)); float s1 = fb(g * .016 + 31.), s2 = fb(g * .02 + 77.); c = mix(c, vec3(.88, .50, .08), smoothstep(.63, .66, s1) * .8); c = mix(c, vec3(.10, .50, .52), smoothstep(.65, .68, s2) * .75); c *= 1. - .6 * (1. - smoothstep(2., 4.5 + px, min(e.x, e.y)));`,
  concrete: `float px = fwidth(g.y); vec3 c = vec3(.47, .47, .45) * (.86 + .3 * (fb(g * .004) - .4) + .16 * (fb(g * .05) - .5) + .12 * (mix(.5, n2(g * .8), 1. - smoothstep(.4, 1.5, px)) - .5));`,
};
// Brick and tile on the walls that have them. `p` is in mm.
const course = (w, h, gap, line, shine) => ` { vec2 q = p / vec2(${w}., ${h}.); q.x += .5 * mod(floor(q.y), 2.); vec2 e = abs(fract(q) - .5) * vec2(${w}., ${h}.); float s = max(smoothstep(${(w / 2 - gap).toFixed(1)}, ${(w / 2 - gap + 2).toFixed(1)}, e.x), smoothstep(${(h / 2 - gap).toFixed(1)}, ${(h / 2 - gap + 2).toFixed(1)}, e.y)); diffuseColor.rgb *= ${shine}; diffuseColor.rgb = mix(diffuseColor.rgb, ${line}, s); }`;
const WALLS = { street: course(215, 70, 5, 'vec3(.42, .38, .34)', '.7 + .55 * h1(floor(q)) + .3 * (n2(p * .3) - .5)'), kitchen: course(150, 75, 2, 'vec3(.62, .58, .5)', '.95 + .1 * h1(floor(q))') };
const WOODS = { desk: ['.36, .20, .115', '.20, .10, .055'], home: ['.70, .50, .30', '.52, .34, .19'] };
/** Real timber or plaster, in millimetres, with daylight falling across it. kind: desk | floor | wall. */
export function boards(kind, { scale = 1, contact, sharp, night = false, setting = 'workshop' } = {}) {
  const cover = kind === 'wall' ? null : COVERS[setting === 'workshop' && kind === 'floor' ? 'concrete' : setting], outside = kind !== 'wall' && (setting === 'playground' || setting === 'street');
  const m = new THREE.MeshPhysicalMaterial({ roughness: kind === 'wall' ? 0.95 : cover ? (setting === 'kitchen' ? 0.34 : 0.9) : 0.52, clearcoat: kind === 'wall' || (cover && setting !== 'kitchen') ? 0 : 0.12, clearcoatRoughness: 0.45, transparent: !!sharp, depthWrite: !sharp || kind === 'wall', envMapIntensity: 0.9 }); m.uniforms2 = { ...(contact?.uniforms ?? {}), turn: { value: new THREE.Vector4(1, 0, 0, 0) }, edge: { value: new THREE.Vector2(1e6, 2e6) }, amount: { value: 1 } };
  m.customProgramCacheKey = () => `boards-${kind}-${setting}-${!!contact}-${!!sharp}-${night}-${scale.toFixed(3)}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.uniforms2); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.)).xyz;');
    const width = (kind === 'floor' ? 125 : 168) * scale, long = (kind === 'floor' ? 1700 : 5200) * scale;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vAt; uniform vec4 turn; uniform vec2 edge; uniform float amount; ${contact ? CONTACT : ''}
float h1(vec2 p){ p = fract(p * vec2(.1031, .1030) + .37); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.31); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
float fb(vec2 p){ return n2(p) * .5 + n2(p * 2.03 + 7.) * .27 + n2(p * 4.1 + 3.) * .15 + n2(p * 8.2) * .08; }
vec2 room(vec2 p){ p -= turn.zw; return vec2(dot(p, turn.xy), dot(p, vec2(-turn.y, turn.x))); }
float bars(float v, float every, float w, float soft){ float d = abs(fract(v / every) - .5) * every; return smoothstep(w, w + soft, d); }
float sunlit(vec2 p){ ${night ? `float d = length(p) / ${scale.toFixed(3)}; return .34 + .9 * exp(-d * d / ${kind === 'floor' ? '1600000.' : '190000.'});` : ''} vec2 q = vec2(p.x + p.y * .55, p.y - p.x * .3) / ${scale.toFixed(3)}; float leaf = smoothstep(.40, .62, fb(q * .006 + 4.)); ${outside ? 'return mix(.62, 1.12, leaf);' : 'float pane = bars(q.x + 130., 560., 26., 55.) * bars(q.y + 60., 430., 20., 50.); return mix(.44, 1.16, pane) * mix(.68, 1., leaf);'} }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ ${kind === 'wall' ? `vec2 p = vec2(dot(vAt.xy - turn.zw, turn.xy), vAt.z) / ${scale.toFixed(3)}; diffuseColor.rgb = vec3(${new THREE.Color(PAINT[setting][+night]).multiplyScalar(1.15).toArray().map((v) => v.toFixed(4)).join()}) * (.97 + .05 * fb(p * .02) + .025 * n2(p * .7)); diffuseColor.rgb *= mix(1., sunlit(p * ${scale.toFixed(3)} * 1.1), .6);${WALLS[setting] ?? ''}` : cover ? `vec2 p = room(vAt.xy), g = p; ${cover} diffuseColor.rgb = c * sunlit(p);` : `vec2 p = room(vAt.xy); float row = floor(p.y / ${width.toFixed(2)}), along = p.x + h1(vec2(row, 3.)) * ${long.toFixed(1)}, piece = floor(along / ${long.toFixed(1)}); vec2 id = vec2(row, piece); float tone = h1(id + 11.);
  vec2 g = p / ${scale.toFixed(3)}; float px = fwidth(g.y); vec2 q = vec2(g.x * .0035 + tone * 40., g.y * .05 + tone * 19.); float wave = fb(q + fb(q * .7) * 1.6); float ring = .5 + .5 * sin((g.y * .22 + wave * 26. + tone * 9.)); ring = mix(.5, smoothstep(.15, .95, ring), 1. - smoothstep(1.5, 9., px)); float fine = mix(.5, n2(vec2(g.x * .05, g.y * 2.2)), 1. - smoothstep(.15, .7, px));
  vec3 pale = vec3(${WOODS[setting]?.[0] ?? (kind === 'floor' ? '.56, .385, .235' : '.62, .385, .20')}), deep = vec3(${WOODS[setting]?.[1] ?? (kind === 'floor' ? '.40, .245, .13' : '.40, .215, .10')}); vec3 c = mix(pale, deep, ring * .42 + (wave - .5) * .5 + (fine - .5) * .35); c *= .88 + tone * .2;
  float e1 = abs(fract(p.y / ${width.toFixed(2)} + .5) - .5) * ${width.toFixed(2)}, e2 = abs(fract(along / ${long.toFixed(1)} + .5) - .5) * ${long.toFixed(1)}; float gap = ${(kind === 'floor' ? 1.1 : 0.32).toFixed(2)} * ${scale.toFixed(3)}, seam = 1. - min(smoothstep(gap * .4, gap * .4 + max(fwidth(p.y), gap), e1), smoothstep(gap * .4, gap * .4 + max(fwidth(p.x), gap), e2)); c *= 1. - seam * .5; diffuseColor.rgb = c * sunlit(p);`}
  ${contact && kind !== 'wall' ? 'diffuseColor.rgb *= 1. - .82 * smoothstep(0., 1., touch(vAt.xy));' : ''}
  ${sharp ? `float far = ${kind === 'wall' ? 'length(vec2(dot(vAt.xy - turn.zw, turn.xy), vAt.z - spot.y * 0.))' : 'length(vAt.xy - turn.zw)'}; diffuseColor.a = amount * (1. - smoothstep(edge.x, edge.y, far));` : ''} }`);
  };
  return m;
}
