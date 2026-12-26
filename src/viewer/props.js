// Things to try a design with. The physics uses the plain shape; `look` only dresses it.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { surface } from './surface.js';
import { grain } from './grain.js';
import { print, titled } from './titles.js';
import { DRAWN } from './things.js';
const std = (color, more) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, ...more });
const rod = (r1, r2, h, z, mat, n = 56) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, n).rotateX(Math.PI / 2), mat); m.position.z = z; return m; };
const lathe = (points, mat) => new THREE.Mesh(new THREE.LatheGeometry(points.map(([r, z]) => new THREE.Vector2(r, z)), 64).rotateX(Math.PI / 2), mat);
const LOOKS = {
  ...DRAWN,
  crayon(size, color) { const d = size[0], L = size.at(-1), r = d / 2, a = L / 2, wax = std(color, { roughness: 0.6 }); return [rod(r * 0.96, r * 0.96, L - d * 1.6, -d * 0.8, wax), rod(r, r, L - d * 3.2, -d * 0.9, std(color, { roughness: 0.95 })), rod(r * 1.01, r * 1.01, d * 0.3, a - d * 3.2, std('#24282b')), rod(r * 1.01, r * 1.01, d * 0.3, -a + d * 1.4, std('#24282b')), rod(r * 0.28, r * 0.9, d * 1.6, a - d * 0.8, wax)]; },
  chalk(size, color) { const r = size[0] / 2, L = size.at(-1); return [rod(r * 0.86, r, L, 0, std(color, { roughness: 1 }))]; },
  mug([d, h], color) { const r = d / 2, w = d * 0.045, m = std(color, { roughness: 0.22, clearcoat: 0.7, side: 2 }), a = h / 2; const ear = new THREE.Mesh(new THREE.TorusGeometry(h * 0.27, d * 0.055, 14, 40, Math.PI * 1.1).rotateZ(-Math.PI * 0.55).rotateX(Math.PI / 2), m); ear.position.x = r - w * 0.4; return [lathe([[0, -a], [r * 0.86, -a], [r * 0.95, -a + r * 0.08], [r, -a + r * 0.22], [r, a - w], [r - w * 0.5, a], [r - w, a - w], [r - w, -a + w * 2], [r * 0.7, -a + w * 1.3], [0, -a + w * 1.3]], m), ear, rod(r - w * 1.02, r - w * 1.02, h * 0.01, a - h * 0.16, std('#3a2115', { roughness: 0.12 }))]; },
  coin([d, h], color) { const m = std(color, { metalness: 1, roughness: 0.32 }), r = d / 2; const star = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, k = r * (i % 2 ? 0.22 : 0.5); star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * k, Math.sin(a) * k); } const s = new THREE.Mesh(new THREE.ExtrudeGeometry(star, { depth: h * 0.92, bevelEnabled: false }).translate(0, 0, -h * 0.46), m); return [lathe([[0, -h * 0.3], [r * 0.84, -h * 0.3], [r * 0.9, -h / 2], [r * 0.97, -h / 2], [r, -h * 0.4], [r, h * 0.4], [r * 0.97, h / 2], [r * 0.9, h / 2], [r * 0.84, h * 0.3], [0, h * 0.3]], m), s]; },
  pencil(size, color) { const d = size[0], L = size.at(-1); const r = d / 2, tip = d * 2.1, a = L / 2, wood = std('#dcb483', { roughness: 0.8 }); return [rod(r, r, L - tip - d * 2, d - tip / 2, std(color, { roughness: 0.35, clearcoat: 0.5 }), 6), rod(r * 0.2, r * 0.98, tip, a - tip / 2, wood, 24), rod(0.05, r * 0.24, tip * 0.26, a - tip * 0.13, std('#333'), 16), rod(r, r, d * 1.1, -a + d * 1.45, std('#c9a24f', { metalness: 1, roughness: 0.35 }), 32), rod(r * 0.95, r * 0.9, d * 0.95, -a + d * 0.47, std('#d9857c', { roughness: 0.9 }), 32)]; },
  book([x, y, z], color, { id = 'book', title } = {}) { const words = title ? [title].flat().concat('').slice(0, 2) : titled(id), front = print(words, x * 0.94, y * 0.96), back = print(words, y * 0.96, z * 0.9, { spine: true }); front.position.set(0, 0, z / 2 + 0.06); back.position.set(-x / 2 - 0.06, 0, 0); back.rotation.set(Math.PI / 2, 0, 0); back.rotateY(-Math.PI / 2); for (const q of [front, back]) grain(q.material, 'cloth', { foil: true }); const t = Math.min(2.5, z * 0.12), put = (w, d, h, X, Y, Z, kind = 'cloth') => { const m = grain(std(kind === 'cloth' ? color : '#f0e8d6', { roughness: kind === 'cloth' ? 0.72 : 0.95 }), kind, { half: [w / 2, d / 2, h / 2] }); const q = new THREE.Mesh(new RoundedBoxGeometry(w, d, h, 2, Math.min(w, d, h) * 0.3), m); q.position.set(X, Y, Z); return q; }; return [put(x, y, t, 0, 0, z / 2 - t / 2), put(x, y, t, 0, 0, -z / 2 + t / 2), put(t, y, z, -x / 2 + t / 2, 0, 0), put(x - t * 3, y - t * 3, z - t * 2, 0, 0, 0, 'pages'), front, back]; },
};
const plain = ({ shape, size: s, color, material }) => {
  const m = material ? surface(material, s) : std(color, { roughness: 0.42, clearcoat: 0.25 }); m.color.set(color); if (shape === 'ball') return new THREE.Mesh(new THREE.SphereGeometry(s[0] / 2, 56, 36), m);
  if (shape === 'cylinder') { const r = s[0] / 2, a = s[1] / 2, e = Math.min(r, a) * 0.08; return lathe([[0, -a], [r - e, -a], [r - e * 0.3, -a + e * 0.3], [r, -a + e], [r, a - e], [r - e * 0.3, a - e * 0.3], [r - e, a], [0, a]], m); }
  return new THREE.Mesh(new RoundedBoxGeometry(...s, 4, Math.min(...s) * 0.05), m);
};
export function prop(spec) {
  const g = new THREE.Group(), list = spec.shapes ? spec.shapes.map((s) => { const m = plain({ shape: 'box', color: spec.color, material: spec.material, ...s }); m.position.set(...(s.at ?? [0, 0, 0])); m.rotation.set(...(s.turn ?? [0, 0, 0]).map((v) => (v * Math.PI) / 180), 'ZYX'); return m; }) : Object.hasOwn(LOOKS, spec.look ?? '') ? LOOKS[spec.look](spec.size, spec.color, spec) : [plain(spec)];
  for (const m of list) { m.receiveShadow = true; m.castShadow = !m.userData.flat; g.add(m); } return g;
}
