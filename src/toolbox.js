// The toolbox handed to a design as its second argument: replicad, plus a few everyday shapes.
import { electronics } from './kit.js';
import { several } from './several.js';

/** R: replicad with its kernel set. inside(file): a Blob of a file that belongs to the design, or an error saying why not. */
export function toolbox(R, inside) {
  several(R);
  const place = (s, at) => (at && (at[0] || at[1] || at[2]) ? s.translate(at) : s);
  // A ridge swept along a helix and fused to its core. OpenCascade returns nonsense without an error when the two
  // seams line up, so they are kept apart, the volume is checked against the exact one, and other offsets are tried.
  const screw = (name, d, length, pitch, fit, at, grow) => {
    const bad = (what, v, tip = '') => { throw new Error(`k.${name} needs ${what}, not ${typeof v === 'string' ? `"${v}"` : v}.${tip}`); };
    const number = (v) => typeof v === 'number' && Number.isFinite(v);
    if (!number(d) || d <= 0) bad('a diameter above 0', d);
    if (!number(length) || length <= 0) bad('a length above 0', length);
    if (!number(pitch) || pitch <= 0) bad('a pitch above 0', pitch);
    if (pitch > d / 2) bad(`a pitch of at most half the diameter (${d / 2})`, pitch);
    if (length / pitch > 35 + 1e-9) bad(`at most 35 turns (a length up to ${+(35 * pitch).toFixed(2)} at pitch ${pitch})`, +(length / pitch).toFixed(1), ' Thread only the part that needs it, or use a coarser pitch.');
    if (!number(fit) || fit < 0) bad('a fit of 0 or more', fit);
    if (fit > pitch * 0.4) bad(`a fit of at most 0.4 x pitch (${+(pitch * 0.4).toFixed(3)})`, fit, ' More and the threads barely touch: use a smaller fit or a coarser pitch.');
    const g = grow * fit, depth = pitch * 0.28, slope = 1.12, sink = pitch * 0.03; // slope > 1: flanks steeper than 45 degrees
    const r = d / 2 - depth + g / 2, wide = Math.min(pitch * 0.42 + g / 4, pitch * 0.455), thin = wide - depth * slope, foot = wide + sink * slope;
    const ridge = 2 * Math.PI * (depth * (wide + thin) * r + (depth ** 2 * (wide + 2 * thin)) / 3) / pitch * length;
    const exact = Math.PI * r * r * length + ridge;
    for (const [n, off] of [0.13, 0.31, 0.07, 0.43, 0.23].entries()) {
      try {
        const low = pitch * (1 + off), turns = Math.ceil(length / pitch) + 2.37 + 0.11 * n;
        const outline = R.draw([r - sink, -foot]).lineTo([r + depth, -thin]).lineTo([r + depth, thin]).lineTo([r - sink, foot]).close().sketchOnPlane('XZ');
        const helix = R.genericSweep(outline.wire, R.makeHelix(pitch, turns * pitch, r), { frenet: true }).translate([0, 0, -low]).rotate((-360 * low) / pitch);
        const s = R.makeCylinder(r, length + 6 * pitch, [0, 0, -3 * pitch]).rotate(97 + 41 * n).fuse(helix).intersect(R.makeCylinder(d, length));
        if (Math.abs(R.measureVolume(s) - exact) < ridge * 0.05) return place(s, at);
      } catch { /* try the next offset */ }
    }
    throw new Error(`k.${name} could not make a sound thread of diameter ${d}, length ${length}, pitch ${pitch}. Change one of them slightly.`);
  };
  const pitchFor = (d) => Math.min(5, Math.max(1.5, Math.round(d / 2.5) / 2), d / 2);
  const helpers = {
    /** Box with its base centred on `at`. round = vertical edges, or { all } for every edge. */
    box(x, y, z, { at = [0, 0, 0], round = 0, center = false } = {}) {
      const r = typeof round === 'number' ? round : 0;
      let s = (r ? R.drawRoundedRectangle(x, y, r) : R.drawRectangle(x, y)).sketchOnPlane('XY').extrude(z);
      if (round?.all) s = s.fillet(round.all);
      return place(center ? s.translate([0, 0, -z / 2]) : s, at);
    },
    /** Cylinder from `at` along `axis`. */
    cylinder: (diameter, height, { at = [0, 0, 0], axis = [0, 0, 1] } = {}) => R.makeCylinder(diameter / 2, height, at, axis),
    tube: (outer, inner, height, { at = [0, 0, 0], axis = [0, 0, 1] } = {}) => R.makeCylinder(outer / 2, height, at, axis).cut(R.makeCylinder(inner / 2, height, at, axis)),
    sphere: (diameter, { at = [0, 0, 0] } = {}) => place(R.makeSphere(diameter / 2), at),
    /** Extrude [x, y] points, or a replicad drawing, from the XY plane (or another plane), to one side of it unless centred. */
    plate(outline, thickness, { plane = 'XY', origin = 0, round = 0, center = false } = {}) {
      let d = outline;
      if (Array.isArray(outline)) { const pen = R.draw(outline[0]); outline.slice(1).forEach((p) => pen.lineTo(p)); d = pen.close(); }
      if (round) d = d.fillet(round);
      const s = d.sketchOnPlane(plane, origin).extrude(thickness); if (!center) return s;
      const n = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1], XY: [0, 0, 1], YX: [0, 0, -1], YZ: [1, 0, 0], ZY: [-1, 0, 0], XZ: [0, -1, 0], ZX: [0, 1, 0] }[plane]; if (!n) throw new Error('k.plate: center works with a plane given by name, such as XZ.');
      return s.translate(n.map((v) => (-v * thickness) / 2));
    },
    /** Spin [radius, z] points about Z. */
    lathe(profile, { at = [0, 0, 0] } = {}) {
      const pen = R.draw(profile[0]); profile.slice(1).forEach((p) => pen.lineTo(p));
      return place(pen.close().sketchOnPlane('XZ').revolve(), at);
    },
    /** Involute spur gear, centred, from z = 0. Meshes at (teethA + teethB) * module / 2. */
    gear({ teeth, module: m, width, bore = 0, pressure = 20, backlash = 0.15 }) {
      const rp = (teeth * m) / 2, rb = rp * Math.cos((pressure * Math.PI) / 180), ra = rp + m, rf = rp - 1.25 * m;
      const inv = (r) => { const a = Math.acos(Math.min(1, rb / r)); return Math.tan(a) - a; };
      const half = Math.PI / (2 * teeth) - backlash / (2 * rp) + inv(rp), pts = [];
      for (let i = 0; i < teeth; i++) {
        const c = (i * 2 * Math.PI) / teeth, start = Math.max(rb, rf), flank = [];
        for (let k = 0; k <= 5; k++) { const r = start + ((ra - start) * k) / 5; flank.push([r, half - inv(r)]); }
        const root = Math.min(Math.PI / teeth * 0.98, flank[0][1]), side = [[rf, root], ...(rf < start ? flank : flank.slice(1))];
        for (const [r, a] of side) pts.push([r * Math.cos(c - a), r * Math.sin(c - a)]);
        for (const [r, a] of [...side].reverse()) pts.push([r * Math.cos(c + a), r * Math.sin(c + a)]);
      }
      const g = helpers.plate(pts, width);
      return bore ? g.cut(R.makeCylinder(bore / 2, width)) : g;
    },
    /** Raised or cut lettering: a flat shape to fuse or cut. Needs a .ttf or .otf in the project. */
    async text(string, { size = 10, depth = 1, font, at = [0, 0, 0] } = {}) {
      if (!font) throw new Error('k.text needs font: "file.ttf", a font file in the project folder.');
      await R.loadFont(await inside(font).arrayBuffer(), font, true);
      return place(R.drawText(string, { fontSize: size, fontFamily: font }).sketchOnPlane().extrude(depth), at);
    },
    hole: (diameter, depth, at, axis = [0, 0, -1]) => R.makeCylinder(diameter / 2, depth, at, axis),
    /** The tool for a hole that lies flat: round below, with a 45 degree roof, so its top prints without sagging. From `at` along a level `axis`. */
    teardrop(diameter, length, { at = [0, 0, 0], axis = [0, 1, 0] } = {}) {
      if (Math.abs(axis[2]) > 1e-6 || !Math.hypot(axis[0], axis[1])) throw new Error('k.teardrop is for level holes, such as axis: [0, 1, 0]. An upright one needs no roof: use k.cylinder.');
      const r = diameter / 2, q = r * Math.SQRT1_2, s = R.draw([q, q]).lineTo([0, r * Math.SQRT2]).lineTo([-q, q]).threePointsArcTo([q, q], [0, -r]).close().sketchOnPlane('XZ').extrude(length);
      return place(s.rotate((Math.atan2(axis[1], axis[0]) * 180) / Math.PI + 90), at);
    },
    /** A round-wire coil up from z = 0: `diameter` is over the outside, `height` end to end. */
    spring({ diameter, wire, turns, height, at = [0, 0, 0] } = {}) {
      if (![diameter, wire, turns, height].every((v) => Number.isFinite(v) && v > 0)) throw new Error('k.spring needs diameter, wire, turns and height, all above 0.');
      const r = (diameter - wire) / 2, pitch = (height - wire) / turns;
      if (r <= wire) throw new Error(`k.spring: wire ${wire} is too thick for a coil ${diameter} across.`);
      if (pitch <= wire * 1.05) throw new Error(`k.spring: ${turns} turns of ${wire} mm wire do not fit in a height of ${height}. Use fewer turns or more height.`);
      const slope = Math.atan(pitch / (2 * Math.PI * r)), profile = R.drawCircle(wire / 2).sketchOnPlane(new R.Plane([r, 0, 0], [1, 0, 0], [0, Math.cos(slope), Math.sin(slope)]));
      const s = R.genericSweep(profile.wire, R.makeHelix(pitch, turns * pitch, r), { frenet: true }), exact = (Math.PI * wire ** 2 / 4) * Math.hypot(2 * Math.PI * r, pitch) * turns;
      if (!(Math.abs(R.measureVolume(s) - exact) < exact * 0.05)) throw new Error('k.spring could not make a sound coil. Change a size slightly.');
      return place(s, [at[0], at[1], at[2] + wire / 2]);
    },
    /** Threaded rod up from z = 0, right-handed; `diameter` is over the crests. fit makes it thinner. */
    thread: (diameter, length, { pitch = pitchFor(diameter), fit = 0, at = [0, 0, 0] } = {}) => screw('thread', diameter, length, pitch, fit, at, -1),
    /** The tool to cut for a hole that takes k.thread of the same diameter and pitch. fit makes it wider. */
    threadHole: (diameter, depth, { pitch = pitchFor(diameter), fit = helpers.fit.slide, at = [0, 0, 0] } = {}) => screw('threadHole', diameter, depth, pitch, fit, at, 1),
    ring: (count, radius, make) => Array.from({ length: count }, (_, i) => { const a = (i * 2 * Math.PI) / count; return make([radius * Math.cos(a), radius * Math.sin(a)], (a * 180) / Math.PI, i); }),
    union: (...shapes) => shapes.flat().reduce((a, b) => a.fuse(b)),
    subtract: (body, ...tools) => tools.flat().reduce((a, b) => a.cut(b), body),
    step: (file) => R.importSTEP(inside(file)),
    stl: (file) => R.importSTL(inside(file)),
    /** Diametral gap for parts printed with a 0.4 mm nozzle. Print a sample before trusting a fit. */
    fit: { press: 0.1, snug: 0.2, slide: 0.35, loose: 0.6 },
  };
  Object.assign(helpers, electronics(R, helpers));
  return { R, k: Object.assign(Object.create(null), R, helpers) };
}
