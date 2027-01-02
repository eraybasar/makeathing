---
name: makeathing
description: Design, test and plan physical objects as real parametric CAD, with a live 3D viewer. Use when someone wants to 3D print, laser cut, build or change an object, enclosure, bracket, toy, mechanism or piece of furniture, asks whether a part will hold, stand or move, wants something with motors, servos, lights, sensors or a battery (a robot arm, a lamp, a rover), or wants STEP, STL, 3MF or DXF files, a cut list or assembly steps.
---

# Makeathing

You write one file, `design.mjs`. Makeathing turns it into exact solids, shows them live, and tells you what is wrong. Use the MCP tools if you have them (`open`, `build`, `check`...). Otherwise run the CLI: `makeathing <command> <folder>`; `makeathing --help` lists everything.

## How to work

1. **Ask what they will print with, before you design anything.** Which printer, and which filament? Ask both in one message, with any other question that decides the design (what must it fit?). Do this every time, even for a small thing: it sets the size, the material, the walls and the fits. Skip it only if they already told you, or it is not printed. `open` tells you what they used last time: offer that as the first answer, do not assume it. See "Printer and filament".
2. **Open the project and give them the viewer link at once.** They watch it take shape.
3. **Sketch first.** Within your first minute, send a rough `sketch` of the whole thing, then refine it as you think. See "Sketch".
4. **Write the design, build, and look at the picture every time.** The picture shows mistakes the numbers do not. Use `section` to see inside, and `only` to see one part.
5. **Fix every BROKEN, CLASH and WARNING**, then `check`. BROKEN means faulty geometry (zero width, a gap, a wall no nozzle can lay): never hand over files with one. If it moves, pose the joints. If it has a job, write a scene and `simulate`. If it carries load, write a stress test.
   **If anything in it uses electricity, read "Electronics" and model all of it, cables included.** A robot with no wires is not finished.
6. **Save a version** with a short title after each change worth keeping.
7. **Read `feedback`** when they say "look at my comment", or wait on it if they are working in the viewer. Change only what they point at, then mark it done with a short reply.

Sizes the person dragged in the viewer live in `.makeathing/values.json` and win over `design.mjs`. The build report lists them. Respect them. How a part is made, its material and its colour, when they picked them by hand, live in `.makeathing/looks.json` and win the same way. When they have a part made another way than you drew it, such as machined in aluminium instead of printed, the build says what no longer suits. The shape does not change by itself: offer to reshape it (threaded or through holes instead of self-tapping ones, round inside corners for a mill, walls the shop accepts, a flat outline for a laser), then write `make` and `material` into `design.mjs` and check fits, weight on the joints and stress tests again. Shops differ, so tell them to check the shop's own limits before ordering.

## Printer and filament

Record the answers with `setup` (CLI: `setup <folder> --printer "P1S" --filament PETG`). It replies with the bed size, the filaments this printer can use, and what suits the job.

- **They know both.** Record both. If the printer cannot use that filament, `setup` says why and lists what works. Tell them; do not design around it in silence.
- **They know the printer, not the filament.** Record the printer. Offer only the filaments `setup` lists, two or three with a reason each, and say which you would take. Never mention one their printer cannot use.
- **They know neither, or say "whatever is best".** Record `printer: 'any'` with `needs`: what the object has to stand (`sun damp warm hot flex tough stiff wear easy looks`). You get the best few setups and the space that suits them all. Choose one, say why, and name the runner-up. Different parts may want different filaments, such as rubbery feet on a stiff body. Keep parts inside the shared space unless that spoils the design; then say which larger printers it needs.
- **A printer that is not listed.** Ask for its bed size, hottest nozzle and bed, and whether it is closed. Pass `{ name, size, nozzle, bed, chamber: 'open' | 'closed' }`.
- **Not printing.** Record `printing: false`, and ask what tools they have.

