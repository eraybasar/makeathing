// A small desk arm: it turns, bends at the shoulder and elbow, and grips light things. Four micro servos, a servo
// driver and an ESP32 in the base, one 5 V supply, and every cable that joins them.
export const params = {
  upper: { value: 85, min: 70, max: 105, step: 1, label: 'Upper arm' },
  fore: { value: 80, min: 70, max: 95, step: 1, label: 'Forearm' },
};

export default ({ upper, fore }, k) => {
  const servo = k.servo('MG90S'), horn = k.horn('MG90S'), driver = k.board('PCA9685'), esp = k.board('ESP32'), jack = k.powerJack({ volts: 5, amps: 5, rated: 5 }), rocker = k.rocker({ rated: 6 }), cap = k.capacitor();
  const wall = 2.4, W = 124, D = 134, top = 44, lidT = 4, under = top - lidT, back = 70, midY = back - D / 2, turnY = -14; // the base, back face at y = 70
  const place = (s, at, rotate = [0, 0, 0]) => { let q = s; [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach((axis, i) => { if (rotate[i]) q = q.rotate(rotate[i], [0, 0, 0], axis); }); return q.translate(at); };

  /* ---- base: boards on posts, socket at the back, switch on the left ---- */
  const espAt = [-30, -28, wall + 5], drvAt = [18, 30, wall + 5], jackAt = [-16, back, 22], swAt = [-W / 2, 42, 21], capAt = [27, 56, wall + 7], corners = [[-W / 2 + 7, midY - D / 2 + 7], [W / 2 - 7, midY - D / 2 + 7], [W / 2 - 7, back - 7], [-W / 2 + 7, back - 7]];
  const seats = [...esp.holes.map(([x, y]) => [x + espAt[0], y + espAt[1]]), ...driver.holes.map(([x, y]) => [x + drvAt[0], y + drvAt[1]])];
  let base = k.box(W, D, under, { round: 9, at: [0, midY, 0] }).cut(k.box(W - 2 * wall, D - 2 * wall, under, { round: 9 - wall, at: [0, midY, wall] }));
  for (const [x, y] of corners) base = base.fuse(k.cylinder(9, under - 1, { at: [x, y, 1] })); for (const [x, y] of corners) base = base.cut(k.cylinder(2.6, 14, { at: [x, y, under - 13] }));
  for (const [x, y] of seats) base = base.fuse(k.cylinder(5.4, 5.2, { at: [x, y, wall - 0.2] }).cut(k.cylinder(1.6, 6, { at: [x, y, wall + 0.2] })));
  base = base.cut(k.cylinder(jack.hole, 8, { at: [jackAt[0], back - 6, jackAt[2]], axis: [0, 1, 0] })).cut(k.box(8, rocker.hole[1], rocker.hole[0], { at: [-W / 2, swAt[1], swAt[2] - rocker.hole[0] / 2] })).cut(k.box(8, 13, 9, { round: 1, at: [-W / 2, espAt[1], espAt[2] - 1.6] }));
  for (const x of [32, 42]) base = base.fuse(k.box(2, 14, 7, { at: [x, capAt[1], wall - 0.2] }).cut(k.cylinder(10.4, 4, { at: [x - 2, capAt[1], capAt[2]], axis: [1, 0, 0] })));
  for (let i = 0; i < 6; i++) base = base.cut(k.box(8, 2.4, 14, { at: [W / 2, -34 + i * 7, 14] })); // air for the boards

  /* ---- lid: carries the turning servo, and a ring the turret slides on ---- */
  const servoZ = top - servo.mount, turretZ = servoZ + servo.face, slotY = 30;
  const lid = k.box(W, D, lidT, { round: 9, at: [0, midY, under] }).chamfer(1, (e) => e.inPlane('XY', top)).fuse(k.tube(64, 52, turretZ - top - 0.3 + 1, { at: [0, turnY, top - 1] }))
    .cut(place(servo.slot(lidT), [0, turnY, servoZ])).cut(k.box(20, 8, 10, { round: 3, at: [0, slotY, under - 2] })).cut(k.union(corners.map(([x, y]) => k.cylinder(3.4, 10, { at: [x, y, under - 2] }))));

  /* ---- turret and links. Each link is drawn standing up from its own joint, then leaned. ---- */
  const plateT = 4, shift = -10, stand = plateT + 20, x0 = shift - 14.5; // shift: keeps the middle screw reachable
  const wallX = x0 + servo.mount, faceX = x0 + servo.face, turned = [-90, 0, -90], facing = [-90, 0, 90], elbowX = faceX + servo.mount, foreX = elbowX - servo.face; // shaft to +X, shaft to -X
  let turret = k.cylinder(66, plateT).chamfer(1, (e) => e.inPlane('XY', plateT)).fuse(k.box(4, 26, stand + 25, { at: [wallX - 2, 0, 0] }).fillet(6, (e) => e.inDirection('X').inPlane('XY', stand + 25).either ? e.inPlane('XY', stand + 25).inDirection('X') : e));
  for (const y of [-11.5, 11.5]) turret = turret.fuse(k.plate([[wallX - 3, plateT - 0.5], [wallX - 14, plateT - 0.5], [wallX - 3, stand + 16]], 3, { plane: 'XZ', origin: [0, y + 1.5, 0] }));
  turret = turret.cut(place(servo.slot(4), [x0, 0, stand], turned)).cut(place(horn.seat(), [0, 0, -servo.face])).cut(k.union([-1, 1].map((s) => k.box(2.2, 3.6, 10, { at: [s * 8.4, 28.6, -1] }))));
  const bar = (x, thick, points, round) => k.plate(points, thick, { plane: 'YZ', origin: [x, 0, 0], round }), tieHoles = (x, z, edge) => k.box(12, 2.2, 3.6, { at: [x, edge - 5.4, z - 1.8] });
  const linkT = 5, upperArm = bar(faceX, linkT, [[-12, -19], [12, -19], [12, upper + 25], [-12, upper + 25]], 7).cut(place(horn.seat(), [x0, 0, 0], turned)).cut(place(servo.slot(linkT), [elbowX, 0, upper], facing)).cut(bar(faceX - 1, linkT + 2, [[-6, 22], [6, 22], [6, upper - 20], [-6, upper - 20]], 4)).cut(tieHoles(faceX, 14, 13)).cut(tieHoles(faceX, upper - 15, 13));
  const gripX = foreX - servo.mount, jawX = gripX + servo.face, sideways = [0, 90, 0], wide = jawX + linkT - (foreX - linkT), tip = fore + 48;
  const forearm = bar(foreX - linkT, linkT, [[-10, -19], [10, -19], [10, fore - 14], [14, fore - 10], [14, fore + 11], [-10, fore + 11], [-10, tip], [-18, tip], [-25, fore + 11], [-25, fore - 10], [-10, fore - 20]], 1.5).fuse(k.box(wide, 4, 28, { at: [foreX - linkT + wide / 2, -12, tip - 28] }).chamfer(1.4, (e) => e.inPlane('XY', tip)))
    .cut(place(horn.seat(), [elbowX, 0, 0], facing)).cut(place(servo.slot(linkT), [gripX, 0, fore], sideways)).cut(tieHoles(foreX - linkT / 2, 34, 11)).cut(tieHoles(foreX - linkT / 2, -11, 11)).cut(k.union([0, 1, 2, 3].map((i) => k.box(40, 1, 1.4, { at: [foreX + 8, -10, tip - 24 + i * 6] }))));
  const jaw = bar(jawX, linkT, [[-6, -19], [6, -19], [6, 30], [-2, 48], [-9, 48], [-9, 20], [-6, 16]], 1.5).fuse(k.box(wide, 4, 28, { at: [foreX - linkT + wide / 2, -7.4, 20] }).chamfer(1.4, (e) => e.inPlane('XY', 48))).cut(place(horn.seat(), [gripX - 0, 0, 0], sideways.map((v, i) => (i === 0 ? 0 : v))).rotate(90, [0, 0, 0], [1, 0, 0])).cut(k.union([0, 1, 2, 3].map((i) => k.box(40, 1, 1.4, { at: [foreX + 8, -9.4, 24 + i * 6] }))));

  /* ---- where everything stands at rest ---- */
  const lean = -15, reach = 100, open = 24, S = turretZ + stand, rad = Math.PI / 180, elbow = [0, turnY - upper * Math.sin(lean * rad), S + upper * Math.cos(lean * rad)], wrist = [0, elbow[1] - fore * Math.sin(reach * rad), elbow[2] + fore * Math.cos(reach * rad)];
  const screw = (size, o) => k.screw(size, { tapping: true, ...o }), own = { comesWith: servo.buy }, hornScrew = { ...k.screw('2x4', { ...own, bites: true }), label: 'Horn screw', at: [0, 0, horn.face + horn.thick] };
  const screws = (on) => ({ ...screw('2x8', own), on, placements: servo.screws.map((p) => ({ at: p })) });
  return {
    setting: 'workshop', desk: {
      things: ['screwdriver', 'cookie'],
      books: [['A Farewell to Arm', 'Ernest Servoway'], ['Give Me a Hand', 'Some assembly required'], ['Can You Pass the Salt?', 'Four servos, one job']],
      stickies: ['Need a hand? I am one', 'Do NOT teach it to press Print'],
    },
    title: 'Desk robot arm', about: 'Four servos, one plug, and every wire that joins them',
    parts: {
      base: { shape: base, material: 'PLA', color: '#2b3a42', make: 'print', label: 'Base' },
      lid: { shape: lid, material: 'PLA', color: '#f1ede4', make: 'print', label: 'Lid' },
      turret: { shape: turret, at: [0, turnY, turretZ], material: 'PLA', color: '#e8743b', make: 'print', label: 'Turret' },
      upper: { shape: upperArm, at: [0, turnY, S], rotate: [lean, 0, 0], printRotate: [0, 90, 0], material: 'PLA', color: '#f1ede4', make: 'print', label: 'Upper arm' },
      forearm: { shape: forearm, at: elbow, rotate: [reach, 0, 0], printRotate: [0, -90, 0], material: 'PLA', color: '#e8743b', make: 'print', label: 'Forearm' },
      jaw: { shape: jaw, at: wrist, rotate: [reach - open, 0, 0], printRotate: [0, 90, 0], material: 'PLA', color: '#f1ede4', make: 'print', label: 'Moving jaw' },
      turnServo: { ...servo, label: 'Turning servo', at: [0, turnY, servoZ] },
      shoulderServo: { ...servo, label: 'Shoulder servo', on: 'turret', at: [x0, 0, stand], rotate: turned },
      elbowServo: { ...servo, label: 'Elbow servo', on: 'upper', at: [elbowX, 0, upper], rotate: facing },
      gripServo: { ...servo, label: 'Gripper servo', on: 'forearm', at: [gripX, 0, fore], rotate: sideways },
      turnHorn: { ...horn, on: 'turret', at: [0, 0, -servo.face] },
      shoulderHorn: { ...horn, on: 'upper', at: [x0, 0, 0], rotate: turned },
      elbowHorn: { ...horn, on: 'forearm', at: [elbowX, 0, 0], rotate: facing },
      gripHorn: { ...horn, on: 'jaw', at: [gripX, 0, 0], rotate: [90, 0, 90] },
      turnScrew: screws('turnServo'), shoulderScrew: screws('shoulderServo'), elbowScrew: screws('elbowServo'), gripScrew: screws('gripServo'),
      turnHornScrew: { ...hornScrew, on: 'turnHorn' }, shoulderHornScrew: { ...hornScrew, on: 'shoulderHorn' }, elbowHornScrew: { ...hornScrew, on: 'elbowHorn' }, gripHornScrew: { ...hornScrew, on: 'gripHorn' },
      driver: { ...driver, at: drvAt }, esp: { ...esp, at: espAt },
      boardScrew: { ...screw('2x6'), label: 'Board screw', placements: seats.map(([x, y]) => ({ at: [x, y, wall + 6.6] })) },
      jack: { ...jack, at: jackAt, rotate: [-90, 0, 0] }, jackNut: { ...jack.nut(wall), on: 'jack' }, rocker: { ...rocker, at: swAt, rotate: [0, -90, 0] }, cap: { ...cap, at: capAt, rotate: [0, 90, 0] },
      lidScrew: { ...screw('3x12'), label: 'Lid screw', placements: corners.map(([x, y]) => ({ at: [x, y, top] })) },
      foot: { shape: k.cylinder(12, 2.5).chamfer(0.6, (e) => e.inPlane('XY', 0)), material: 'Rubber', color: '#2b2f31', make: 'buy', buy: 'Stick-on rubber foot, 12 mm', label: 'Foot', placements: corners.map(([x, y]) => ({ at: [x * 0.9, midY + (y - midY) * 0.9, -2.5] })) },
    },
    guides: {
      slot: { at: [0, slotY, under + 1], out: [0, 1, 0], along: [0, 0, -1] },
      turretTie: { on: 'turret', at: [0, 28.6, plateT + 1], out: [0, 0, 1], along: [0, 1, 0], tie: true, grip: plateT },
      lowTie: { on: 'upper', at: [faceX + linkT / 2, 12.8, 14], out: [0, 1, 0], along: [0, 0, -1], tie: true, grip: 5.6 },
      highTie: { on: 'upper', at: [faceX + linkT / 2, 12.8, upper - 15], out: [0, 1, 0], along: [0, 0, -1], tie: true, grip: 5.6 },
      foreTie: { on: 'forearm', at: [foreX - linkT / 2, 10.8, 34], out: [0, 1, 0], along: [0, 0, -1], tie: true, grip: 5.6 },
      elbowTie: { on: 'forearm', at: [foreX - linkT / 2, 10.8, -11], out: [0, 1, 0], along: [0, 0, -1], tie: true, grip: 5.6 },
    },
    wires: {
      supply: { label: '5 V supply', from: { at: [-58, back + 95, 4], out: [1, 0, 0], label: '5 V, 5 A supply' }, to: 'jack.front', sheath: 3.4, buy: 'Plug-in power supply, 5 V 5 A, 5.5 x 2.1 mm plug, middle positive' },
      plus: { label: 'Socket to switch', from: 'jack.back', to: 'rocker.in', pins: { '+': 'IN' } },
      switched: { label: 'Switch to driver', from: 'rocker.out', to: 'driver.power', pins: { OUT: 'V+' }, colors: ['#cf3b2c'] },
      minus: { label: 'Socket to driver', from: 'jack.back', to: 'driver.power', pins: { '-': 'GND' } },
      steady: { label: 'Capacitor legs', from: 'cap.legs', to: 'driver.power', pins: { '+': 'V+', '-': 'GND' }, legs: true, gauge: 0.7, colors: ['#c9ced0', '#c9ced0'], buy: 'included' },
      signals: { label: 'Board to driver', from: 'esp.right', to: 'driver.i2c', pins: { '3V3': 'VCC', GND: 'GND', D21: 'SDA', D22: 'SCL' } },
      boardPower: { label: 'Power for the board', from: 'driver.i2c', to: 'esp.left', pins: { 'V+': 'VIN' } },
      turn: { label: 'Turning servo lead', from: 'turnServo.lead', to: 'driver.ch0' },
      shoulder: { label: 'Shoulder servo lead', from: 'shoulderServo.lead', to: 'driver.ch1', via: [{ on: 'turret', at: [x0 + 5, 15, plateT + 5], out: [0, 0, 1] }, 'turretTie', 'slot'] },
      elbow: { label: 'Elbow servo lead', from: 'elbowServo.lead', to: 'driver.ch2', via: ['highTie', 'lowTie', 'turretTie', 'slot'] },
      grip: { label: 'Gripper servo lead', from: 'gripServo.lead', to: 'driver.ch3', via: ['foreTie', 'elbowTie', 'highTie', 'lowTie', 'turretTie', 'slot'] },
    },
    joints: {
      turn: { type: 'hinge', label: 'Turn', moves: ['turret', 'turnHorn', 'turnHornScrew', 'shoulderServo', 'shoulderScrew'], at: [0, turnY, turretZ], axis: [0, 0, 1], range: [-70, 70], friction: 60 },
      shoulder: { type: 'hinge', label: 'Shoulder', on: 'turn', moves: ['upper', 'shoulderHorn', 'shoulderHornScrew', 'elbowServo', 'elbowScrew'], at: [0, turnY, S], axis: [1, 0, 0], range: [-15, 45], friction: 60 },
      elbow: { type: 'hinge', label: 'Elbow', on: 'shoulder', moves: ['forearm', 'elbowHorn', 'elbowHornScrew', 'gripServo', 'gripScrew'], at: elbow, axis: [1, 0, 0], range: [-60, 15], friction: 60 },
      grip: { type: 'hinge', label: 'Gripper', on: 'elbow', moves: ['jaw', 'gripHorn', 'gripHornScrew'], at: wrist, axis: [-1, 0, 0], range: [-open, 40], friction: 40 },
    },
    scenes: {
      work: { title: 'Move it', about: 'On a desk, with its servos holding', place: 'desk', props: [{ id: 'cube', shape: 'box', size: [16, 16, 16], mass: 5, at: [95, -70, 8], color: '#3f7fc4' }, { id: 'mug', shape: 'cylinder', size: [80, 95], mass: 320, at: [-150, 10, 47.5], look: 'mug' }],
        actions: [{ label: 'Turn', part: 'turret', drive: { turn: { to: 60 } } }, { label: 'Reach', part: 'upper', drive: { shoulder: { to: 35 }, elbow: { to: 8 } } }, { label: 'Grip', part: 'jaw', drive: { grip: { to: -20 } } }, { label: 'Back to rest', part: 'forearm', drive: { turn: { to: 0 }, shoulder: { to: 0 }, elbow: { to: 0 }, grip: { to: 0 } } }], expect: [{ body: 'base', maxTilt: 2 }], seconds: 3 },
      far: { title: 'Reaching out with 50 g', about: 'Shoulder forward, arm out', place: 'desk', start: { shoulder: 45, elbow: -45 }, push: [{ part: 'forearm', at: [0, elbow[1] - fore - 20, elbow[2] - 20], force: [0, 0, -0.5], from: 0.5, to: 2.5 }], expect: [{ body: 'base', maxTilt: 2 }], seconds: 3 },
    },
    tests: { lift: { title: '100 g at the fingertips', part: 'forearm', fix: { near: [foreX, 0, 0], radius: 12 }, loads: [{ at: { near: [foreX + 8, -12, tip - 8], radius: 9 }, kg: 0.1 }], margin: 3, maxBend: 2, infill: 0.6, assumes: 'About three times what the arm is meant to lift' } },
    view: [1.1, -1.25, 0.6],
    plan: {
      supplies: [{ item: 'USB cable for the ESP32', count: 1, note: 'to load its program; must carry data' }],
      steps: [
        { title: 'Screw in the boards', join: 'screw', text: 'Driver at the back with its screw terminal facing the socket, ESP32 at the front with USB at the opening. Stop when the screws touch.', view: [0.3, -0.7, 1], show: ['base'], add: ['driver', 'esp', 'boardScrew'] },
        { title: 'Fit the power socket', join: { with: 'screw', tool: 'wrench' }, text: 'Push it through the back wall and tighten its nut.', view: [-0.5, 1.1, 0.8], add: ['jack', 'jackNut'] },
        { title: 'Click in the switch and capacitor', join: 'snap', text: 'The switch goes in from outside. The capacitor sits in the two cradles, legs towards the terminal.', view: [-0.9, -0.4, 1], add: ['rocker', 'cap'] },
        { title: 'Wire the power', text: 'Red goes through the switch. The striped leg of the capacitor is minus. Before anything else is plugged in, check with a multimeter that the terminal reads 5 V the right way round, then unplug it again.', view: [-0.5, -0.6, 1.2], wire: ['plus', 'switched', 'minus', 'steady'] },
        { title: 'Wire the controller', text: 'Follow the pin names printed on both boards. Do not have USB and the 5 V supply on at the same time.', view: [-0.4, -0.8, 1.2], wire: ['signals', 'boardPower'] },
        { title: 'Screw the turning servo into the lid', join: 'screw', text: 'Lead first, through the notch. Then set all four servos to their middle with a test program, before any horn goes on.', add: ['lid', 'turnServo', 'turnScrew'] },
        { title: 'Put on the turret', join: 'screw', text: 'Press the horn into its seat, set the turret facing forward, and drive the small screw down through the middle.', add: ['turnHorn', 'turret', 'turnHornScrew'] },
        { title: 'Fit the shoulder servo', join: 'screw', text: 'Lead first, pointing down.', add: ['shoulderServo', 'shoulderScrew'] },
        { title: 'Fit the elbow servo to the upper arm', join: 'screw', text: 'Do this on the bench: the lead points down the arm.', view: [-1.2, -0.7, 0.5], add: ['upper', 'elbowServo', 'elbowScrew'] },
        { title: 'Join the shoulder', join: 'screw', text: 'With the servo in its middle, lean the arm slightly back, press it on and drive the screw.', add: ['shoulderHorn', 'shoulderHornScrew'] },
        { title: 'Add the forearm', join: 'screw', text: 'Servo in its middle, forearm level.', view: [-1.2, -0.7, 0.5], add: ['elbowHorn', 'forearm', 'elbowHornScrew'] },
        { title: 'Fit the gripper servo', join: 'screw', text: 'The lead comes out on top.', add: ['gripServo', 'gripScrew'] },
        { title: 'Add the moving jaw', join: 'screw', text: 'Half open, with the servo in its middle.', add: ['gripHorn', 'jaw', 'gripHornScrew'] },
        { title: 'Plug in the servos', text: 'Lift the lid a little. Feed the leads through the slot and onto channels 0 to 3, brown to GND. Leave the loops at the shoulder and elbow: they are the slack each joint needs. Swing every joint by hand before you pull the ties tight.', view: [0.9, 1, 0.75], seeThrough: ['lid', 'turret'], wire: ['turn', 'shoulder', 'elbow', 'grip'] },
        { title: 'Close the lid', join: 'screw', text: 'Check that no cable is trapped.', add: ['lidScrew'] },
        { title: 'Stick on the feet', up: '-z', text: 'One under each corner.', add: ['foot'] },
        { title: 'Plug in the supply', text: 'Switch off first. Keep fingers clear: the arm jumps to its start position when it powers up.', view: [-0.8, 1.1, 0.7], wire: ['supply'] },
      ],
    },
    risks: ['Fingers can be pinched when the arm powers up', 'A reversed or higher supply voltage destroys the servos and board'],
  };
};
