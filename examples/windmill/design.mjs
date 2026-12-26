// A crank toy. The big gear turns the small one, so the sails spin about twice as fast as your hand.
export const params = {
  sail: { value: 52, min: 36, max: 58, step: 1, label: 'Sail length' },
  sails: { value: 5, min: 3, max: 8, step: 1, unit: '', label: 'Number of sails' },
  pitch: { value: 22, min: 0, max: 26, step: 1, unit: '°', label: 'Sail angle' },
};

export default ({ sail, sails, pitch }, k) => {
  const m = 1.5, big = 30, small = 14, apart = ((big + small) * m) / 2 + 0.1;
  const crank = 42, hub = crank + apart, axle = 6, hole = axle + k.fit.slide, grip = axle + k.fit.press;
  const forward = [90, 0, 0]; // every turning part is modelled the way it prints, then faces the front

  const tower = k.draw([-27, 0]).lineTo([27, 0]).lineTo([15, hub + 2]).threePointsArcTo([-15, hub + 2], [0, hub + 15]).close();
  const frame = k.box(104, 66, 7, { round: 12 }).chamfer(1.5, (e) => e.inPlane('XY', 7))
    .fuse(k.plate(tower, 8, { plane: 'XZ', origin: -4 }))
    .cut(k.hole(hole, 20, [0, 10, crank], [0, -1, 0]), { simplify: true }).cut(k.hole(hole, 20, [0, 10, hub], [0, -1, 0]));

  const wheel = k.gear({ teeth: big, module: m, width: 6 }).cut(k.union(k.ring(5, 14, ([x, y]) => k.cylinder(8, 10, { at: [x, y, -2] }))))
    .cut(k.cylinder(5 + k.fit.press, 10, { at: [14 * Math.cos(Math.PI / 5), 14 * Math.sin(Math.PI / 5), -2] })).fuse(k.cylinder(axle, 20));
  const pinion = k.gear({ teeth: small, module: m, width: 6 }).rotate(180 / small).fuse(k.cylinder(axle, 32));
  const knob = k.cylinder(10, 18).chamfer(1.5, (e) => e.inPlane('XY', 0)).fuse(k.cylinder(5, 23));
  const cap = k.cylinder(13, 6).chamfer(1.2, (e) => e.inPlane('XY', 0)).cut(k.cylinder(grip, 10, { at: [0, 0, 1.6] }));

  const blade = k.plate(k.draw([0, -3.5]).lineTo([sail * 0.3, -4]).lineTo([sail - 9, -11]).tangentArc(8, 7).lineTo([sail - 5, 3]).lineTo([sail * 0.3, 5]).lineTo([0, 3.5]).close().fillet(1.5), 2.4).translate([0, 0, -1.2]).rotate(pitch, [0, 0, 0], [1, 0, 0]);
  const boss = k.cylinder(18, 18).chamfer(2, (e) => e.inPlane('XY', 0));
  const rotor = k.union(boss, ...k.ring(sails, 0, (_, deg) => blade.clone().translate([5, 0, 6]).rotate(deg))).cut(k.cylinder(grip, 20, { at: [0, 0, 2] }));

  return {
    desk: {
      note: ['3 turns = 1 breeze', '[x] spins', '[ ] makes flour', '~~fights knights~~'],
    },
    title: 'Crank windmill',
    about: 'Six printed parts, no screws or glue',
    parts: {
      frame: { shape: frame, material: 'PLA', color: '#23495e', make: 'print', printRotate: [0, 0, 0], label: 'Tower' },
      wheel: { shape: wheel, at: [0, 11, crank], rotate: forward, material: 'PLA', color: '#f0a92e', make: 'print', label: 'Drive gear' },
      knob: { shape: knob, at: [14 * Math.cos(Math.PI / 5), 29.5, crank + 14 * Math.sin(Math.PI / 5)], rotate: forward, material: 'PLA', color: '#cf4a32', make: 'print', label: 'Knob' },
      pinion: { shape: pinion, at: [0, 11, hub], rotate: forward, material: 'PLA', color: '#f3ead7', make: 'print', label: 'Small gear' },
      cap: { shape: cap, at: [0, -11, crank], rotate: [-90, 0, 0], material: 'PLA', color: '#cf4a32', make: 'print', label: 'Axle cap' },
      rotor: { shape: rotor, at: [0, -23.5, hub], rotate: [-90, 0, 0], material: 'PLA', color: '#f3ead7', make: 'print', label: 'Sails' },
    },
    joints: {
      crank: { type: 'hinge', label: 'Crank', moves: ['wheel', 'knob', 'cap'], at: [0, 0, crank], axis: [0, 1, 0] },
      sails: { type: 'hinge', label: 'Sails', moves: ['pinion', 'rotor'], at: [0, 0, hub], axis: [0, 1, 0], follows: { joint: 'crank', ratio: -big / small } },
    },
    scenes: {
      crank: { title: 'Turn the crank', about: 'Three turns, gears in step', props: [{ id: 'pencil', dressing: true, shape: 'box', look: 'pencil', size: [7.2, 7.2, 172], mass: 5, turn: [90, 0, 74], at: [-30, -92, 3.7], color: '#e0a92e' }, { id: 'coin', dressing: true, shape: 'cylinder', look: 'coin', size: [25, 2.2], mass: 7, at: [78, -46, 1.3], color: '#b9bcbd' }], drive: { crank: 360 }, expect: [{ joint: 'crank', min: 1000 }, { joint: 'sails', max: -2150 }, { body: 'base', maxTilt: 5 }], seconds: 3 },
      nudge: { title: 'Bump it', about: 'A knock at the hub', props: [{ id: 'pencil', dressing: true, shape: 'box', look: 'pencil', size: [7.2, 7.2, 172], mass: 5, turn: [90, 0, 74], at: [-30, -92, 3.7], color: '#e0a92e' }, { id: 'coin', dressing: true, shape: 'cylinder', look: 'coin', size: [25, 2.2], mass: 7, at: [78, -46, 1.3], color: '#b9bcbd' }], actions: [{ label: 'Bump it', part: 'frame', push: { part: 'frame', at: [0, 0, hub], force: [0, 0.35, 0], for: 0.3 } }], push: [{ part: 'frame', at: [0, 0, hub], force: [0, 0.35, 0], from: 1, to: 1.3 }], expect: [{ body: 'base', maxTilt: 8 }], seconds: 4 },
    },
    plan: {
      tools: ['3D printer', 'Fine sandpaper, if an axle is tight'],
      steps: [
        { title: 'Print the parts', text: 'Only the sails need support, under the blades.', show: ['frame', 'wheel', 'pinion', 'cap', 'rotor', 'knob'] },
        { title: 'Try the axles', text: 'Both should spin freely in the tower. Sand them lightly if not.', show: ['frame'], add: ['wheel', 'pinion'] },
        { title: 'Press on the cap', text: 'It holds the drive gear in. Leave a hair of play.', show: ['frame', 'wheel', 'pinion'], add: ['cap'] },
        { title: 'Press on the sails', text: 'Push from the front until they stop.', show: ['frame', 'wheel', 'pinion', 'cap'], add: ['rotor'] },
        { title: 'Add the knob', text: 'Press it into the small hole in the drive gear, then turn.', show: ['frame', 'wheel', 'pinion', 'cap', 'rotor'], add: ['knob'] },
      ],
    },
    risks: ['child'],
  };
};
