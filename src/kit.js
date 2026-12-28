// Common bought electronics as ready-made parts: shape, ports, what they draw or give, and the holes they need.
// Typical sizes from sellers' listings. They vary, so every one is marked nominal and the build says to measure.
const SERVOS = {
  SG90: { name: 'SG90 micro servo', w: 12.2, l: 22.8, back: 16.7, case: 22.7, flange: [15.9, 2.5], ears: 32.2, holes: [27.8, 0], hole: 2, boss: [11.8, 27], shaft: [4.8, 30.5], horn: [29.2, 1.5], lead: 250, amps: 0.65, volts: [4.8, 6], grams: 9, color: '#3d6fa8', out: 4 },
  MG90S: { name: 'MG90S metal-gear micro servo', w: 12.2, l: 22.8, back: 16.7, case: 22.7, flange: [18.5, 2.5], ears: 32.1, holes: [27.8, 0], hole: 2, boss: [11.6, 28.4], shaft: [4.8, 32], horn: [31, 1.5], lead: 250, amps: 0.8, volts: [4.8, 6], grams: 13.4, color: '#39434a', out: 4 },
  MG996R: { name: 'MG996R standard servo', w: 19.7, l: 40.7, back: 30.4, case: 36.6, flange: [26.6, 2.5], ears: 54, holes: [49.5, 10], hole: 4.4, boss: [14, 38.6], shaft: [5.9, 42.4], horn: [41, 2.2], lead: 300, amps: 2.5, volts: [4.8, 7.2], grams: 55, color: '#2b3033', out: 6 },
};
const NUTS = { 2: [4, 1.6, 1.2], 2.5: [5, 2, 1.6], 3: [5.5, 2.4, 1.8], 4: [7, 3.2, 2.2], 5: [8, 4.7, 2.7], 6: [10, 5.2, 3.2], 8: [13, 6.8, 4] }; // across the flats, height of a hex one, of a square one
const V = { name: 'Electronics', density: 1.5, E: 3000, nu: 0.35, strength: 40, color: '#2b3133' };