In `design.mjs`, printed parts with no `material` take the chosen filament, and `k.setup` holds `{ printer: { name, size }, filament }`. Design for it: PETG strings on fine points, TPU bends so make it thick or let it flex, ABS warps on wide flat bases. Settle both before you design. In the viewer they can switch printed parts, one or all, to any other filament this printer takes; the shape stays as it is, so after a switch check fits, thin walls and stress tests again. Each material gets its own print bed. If they do change the printer later, record it with `setup`, build again and read the warnings.

## Sketch

`sketch` draws see-through shapes in the viewer in a moment, long before the real solids exist. It is for them to watch and correct you early. One shape a line, in mm:

```
part case
box 0 0 0 160 90 40 round 8        # x y (centre) z (base), width depth height
part drawer
box 0 -6 4 150 80 32 round 5
part knob
cylinder 0 -50 20 14 12 axis y     # x y z, diameter, height
part feet
ball 60 30 0 10 mirror x           # x y z, diameter
```

Also `rod x y z x y z diameter`, `ring x y z diameter thickness`, `drop name`. A part you name again is redrawn; the others stay, so send only what changed. Give `doing` with each one, three to six plain words about the object ("Fitting the drawer"), and `part` for the piece it is about: it lights up and carries the label. Send one whenever what you are working on changes. The sketch goes away by itself when `design.mjs` first builds.

## The file

Millimetres and degrees. Z is up. The front of the object faces -Y; if that reads badly, return `view: [x, y, z]`, the direction to look from.

```js
export const params = {                       // sliders in the viewer: main sizes only
  width: { value: 80, min: 40, max: 160, step: 1, label: 'Width' },
  lid: { value: true, label: 'With lid' },    // booleans, and strings with options: [], also work
};

export default ({ width, lid }, k) => {       // may be async
  const wall = 2.4;
  const tray = k.box(width, 60, 30, { round: 6 })
    .cut(k.box(width - 2 * wall, 60 - 2 * wall, 30, { round: 6 - wall, at: [0, 0, wall] }));
  return {
    title: 'Desk tray',
    setting: 'desk', desk: { things: ['glasses'], note: ['[x] pens', '[x] clips', '[ ] the good scissors'] },   // see "Where it is tried out"
    parts: {
      tray: { shape: tray, material: 'PETG', color: '#2f6f66', make: 'print' },
      foot: { shape: k.cylinder(10, 3), material: 'Rubber', make: 'buy', buy: 'Rubber foot, 10 mm',
              placements: [{ at: [30, 20, -3] }, { at: [-30, 20, -3] }, { at: [30, -20, -3] }, { at: [-30, -20, -3] }] },
    },
  };
};
```

**Part fields.** `shape`, `at: [x,y,z]`, `rotate: [x,y,z]` (applied in that order, before `at`), or `placements: [{at, rotate}]` for copies. `material` is a name (PLA PETG ABS ASA PC PA12 TPU Plywood MDF Pine Oak Birch Acrylic Cardboard Aluminium Steel Stainless Brass Rubber) or `{ name, density, E, nu, strength }`. `make` is `print` (on their printer), `order` (printed by an online service: PA12, TPU, Aluminium, Stainless), `laser`, `saw`, `machine`, `hand` or `buy`. Also `color`, `label`, `note`, `printRotate` (how it lies on the bed; leave it out and the best way is worked out), `support: false` (no supports), `stock: { name, length }` for sawn pieces, `loose: true` for a piece nothing holds.

Model each part around its own origin and place it with `at`. Tests and comments use the part's own axes.

## Shapes

