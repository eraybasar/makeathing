// Handles on the model for everything that moves: an arc or a track showing how far it goes, and a knob to drag.
import { THREE } from './stage.js';
import { motions, apply, turn, rotation, unit } from '../math.js';

const NS = 'http://www.w3.org/2000/svg', dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], add = (a, b, s = 1) => a.map((v, k) => v + b[k] * s);
const el = (tag, cls, more = {}) => { const e = document.createElementNS(NS, tag); if (cls) e.setAttribute('class', cls); for (const [k, v] of Object.entries(more)) e.setAttribute(k, v); return e; };

/** The joint a person moves for this one, and how much this one turns for it. */
export function leader(design, joint) { let j = joint, ratio = 1; for (let n = 0; j.follows && n < 50; n++) { ratio *= j.follows.ratio ?? 1; j = design.joints.find((q) => q.id === j.follows.joint); } return { joint: j, ratio }; }
export const limits = (j) => j.range ?? (j.type === 'hinge' ? null : [0, 50]);
export const clampTo = (j, v) => { const r = limits(j); return r ? Math.max(r[0], Math.min(r[1], v)) : v; };

export class Joints {
  /** set(id, value) moves a joint, done() is called when a drag ends, say(joint, value) writes a value. */
  constructor(stage, host, { set, done, say }) {
    Object.assign(this, { stage, set, done, say, knobs: [] }); this.svg = el('svg', 'joints', { 'aria-hidden': 'true' }); host.append(this.svg);
  }
  /** pairs: [{ joint, item }], one knob each. */
  show(pairs) {
    const key = pairs.map((p) => `${p.joint.id}@${p.item.id}`).join(); if (key === this.key) { pairs.forEach((p, i) => Object.assign(this.knobs[i], p)); return; } if (this.held) return;
    this.key = key; this.svg.replaceChildren(); this.knobs = pairs.map((p) => {
      const g = el('g', 'knob'), k = { ...p, g, wedge: el('path', 'wedge'), halo: el('path', 'halo'), way: el('path', 'way'), arm: el('path', 'arm'), hub: el('circle', 'hub', { r: 4 }), grab: el('g', 'grab'), tag: el('g', 'tag') };
      k.grab.append(el('circle', 'reach', { r: 22 }), el('circle', 'ball', { r: 10.5 }), el('path', 'marks', { d: 'M-2.4 -3.4 -5.6 0 -2.4 3.4M2.4 -3.4 5.6 0 2.4 3.4' })); k.text = el('text', '', { 'text-anchor': 'middle', y: 4.5 }); k.box = el('rect', '', { rx: 7, height: 25, y: -13 }); k.tag.append(k.box, k.text);
      g.append(k.wedge, k.halo, k.way, k.arm, k.hub, k.grab, k.tag); this.svg.append(g); k.grab.addEventListener('pointerdown', (e) => this.drag(e, k)); k.grab.addEventListener('dblclick', () => { this.set(leader(this.stage.design, k.joint).joint.id, 0); this.done(); }); return k;
    }); this.stage.draw();
  }
  /** The joint in the world as it stands: its hub, axis, and where the knob sits for a value. */
  frame(k) {
    const { stage } = this, { joint: j, item } = k, m = motions(stage.design, stage.values), base = m.motion(j.on), { min, max } = item.shape.box, mid = apply(item.rest, min.map((v, n) => (v + max[n]) / 2)), size = Math.max(...item.shape.box.size), off = add(mid, j.at, -1), along = dot(off, j.axis), value = m.value(j.id);
    const { joint: lead, ratio } = leader(stage.design, j), own = limits(lead)?.map((v) => v * ratio).sort((a, b) => a - b) ?? null;
    if (j.type === 'slide') return { slide: true, value, ratio, lead, own, axis: turn(base, j.axis), at: (v) => apply(base, add(mid, j.axis, v)) };
    const hub = add(j.at, j.axis, along); let ref = add(off, j.axis, -along); if (Math.hypot(...ref) < size * 0.12) ref = Math.abs(j.axis[2]) < 0.7 ? add([0, 0, 1], j.axis, -j.axis[2]) : add([0, -1, 0], j.axis, j.axis[1]); ref = unit(ref);
    const world = apply(base, hub), cam = stage.camera, px = (2 * Math.tan((cam.fov * Math.PI) / 360) * new THREE.Vector3(...world).sub(cam.position).length()) / stage.host.clientHeight, r = Math.max(46 * px, Math.min(size * 0.42, 105 * px));
    return { value, ratio, lead, own, hub: world, axis: turn(base, j.axis), r, at: (v) => apply(base, add(hub, turn(rotation(j.axis, v), ref), r)) };
  }
  draw(on) {
    this.svg.style.display = on && this.knobs.length ? '' : 'none'; if (!on) return;
    const P = (p) => this.stage.project(p), line = (list) => `M${list.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L')}`;
    for (const k of this.knobs) {
      const f = this.frame(k), here = P(f.at(f.value)); let way;
      if (f.slide) { way = f.own.map((v) => P(f.at(v))); k.wedge.setAttribute('d', ''); k.arm.setAttribute('d', ''); k.hub.style.display = 'none'; }
      else {
        const round = !f.own || f.own[1] - f.own[0] >= 359.9, [a, b] = round ? [0, 360] : f.own, n = Math.max(2, Math.ceil((b - a) / 5)); way = Array.from({ length: n + 1 }, (_, i) => P(f.at(a + ((b - a) * i) / n)));
        const hub = P(f.hub), turned = round ? ((f.value + 180) % 360 + 360) % 360 - 180 : f.value, s = Math.ceil(Math.abs(turned) / 5); k.hub.setAttribute('cx', hub[0]); k.hub.setAttribute('cy', hub[1]); k.arm.setAttribute('d', line([hub, here]));
        k.wedge.setAttribute('d', s ? `${line([hub, ...Array.from({ length: s + 1 }, (_, i) => P(f.at((turned * i) / s)))])}Z` : '');
      }
      k.halo.setAttribute('d', line(way)); k.way.setAttribute('d', line(way)); const q = P(f.at(f.value + (f.slide ? 1 : 2))); k.lean = (Math.atan2(q[1] - here[1], q[0] - here[0]) * 180) / Math.PI; if (Math.hypot(q[0] - here[0], q[1] - here[1]) < 0.05) k.lean = 0;
      k.grab.setAttribute('transform', `translate(${here[0].toFixed(1)} ${here[1].toFixed(1)}) rotate(${k.lean.toFixed(1)})`);
      const text = `${k.joint.label} ${this.say(k.joint, f.value)}`; if (k.text.textContent !== text) { k.text.textContent = text; k.wide = 0; } k.wide ||= k.text.getComputedTextLength() + 18 || text.length * 7.5; k.box.setAttribute('width', k.wide); k.box.setAttribute('x', -k.wide / 2); k.tag.setAttribute('transform', `translate(${here[0].toFixed(1)} ${(here[1] - 32).toFixed(1)})`);
    }
  }
  drag(e, k) {
    if (e.button) return; e.preventDefault(); e.stopPropagation(); const { stage, svg } = this, { grab } = k; grab.setPointerCapture(e.pointerId); this.held = k; k.g.classList.add('held'); stage.controls.enabled = false;
    let raw = this.frame(k).value, x = e.clientX, y = e.clientY, last = null;
    const angle = (f, x, y) => { // where the pointer meets the plane the part turns in, when that plane can be seen well enough
      const ray = stage.ray(x, y).ray, n = new THREE.Vector3(...f.axis); if (Math.abs(ray.direction.dot(n)) < 0.25) return null; const p = ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, new THREE.Vector3(...f.hub)), new THREE.Vector3()); if (!p) return null;
      const u = unit(add(f.at(0), f.hub, -1)), w = [f.axis[1] * u[2] - f.axis[2] * u[1], f.axis[2] * u[0] - f.axis[0] * u[2], f.axis[0] * u[1] - f.axis[1] * u[0]], q = add(p.toArray(), f.hub, -1); return (Math.atan2(dot(q, w), dot(q, u)) * 180) / Math.PI;
    };
    const move = (m) => {
      const f = this.frame(k), a = f.slide ? null : angle(f, m.clientX, m.clientY);
      if (a != null && last != null) raw += ((a - last + 540) % 360) - 180;
      else if (a == null) { const from = stage.project(f.at(f.value)), to = stage.project(f.at(f.value + 1)), t = [to[0] - from[0], to[1] - from[1]], len = Math.max(t[0] ** 2 + t[1] ** 2, 0.04); raw += ((m.clientX - x) * t[0] + (m.clientY - y) * t[1]) / len; }
      last = a; x = m.clientX; y = m.clientY; let v = f.own ? Math.max(f.own[0], Math.min(f.own[1], raw)) : raw; const step = f.slide ? 1 : 5; if (m.shiftKey) v = Math.round(v / step) * step; else if (Math.abs(v) < step * 0.3) v = 0; if (f.own) v = Math.max(f.own[0], Math.min(f.own[1], v)); this.set(f.lead.id, v / f.ratio);
    };
    { const f = this.frame(k); if (!f.slide) last = angle(f, x, y); }
    const up = () => { grab.removeEventListener('pointermove', move); grab.removeEventListener('pointerup', up); grab.removeEventListener('pointercancel', up); this.held = null; k.g.classList.remove('held'); stage.controls.enabled = true; this.done(); };
    grab.addEventListener('pointermove', move); grab.addEventListener('pointerup', up); grab.addEventListener('pointercancel', up);
  }
}
