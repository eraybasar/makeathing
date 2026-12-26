// A desk orrery turned by hand. One wheel in the base drives Mercury, Venus and Earth on three tubes, one inside the
// other, round a fixed steel rod that carries the Sun. A second train under Earth's arm walks round a gear that stands
// still, and so turns the Moon. Tooth counts are chosen so that the speeds come out close to the real ones.
export const params = {
  venus: { value: 210, min: 0, max: 359, step: 1, unit: '°', label: 'Where Venus starts' },
  mercury: { value: 95, min: 0, max: 359, step: 1, unit: '°', label: 'Where Mercury starts' },
  ticks: { value: true, label: 'Marks for the months' },
};

const SUM = 70, APART = SUM / 2;                       // every pair in the base: 70 teeth, axes 35 mm apart (module 1)
const LAY = { mercury: 40, venus: 24, earth: 17 };     // on the shared shaft; its partner has the rest of the 70
const PINION = 20, FIXED = 48, FIRST = 12, SECOND = 37, IDLER = 24, MOON = 12;
const rad = Math.PI / 180, polar = (r, a) => [r * Math.cos(a * rad), r * Math.sin(a * rad)], angle = ([x, y]) => Math.atan2(y, x) / rad;
/** How far a gear of `b` teeth is turned to mesh with one of `a` teeth turned by `turned`, that it sees in direction `way`. */
const mesh = (a, turned, b, way) => { const f = (((way - turned) * a) / 360) % 1; return way + 180 - (360 / b) * (0.5 - f); };

