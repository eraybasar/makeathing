// A friendly desk robot that poses: the head bounces on a spring and turns, arms and legs swing, and a small drawer slides out of its chest.
export const params = {
  tall: { value: 34, min: 32, max: 48, step: 1, label: 'Body height' },
  arm: { value: 27, min: 20, max: 34, step: 1, label: 'Arm length' },
};

export default ({ tall, arm }, k) => {
  const peg = 8, hole = peg + k.fit.slide, hip = 18, under = 26, top = under + tall, shoulder = top - 9;
  const across = [1, 0, 0], slot = { w: 24, h: 13, z: under + 5 };

  // A bought compression spring. Rate = G d^4 / (8 D^3 n), with G = 79 000 MPa for steel.
  const coil = { diameter: 16.6, wire: 0.6, turns: 7, height: 16 }, seat = 2.5, collar = top + coil.height - 2 * seat, neckTop = collar + 8;
  const rate = (79000 * coil.wire ** 4) / (8 * (coil.diameter - coil.wire) ** 3 * coil.turns);
  const neck = k.cylinder(20.6, 8).cut(k.cylinder(coil.diameter + k.fit.snug, seat, { at: [0, 0, 0] })).cut(k.cylinder(hole, 8));

  const body = k.box(38, 26, tall, { round: 4, at: [0, 0, under] }).chamfer(1.2, (e) => e.inPlane('XY', top))
    .cut(k.box(slot.w, 21, slot.h, { at: [0, -5, slot.z] })).cut(k.cylinder(coil.diameter + k.fit.snug, seat, { at: [0, 0, top - seat] }))
    .fuse(k.cylinder(peg, 56, { at: [-28, 0, shoulder], axis: across }).cut(k.box(36, 20, 20, { at: [0, 0, shoulder - 10] })))
    .fuse(k.box(10, 12, 15, { at: [0, 0, under - 14] })).fuse(k.cylinder(peg, 34, { at: [-17, 0, hip], axis: across }));
  const head = k.box(28, 24, 21, { round: 6 }).chamfer(1.5, (e) => e.inPlane('XY', 21)).fuse(k.cylinder(peg, 5.4, { at: [0, 0, -5.4] }))
    .cut(k.cylinder(6, 3, { at: [-6, -12.5, 12], axis: [0, 1, 0] })).cut(k.cylinder(6, 3, { at: [6, -12.5, 12], axis: [0, 1, 0] })).cut(k.box(12, 3, 2, { at: [0, -11.5, 4] }))
    .fuse(k.cylinder(3, 6, { at: [0, 0, 20] })).fuse(k.sphere(6, { at: [0, 0, 28] }));
  const limb = k.cylinder(13, 8, { at: [-4, 0, 0], axis: across }).fuse(k.box(8, 9, arm, { at: [0, 0, -arm] })).fuse(k.cylinder(12, 8, { at: [-4, 0, -arm], axis: across }))
    .cut(k.cylinder(6, 10, { at: [-5, 0, -arm], axis: across })).cut(k.box(10, 4.6, 8, { at: [0, 0, -arm - 8] })).cut(k.cylinder(hole, 10, { at: [-5, 0, 0], axis: across }));
  const leg = k.cylinder(14, 11, { at: [-5.5, 0, 0], axis: across }).fuse(k.box(11, 14, hip, { at: [0, 0, -hip] })).fuse(k.box(11, 21, 6, { at: [0, -3.5, -hip] }))
    .cut(k.cylinder(hole, 13, { at: [-6.5, 0, 0], axis: across }));
  const gap = k.fit.slide, w = slot.w - gap * 2, h = slot.h - gap * 2;
  const drawer = k.box(w, 18, h).cut(k.box(w - 3, 15, h, { at: [0, 0, 1.6] })).fuse(k.cylinder(5, 3.5, { at: [0, -12.4, h / 2], axis: [0, 1, 0] }));

  const side = 19 + 0.4 + 4, step = 5 + 0.4 + 5.5;
  return {
    setting: 'playroom', desk: {
      things: ['car', 'brick'],
      note: ['[x] head bounces', '[x] waves back', '[ ] pays rent', 'coin drawer = salary'],
    },
    title: 'Pocket robot', about: 'It poses, its head bounces on a spring, and there is a drawer for a coin',
    parts: {
      body: { shape: body, material: 'PLA', color: '#2c7a6b', make: 'print', label: 'Body' },
      spring: { shape: k.spring(coil), at: [0, 0, top - seat], stretch: 'bounce', material: 'Steel', color: '#b9bfc2', make: 'buy', buy: 'Compression spring, 0.6 mm wire, 16.6 mm across, 16 mm long, 7 working turns', label: 'Spring' },
      neck: { shape: neck, at: [0, 0, collar], printRotate: [180, 0, 0], material: 'PLA', color: '#2c7a6b', make: 'print', label: 'Neck' },
      head: { shape: head, at: [0, 0, neckTop + 0.4], material: 'PLA', color: '#f3ead7', make: 'print', label: 'Head' },
      arm: { shape: limb, placements: [{ at: [-side, 0, shoulder] }, { at: [side, 0, shoulder] }], printRotate: [0, 90, 0], material: 'PLA', color: '#f0b92e', make: 'print', label: 'Arm' },
      leg: { shape: leg, placements: [{ at: [-step, 0, hip] }, { at: [step, 0, hip] }], printRotate: [0, 90, 0], material: 'PLA', color: '#8f999c', make: 'print', label: 'Leg' },
      drawer: { shape: drawer, at: [0, -4, slot.z + gap], material: 'PLA', color: '#cf4a32', make: 'print', label: 'Drawer' },
    },
    joints: {
      bounce: { type: 'slide', label: 'Head bounce', moves: ['neck'], axis: [0, 0, 1], range: [-9, 7], spring: { rate, damping: 0.02 } },
      head: { type: 'hinge', label: 'Head turn', on: 'bounce', moves: ['head'], at: [0, 0, neckTop], axis: [0, 0, 1], range: [-80, 80], friction: 20 },
      right: { type: 'hinge', label: 'Right arm', moves: ['arm#1'], at: [0, 0, shoulder], axis: [-1, 0, 0], range: [-40, 170], friction: 14 },
      left: { type: 'hinge', label: 'Left arm', moves: ['arm#2'], at: [0, 0, shoulder], axis: [-1, 0, 0], range: [-40, 170], friction: 14 },
      rightLeg: { type: 'hinge', label: 'Right leg', moves: ['leg#1'], at: [0, 0, hip], axis: [-1, 0, 0], range: [-25, 80], friction: 100 },
      leftLeg: { type: 'hinge', label: 'Left leg', moves: ['leg#2'], at: [0, 0, hip], axis: [-1, 0, 0], range: [-25, 80], friction: 100 },
      drawer: { type: 'slide', label: 'Drawer', moves: ['drawer'], axis: [0, -1, 0], range: [0, 14], friction: 1 },
    },
    touching: [['spring', 'body'], ['spring', 'neck']],
    scenes: { stand: { title: 'Stand up', about: 'On a desk, held up by stiff joints', actions: [{ label: 'Bounce', part: 'head', push: { part: 'head', at: [0, 0, neckTop + 21], force: [0, 0, -0.1], for: 0.06 } }, { label: 'Wave', part: 'arm#2', drive: { left: { to: 150 } } }, { label: 'Nudge it', part: 'body', push: { part: 'body', at: [0, 13, 45], force: [0, -0.12, 0], for: 0.15 } }], expect: [{ body: 'base', maxTilt: 6 }], seconds: 3 } },
    view: [0.9, -1.5, 0.6],
    plan: { tools: ['3D printer'], steps: [
      { title: 'Print the parts', text: 'Print the arms and legs flat on their sides.', show: ['body', 'neck', 'head', 'arm', 'leg', 'drawer'] },
      { title: 'Press on the arms and legs', join: 'press', text: 'They sit on the round pegs. A drop of wax makes a loose one stiffer.', show: ['body'], add: ['arm', 'leg'] },
      { title: 'Glue in the spring', text: 'Set one end in the round seat on top of the body and the neck on the other end, with a little epoxy in both seats. Keep glue off the free turns.', join: { with: 'epoxy' }, show: ['body', 'arm', 'leg'], add: ['spring', 'neck'] },
      { title: 'Add the head and drawer', text: 'The head drops into the neck. The drawer slides in from the front.', show: ['body', 'arm', 'leg', 'spring', 'neck'], add: ['head', 'drawer'] },
    ] },
    risks: ['child'],
  };
};
