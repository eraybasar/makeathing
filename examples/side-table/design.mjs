// Straight cuts from two sizes of shop timber, joined with screws and glue.
export const params = {
  width: { value: 420, min: 300, max: 600, step: 10, label: 'Width' },
  depth: { value: 340, min: 260, max: 450, step: 10, label: 'Depth' },
  height: { value: 520, min: 350, max: 700, step: 10, label: 'Height' },
};

export default ({ width, depth, height }, k) => {
  const leg = 34, rail = 18, tall = 70, board = 18, inset = 24;
  const x = width / 2 - inset - leg / 2, y = depth / 2 - inset - leg / 2, under = height - board;
  const square = { name: 'Planed square timber 34 x 34 mm', length: 2400 }, plank = { name: 'Planed board 18 x 70 mm', length: 2400 };
  const spots = (dx, dy, z, rotate) => [1, -1].map((s) => ({ at: [dx * s, dy * s, z], rotate }));
  return {
    setting: 'home', desk: {
      books: [['A Leg to Stand On', 'In four volumes'], ['Tabled', 'Minutes of a long meeting'], ['Use a Coaster', 'A psychological thriller']],
    },
    title: 'Side table',
    about: 'Fourteen pieces, straight cuts only',
    parts: {
      top: { shape: k.box(width, depth, board).chamfer(5, (e) => e.inPlane('XY', 0)), at: [0, 0, under], material: 'Birch', make: 'saw', stock: { name: 'Birch panel 18 mm', length: 1200 }, label: 'Top' },
      leg: { shape: k.box(leg, leg, under), material: 'Pine', color: '#d8ad72', make: 'saw', stock: square, label: 'Leg', placements: [[x, y], [-x, y], [x, -y], [-x, -y]].map(([a, b]) => ({ at: [a, b, 0] })) },
      long: { shape: k.box(2 * x - leg, rail, tall), material: 'Pine', color: '#e3c08c', make: 'saw', stock: plank, label: 'Long rail', placements: spots(0, y, under - tall) },
      short: { shape: k.box(rail, 2 * y - leg, tall), material: 'Pine', color: '#e3c08c', make: 'saw', stock: plank, label: 'Short rail', placements: spots(x, 0, under - tall) },
      shelf: { shape: k.box(2 * x - leg, tall, board), material: 'Pine', color: '#e3c08c', make: 'saw', stock: plank, label: 'Shelf slat', placements: [-1, 0, 1].map((i) => ({ at: [0, i * (tall + 14), 130] })) },
      stretcher: { shape: k.box(rail, 2 * y - leg, 34), material: 'Pine', color: '#d8ad72', make: 'saw', stock: { name: 'Planed batten 18 x 34 mm', length: 2400 }, label: 'Stretcher', placements: spots(x - leg / 2 - rail / 2, 0, 130 - 34) },
    },
    scenes: {
      lean: { title: 'Lean on the edge', about: 'An elbow on one side', push: [{ part: 'top', at: [width / 2 - 10, 0, height], force: [0, 0, -150], from: 0.8, to: 3 }], expect: [{ body: 'base', maxTilt: 3 }], actions: [{ label: 'Lean on it', push: { part: 'top', at: [width / 2 - 10, 0, height], force: [0, 0, -150], for: 1 } }, { label: 'Bump the leg', part: 'leg', push: { part: 'leg', at: [-width / 2 + 30, 0, 60], force: [40, 0, 0], for: 0.15 } }], seconds: 4 },
      mug: { title: 'Slide a mug', about: 'It should stop on the top', props: [{ id: 'mug', shape: 'cylinder', look: 'mug', size: [82, 95], mass: 420, at: [-width / 4, 0, height + 50], velocity: [500, 0, 0], color: '#2f6f9f' }, { id: 'book', dressing: true, shape: 'box', look: 'book', size: [150, 210, 22], mass: 380, turn: [0, 0, 12], at: [width / 4, depth / 6, height + 12], color: '#b9503f' }, { id: 'pencil', dressing: true, shape: 'box', look: 'pencil', size: [7.2, 7.2, 172], mass: 5, turn: [90, 0, 15], at: [width / 4 + 60, depth / 6 + 13, height + 27], color: '#f0b429' }], actions: [{ label: 'Push the mug', push: { part: 'mug', at: [0, 0, height + 30], force: [6, 0, 0], for: 0.12 } }], expect: [{ body: 'mug', maxDrop: 20 }], seconds: 3 },
    },
    tests: {
      top: { title: '40 kg in the middle of the top', part: 'top', fix: [{ side: '-z', box: [[-width / 2, y - rail / 2, 0], [width / 2, y + rail / 2, 0]] }, { side: '-z', box: [[-width / 2, -y - rail / 2, 0], [width / 2, -y + rail / 2, 0]] }], loads: [{ at: { near: [0, 0, board], radius: 45, side: '+z' }, kg: 40 }], margin: 4, maxBend: 2, assumes: 'The rails hold the top all the way along. Real wood varies with grain and knots.' },
    },
    plan: {
      tools: ['Mitre saw or hand saw and box', 'Drill, 3 mm bit, countersink', 'Two clamps', 'Sandpaper, 120 and 180 grit'],
      supplies: [{ item: 'Wood screw 4 x 50 mm', count: 22 }, { item: 'Wood glue', count: 1 }, { item: 'Hard-wax oil, small tin', count: 1 }],
      steps: [
        { title: 'Build two end frames', join: { with: 'glue', name: 'Wood glue' }, text: 'Glue and screw a short rail and a stretcher between each pair of legs. Check that the diagonals match.', show: ['leg'], add: ['short', 'stretcher'] },
        { title: 'Join them with the long rails', join: { with: 'glue', name: 'Wood glue' }, text: 'Work on a flat floor so all four feet touch.', show: ['leg', 'short', 'stretcher'], add: ['long'] },
        { title: 'Lay the shelf slats', text: 'Rest them on the stretchers, 14 mm apart, one screw at each end.', show: ['leg', 'short', 'stretcher', 'long'], add: ['shelf'] },
        { title: 'Fix the top', text: 'Screw up through the rails from below. Sand, then oil.', show: ['leg', 'short', 'stretcher', 'long', 'shelf'], add: ['top'] },
      ],
    },
  };
};