Everything in [replicad](https://replicad.xyz) is on `k`, plus shortcuts:

| | |
|---|---|
| `k.box(x, y, z, { at, round, center })` | `at` is the middle of its base, never a corner: it runs x/2 and y/2 to each side and z up from there, so `k.box(40, 20, 10)` spans x -20 to 20, y -10 to 10, z 0 to 10. `center: true` centres z too. `round: 4` rounds upright edges, `round: { all: 2 }` rounds all |
| `k.cylinder(d, h, { at, axis })` `k.tube(outer, inner, h, …)` `k.sphere(d, { at })` | diameters, not radii |
| `k.plate(points or drawing, thickness, { plane, origin, round, center })` | extrude an outline, to one side only: in `'XY'` z runs 0 to thickness, in `'XZ'` (points are x, z) y runs 0 to **minus** thickness, in `'YZ'` x runs 0 to thickness. `center: true` puts half on each side: use it whenever other shapes sit on the middle line, as boxes and cylinders do |
| `k.draw([x, y]).lineTo([x, y]).threePointsArcTo(end, via).close()` | an outline with arcs, for `k.plate`. Points are pairs. Only the names ending in `To` take absolute points; `threePointsArc`, `line`, `hLine`, `vLine` take distances |
| `k.lathe([[r, z], …])` | spin a profile about Z |
| `k.gear({ teeth, module, width, bore })` | meshes at `(teethA + teethB) * module / 2`; turn one by half a tooth |
| `k.hole(d, depth, at, axis)` | a tool to `.cut`; points down by default. Start just above the surface |
| `k.teardrop(d, length, { at, axis })` | a tool to `.cut` for a hole that prints lying down: round with a 45 degree roof. Use it for level holes over about 6 mm |
| `k.thread(d, length, { pitch, fit, at })` | right-handed threaded rod up from z = 0, `d` over the crests; prints upright without support. Default pitch suits printing, not metal screws: about `d / 5`, 1.5 to 5 mm. At most 35 turns; long ones take seconds |
| `k.threadHole(d, depth, { pitch, fit, at })` | a tool to `.cut` for the hole that takes that rod; same `d` and `pitch`. `fit` defaults to `k.fit.slide`. Points up; shift it only by whole pitches or the two fall out of line |
| `k.spring({ diameter, wire, turns, height, at })` | a round-wire coil up from z = 0; `diameter` is over the outside |
| `k.ring(n, radius, ([x, y], deg, i) => …)` | n things round a circle |
| `k.union(...)` `k.subtract(body, ...tools)` | |
| `await k.step('file.step')` `await k.stl('file.stl')` `await k.text('Hi', { size, depth, font: 'x.ttf' })` | files in the project |
| `k.fit.press .snug .slide .loose` | 0.1, 0.2, 0.35, 0.6 mm to add to a hole's diameter for printed fits |

Methods: `.fuse(b, c, …)` `.cut(b, c, …)` `.intersect(b)` `.translate([x,y,z])` `.rotate(deg, origin, axis)` `.mirror('XZ')` `.fillet(r, e => e.inPlane('XY', 30))` `.chamfer(…)` `.shell(t, f => f.inPlane('XY', 30))`. Edge finders: `inDirection('Z')`, `inPlane(plane, offset)`, `ofCurveType('CIRCLE')`, `containsPoint`, `either([…])`, `not(…)`. Drawings: `k.draw([x,y]).lineTo().hLine().vLine().sagittaArc(dx, dy, sag).tangentArc(dx, dy).close()`, `k.drawCircle(r)`, `k.drawPolysides(r, n)`, then `.cut` `.fuse` `.offset`, `.sketchOnPlane('XY', z).extrude(h)` or `.loftWith(other)`. Use `.clone()` on a shape you use twice.

Fillet last, and one group at a time. "OpenCascade error" nearly always means a radius bigger than its neighbours allow. The report says when a cut took nothing away: that hole is not there. Overlap shapes by 0.1 or more before fusing: faces that only touch fail. List a screw and its nut in `touching: [['screw', 'nut']]`: comparing two threads exactly can take minutes and stop the build. It lets them graze, no more: the hole still has to be cut, and the report says when it is missing. Never list a pair to silence a clash.

## Joints

```js
joints: {
  lid:   { type: 'hinge', moves: 'lid', at: [0, 30, 30], axis: [1, 0, 0], range: [0, 110] },
  crank: { type: 'hinge', moves: ['crank', 'pinion'], at: [0, 0, 20], axis: [0, 1, 0] },
  wheel: { type: 'hinge', moves: 'gear', at: [40, 0, 20], axis: [0, 1, 0], follows: { joint: 'crank', ratio: -0.5 } },
  arm:   { type: 'slide', moves: 'arm', axis: [0, 0, 1], range: [0, 40], on: 'wheel' },   // rides on another joint
}
```
`at` and `axis` are in the assembly. `friction` on a joint is 1 by default, an easy fit: 0 spins freely, 20 is enough to carry the parts it moves held straight out, and pulled harder it slips. A joint that also carries the rest of the object, such as a hip or a stand's hinge, needs more: start at 100. `spring: rate` (or `{ rate, damping: 0.03 }`) makes a joint springy: it pulls back to 0, sinks under what it carries, and bounces. The rate is N per mm on a slide, N·mm per degree on a hinge; for a steel coil it is `79000 * wire ** 4 / (8 * (diameter - wire) ** 3 * turns)`. Leave `range` room for the sag, and not past where the turns touch. Draw the coil at its free length and give that part `stretch: 'jointName'` instead of moving it, so it squashes with the joint; list it in `touching` with what holds its ends. Parts no joint moves are one rigid body. List a pair in `touching: [['screw', 'post']]` only if it really should overlap, such as a thread.

## Electronics

As soon as a design has a motor, servo, light, sensor, board or battery, the whole circuit is part of the job, even if nobody mentions it. Go down this list before you call it done, and tell them in one line which ones it has:

- **Power**: a supply or battery that gives enough volts and amps for everything stalled at once; a socket or charger; a switch; a fuse for a bare lithium pack.
- **Control**: a board, a driver for each kind of motor (a board's pins cannot feed one), a capacitor across servo or motor power.
- **Every cable**, end to end, with a shared ground: length, a way through the walls, slack at each joint, a tie on each moving link.
- **Fixings**: screws for each board and motor, horns and their screws, nuts, ties, feet.
- **Access**: the USB port to load a program, the plugs, the switch, room for a plug and its bend (about 30 mm above a board), air for what gets warm.

Ask what they already own before choosing parts. Use these ready-made ones; each brings its shape, ports, power needs and mounting holes. Sizes are typical, so tell them to measure theirs.

| | |
|---|---|
| `k.servo('SG90' \| 'MG90S' \| 'MG996R')` | shaft up on Z. `.mount` underside of the ears, `.face` where the horn meets the next part, `.slot(thickness)` cuts its seat in a plate, `.screws` where its screws go |
| `k.horn(name)` | in the servo's axes. `.seat()` cuts its bed and screw hole in the driven part. It moves with the driven part |
| `k.board('PCA9685' \| 'ESP32' \| 'NANO')` | flat, underside at 0. `.holes` for the posts |
| `k.powerJack({ volts, amps, rated })` `k.rocker({ rated })` | panel face at 0, body below. `.hole` for the wall |
| `k.led({ color, size: 3 \| 5, lead })` | a lamp with its resistor in the lead, lens up on Z, rim at 0. `.hole` for the wall. Takes 4.5 V |
| `k.batteryBox({ cells, lead })` | AA cells side by side, back on z = 0, lead at the +Y end. Gives 1.5 V a cell |
| `k.splice(ways)` | joins wires: ports `w1`, `w2`, … one wire each, entering on the -Y side |
| `k.capacitor()` | its legs reach the terminal |

`servo: { ...k.servo('MG90S'), at, rotate }` makes one a part. `on: 'arm'` puts any part in another part's axes, which is how to mount a servo, its horn and its screws on a leaning link.

**Lights.** In Try it a lamp shines only when its circuit is closed: right voltage, a way back to ground, and every switch between on. It then lights the parts and the desk around it, and anything marked `translucent: true` in front of it glows. So put a translucent window (PETG) before an LED, give it a dark or white funnel behind so the light goes forward, and wire it completely. A part of your own shines with `lamp: { color, at, out }`, and `toggle: true` makes a part with `bridges` a switch they can flip. `examples/retro-robot` shows all of it.

Anything else you model yourself, with the same fields: `ports: { power: { at, out, across, pins: ['+', '-'], plug, fix } }`, `takes: { '+': { volts: [4.5, 6], amps: 0.8 } }`, `gives: { '+': { volts: 5, amps: 3 } }`, `bridges: [['IN', 'OUT']]` for pins joined inside. `at` is where the plug meets the part, `out` the way the cable leaves, `across` the direction of the row of pins. `plug` is dupont, jst, usb, barrel, tab, ferrule, bare or none (a lead that is fixed on, with `tail: 250` for its length). `fix` is plug, screw or solder. `optional: true` for a port that may stay empty; `carries` for the most amps it can take. A part that sounds electrical but is not: `electric: false`.

```js
wires: {
  shoulder: { label: 'Shoulder servo lead', from: 'servo.lead', to: 'driver.ch1', via: ['tie', 'slot'] },
  signals: { from: 'esp.right', to: 'driver.i2c', pins: { '3V3': 'VCC', GND: 'GND', D21: 'SDA', D22: 'SCL' } },   // leave pins out when the names match
  supply: { from: { at: [0, 160, 4], out: [0, -1, 0], label: '5 V supply' }, to: 'jack.front', sheath: 3.4, buy: 'Power supply, 5 V 5 A' },
},
guides: {                                       // places cables pass; those that share one lie side by side
  slot: { at: [0, 30, 41], out: [0, 1, 0] },    // out: away from the surface it lies on
  tie: { on: 'arm', at: [2, 13, 40], out: [0, 1, 0], tie: true, grip: 5 },   // a cable tie round the link, 5 mm deep. Cut the slot it needs
},
```
A `fix: 'screw'` port takes `drive: { at, out, d }` for its clamping screw. A wire that is a part's own leg gets `legs: true`: nothing is stripped or crimped.

Cables are drawn in every picture, follow the joints, and get the slack each joint needs. The build says what is NOT CONNECTED, has NO POWER, gets the WRONG VOLTAGE, draws TOO MUCH CURRENT, has NO COMMON GROUND or runs THROUGH A PART: fix them all. Leads too short get an extension on the shopping list. Cables have no weight or stiffness in `simulate`.

In the plan, `wire: ['signals']` in a step shows those cables going in, with a card of which pin goes where. Put power first and have them measure it before a board is plugged in. Use `seeThrough: ['lid']` when a part would hide the work, and `view` to look from a better side. Set servos to their middle before their horns go on. Never design for mains voltage: use a bought supply with a low-voltage plug. Say plainly that you have not tested the circuit.

## Screws, nuts, inserts, magnets

Each comes as a part, with the tools to cut its own holes. Place the tools with the same moves as the part.

| | |
|---|---|
| `k.screw('M3x12', { tapping, comesWith })` | head on z = 0, shank down. `.through({ room })` cuts the part under the head, where it slides; `room` sinks the head. `.grip()` cuts the part it bites into. `tapping`: it cuts its own thread in plastic, so that is no CLASH |
| `k.nut('M3', { square })` | standing on z = 0. `.pocket({ depth, any })` is its seat, open at the top. `any` takes hex or square, whichever they have, but holds a hex one less firmly |
| `k.insert({ size: 'M3', hole, length })` | brass, melted in; rim on z = 0. Hole and length are on its data sheet and differ between makers, so ask which one they have. `.pocket({ beyond })` leaves room for a longer screw. Keep 1.6 mm of plastic round it |

- **One part slides, the other bites.** If a screw bites both, it turns them together and never pulls the joint tight. The build warns of it, of screws that bite nothing, and of ones that bite too little.
- **One screw is a pivot.** Whatever hangs from it will turn. Add a second one, or a peg or edge that stops it, spaced along the direction of the load.
- Opened often: an insert or a nut. Closed once or twice: a tapping screw.
- Let holes run through, or deeper than today's screw needs. Make the size of a screw, magnet or board a constant at the top, so another one is a one-line change.
- **Magnets** go in after printing, with glue. Pocket 0.15 mm wider and deeper than the magnet; sink it another 0.5 mm if it would scratch what it meets. Say in the plan which way round each pair goes, and have them test it before gluing. Loose small magnets are dangerous if swallowed: keep them out of things for small children.

## Scenes: does it work?

```js
scenes: {
  tip: { title: 'Phone on the stand', props: [{ id: 'phone', shape: 'box', size: [75, 9, 160], mass: 220, at: [0, 5, 90], color: '#223' }],
         push: [{ part: 'base', at: [0, 0, 40], force: [3, 0, 0], from: 1, to: 1.5 }],
         expect: [{ body: 'base', maxTilt: 5 }, { body: 'phone', maxMove: 10 }], seconds: 4 },
}
```
Props are `box` `[x,y,z]`, `ball` `[d]` or `cylinder` `[d, h]`, in mm and grams; `at` is the centre. Also `turn: [x, y, z]` degrees, `fixed`, `velocity`, `bounce`. Dress a prop with `look: 'mug' | 'coin' | 'pencil' | 'book'` (mug and coin are cylinders, pencil and book are boxes with the length or height last), or build one from several `shapes: [{ shape, size, at, turn, color }]`; `dressing: true` keeps the camera from making room for it. The viewer adds something to draw with and what you write under `desk` by itself, so do not add those as props.

**Where it is tried out.** Before you write a scene, picture where this very object will end up, and who made it. Is it on a child's floor by tomorrow, on a workbench with its lid off, next to a keyboard, by the stove? Then say so beside `title`:

```js
setting: 'playroom',         // where it will live
desk: {                      // all of it only to show how each is written
  things: ['yarn', ['car', '#2f6fd0']],   // one to three, for whoever made it. A colour is optional
  books: [['Do Androids Dream of Loose Change?', 'Philip K. Drawer'], ['Heads Will Bounce', 'A spring romance']],  // two or three, [title, author or subtitle]; it shows one
  note: ['[x] head bounces', '[x] waves back', '[ ] pays rent', '~~two drawers~~'],   // three to five handwritten lines. [ ] and [x] are boxes, ~~this~~ is crossed out
  stickies: ['Do not oil. He is ticklish', 'Gone for a walk'],                        // one to three
}
```
| `setting` | for |
|---|---|
| `playroom` | toys, figures, puzzles, anything for play indoors |
| `playground` | toys that belong outside: sand, water, wind, wheels, throwing |
| `workshop` | machines, mechanisms, electronics, tools, jigs, brackets |
| `desk` | whatever serves work or study: stands, holders, organisers |
| `kitchen` | cooking, eating, drinking, storing food |
| `home` | decoration, lamps, plants, furniture, hooks |
| `street` | street art, skating, city culture |

Go by the character of the object, not by its parts: a toy robot with a battery belongs in the playroom, a servo arm in the workshop. A display figure for a grown-up's desk belongs on the desk. Ask yourself where the person would first put it down to show somebody. One scene may differ with its own `setting`. Left out, the viewer guesses from the title, and guesses badly.

**Who made it.** `things` tell a small story about the maker without a word: `coffee`, `glasses`, `headphones`, `camera`, `yarn`, `car`, `ball`, `cassette`, `tape` (measure), `keys`, `cube` (puzzle), `brush` (paint), `cookie`, `succulent`, `brick` (toy), `screwdriver`. Take what the person let slip, such as a hobby, a pet project, the reason they want this. If they said nothing, imagine a likeable maker for this object and stay with that one person: yarn and half a cookie beside a knitting bowl, headphones and a cassette beside a speaker stand. One or two that fit together say more than three that do not. Only hobbies, habits and taste, always kindly. Never guess at or hint at age, body, health, belief, origin, money or family, even if they told you.

**The jokes.** A book, a note and stickies. Take one, or two at most, whichever carries the best joke for this object, and leave the others out: a crowded desk is not funnier. Outside, the note or the stickies are chalked on the ground.

The note already carries the title, a pencil sketch of the design as it stands and its real size, so do not repeat those. Write what only this object could have around it: what it does, how it moves, what went wrong on the way, why they want it. Bent famous titles, puns, dry asides. Book titles under 40 characters, note lines under 24, stickies under 36, in their language. Freshen them when the design changes a lot. Do not mention them or the things, let them find it. They are jokes, never information: no measurement, load, safety or wiring advice there, and nothing that sounds as if it was tested. Tease the object, never the person, their body, or who it is for. For something sad or serious, such as a memorial or a medical aid, make it warm or plain, and choose `home`.

The viewer plays scenes in that setting, on `place: 'desk' | 'floor' | 'wall'` (`desk` is anything small on whatever surface the setting has; left out, it goes by size; use `wall` with `anchor`). `actions` are buttons pinned to parts that the person can press at any time: `actions: [{ label: 'Open the lid', drive: { lid: { to: 90 } } }, { label: 'Bump it', part: 'base', push: { part: 'base', at: [0, 0, 60], force: [5, 0, 0], for: 0.2 } }]`. Without them, each free joint gets a button. What the scene drives, pushes or drops by itself waits there until the person presses Run it; `simulate` starts it at once. Give a scene the two or three actions somebody would want to try; `simulate` does not press them.

Also `anchor: true` (the base is fixed to a wall or bench), `drive: { crank: 360 }` (degrees or mm a second) or `{ to: 90 }`, `start: { lid: 90 }`, `tilt: [x, y]` degrees, `friction`, `drop`. `expect` takes `body` with `maxTilt`, `maxMove`, `minMove`, `maxDrop`, or `joint` with `min`, `max`. Bodies are `base`, joint names, prop ids and loose parts. Always say what passing means before you run it. Solids only: no bending, magnets, liquids or air. Pieces of one object do not collide with each other; `check` finds those clashes.

## Stress tests: does it hold?

```js
tests: {
  coat: { title: 'Heavy coat on the hook', part: 'hook', fix: { box: [[-20, -1, 0], [20, 0.5, 60]] },   // the back, where it lies on the wall
          loads: [{ at: { near: [0, 60, 12], radius: 8 }, kg: 5 }],   // or force: [x, y, z] in newtons
          margin: 3, maxBend: 2, infill: 0.6, assumes: 'Coat of 2.5 kg, doubled for tugging' },
}
```
`fix` is where the wall, desk or screws really hold it, never the side that takes the load: a desk clamp is held on the inside of its jaws. The report says where it was held: check it. Regions are a side (`'+z'`), `{ box: [min, max] }`, `{ near, radius }`, any with `side`. Coordinates are the part's own. Pick `margin` for the stakes: about 2 for a trinket, 3 or more where failing would break something. `infill` scales strength, a rough guess for prints that are not solid. Set `printRotate`, since printed layers pull apart more easily than they snap: left out, the part is laid for easy printing, and nobody asked it to be strong.

Never loosen a margin or raise a material's strength to turn a FAIL into a pass. UNSURE is not a pass.

## Plan: how do they make it?

```js
plan: {
  tools: ['3 mm drill', 'Screwdriver'], supplies: [{ item: 'Wood glue', count: 1 }],
  steps: [{ title: 'Fit the pin', text: 'Push it through from the left until flush.', show: ['base', 'arm'], add: ['pin'] }],
}
```
The viewer plays the plan as a film that can be scrubbed: the beds print, the parts go to the bench, and each step joins its `add` parts to the `show` parts already there. A step can also say:

- `join`: `'glue'`, `'epoxy'`, `'screw'`, `'press'`, `'snap'`, `'slide'` or `'heat'`, or `{ with: 'epoxy', name: 'Two-part epoxy', hold: '30 s', cure: '24 hours' }`. Glue is laid down exactly where the new part touches, then the part is pressed on. Give times only from the product's label.
- `tool`: what is in their hand: screwdriver, flat, hex, wrench, pliers, tweezers, mallet, clamp, drill, iron, stripper, crimper or cutters. It is shown at work and listed under Tools. Screws bring a screwdriver and heat an iron by themselves; name the tool whenever it is another one, also inside `join: { with: 'screw', tool: 'hex' }`. Every step that needs a tool must show it.
- The tool works on the parts the step adds, one after the other, at true size: a driver goes into the head and turns the screw in, a spanner closes round the nut. The head is found from the shape: a screw whose wider end is the head needs nothing. For any other fixing, such as a nut or a screw with no head, give the part `drive: { at: [x, y, z], out: [x, y, z] }`: the middle of the driven face and the way it faces.
- `spots: [{ on: 'base', at: [x, y, z], out: [0, 0, 1], d: 4, depth: 8 }]`: where the tool works when the step adds no part, such as a hole to drill or a joint to clamp. In the axes of `on`.
- `from`: the side the part comes in from, such as `'-y'`. Left out, the free way in is worked out.
- `up`: which side of the work faces up, such as `'-z'` to turn it over for the feet.

One kind of joint per step. Glue goes in its own step, with the dry fit before it. Order the steps so hands and tools can reach. Printed parts go on beds in a 3MF by themselves, sawn parts become a cut list, and `buy` parts a shopping list.

`infill` on a printed part says how full it is, 0 to 1: `infill: 1` makes pins, clips and thin loaded parts solid. It goes into the Bambu Studio project. In a plain 3MF the slicer decides, so tell them.

If Bambu Studio is on their computer, `slice` gives the real time, layers and grams for each plate and catches parts that do not slice: run it before you call a print ready. `export` with format `bambu` writes one project with every plate, filament and setting. Without it, say that the numbers are guesses.

## Design well

- Shape follows how it is made. Prints: flat face down, no walls under 1.2 mm, slopes under 45 degrees, holes and pegs with a fit. Best is a part that needs no support: `check` says how each one lies, what would hang in the air and why. Reshape or split it if you can. What still needs support gets break-away walls in the 3MF and STL by itself, so tell them to leave the slicer's own supports off, and where to snap them away. Laser: flat sheets, tabs and slots. Saw: straight cuts, stock sizes, few parts.
- **Strong the right way.** Prints split between layers. Find the main load, then lie the part so the load runs along the layers: a hook or bracket usually prints on its side. Set `printRotate` for every part that carries something. Support is a fair price for strength, never the reverse.
- **Edges.** Edges on the bed get a 0.5 mm chamfer, since the first layer spreads. Edges that face down get chamfers, not fillets: the start of a fillet hangs. Edges where two pieces meet or fuse stay square, or the joint gets a gap. A square peg needs its hole relieved at the inside corners, which never print sharp.
- **No sudden steps.** Where an arm meets a plate it breaks. Carry one cross-section through, or taper into it, and put ribs across the thin direction.
- **Use real hardware for hard work.** Screws, steel rods, bearings, springs, cable ties. A printed thread, spring or thin hinge is for light duty; say so when you use one.
- **Closed hollows** keep their support for ever. Leave them open on one side, or give them a sloped roof.
- **Grip**: shallow grooves along a knob print cleaner and feel better than fine knurling. **Snap clamps** reach round 230 to 250 degrees with flared lips; have them print one short piece first.
- **Hinges printed in one go** are not possible here: every part is laid on the bed by itself. Print the pieces apart and join them with a pin or a screw.
- Give it a point of view: proportion, a consistent radius, one good colour pairing. A box with everything at one height looks unfinished.
- Real things need real details: screw heads need room, cables need a way out, lids need something to grip.

## Be honest

- Nothing here has been built. Say "should" and "is meant to". Call results "an estimated pass", never "safe" or "proven".
- Say what a test leaves out if it matters for this object: joints, screws, impact, fatigue, heat, creep.
- If it carries a person, is for a small child, or could injure or burn someone, list that in `risks: []`, design out what you can, and tell them to have it checked by someone qualified.
- Do not design weapons, weapon parts or accessories, or replicas of them, whatever they are called or said to be for.
- Copyrighted characters: offer something original instead.