export default ({ venus, mercury, ticks }, k) => {
  const teeth = { mercury: SUM - LAY.mercury, venus: SUM - LAY.venus, earth: SUM - LAY.earth };
  const out = 50, wheelAt = [0, -out], layY = ((PINION + LAY.mercury) ** 2 / 4 - APART ** 2 - out ** 2) / (2 * out), layAt = [Math.sqrt(APART ** 2 - layY ** 2), layY];
  const gear = (n, z, width, bore, turn = 0) => k.gear({ teeth: n, module: 1, width, bore }).rotate(turn, [0, 0, 0], [0, 0, 1]).translate([0, 0, z]);
  const R = 64, inside = R - 3, lidZ = 34, lidT = 3.5, top = lidZ + lidT, run = k.fit.slide;
  const Z = { low: 11, mid: 18, high: 25, fixed: 41, second: 47.5, arm: 53.2, venus: 58.8, mercury: 64 }, width = 6;

  /* ---- base ---- */
  const posts = [15, 105, 165, 225].map((a) => polar(57, a)), boss = (d, h, [x, y]) => k.cylinder(d, h, { at: [x, y, 2.9] });
  let base = k.cylinder(2 * R, lidZ).chamfer(1, (e) => e.inPlane('XY', 0)).cut(k.cylinder(2 * inside, lidZ, { at: [0, 0, 3] }));
  for (const p of posts) base = base.fuse(k.cylinder(9, lidZ - 2.9, { at: [...p, 2.9] }));
  base = base.fuse(boss(16, Z.low - 2.9, [0, 0])).fuse(boss(8.6, Z.low - 2.9, layAt)).fuse(boss(10, 1.3, wheelAt));
  for (const p of posts) base = base.cut(k.hole(2.6, 12, [...p, lidZ + 0.1]));
  for (const p of [[0, 0], layAt, wheelAt]) base = base.cut(k.cylinder(4 + k.fit.press, 40, { at: [...p, 1] }));
  base = base.cut(k.cylinder(52, 7.6, { at: [...wheelAt, 3.4] }).intersect(k.box(90, 30, 20, { at: [0, -out - 17, 0] })));                    // the wheel looks out at the front
  for (const [a, w2] of [[60, 21], [135, 13], [195, 13], [-28, 19]]) {                                              // windows, so the gears are seen
    const w = k.draw([-w2, 0]).lineTo([w2, 0]).lineTo([w2, 10]).lineTo([w2 - 8, 18]).lineTo([8 - w2, 18]).lineTo([-w2, 10]).close().sketchOnPlane('YZ', 0).extrude(12).translate([R - 8, 0, 11.2]);
    base = base.cut(w.rotate(a, [0, 0, 0], [0, 0, 1]));
  }

  /* ---- lid, with the gear that stands still ---- */
  const sleeve = 16;                                                                // Earth's tube, the widest of the three
  let lid = k.cylinder(2 * R, lidT, { at: [0, 0, lidZ] }).chamfer(1, (e) => e.inPlane('XY', top));
  lid = lid.cut(k.cylinder(sleeve + 0.6, 20, { at: [0, 0, lidZ - 1] })).cut(k.plate(k.drawPolysides(15 + k.fit.snug / 2, 6), 3, { origin: [0, 0, top - 1.6] }));
  for (const a of [[22, 80], [98, 156], [174, 236]]) {                                 // open, so the gears are seen from above
    const [p, q] = a, way = (r, t) => polar(r, t), mid = (p + q) / 2;
    lid = lid.cut(k.draw(way(28, p)).lineTo(way(48, p)).threePointsArcTo(way(48, q), way(48, mid)).lineTo(way(28, q)).threePointsArcTo(way(28, p), way(28, mid)).close().sketchOnPlane('XY', lidZ - 1).extrude(6).fillet(3, (e) => e.inDirection('Z')));
  }
  const still = k.plate(k.drawPolysides(15, 6), 1.6, { origin: [0, 0, top - 1.5] }).fuse(k.lathe([[0, top], [19, top], [22.4, Z.fixed + 0.1], [0, Z.fixed + 0.1]])).fuse(gear(FIXED, Z.fixed, width - 0.2, 0)).cut(k.cylinder(sleeve + 0.6, 20, { at: [0, 0, lidZ - 1] }));
  for (const p of posts) lid = lid.cut(k.hole(3.4, 6, [...p, top + 1]));
  for (const p of [layAt, wheelAt]) lid = lid.cut(k.cylinder(4 + k.fit.snug, 2.2, { at: [...p, lidZ - 0.1] }));
  if (ticks) for (let i = 0; i < 12; i++) lid = lid.cut(k.box(i % 3 ? 5 : 8, i % 3 ? 1.2 : 2.4, 1, { at: [i % 3 ? 58 : 56.5, 0, top - 0.6] }).rotate(i * 30, [0, 0, 0], [0, 0, 1]));

  /* ---- in the base: wheel and shared shaft ---- */
  const toLay = angle([layAt[0] - wheelAt[0], layAt[1] - wheelAt[1]]), layWay = angle(layAt), fromCentre = layWay + 180;
  let wheel = k.cylinder(50, 6, { at: [0, 0, 4.3] }).fuse(gear(PINION, 10.2, width + 0.8, 0, mesh(LAY.mercury, 0, PINION, toLay + 180))).fuse(k.cylinder(10, 16.8, { at: [0, 0, 16.9] }));
  for (const [[x, y]] of k.ring(20, 26, (p) => [p])) wheel = wheel.cut(k.cylinder(5.2, 8, { at: [x, y, 3.5] }));
  wheel = wheel.cut(k.cylinder(4 + run, 40, { at: [0, 0, 0] }));
  const shaft = gear(LAY.mercury, Z.low, width, 0).fuse(gear(LAY.venus, Z.low + width - 0.1, 7.1, 0)).fuse(gear(LAY.earth, Z.mid + width - 0.1, 7.1, 0)).fuse(k.cylinder(9, 2.8, { at: [0, 0, Z.high + width - 0.1] })).cut(k.cylinder(4 + run, 40, { at: [0, 0, 0] }));

  /* ---- three tubes, each with its gear; two flats at the top hold the arm ---- */
  const tube = (name, z, outer, bore, end, turned, flatFrom) => {
    let s = gear(teeth[name], z, width, 0, mesh(LAY[name], 0, teeth[name], fromCentre)).fuse(k.cylinder(outer, end - z, { at: [0, 0, z] })).fuse(k.cylinder(outer + 5, 1.1, { at: [0, 0, z + width - 0.1] })).cut(k.cylinder(bore, 90, { at: [0, 0, 0] }));
    for (const q of [90, -90]) s = s.cut(k.box(30, 10, 40, { at: [0, outer / 2 - 0.6 + 5, flatFrom] }).rotate(turned + q - 90, [0, 0, 0], [0, 0, 1]));
    return s;
  };
  const earthTube = tube('earth', Z.high, sleeve, 12.3, Z.arm + 4, 0, Z.arm), venusTube = tube('venus', Z.mid, 11.8, 8.5, Z.venus + 3.5, venus, Z.venus), mercuryTube = tube('mercury', Z.low, 8, 4.5, Z.mercury + 3.5, mercury, Z.mercury);
  const seat = (outer, h) => k.cylinder(outer + k.fit.press, h, { at: [0, 0, -1] }).intersect(k.box(40, outer - 1.2 + k.fit.press, h, { at: [0, 0, -1] }));

  /* ---- arms, drawn along +X with their underside at 0 ---- */
  const bar = (from, to, w, h) => k.box(to - from, w, h, { at: [(from + to) / 2, 0, 0] });
  const planet = (r, outer, h) => k.cylinder(outer + 8, h).fuse(bar(-20, r, 6, h)).fuse(k.cylinder(9, h, { at: [r, 0, 0] })).fuse(k.cylinder(12, h, { at: [-20, 0, 0] })).cut(seat(outer, h + 2)).cut(k.cylinder(2 + k.fit.press, h, { at: [r, 0, 1.2] }));
  const venusR = 50, mercuryR = 30, venusArm = planet(venusR, 11.8, 3.5), mercuryArm = planet(mercuryR, 8, 3.5);

  // Earth's arm carries the Moon train on pegs under it. Along it: first gear, idler, Moon gear, end post.
  const first = (FIXED + FIRST) / 2, idlerX = first + (SECOND + IDLER) / 2, moonX = idlerX + (IDLER + MOON) / 2, post = moonX + 12.5, drop = Z.arm - Z.second, keeperTop = Z.second - 0.4 - Z.arm, moonR = 17;
  let earthArm = k.cylinder(26, 4).fuse(bar(-32, post, 12, 4)).fuse(k.cylinder(26, 4, { at: [-32, 0, 0] }));
  for (const [x, d] of [[first, 13], [idlerX, 13], [moonX, 15], [post, 9]]) earthArm = earthArm.fuse(k.cylinder(d, 4, { at: [x, 0, 0] }));
  earthArm = earthArm.fuse(k.cylinder(6, 12, { at: [first, 0, -11.9] })).fuse(k.cylinder(6, -keeperTop + 0.1, { at: [idlerX, 0, keeperTop] })).fuse(k.cylinder(7, -keeperTop + 0.1, { at: [post, 0, keeperTop] }));
  earthArm = earthArm.cut(seat(sleeve, 6)).cut(k.cylinder(8.7, 6, { at: [moonX, 0, -1] })).cut(k.cylinder(2.6, 10, { at: [first, 0, -12] }));
  for (const x of [idlerX, post]) earthArm = earthArm.cut(k.cylinder(2.6, 9, { at: [x, 0, keeperTop - 0.1] }));
  const spin = 6 + run, g1 = mesh(FIXED, 0, FIRST, 0), g3 = mesh(SECOND, 0, IDLER, 0), g4 = mesh(IDLER, g3, MOON, 0);
  const firstGear = gear(SECOND, 0, 5, 0).fuse(gear(FIRST, -6.2, 6.3, 0, g1)).cut(k.cylinder(spin, 20, { at: [0, 0, -10] })), idler = gear(IDLER, 0, 5, spin, g3);
  let moonGear = gear(MOON, 0, 5, 0, g4).fuse(k.cylinder(8, 14, { at: [0, 0, 0] })).cut(k.cylinder(3 + run, 20, { at: [0, 0, -1] }));
  for (const s of [1, -1]) moonGear = moonGear.cut(k.box(20, 10, 10, { at: [0, s * 8.2, drop + 4.7] }));
  const moonArm = k.cylinder(13, 3.4).fuse(bar(0, moonR, 5, 3.4)).fuse(k.cylinder(7, 3.4, { at: [moonR, 0, 0] })).cut(k.cylinder(8 + k.fit.press, 6, { at: [0, 0, -1] }).intersect(k.box(20, 6.4 + k.fit.press, 6, { at: [0, 0, -1] }))).cut(k.cylinder(2 + k.fit.press, 4, { at: [moonR, 0, 1] }));
  const keepT = 3.2; let keeper = bar(idlerX, post, 9, keepT).fuse(k.cylinder(10, keepT, { at: [idlerX, 0, 0] })).fuse(k.cylinder(9, keepT, { at: [post, 0, 0] })).fuse(k.cylinder(10, keepT + 3, { at: [moonX, 0, -3] })).cut(k.cylinder(3 + k.fit.press, 8, { at: [moonX, 0, -2] }));
  for (const x of [idlerX, post]) keeper = keeper.cut(k.cylinder(3.4, 6, { at: [x, 0, -1] }));

  /* ---- bought ---- */
  const sunZ = 98, rod = (d, l) => k.cylinder(d, l), bead = (d, hole) => k.sphere(d).cut(k.cylinder(hole, d + 2, { at: [0, 0, -d / 2 - 1] }));
  const stem = (z, d) => sunZ - z - 1.2 + d / 2 - 1, steel = { material: 'Steel', make: 'buy', color: '#c9ced3' }, brass = { material: 'Brass', make: 'buy', color: '#c9a24a' };
  const gold = '#d2a13c', copper = '#b8683a', navy = '#1d2f4a', ivory = '#efe6d2', screw = k.screw('M3x10', { tapping: true });
  const wood = (label, d, hole, color, more) => ({ label, shape: bead(d, hole), material: { name: 'Beech', density: 0.7, E: 11000, nu: 0.3, strength: 60 }, make: 'buy', buy: `Wooden bead, ${d} mm, ${hole} mm hole, painted`, color, ...more });
  const washer = { shape: k.tube(7, 3.2, 0.5), material: 'Steel', make: 'buy', buy: 'Washer M3, 7 mm', color: '#aab0b6' };
  const cut = (kind, l) => `${kind}, cut to ${l.toFixed(1)} mm`, earthL = sunZ + 6 - (Z.arm + keeperTop - keepT - 2);
  const at = (r, a, z) => [...polar(r, a), z], perTurn = PINION / LAY.mercury;

  return {
    setting: 'desk', desk: {
      things: ['glasses', 'coffee'],
      books: [['The World Revolves Around Me', 'The Sun'], ['Are We There Yet?', 'Mercury, 88 days later'], ['Where Is Everybody?', 'Letters from Neptune']],
      stickies: ['Do not stop the Earth', 'Birthday? Turn 6 more times'],
    },
    title: 'Hand-turned orrery',
    about: 'Turn the wheel in the base: Mercury, Venus and Earth go round the Sun at close to their real relative speeds, and the Moon goes round Earth about twelve and a third times a year.',
    parts: {
      base: { label: 'Base', shape: base, make: 'print', color: navy },
      lid: { label: 'Lid', shape: lid, make: 'print', color: navy },
      stillGear: { label: 'Gear that stands still', shape: still, make: 'print', color: gold, printRotate: [180, 0, 0] },
      wheel: { label: 'Hand wheel', shape: wheel, at: [...wheelAt, 0], make: 'print', color: ivory },
      shaft: { label: 'Shared gear shaft', shape: shaft, at: [...layAt, 0], make: 'print', color: gold },
      mercuryTube: { label: 'Mercury gear and tube', shape: mercuryTube, make: 'print', color: gold },
      venusTube: { label: 'Venus gear and tube', shape: venusTube, make: 'print', color: copper },
      earthTube: { label: 'Earth gear and tube', shape: earthTube, make: 'print', color: gold },
      earthArm: { label: 'Earth arm', shape: earthArm, at: [0, 0, Z.arm], make: 'print', color: ivory, printRotate: [180, 0, 0] },
      venusArm: { label: 'Venus arm', shape: venusArm, at: [0, 0, Z.venus], rotate: [0, 0, venus], make: 'print', color: ivory },
      mercuryArm: { label: 'Mercury arm', shape: mercuryArm, at: [0, 0, Z.mercury], rotate: [0, 0, mercury], make: 'print', color: ivory },
      firstGear: { label: 'Double gear', shape: firstGear, at: [first, 0, Z.second], make: 'print', color: gold, printRotate: [180, 0, 0] },
      idler: { label: 'Middle gear', shape: idler, at: [idlerX, 0, Z.second], make: 'print', color: copper },
      moonGear: { label: 'Moon gear and tube', shape: moonGear, at: [moonX, 0, Z.second], make: 'print', color: gold },
      keeper: { label: 'Bracket under the gears', shape: keeper, at: [0, 0, Z.arm + keeperTop - keepT], make: 'print', color: ivory, printRotate: [180, 0, 0] },
      moonArm: { label: 'Moon arm', shape: moonArm, at: [moonX, 0, Z.arm + 4.8], make: 'print', color: gold },
      sunRod: { label: 'Sun rod', shape: rod(4, sunZ + 9), at: [0, 0, 1], ...steel, buy: `Steel rod 4 mm, cut to ${sunZ + 9} mm` },
      axles: { label: 'Axle', shape: rod(4, 34.6), placements: [layAt, wheelAt].map((p) => ({ at: [...p, 1] })), ...steel, buy: 'Steel rod 4 mm, cut to 34.6 mm' },
      earthRod: { label: 'Earth rod', shape: rod(3, earthL), at: [moonX, 0, Z.arm + keeperTop - keepT - 2], ...steel, buy: cut('Steel rod 3 mm', earthL) },
      venusRod: { label: 'Venus rod', shape: rod(2, stem(Z.venus, 12)), at: at(venusR, venus, Z.venus + 1.2), ...brass, buy: cut('Brass rod 2 mm', stem(Z.venus, 12)) },
      mercuryRod: { label: 'Mercury rod', shape: rod(2, stem(Z.mercury, 8)), at: at(mercuryR, mercury, Z.mercury + 1.2), ...brass, buy: cut('Brass rod 2 mm', stem(Z.mercury, 8)) },
      moonRod: { label: 'Moon rod', shape: rod(2, stem(Z.arm + 4.6, 6)), at: [moonX + moonR, 0, Z.arm + 5.8], ...brass, buy: cut('Brass rod 2 mm', stem(Z.arm + 4.6, 6)) },
      sun: wood('Sun', 30, 4, '#f2b01e', { at: [0, 0, sunZ] }),
      mercuryBall: wood('Mercury', 8, 2, '#9b8f84', { at: at(mercuryR, mercury, sunZ) }),
      venusBall: wood('Venus', 12, 2, '#e3c48b', { at: at(venusR, venus, sunZ) }),
      earthBall: wood('Earth', 15, 3, '#2f73b8', { at: [moonX, 0, sunZ] }),
      moonBall: wood('Moon', 6, 2, '#dcdcd8', { at: [moonX + moonR, 0, sunZ] }),
      lidScrew: { label: 'Lid screw', ...screw, placements: posts.map((p) => ({ at: [...p, top] })) },
      gearScrew: { label: 'Double gear screw', ...screw, at: [first, 0, Z.arm - 12.4], rotate: [180, 0, 0] },
      gearWasher: { label: 'Washer', ...washer, at: [first, 0, Z.arm - 12.4] },
      keeperScrew: { label: 'Bracket screw', ...screw, placements: [idlerX, post].map((x) => ({ at: [x, 0, Z.arm + keeperTop - keepT], rotate: [180, 0, 0] })) },
      foot: { label: 'Foot', shape: k.cylinder(10, 2.5), material: 'Rubber', make: 'buy', buy: 'Stick-on rubber foot, 10 mm', color: '#22262b', placements: [45, 135, 225, 315].map((a) => ({ at: at(52, a, -2.5) })) },
    },
    joints: {
      wheel: { type: 'hinge', label: 'Wheel', moves: 'wheel', at: [...wheelAt, 0], axis: [0, 0, 1], friction: 6 },
      shaft: { type: 'hinge', moves: 'shaft', at: [...layAt, 0], axis: [0, 0, 1], follows: { joint: 'wheel', ratio: -perTurn } },
      mercury: { type: 'hinge', label: 'Mercury', moves: ['mercuryTube', 'mercuryArm', 'mercuryRod', 'mercuryBall'], at: [0, 0, 0], axis: [0, 0, 1], follows: { joint: 'wheel', ratio: (perTurn * LAY.mercury) / teeth.mercury } },
      venus: { type: 'hinge', label: 'Venus', moves: ['venusTube', 'venusArm', 'venusRod', 'venusBall'], at: [0, 0, 0], axis: [0, 0, 1], follows: { joint: 'wheel', ratio: (perTurn * LAY.venus) / teeth.venus } },
      earth: { type: 'hinge', label: 'Earth', moves: ['earthTube', 'earthArm', 'keeper', 'earthRod', 'earthBall', 'gearScrew', 'gearWasher', 'keeperScrew'], at: [0, 0, 0], axis: [0, 0, 1], follows: { joint: 'wheel', ratio: (perTurn * LAY.earth) / teeth.earth } },
      first: { type: 'hinge', moves: 'firstGear', on: 'earth', at: [first, 0, 0], axis: [0, 0, 1], follows: { joint: 'earth', ratio: FIXED / FIRST } },
      idler: { type: 'hinge', moves: 'idler', on: 'earth', at: [idlerX, 0, 0], axis: [0, 0, 1], follows: { joint: 'earth', ratio: (-FIXED / FIRST) * (SECOND / IDLER) } },
      moon: { type: 'hinge', label: 'Moon', moves: ['moonGear', 'moonArm', 'moonRod', 'moonBall'], on: 'earth', at: [moonX, 0, 0], axis: [0, 0, 1], follows: { joint: 'earth', ratio: (FIXED / FIRST) * (SECOND / MOON) } },
    },
    scenes: {
      year: { title: 'Turn the wheel', about: 'About two months pass with each turn', place: 'desk', drive: { wheel: 120 }, seconds: 6,
        props: [{ id: 'book', shape: 'box', look: 'book', size: [135, 200, 24], mass: 380, at: [-180, 40, 9.5], turn: [0, 0, 14], color: '#7d2f2f' }],
        actions: [{ label: 'One month', part: 'wheel', drive: { wheel: { to: 187 } } }, { label: 'Nudge it', part: 'base', push: { part: 'base', at: [0, 64, 25], force: [0, -4, 0], for: 0.2 } }],
        expect: [{ joint: 'wheel', min: 600 }, { body: 'base', maxTilt: 2, maxMove: 5 }] },
    },
    tests: {
      lean: { title: 'A finger resting on the end of Earth\u2019s arm', part: 'earthArm', fix: { near: [0, 0, 2], radius: 12 }, loads: [{ at: { near: [moonX, 0, 4], radius: 8, side: '+z' }, kg: 0.3 }], margin: 2, maxBend: 5, infill: 0.6, assumes: 'About 300 g of finger, by accident. The joint between arm and tube is not part of the test.' },
    },
    plan: {
      tools: ['Hacksaw', 'Fine file', 'Ruler'],
      supplies: [{ item: 'Acrylic paint', count: 1, note: 'for the beads, before they go on' }, { item: 'Dry lubricant or a little silicone grease', count: 1, note: 'for the axles and tubes' }],
      steps: [
        { title: 'Set the rods in the base', join: 'press', text: 'File the cut ends smooth. The long one stands in the middle.', show: ['base'], add: ['sunRod', 'axles'] },
        { title: 'Drop in the wheel and the shared shaft', join: 'slide', text: 'The wheel first: its edge looks out at the front.', add: ['wheel', 'shaft'] },
        { title: 'Stack the three tubes', join: 'slide', text: 'Mercury, then Venus, then Earth. Turn each a little until its teeth drop in. A trace of grease between them.', add: ['mercuryTube', 'venusTube', 'earthTube'] },
        { title: 'Glue the still gear to the lid', join: 'glue', text: 'Its six-sided foot sits in the lid. Keep glue out of the middle hole.', show: ['lid'], add: ['stillGear'] },
        { title: 'Close the lid', again: true, join: 'slide', text: 'Over Earth\u2019s tube and onto both axles. Turn the wheel: everything has to run freely before you go on.', show: ['base', 'wheel', 'shaft', 'axles', 'sunRod', 'mercuryTube', 'venusTube', 'earthTube'], add: ['lid', 'stillGear'] },
        { title: 'Screw the lid down', join: 'screw', text: 'Four screws, crosswise.', add: ['lidScrew'] },
        { title: 'Hang the double gear', join: { with: 'screw', name: 'M3x10 screw' }, up: '-z', text: 'Earth\u2019s arm upside down. Large gear against the arm. Stop when the gear still turns with no push.', show: [], add: ['earthArm', 'firstGear', 'gearWasher', 'gearScrew'] },
        { title: 'Lay in the middle and Moon gears', join: 'slide', up: '-z', text: 'The Moon gear\u2019s tube goes through the arm. Turn the double gear: all three have to follow.', show: ['earthArm', 'firstGear', 'gearWasher', 'gearScrew'], add: ['idler', 'moonGear'] },
        { title: 'Press Earth\u2019s rod into the bracket', join: 'press', up: '-z', text: 'The rod runs through the Moon tube and must not grip it.', show: ['earthArm', 'firstGear', 'gearWasher', 'gearScrew', 'idler', 'moonGear'], add: ['keeper', 'earthRod'] },
        { title: 'Screw on the bracket', join: 'screw', up: '-z', text: 'It holds both gears in. Not so tight that they stop turning.', show: ['earthArm', 'firstGear', 'gearWasher', 'gearScrew', 'idler', 'moonGear', 'keeper', 'earthRod'], add: ['keeperScrew'] },
        { title: 'Fit Earth\u2019s arm', again: true, join: 'press', text: 'Flats on flats. Wiggle it until the double gear meets the still gear.', show: ['base', 'wheel', 'shaft', 'axles', 'sunRod', 'mercuryTube', 'venusTube', 'earthTube', 'lid', 'stillGear', 'lidScrew'], add: ['earthArm', 'firstGear', 'gearWasher', 'gearScrew', 'idler', 'moonGear', 'keeper', 'earthRod', 'keeperScrew'] },
        { title: 'Fit the other arms', join: 'press', text: 'Venus, Mercury, and the small Moon arm.', add: ['venusArm', 'mercuryArm', 'moonArm'] },
        { title: 'Press in the brass rods', join: 'press', add: ['venusRod', 'mercuryRod', 'moonRod'], text: 'A drop of glue if one is loose.' },
        { title: 'Put on the Sun and the planets', join: 'glue', text: 'A small drop in each hole. All at the same height as the Sun.', add: ['sun', 'mercuryBall', 'venusBall', 'earthBall', 'moonBall'] },
        { title: 'Stick on the feet', up: '-z', join: 'press', text: 'Four, near the edge.', add: ['foot'] },
      ],
    },
    risks: ['Small parts and thin upright rods: not for small children'],
    view: [0.55, -1.15, 0.85],
  };
};
