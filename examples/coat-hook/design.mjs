// A wall hook that prints flat on its side, so its layers run along the load.
export const params = {
  reach: { value: 48, min: 30, max: 75, step: 1, label: 'Reach' },
  height: { value: 92, min: 70, max: 140, step: 1, label: 'Height' },
  width: { value: 20, min: 14, max: 32, step: 1, label: 'Width' },
  thick: { value: 9, min: 5, max: 14, step: 0.5, label: 'Thickness' },
};

export default ({ reach, height, width, thick }, k) => {
  const half = height / 2, low = -half + 16, r = Math.min(14, reach / 3);
  // Side profile in Y (out from the wall) and Z: a plate, a swept arm and an upturned tip.
  const plate = k.drawRectangle(6, height).translate(3, 0).fillet(2.4);
  const arm = k.draw([3, low + thick + 5]).lineTo([3, low - 7]).lineTo([reach - r, low - 1]).tangentArc(r, r + 4).vLine(16).hLine(-thick).vLine(-14)
    .lineTo([reach - thick - 6, low + thick]).close().fillet(3);
  const side = plate.fuse(arm);
  // Drawn on YZ, so the extrusion runs along X and is centred.
  let hook = side.sketchOnPlane('YZ', -width / 2).extrude(width).chamfer(1, (e) => e.parallelTo('YZ'));
  const screws = [half - 13, -half + 5.5 < low - 22 ? -half + 7 : half - 34];
  for (const z of screws) hook = hook.cut(k.cylinder(4.5, 20, { at: [0, -5, z], axis: [0, 1, 0] })).cut(k.cylinder(9, 30, { at: [0, 4, z], axis: [0, 1, 0] }));
  return {
    setting: 'home', desk: {
      things: ['keys'],
      stickies: ['Hang in there!', 'Not for wet dogs'],
    },
    title: 'Coat hook',
    about: 'One printed piece, two screws',
    view: [1.3, 1.5, 0.7], // it hangs with its back to the wall, so look from the room
    parts: {
      hook: { shape: hook, material: 'PETG', color: '#d9572b', make: 'print', printRotate: [0, 90, 0], label: 'Hook' },
      screw: { shape: k.cylinder(8, 2.4, { axis: [0, -1, 0] }).fuse(k.cylinder(4, 34, { axis: [0, -1, 0] })), material: 'Steel', make: 'buy', buy: 'Pan-head wood screw 4 x 35 mm, with plugs to suit the wall', label: 'Screw', placements: screws.map((z) => ({ at: [0, 6.4, z] })) },
    },
    scenes: {
      ball: { place: 'wall', title: 'Drop a ball on it', about: 'It should catch in the hook', anchor: true, props: [{ id: 'ball', shape: 'ball', size: [22], mass: 40, at: [0, reach - thick - 11, half + 25], color: '#2f6f9f', bounce: 0.1 }], expect: [{ body: 'ball', maxMove: 16, maxDrop: height }], actions: [{ label: 'Flick the ball', push: { part: 'ball', force: [0, 0, 0.8], for: 0.1 } }], seconds: 3 },
    },
    tests: {
      coat: { title: 'Heavy winter coat', part: 'hook', fix: { side: '-y', box: [[-50, 0, -half], [50, 0, half]] }, loads: [{ at: { box: [[-50, reach - thick - 12, low], [50, reach - thick, low + thick + 6]], side: '+z' }, kg: 6 }], margin: 3, maxBend: 2, infill: 0.6, assumes: 'A 3 kg coat, doubled for tugging, on a print at 60 % of solid strength. The wall holds the whole back.' },
    },
    plan: {
      tools: ['Drill and 6 mm masonry bit', 'Screwdriver', 'Level'],
      steps: [
        { title: 'Print the hook on its side', text: 'Four walls and 40 % infill. It needs no support.', show: ['hook'] },
        { title: 'Mark and drill', text: 'Hold it level, mark both holes, then drill and fit the plugs.', show: ['hook'] },
        { title: 'Screw it to the wall', text: 'Tighten by hand. Stop as soon as the hook sits flat.', show: ['hook'], add: ['screw'] },
      ],
    },
  };
};