export function electronics(R, k) {
  const servoOf = (name) => { const s = SERVOS[String(name ?? 'MG90S').toUpperCase()]; if (!s) throw new Error(`k.servo knows ${Object.keys(SERVOS).join(', ')}, not "${name}". Model any other one yourself, with ports.`); return s; };
  const pins = (list, z, tall) => { let d = null; for (const [x, y] of list) { const q = R.drawRectangle(0.64, 0.64).translate(x, y); d = d ? d.fuse(q) : q; } return d.sketchOnPlane('XY', z).extrude(tall); };
  const board = (w, h, holes, hole, round = 1.5) => { let b = k.box(w, h, 1.6, { round }); for (const [x, y] of holes) b = b.cut(k.cylinder(hole, 4, { at: [x, y, -1] })); return b; }, four = (x, y) => [[-x / 2, -y / 2], [x / 2, -y / 2], [x / 2, y / 2], [-x / 2, y / 2]];
  const row = (n, x0, y) => Array.from({ length: n }, (_, i) => [x0 + i * 2.54, y]);
  /** Shaft up, on the Z axis; case from z = 0; the end with the lead faces +Y. mount: underside of its ears. face: where the horn's arm meets the next part. */
  const servo = (name) => {
    const s = servoOf(name), mid = (s.l / 2 - s.back), [fz, ft] = s.flange, places = s.holes[1] ? four(s.holes[1], s.holes[0]) : [[0, -s.holes[0] / 2], [0, s.holes[0] / 2]];
    let ears = k.box(s.w, s.ears, ft, { at: [0, mid, fz], round: 1 }); for (const [x, y] of places) ears = ears.cut(k.cylinder(s.hole, ft + 2, { at: [x, y + mid, fz - 1] }));
    const shape = k.box(s.w, s.l, s.case, { at: [0, mid, 0], round: 0.8 }).fuse(ears).fuse(k.cylinder(s.boss[0], s.boss[1] - s.case + 1, { at: [0, 0, s.case - 1] })).fuse(k.cylinder(s.shaft[0], s.shaft[1] - s.boss[1] + 1, { at: [0, 0, s.boss[1] - 1] })).fuse(k.box(4.6, 1.6, 3, { at: [0, s.l - s.back + 0.6, s.out - 1.5] }));
    return { shape, make: 'buy', buy: s.name, label: s.name.split(' ')[0] + ' servo', color: s.color, material: { ...V, name: 'Servo', density: s.grams / (s.w * s.l * s.case * 1.08) * 1000 }, nominal: true,
      ports: { lead: { at: [0, s.l - s.back + 1.4, s.out], out: [0, 1, 0], across: [1, 0, 0], pins: ['GND', 'V+', 'SIG'], plug: 'none', tail: s.lead, label: 'lead' } }, takes: { 'V+': { volts: s.volts, amps: s.amps } },
      mount: fz, face: s.horn[0], screws: places.map(([x, y]) => [x, y + mid, fz + ft]), pilot: s.hole * 0.8,
      /** Cut this from a plate whose face touches the ears' underside: the case goes through, its lead first by the side notch, and screws hold it. */
      slot: (thick, gap = 0.4) => places.reduce((a, [x, y]) => a.fuse(k.cylinder(s.hole * 0.8, thick + 0.2, { at: [x, y + mid, fz - thick - 0.1] })), k.box(s.w + gap, s.l + gap, thick + 0.2, { at: [0, mid, fz - thick - 0.1] }).fuse(k.box(2.4, 5, thick + 0.2, { at: [(s.w + gap) / 2 + 1.1, s.l - s.back - 2.3, fz - thick - 0.1] }))) };
  };
  /** The two-armed horn, in the servo's own axes: put it `on` the servo. */
  const horn = (name) => {
    const s = servoOf(name), big = s.w > 15, r = big ? 18 : 15.5, wide = big ? 9 : 5.6, hub = big ? 9 : 7, z = s.horn[0], t = s.horn[1], arm = (g) => R.drawRoundedRectangle(wide - 1.2 + g, 2 * r + g, (wide - 1.2 + g) / 2 - 0.01).fuse(R.drawCircle((hub + g) / 2));
    return { shape: arm(0).sketchOnPlane('XY', z).extrude(t).fuse(k.cylinder(hub, z - s.boss[1] - 0.2 + 0.1, { at: [0, 0, s.boss[1] + 0.2] })).cut(k.cylinder(s.shaft[0], s.shaft[1] - s.boss[1], { at: [0, 0, s.boss[1]] })).cut(k.cylinder(2.2, 20, { at: [0, 0, s.boss[1]] })), make: 'buy', buy: `${s.name} horn`, comesWith: s.name, label: 'Servo horn', color: '#eef0ec', material: 'Generic', nominal: true, face: z, thick: t,
      /** Cut this from the next part, whose near face is at `face`: a snug seat for the arms, and a hole for the centre screw. */
      seat: (through = 12, gap = 0.3) => arm(gap).sketchOnPlane('XY', z - 0.1).extrude(t + 0.25).fuse(k.cylinder(big ? 7 : 5.2, through, { at: [0, 0, z] })) };
  };
  const BOARDS = {
    PCA9685() {
      const xs = Array.from({ length: 16 }, (_, i) => -23.4 + i * 2.54 + Math.floor(i / 4) * 2.6), y0 = -10.8, ports = {}, spots = four(55.9, 19.05); let b = board(62.5, 25.4, spots, 2.5);
      for (let g = 0; g < 4; g++) b = b.fuse(k.box(10.1, 7.6, 2.5, { at: [(xs[g * 4] + xs[g * 4 + 3]) / 2, y0 + 2.54, 1.5] })); b = b.fuse(pins(xs.flatMap((x) => [0, 1, 2].map((r) => [x, y0 + r * 2.54])), 3.9, 6));
      for (const s of [-1, 1]) b = b.fuse(k.box(2.5, 15.2, 2.5, { at: [s * 29.6, 0, 1.5] })).fuse(pins(Array.from({ length: 6 }, (_, i) => [s * 29.6, 6.35 - i * 2.54]), 3.9, 6)); b = b.fuse(k.box(8, 7.4, 8.6, { at: [0, 8.6, 1.5] }).cut(k.box(2.6, 4, 2.6, { at: [-1.9, 11.4, 2.6] })).cut(k.box(2.6, 4, 2.6, { at: [1.9, 11.4, 2.6] })).cut(k.cylinder(2.6, 2, { at: [-1.9, 8.6, 9] })).cut(k.cylinder(2.6, 2, { at: [1.9, 8.6, 9] }))).fuse(k.box(9.5, 4.4, 1.1, { at: [14, 4.6, 1.5] })); for (const x of [-1.9, 1.9]) b = b.cut(k.box(2.4, 0.5, 0.7, { at: [x, 8.6, 8.4] }));
      xs.forEach((x, i) => { ports[`ch${i}`] = { at: [x, y0 + 2.54, 4.2], out: [0, 0, 1], across: [0, 1, 0], pins: ['GND', 'V+', `PWM${i}`], optional: true, label: `channel ${i}` }; });
      const bus = ['GND', 'OE', 'SCL', 'SDA', 'VCC', 'V+']; ports.i2c = { at: [-29.6, 0, 4.2], out: [0, 0, 1], across: [0, -1, 0], pins: bus, needs: ['GND', 'SCL', 'SDA', 'VCC'], label: 'control pins' }; ports.chain = { at: [29.6, 0, 4.2], out: [0, 0, 1], across: [0, -1, 0], pins: bus, optional: true, label: 'pins to the next board' };
      ports.power = { at: [0, 12.2, 4], out: [0, 1, 0], across: [1, 0, 0], pins: ['V+', 'GND'], plug: 'ferrule', fix: 'screw', pitch: 3.8, drive: { at: [0, 8.6, 8.4], out: up, d: 2.6 }, label: 'power terminal', carries: 8 };
      return { shape: b, buy: 'PCA9685 16-channel servo driver board', label: 'Servo driver', color: '#24557a', ports, takes: { VCC: { volts: [3, 5.5], amps: 0.02 } }, holes: spots, hole: 2.5 };
    },
    ESP32() {
      const spots = four(47, 23.5), L = ['VIN', 'GND', 'D13', 'D12', 'D14', 'D27', 'D26', 'D25', 'D33', 'D32', 'D35', 'D34', 'VN', 'VP', 'EN'], Q = ['3V3', 'GND', 'D15', 'D2', 'D4', 'RX2', 'TX2', 'D5', 'D18', 'D19', 'D21', 'RX0', 'TX0', 'D22', 'D23'], x0 = -17.8; let b = board(51.8, 28.3, spots, 2.8);
      for (const y of [-12.7, 12.7]) b = b.fuse(k.box(38.1, 2.5, 2.5, { at: [0, y, 1.5] })).fuse(pins(row(15, x0, y), 3.9, 6)); b = b.fuse(k.box(25.5, 18, 3.1, { at: [11.5, 0, 1.5] })).fuse(k.box(6, 7.6, 2.7, { at: [-24, 0, 1.5] })).fuse(k.box(4, 3.4, 1.8, { at: [-17, 6.5, 1.5] })).fuse(k.box(4, 3.4, 1.8, { at: [-17, -6.5, 1.5] }));
      return { shape: b, buy: 'ESP32 DevKit V1 board, 30 pins', label: 'ESP32 board', color: '#1f2628', takes: { VIN: { volts: [4.7, 12], amps: 0.5 } }, gives: { '3V3': { volts: 3.3, amps: 0.4 } }, holes: spots, hole: 2.8, ports: { left: { at: [0, -12.7, 4.2], out: [0, 0, 1], across: [1, 0, 0], pins: L, optional: true, label: 'VIN side' }, right: { at: [0, 12.7, 4.2], out: [0, 0, 1], across: [1, 0, 0], pins: Q, optional: true, label: '3V3 side' }, usb: { at: [-27, 0, 3], out: [-1, 0, 0], pins: ['USB'], plug: 'usb', optional: true, label: 'USB' } } };
    },
    NANO() {
      const spots = four(41.5, 15.6), L = ['D13', '3V3', 'REF', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', '5V', 'RST', 'GND', 'VIN'], Q = ['D12', 'D11', 'D10', 'D9', 'D8', 'D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'GND', 'RST', 'RX0', 'TX1'], x0 = -17.8; let b = board(43.2, 17.8, spots, 1.7);
      for (const y of [-7.62, 7.62]) b = b.fuse(k.box(38.1, 2.3, 2.5, { at: [0, y, 1.5] })).fuse(pins(row(15, x0, y), 3.9, 6)); b = b.fuse(k.box(9, 7.8, 3.8, { at: [-19, 0, 1.5] })).fuse(k.box(7, 7, 1, { at: [2, 0, 1.5] }));
      return { shape: b, buy: 'Arduino Nano, or a compatible board', label: 'Arduino Nano', color: '#1c6b75', takes: { '5V': { volts: [4.7, 5.3], amps: 0.2 } }, holes: spots, hole: 1.7, ports: { left: { at: [0, -7.62, 4.2], out: [0, 0, 1], across: [1, 0, 0], pins: L, optional: true, label: 'analogue side' }, right: { at: [0, 7.62, 4.2], out: [0, 0, 1], across: [1, 0, 0], pins: Q, optional: true, label: 'digital side' }, usb: { at: [-23.6, 0, 3.4], out: [-1, 0, 0], pins: ['USB'], plug: 'usb', optional: true, label: 'USB' } } };
    },
  };
  const up = [0, 0, 1];
  return {
    servo, horn,
    /** Flat, underside at z = 0, centred. holes: where the mounting screws go. */
    board(name) { const make = BOARDS[String(name).toUpperCase()]; if (!make) throw new Error(`k.board knows ${Object.keys(BOARDS).join(', ')}, not "${name}". Model any other one yourself, with ports.`); return { make: 'buy', material: { ...V, name: 'Circuit board', density: 1.9 }, nominal: true, ...make() }; },
    /** Panel power socket, 5.5 x 2.1 mm: the panel's outside face is z = 0, the body goes down. hole: 8 mm. */
    powerJack: ({ volts = 5, amps = 3, rated = 3 } = {}) => ({ shape: k.cylinder(11, 2).cut(k.cylinder(5.8, 3, { at: [0, 0, -0.5] })).fuse(k.tube(7.7, 5.8, 9.1, { at: [0, 0, -9] })).fuse(k.cylinder(7.7, 6, { at: [0, 0, -14] })).fuse(k.cylinder(2, 13, { at: [0, 0, -12] })).fuse(k.box(2.4, 0.6, 6, { at: [-2.2, 0, -19.5] })).fuse(k.box(2.4, 0.6, 6, { at: [2.2, 0, -19.5] })), make: 'buy', buy: `Panel-mount DC power socket, 5.5 x 2.1 mm, rated ${rated} A or more`, label: 'Power socket', color: '#23292b', material: 'Generic', nominal: true, hole: 8,
      /** Its nut, for the inside of a wall this thick: put it `on` the socket. */
      nut: (wall = 2.4) => ({ shape: R.drawPolysides(6.35, 6).sketchOnPlane('XY', -wall - 2.2).extrude(2.2).cut(k.cylinder(7.8, 5, { at: [0, 0, -wall - 4] })), make: 'buy', buy: 'Nut of the power socket', comesWith: 'the power socket', label: 'Socket nut', color: '#c3c9cc', material: 'Steel', nominal: true, drive: { at: [0, 0, -wall - 2.2], out: [0, 0, -1], dig: 5 } }), gives: { '+': { volts, amps } },
      ports: { back: { at: [0, 0, -18.6], out: [0, 0, -1], across: [1, 0, 0], pins: ['+', '-'], pitch: 4.4, plug: 'bare', fix: 'solder', carries: rated, label: 'solder tabs' }, front: { at: [0, 0, 1], out: [0, 0, 1], pins: ['+', '-'], plug: 'barrel', carries: rated, label: 'socket' } } }),
    /** Small rocker switch: panel face at z = 0. Cut hole [x, y]. */
    rocker: ({ rated = 6 } = {}) => ({ shape: k.box(21, 15, 2, { round: 1.5 }).fuse(k.box(18.8, 12.8, 13, { at: [0, 0, -12.5] })).fuse(k.plate([[-7.5, 1.5], [7.5, 1.5], [7.5, 5], [0, 2.6], [-7.5, 2.4]], 9.5, { plane: 'XZ', origin: [0, 4.75, 0] })).fuse(k.box(0.8, 4.8, 8, { at: [-3.5, 0, -20] })).fuse(k.box(0.8, 4.8, 8, { at: [3.5, 0, -20] })), make: 'buy', buy: `Rocker switch, on/off, 19 x 13 mm cut-out, rated ${rated} A or more`, label: 'Power switch', color: '#2b2f31', material: 'Generic', nominal: true, hole: [19.2, 13.2], bridges: [['IN', 'OUT']], toggle: true,
      ports: { in: { at: [-3.5, 0, -13.5], out: [0, 0, -1], across: [0, 1, 0], pins: ['IN'], plug: 'tab', carries: rated, label: 'in' }, out: { at: [3.5, 0, -13.5], out: [0, 0, -1], across: [0, 1, 0], pins: ['OUT'], plug: 'tab', carries: rated, label: 'out' } } }),
    /** Light-emitting diode with its resistor already in the lead, for 5 V. Flange on z = 0, dome up. hole: what it sits in. */
    led: ({ color = 'red', size = 5, lead = 200 } = {}) => { const tint = { red: '#ff1f12', amber: '#ffa62e', yellow: '#ffc21a', green: '#25e04a', blue: '#2a6bff', white: '#ffeeda' }[color]; if (!tint) throw new Error(`k.led comes in red, amber, yellow, green, blue or white, not "${color}".`); if (![3, 5].includes(size)) throw new Error('k.led is 3 or 5 mm.'); const tall = size === 5 ? 8.6 : 5.3;
      return { shape: k.cylinder(size + 0.8, 1).fuse(k.cylinder(size, tall - size / 2)).fuse(k.sphere(size, { at: [0, 0, tall - size / 2] })), make: 'buy', buy: `LED, ${size} mm, ${color}, ready-wired with a resistor for 5 V, ${lead} mm lead`, label: `${color[0].toUpperCase()}${color.slice(1)} LED`, color: color === 'white' ? '#f3f1ea' : tint, material: 'Generic', nominal: true, hole: size + 0.2, lamp: { color: tint, at: [0, 0, tall * 0.6], out: up },
        takes: { '+': { volts: [4, 5.5], amps: 0.02 } }, ports: { lead: { at: [0, 0, 0], out: [0, 0, -1], across: [1, 0, 0], pins: ['+', '-'], plug: 'none', tail: lead, label: 'lead' } } }; },
    /** Open holder for AA cells side by side, with a lead: its back on z = 0, cells up, lead at the +Y end. */
    batteryBox: ({ cells = 3, lead = 150 } = {}) => { const w = cells * 15.7, l = 58, h = 15; let b = k.box(w, l, h, { round: 2 }).cut(k.box(w - 3, l - 4, h, { at: [0, 0, 1.6] })); for (let i = 0; i < cells; i++) b = b.fuse(k.cylinder(14, 50, { at: [(i - (cells - 1) / 2) * 14.6, -25, 9], axis: [0, 1, 0] })).fuse(k.box(4, 58 - 3, 3, { at: [(i - (cells - 1) / 2) * 14.6, 0, 1.4] }));
      return { shape: b, make: 'buy', buy: `Battery holder for ${cells} AA cells, with leads`, label: 'Battery holder', color: '#2a2e31', material: { ...V, name: 'Batteries', density: 1.75 }, nominal: true, size: [w, l, h], gives: { '+': { volts: cells * 1.5, amps: 1 } }, ports: { lead: { at: [w / 2 - 5, l / 2, 4], out: [0, 1, 0], across: [1, 0, 0], pins: ['+', '-'], plug: 'none', tail: lead, label: 'lead' } } }; },
    /** Lever connector: every wire pushed into it is joined. Lies flat on z = 0, wires go in at the -Y side. */
    splice: (ways = 5) => { const w = ways * 5.6 + 2, at = (i) => (i - (ways - 1) / 2) * 5.6; let b = k.box(w, 18.6, 8.3, { round: 1 }); for (let i = 0; i < ways; i++) b = b.cut(k.cylinder(3, 6, { at: [at(i), -9.8, 3], axis: [0, 1, 0] })).cut(k.box(4.4, 12, 2, { at: [at(i), 2.4, 7.3] })).fuse(k.box(4, 11, 1.9, { at: [at(i), 2.4, 7] }));
      return { shape: b, make: 'buy', buy: `Lever wire connector, ${ways} ways, 0.2 to 4 mm²`, label: 'Wire connector', color: '#d9d6cc', material: 'Generic', nominal: true, size: [w, 18.6, 8.3], ports: Object.fromEntries(Array.from({ length: ways }, (_, i) => [`w${i + 1}`, { at: [at(i), -8, 3], out: [0, -1, 0], across: [1, 0, 0], pins: ['L'], plug: 'bare', optional: true, label: `way ${i + 1}` }])) }; },
    /** Standing capacitor that steadies the supply when servos start. Its own legs reach the terminal. */
    capacitor: ({ diameter = 10, height = 20, value = '1000 µF, 10 V or more' } = {}) => ({ shape: k.cylinder(diameter, height).chamfer(0.6), make: 'buy', buy: `Electrolytic capacitor, ${value}`, label: 'Capacitor', color: '#3a4a6b', material: 'Generic', nominal: true, ports: { legs: { at: [0, 0, 0], out: [0, 0, -1], across: [1, 0, 0], pins: ['+', '-'], plug: 'none', label: 'legs' } } }),
    /** Screw with its head on z = 0 and its shank down. size: 'M3x10'. */
    screw(size = 'M3x10', { comesWith, tapping = false, bites = tapping } = {}) { const m = /^M?(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)$/i.exec(size); if (!m) throw new Error(`k.screw takes a size such as 'M3x10', not "${size}".`); const d = +m[1], l = +m[2], head = d * 1.9, high = d * 0.65; return { shape: k.cylinder(head, high).chamfer(high * 0.3, (e) => e.inPlane('XY', high)).fuse(k.cylinder(d * 0.94, l, { at: [0, 0, -l] })).cut(k.box(head * 0.6, d * 0.24, high, { at: [0, 0, high * 0.45] })).cut(k.box(d * 0.24, head * 0.6, high, { at: [0, 0, high * 0.45] })), make: 'buy', buy: `${tapping ? 'Self-tapping screw' : 'Screw'}, ${d} x ${l} mm, cross head`, comesWith, bites, shank: { d, l }, label: `${d} x ${l} screw`, color: '#b4bcc0', material: 'Steel',
      /** Cut from the part under the head: the shank slides through. room: how deep the head sinks in. */
      through: ({ room = 0 } = {}) => { const t = k.cylinder(d + 0.4, l + 2, { at: [0, 0, -l - 1] }); return room ? t.fuse(k.cylinder(head + 0.8, room + 0.1)) : t; },
      /** Cut from the part it bites into, a little deeper than it reaches. */
      grip: () => k.cylinder(d * 0.85, l + 1.1, { at: [0, 0, -l - 1] }) }; },
    /** Nut standing on z = 0. Hex, or square. */
    nut(size = 'M3', { square = false } = {}) { const n = NUTS[/^M?(\d+(?:\.\d+)?)$/i.exec(size)?.[1]]; if (!n) throw new Error(`k.nut knows ${Object.keys(NUTS).map((q) => `M${q}`).join(', ')}, not "${size}".`); const d = parseFloat(String(size).replace(/^M/i, '')), [wide, hex, flat] = n, high = square ? flat : hex, form = (w, sq) => (sq ? R.drawRectangle(w, w) : R.drawPolysides(w / Math.sqrt(3), 6)).sketchOnPlane('XY');
      return { shape: form(wide, square).extrude(high).cut(k.cylinder(d, high + 2, { at: [0, 0, -1] })), make: 'buy', buy: `${square ? 'Square' : 'Hex'} nut, M${d}`, label: `M${d} nut`, color: '#b4bcc0', material: 'Steel', drive: { at: [0, 0, high], out: [0, 0, 1] },
        /** Its seat, open at the top: cut it where the nut sits. any: takes a hex or a square one, and neither can turn. */
        pocket: ({ depth = high + 0.3, any = false, gap = 0.3 } = {}) => (any ? form(wide + gap, true).extrude(Math.max(depth, hex + 0.3)).fuse(form(wide + gap, false).extrude(Math.max(depth, hex + 0.3))) : form(wide + gap, square).extrude(depth)) }; },
    /** Brass insert melted into a print, its rim on z = 0, body below. hole and length come from its own data sheet. */
    insert({ size = 'M3', hole, length } = {}) { const d = parseFloat(String(size).replace(/^M/i, '')); if (!(hole > d && length > 0)) throw new Error("k.insert needs { size: 'M3', hole, length }: the hole and length on its data sheet. They differ between makers, so ask which one they have.");
      return { shape: k.tube(hole, d, length, { at: [0, 0, -length] }), make: 'buy', buy: `Heat-set insert, M${d} x ${length} mm, for a ${hole} mm hole`, label: `M${d} insert`, color: '#c9a24a', material: 'Brass', wall: 1.6,
        /** Cut this for it. beyond: how much further a long screw may reach. */
        pocket: ({ beyond = 0 } = {}) => { const t = k.cylinder(hole, length + 0.6, { at: [0, 0, -length - 0.5] }).fuse(k.lathe([[0, 0.1], [hole / 2 + 0.6, 0.1], [hole / 2, -0.5], [0, -0.5]])); return beyond ? t.fuse(k.cylinder(d + 0.4, beyond + 0.6, { at: [0, 0, -length - 0.5 - beyond] })) : t; } }; },
  };
}
