// A shelf robot in the spirit of 1980s toys: white shell, blue ribbed joints, and a red visor and a star that light up.
// Three ready-wired LEDs, three AA cells and a switch on the back. The head turns and the arms swing.
export const params = {
  star: { value: 'amber', options: ['amber', 'blue', 'green', 'white'], label: 'Star light' },
};

export default ({ star }, k) => {
  const T = 70, B = 154, mid = (T + B) / 2, half = 28, wall = 2.4, belly = 94, shoulder = 132; // hips, top of the chest, chest front and back at y = -28 and 28
  const white = '#f3f2ec', blue = '#1f4fa3', red = '#d3271c', silver = '#c4cacd', sides = [-1, 1];
  const slab = (w, h, r, y0, y1, z) => k.plate(k.drawRoundedRectangle(w, h, r), y1 - y0, { plane: 'XZ', origin: [0, y1, z] }), front = (shape, at) => shape.rotate(-90, [0, 0, 0], [1, 0, 0]).translate(at); // front(): Z becomes +Y
  const spin = (d) => d.sketchOnPlane('XZ').revolve();

  /* ---- legs: one print, standing up ---- */
  const side = [[-38, 0], [26, 0], [26, T], [-20, T], [-23, 34], [-36, 20], [-38, 16]], tilt = 47.1, toe = (deep, w, h) => k.box(w, h, deep, { at: [0, 0, 0] }).rotate(tilt, [0, 0, 0], [1, 0, 0]);
  let legs = k.box(8, 34, T, { at: [0, 3, 0] }); for (const s of sides) legs = legs.fuse(k.plate(side, 39, { plane: 'YZ', origin: [s > 0 ? 2 : -41, 0, 0] }).chamfer(1.6, (e) => e.inPlane('YZ', s * 41)));
  const hips = [[-21, -12], [21, -12], [-21, 12], [21, 12]]; for (const [x, y] of hips) legs = legs.cut(k.cylinder(7.4, 63, { at: [x, y, -1] })).cut(k.cylinder(3.4, 12, { at: [x, y, 60] }));
  for (const s of sides) legs = legs.cut(toe(4, 28.4, 6.4).translate([s * 21.5, -29.5 + 0.733 * 1.2, 27 - 0.681 * 1.2])).cut(k.box(4, 26.4, 36.4, { at: [s * 41.8, -3, 23.8] }));
  let shin = k.box(3, 26, 36, { round: 0.8 }); for (let i = 0; i < 5; i++) shin = shin.cut(k.box(2.4, 30, 2.6, { at: [1.5, 0, 4.4 + i * 6.2] }));

  /* ---- chest: printed on its face, open at the back ---- */
  const posts = [[-35.2, 76.8], [35.2, 76.8], [-35.2, 147.2], [35.2, 147.2]], grilleZ = 131;
  let chest = slab(84, B - T, 9, -half, half, mid).chamfer(1.4, (e) => e.inPlane('XZ', half)).cut(slab(84 - 2 * wall, B - T - 2 * wall, 9 - wall, -half + wall, half + 1, mid));
  for (const [x, z] of posts) chest = chest.fuse(k.cylinder(9, 2 * half - 1.6, { at: [x, -half + 1.6, z], axis: [0, 1, 0] })); for (const [x, z] of posts) chest = chest.cut(k.cylinder(2.6, 14, { at: [x, half - 13, z], axis: [0, 1, 0] }));
  for (const s of sides) chest = chest.fuse(k.box(10, 44, 6.2, { at: [s * 21, -4, T + wall - 0.2] })).cut(k.cylinder(3.5, 12, { at: [s * 36, 0, shoulder], axis: [s, 0, 0] })); for (const [x, y] of hips) chest = chest.cut(k.cylinder(2.6, 9, { at: [x, y, T - 1] }));
  chest = chest.fuse(k.box(36, 44, 2.6, { at: [0, -4, B - 4.4] })).cut(k.lathe([[0, -7], [10.3, -7], [10.3, -3.4], [14.7, 1], [0, 1]]).translate([0, 0, B])); // the neck turns in a cone
  chest = chest.fuse(front(k.lathe([[0, 1], [14.6, 1], [14.6, 2.4], [5.6, 13.8], [0, 13.8]]), [0, -half, belly])).cut(front(k.lathe([[0, -1], [12, -1], [12, 2.4], [2.6, 11.8], [2.6, 15], [0, 15]]), [0, -half, belly])); // a funnel that spreads the light behind the star
  chest = chest.cut(k.cylinder(26.4, 2.1, { at: [0, -half - 1, belly], axis: [0, 1, 0] })).cut(k.cylinder(5.3, 6, { at: [0, -half - 1, grilleZ], axis: [0, 1, 0] })); // the rim of the star and a peg of the grille find their place here
  for (const s of sides) for (let i = 0; i < 5; i++) chest = chest.cut(k.box(1.4, 1.4, 34, { at: [s * (22 + i * 3.4), -half, 114] }));
  const points = Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 5 : 10.6; return [r * Math.cos(a), r * Math.sin(a)]; }), starry = (g, t, y) => k.plate(points.map((p) => p.map((v) => v * (1 + g / 7))), t, { plane: 'XZ', origin: [0, y, belly] });
  const belt = slab(60, 30, 5, -half - 2.6, -half, belly).chamfer(0.8, (e) => e.inPlane('XZ', half + 2.6)).cut(starry(0.3, 8, -half + 3)).cut(k.union(sides.map((s) => k.cylinder(8.3, 1.2, { at: [s * 22, -half - 2.7, belly], axis: [0, 1, 0] }))));
  const gem = k.cylinder(26, 1, { at: [0, -half, belly], axis: [0, 1, 0] }).fuse(starry(0, 3.7, -half + 0.4));
  let holes = null; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const x = (i + j / 2) * 4.6, y = j * 4.6 * 0.866; if (Math.hypot(x, y) > 14.2) continue; const c = k.drawCircle(1.35).translate(x, y); holes = holes ? holes.fuse(c) : c; }
  const grille = k.plate(k.drawCircle(18).cut(holes), 2.4, { plane: 'XZ', origin: [0, -half, grilleZ] }).chamfer(0.8, (e) => e.inPlane('XZ', half + 2.4).ofCurveType('CIRCLE').containsPoint([18, -half - 2.4, grilleZ])).fuse(k.cylinder(5, 2.6, { at: [0, -half - 0.6, grilleZ], axis: [0, 1, 0] }));

  /* ---- back panel: carries the batteries and the switch, so one lead goes with it ---- */
  const cells = k.batteryBox({ cells: 3 }), rocker = k.rocker(), pack = [0, half, 105.5], sw = [18, half + wall, 141], [cw, cl] = cells.size;
  let back = slab(84, B - T, 9, half, half + wall, mid).chamfer(0.8, (e) => e.inPlane('XZ', -half - wall)).fuse(k.box(cl + 4.4, 7.2, cw + 4.4, { at: [0, half - 3.4, pack[2] - cw / 2 - 2.2] }).cut(k.box(cl + 0.7, 12, cw + 0.7, { at: [0, half - 3.4, pack[2] - cw / 2 - 0.35] })))
    .cut(k.box(12, 7.4, 10, { at: [-cl / 2, half - 3.7, pack[2] + cw / 2 - 10] })).cut(k.box(rocker.hole[0], 10, rocker.hole[1], { at: [sw[0], half, sw[2] - rocker.hole[1] / 2] }));
  for (const [x, z] of posts) back = back.cut(k.cylinder(3.4, 8, { at: [x, half - 2, z], axis: [0, 1, 0] }));

  /* ---- head, drawn from the top of the chest up ---- */
  const arc = (r, a, z = 36) => [r * Math.cos((a * Math.PI) / 180), z + r * Math.sin((a * Math.PI) / 180)], dome = (r, a, foot) => { const [x, z] = arc(r, a); return spin(foot(k.draw([0, 5.6])).lineTo([r, 36]).threePointsArcTo([x, z], arc(r, a / 2)).lineTo([0, z]).close()); };
  const out = dome(34, 54, (d) => d.lineTo([21.7, 5.6]).lineTo([34, 18.2])), earZ = 26.5, flat = arc(34, 54)[1];
  let head = out.clone().cut(dome(31.6, 52.3, (d) => d.lineTo([19.3, 5.6]).lineTo([19.3, 8.6]).lineTo([31.6, 21]))).cut(k.box(50, 40, 11, { at: [0, -34, 21.4] })).cut(k.cylinder(29, 20, { at: [0, 0, 55] })); for (const s of sides) head = head.cut(k.cylinder(4.3, 14, { at: [s * 26, 0, earZ], axis: [s, 0, 0] }));
  const visor = k.tube(73.6, 68.3, 16.4, { at: [0, 0, 18.6] }).intersect(k.box(80, 40, 30, { at: [0, -33.5, 10] }));
  const ear = k.cylinder(25, 12, { at: [28, 0, earZ], axis: [1, 0, 0] }).chamfer(1, (e) => e.inPlane('YZ', 40)).cut(k.cylinder(68.3, 40, { at: [0, 0, 5] })).cut(k.tube(19, 9, 3).rotate(90, [0, 0, 0], [0, 1, 0]).translate([38, 0, earZ])).fuse(k.cylinder(4, 5.5, { at: [30.4, 0, earZ], axis: [1, 0, 0] }));
  const crest = dome(36.2, 54, (d) => d.lineTo([36.2, 5.6])).intersect(k.box(12, 20, 40, { at: [0, -29, 35.3] })).cut(dome(34.1, 54, (d) => d.lineTo([34.1, 5.6]))), cap = k.cylinder(37, 5).chamfer(1.6, (e) => e.inPlane('XY', 5)).fuse(k.cylinder(28.5, 2.2, { at: [0, 0, -2] }));
  const eyes = [-9, 9], neck = k.lathe([[7, -10], [10, -10], [10, -3.4], [19, 5.6], [19, 8.6], [7, 8.6]]).fuse(k.box(30, 3, 24, { at: [0, -9.5, 8.4] })).cut(k.union(eyes.map((x) => k.cylinder(5.2, 8, { at: [x, -13, earZ], axis: [0, 1, 0] })))), ring = k.tube(30, 20.2, 5.2, { at: [0, 0, -10] });

  /* ---- arms, drawn on the right and mirrored ---- */
  const upper = k.plate(k.draw([-17, 110]).lineTo([17, 110]).lineTo([17, shoulder]).threePointsArcTo([-17, shoulder], [0, shoulder + 17]).close(), 20, { plane: 'YZ', origin: [45, 0, 0] }).chamfer(1.4, (e) => e.inPlane('YZ', 65)).fuse(k.cylinder(18, 3, { at: [42.4, 0, shoulder], axis: [1, 0, 0] })).cut(k.cylinder(3.4, 40, { at: [40, 0, shoulder], axis: [1, 0, 0] })).cut(k.cylinder(7.2, 20, { at: [50, 0, shoulder], axis: [1, 0, 0] })).cut(k.box(10.3, 10.3, 6, { at: [55, 0, 109.5] }));
  let elbow = k.box(17.6, 22, 28, { round: 3, at: [55, 0, 82] }); for (let i = 0; i < 5; i++) elbow = elbow.fuse(k.box(20.4, 26, 3.6, { round: 4, at: [55, 0, 82 + i * 6.1] }).chamfer(i ? 1.3 : 0.4, (e) => e.inPlane('XY', 82 + i * 6.1))); elbow = elbow.fuse(k.box(10, 10, 5.5, { at: [55, 0, 109.8] })).cut(k.box(12.4, 9.4, 6.2, { at: [55, 0, 81.9] }));
  const claw = k.drawCircle(15.5).cut(k.drawCircle(8)).translate(-3, 57).cut(k.drawRectangle(11, 22).translate(0, -12).rotate(-35).translate(-3, 57)).fuse(k.drawRectangle(17, 14.5).translate(0, 74.75)).fuse(k.drawRectangle(9, 7).translate(0, 84)), hand = k.plate(claw, 12, { plane: 'YZ', origin: [49, 0, 0] });
  const plug = k.cylinder(18, 2.4, { at: [65, 0, shoulder], axis: [1, 0, 0] }).chamfer(0.8, (e) => e.inPlane('YZ', 67.4)).fuse(k.cylinder(7, 5, { at: [60.2, 0, shoulder], axis: [1, 0, 0] })), washer = k.tube(7, 3.2, 0.5), nut = k.plate(k.drawPolysides(3.1, 6).cut(k.drawCircle(1.5)), 3.7);
  const print = (shape, color, more = {}) => ({ shape, color, make: 'print', material: 'PLA', ...more }), both = (id, shape, color, more) => ({ [`${id}R`]: print(shape.clone(), color, { ...more, label: `${more.label}, his left`, printRotate: [0, 90, 0], ...more.R }), [`${id}L`]: print(shape.clone().mirror('YZ'), color, { ...more, label: `${more.label}, his right`, printRotate: [0, -90, 0], ...more.L }) });
  const flatUp = { R: { printRotate: [0, 0, 0] }, L: { printRotate: [0, 0, 0] } }, up = [0, 0, B], lead = 200, screw = (size, o) => k.screw(size, o);
  const top = ['neck', 'neckRing', 'head', 'visor', 'crest', 'cap', 'ear', 'eye'], arm = (q) => ['upper', 'elbow', 'hand', 'plug'].map((n) => n + q);

  const whole = ['chest', 'legs', 'toe', 'shin', 'belt', 'grille', 'gem', 'button', 'upperR', 'upperL', 'elbowR', 'elbowL', 'handR', 'handL', 'plugR', 'plugL', 'armScrew', 'washer', 'nut', 'hipScrew', 'neck', 'neckRing', 'eye', 'heart', 'plus', 'minus', 'power', 'cells', 'back', 'visor', 'crest', 'ear', 'cap'];

  return {
    title: 'Retro robot', about: 'A shelf robot with a glowing visor and star. The head turns, the arms swing.', view: [0.75, -1.5, 0.55],
    setting: 'playroom', desk: { things: ['cube', 'cassette'], books: [['I, Night Light', 'An autobiography'], ['The Bright Side of Being Hollow', 'Three AAs and a dream']], stickies: ['Off switch is on his back. He knows', 'He is not staring. That is the visor'] },
    parts: {
      legs: print(legs, white, { label: 'Legs' }),
      toe: print(k.box(28, 6, 2.4), red, { label: 'Toe stripe', placements: sides.map((s) => ({ at: [s * 21.5, -29.5 + 0.733 * 1.2, 27 - 0.681 * 1.2], rotate: [tilt, 0, 0] })) }),
      shin: print(shin, blue, { label: 'Shin ribs', printRotate: [0, -90, 0], placements: [{ at: [41.3, -3, 24] }, { at: [-41.3, -3, 24], rotate: [0, 0, 180] }] }),
      chest: print(chest, white, { label: 'Chest', printRotate: [90, 0, 0] }), back: print(back, white, { label: 'Back panel', printRotate: [-90, 0, 0] }),
      belt: print(belt, blue, { label: 'Belt', printRotate: [90, 0, 0] }), gem: print(gem, { amber: '#ffab40', blue: '#7fb0ff', green: '#7fe39a', white: '#f4efe4' }[star], { label: 'Star', material: 'PETG', translucent: true, printRotate: [-90, 0, 0], note: 'Print in see-through PETG.' }),
      button: print(k.cylinder(8, 3).chamfer(0.7, (e) => e.inPlane('XY', 3)), '#f0b429', { label: 'Button', placements: sides.map((s) => ({ at: [s * 22, -half - 1.5, belly], rotate: [90, 0, 0] })) }),
      grille: print(grille, silver, { label: 'Grille', printRotate: [90, 0, 0] }),
      neck: print(neck, silver, { label: 'Neck', at: up }), neckRing: print(ring, silver, { label: 'Neck ring', at: up }),
      head: print(head, white, { label: 'Head', at: up, note: 'Support only inside the visor opening.' }), visor: print(visor, '#e0261b', { label: 'Visor', at: up, material: 'PETG', translucent: true, note: 'Print in see-through red PETG.' }),
      crest: print(crest, blue, { label: 'Crest', printRotate: [0, 90, 0], placements: [{ at: up }, { at: up, rotate: [0, 0, 180] }] }), cap: print(cap, '#f08a24', { label: 'Cap', printRotate: [180, 0, 0], at: [0, 0, B + flat] }),
      ear: print(ear, silver, { label: 'Ear', printRotate: [0, 90, 0], placements: [{ at: up }, { at: up, rotate: [0, 0, 180] }] }),
      ...both('upper', upper, white, { label: 'Shoulder' }), ...both('elbow', elbow, blue, { label: 'Elbow ribs', ...flatUp }), ...both('hand', hand, white, { label: 'Hand' }), ...both('plug', plug, blue, { label: 'Shoulder cap', R: { printRotate: [0, 90, 0] } }),
      cells: { ...cells, at: pack, rotate: [90, -90, 0] }, power: { ...rocker, at: sw, rotate: [-90, 0, 0] },
      eye: { ...k.led({ color: 'red', lead }), label: 'Visor LED', placements: eyes.map((x) => ({ at: [x, -7, B + earZ], rotate: [90, 0, 0] })) }, heart: { ...k.led({ color: star, lead }), label: 'Star LED', at: [0, -half + 14.8, belly], rotate: [90, 0, 0] },
      plus: { ...k.splice(5), label: 'Plus connector', at: [39.6, -14, 100], rotate: [180, 90, 0] }, minus: { ...k.splice(5), label: 'Minus connector', at: [-39.6, -14, 100], rotate: [180, -90, 0] },
      hipScrew: { ...screw('M3x14', { tapping: true }), placements: hips.map(([x, y]) => ({ at: [x, y, 62], rotate: [180, 0, 0] })) }, backScrew: { ...screw('M3x10', { tapping: true }), placements: posts.map(([x, z]) => ({ at: [x, half + wall, z], rotate: [-90, 0, 0] })) },
      armScrew: { ...screw('M3x16'), placements: sides.map((s) => ({ at: [s * 50, 0, shoulder], rotate: [0, s * 90, 0] })) },
      washer: { shape: washer, make: 'buy', buy: 'M3 washer, 7 mm', material: 'Steel', label: 'Washer', placements: sides.map((s) => ({ at: [s * 39.6, 0, shoulder], rotate: [0, -s * 90, 0] })) },
      nut: { shape: nut, make: 'buy', buy: 'M3 locknut', material: 'Steel', label: 'Locknut', drive: { at: [0, 0, 3.7], out: [0, 0, 1] }, placements: sides.map((s) => ({ at: [s * 39.1, 0, shoulder], rotate: [0, -s * 90, 0] })) },
    },
    touching: [['armScrew', 'nut']],
    joints: {
      head: { type: 'hinge', label: 'Head', moves: top, at: up, axis: [0, 0, 1], range: [-70, 70], friction: 4 },
      armR: { type: 'hinge', label: 'His left arm', moves: arm('R'), at: [50, 0, shoulder], axis: [1, 0, 0], range: [-160, 35], friction: 25 }, armL: { type: 'hinge', label: 'His right arm', moves: arm('L'), at: [-50, 0, shoulder], axis: [1, 0, 0], range: [-160, 35], friction: 25 },
    },
    guides: { collar: { on: 'neck', at: [0, 0, -2], out: [0, -1, 0], along: [0, 0, -1] }, below: { on: 'neck', at: [0, 0, -15], out: [0, -1, 0], along: [0, 0, -1] }, plusSide: { at: [27, 2, 122], out: [0, -1, 0] }, minusSide: { at: [-27, 2, 122], out: [0, -1, 0] } },
    wires: {
      supply: { label: 'Battery plus to switch', from: 'cells.lead', to: 'power.in', pins: { '+': 'IN' }, via: [{ at: [-22, 7, 134], out: [0, -1, 0] }] }, ground: { label: 'Battery minus', from: 'cells.lead', to: 'minus.w1', pins: { '-': 'L' } }, live: { label: 'Switch to plus connector', from: 'power.out', to: 'plus.w1', pins: { OUT: 'L' }, colors: ['#cf3b2c'] },
      ...Object.fromEntries(['eye#1', 'eye#2', 'heart'].flatMap((n, i) => { const id = ['eyeA', 'eyeB', 'star'][i], name = ['Visor LED 1', 'Visor LED 2', 'Star LED'][i], via = i < 2 ? ['collar', 'below'] : []; return [[`${id}Plus`, { label: `${name}, plus`, from: `${n}.lead`, to: `plus.w${i + 2}`, pins: { '+': 'L' }, via: [...via, ...(i < 2 ? ['plusSide'] : [])] }], [`${id}Minus`, { label: `${name}, minus`, from: `${n}.lead`, to: `minus.w${i + 2}`, pins: { '-': 'L' }, via: [...via, ...(i < 2 ? ['minusSide'] : [])] }]]; })),
    },
    scenes: {
      shelf: { title: 'Lights on', place: 'desk', seconds: 4, actions: [{ label: 'Look round', part: 'head', drive: { head: { to: 40 } } }, { label: 'Wave', part: 'handR', drive: { armR: { to: -140 } } }], push: [{ part: 'chest', at: [0, 28, 120], force: [0, -1.2, 0], from: 1, to: 1.3 }], expect: [{ body: 'base', maxTilt: 6, maxMove: 15 }] },
    },
    plan: {
      supplies: [{ item: 'AA cell', count: 3 }, { item: 'Super glue', count: 1 }, { item: 'Double-sided foam tape, a few cm', count: 1 }],
      steps: [
        { title: 'Dress the legs', text: 'Glue the red stripes and the blue ribs into their pockets.', show: ['legs'], add: ['toe', 'shin'], join: 'glue' },
        { title: 'Put the star in the belt', text: 'Drop the star in from behind until its rim sits flush. A few dots of glue on the rim.', show: ['belt'], add: ['gem'], join: 'glue', from: '+y' },
        { title: 'Dress the chest', text: 'Glue on the belt and the grille.', show: ['chest', 'gem'], add: ['belt', 'grille'], join: 'glue', from: '-y' },
        { title: 'Add the buttons', text: 'One in each round pocket of the belt.', show: ['chest', 'belt', 'grille', 'gem'], add: ['button'], join: 'glue', from: '-y' },
        { title: 'Screw the chest to the legs', text: 'Turn it over. The screws go up through the long holes in the feet.', show: ['chest', 'legs', 'belt', 'grille', 'gem', 'button', 'toe', 'shin'], add: ['hipScrew'], up: '-z' },
        { title: 'Build the arms', text: 'Glue each hand and shoulder to its blue ribs. The openings of the hands face forward.', show: ['elbowR', 'elbowL'], add: ['upperR', 'upperL', 'handR', 'handL'], join: 'glue' },
        { title: 'Put the arm screws in', text: 'Push a screw through each shoulder and the side of the chest.', show: ['chest', 'legs', 'belt', 'grille', 'gem', 'button', 'upperR', 'upperL', 'elbowR', 'elbowL', 'handR', 'handL'], add: ['armScrew'] },
        { title: 'Hang the arms', text: 'Washer and locknut from inside. Tighten until the arm stays where you put it, yet still turns.', show: ['chest', 'upperR', 'upperL', 'elbowR', 'elbowL', 'handR', 'handL', 'armScrew'], add: ['washer', 'nut'], tool: 'wrench', view: [0.3, 1.5, 0.5] },
        { title: 'Cap the shoulders', text: 'Press them in without glue, so you can reach the screws again.', show: ['chest', 'upperR', 'upperL', 'elbowR', 'elbowL', 'handR', 'handL', 'armScrew'], add: ['plugR', 'plugL'], join: 'press' },
        { title: 'Fit the visor lights', text: 'Push both red LEDs in from behind, up to their rims. A dot of glue holds them.', show: ['neck'], add: ['eye'], join: 'glue', view: [0.6, 1.4, 0.6] },
        { title: 'Fit the neck', text: 'Feed the LED leads down through the chest first, then drop the neck into its cone.', show: ['chest', 'eye'], add: ['neck'], from: '+z' },
        { title: 'Lock the neck', text: 'Slide the ring over the leads and glue it to the neck only. The neck must still turn.', show: ['chest', 'neck', 'eye'], add: ['neckRing'], join: 'glue', view: [0.4, 1.5, 0.5] },
        { title: 'Fit the star light', text: 'Push the LED into the funnel from inside. A dot of glue holds it.', show: ['chest', 'belt', 'gem'], add: ['heart'], join: 'glue', view: [0.3, 1.5, 0.5] },
        { title: 'Stick in the connectors', text: 'Foam tape, one on each side wall, wire holes toward the open back.', show: ['chest', 'heart', 'neck', 'neckRing', 'eye'], add: ['plus', 'minus'], join: { with: 'glue', name: 'Foam tape' }, view: [0.3, 1.5, 0.5] },
        { title: 'Fit the switch and battery holder', text: 'The switch clicks in from outside. The holder goes in its frame with foam tape. Leave the cells out for now.', show: ['back'], add: ['power', 'cells'], join: 'press' },
        { title: 'Connect the power', text: 'Red to the switch, black to the minus connector, and a red wire from the switch to the plus connector.', show: ['chest', 'back', 'power', 'cells', 'plus', 'minus'], wire: ['supply', 'ground', 'live'], seeThrough: ['back', 'chest'], view: [0.5, 1.5, 0.6] },
        { title: 'Connect the lights', text: 'All red wires to plus, all black to minus. Then put the cells in and try the switch. A dark LED is probably the wrong way round.', show: ['chest', 'back', 'power', 'cells', 'plus', 'minus', 'neck', 'neckRing', 'eye', 'heart'], wire: ['eyeAPlus', 'eyeAMinus', 'eyeBPlus', 'eyeBMinus', 'starPlus', 'starMinus'], seeThrough: ['back', 'chest', 'neck'], view: [0.5, 1.5, 0.6] },
        { title: 'Dress the head', text: 'Glue on the visor, crests, ears and cap. Keep glue off the clear part of the visor.', show: ['head'], add: ['visor', 'crest', 'ear', 'cap'], join: 'glue' },
        { title: 'Put the head on', text: 'Lower it over the lights and press it onto the neck, visor to the front.', show: whole, add: ['head'], join: 'press', from: '+z' },
        { title: 'Close the back', text: 'Four screws. Undo them to change the cells.', show: [...whole, 'head'], add: ['backScrew'], view: [0.6, 1.5, 0.5] },
      ],
    },
    risks: ['small parts, so not for young children', 'take the batteries out before storing it'],
  };
};
