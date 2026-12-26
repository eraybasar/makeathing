// Where a design is tried out. The agent says which place suits the object; if it does not, the words it used decide.
export const SETTINGS = ['workshop', 'desk', 'playroom', 'playground', 'kitchen', 'home', 'street'];
const WORDS = [
  ['playground', /\b(playground|sandbox|sand ?pit|kite|frisbee|water rocket|bubble wand|slide|swing set|spielplatz|sandkasten)\b/],
  ['street', /\b(graffiti|street ?art(ist)?|skate(board|r|park)?|sneakers?|bmx|hip.?hop)\b/],
  ['playroom', /\b(toys?|robot|dolls?|teddy|puzzle|bobble ?head|bobbles?|figure|figurine|dinosaur|dragon|unicorn|train set|building blocks?|bricks?|spinning top|marble run|puppet|rattle|kids?|child(ren)?|nursery|windmill|spielzeug|puppe|kinder)\b/],
  ['kitchen', /\b(kitchen|spice|spoon|cup|mug|plate|bowl|coaster|cookie|recipe|knife block|bottle|jar|coffee|tea|fridge|egg|k(ü|ue)che|tasse|l(ö|oe)ffel)\b/],
  ['desk', /\b(desk|phone|pens?|pencil|laptop|monitor|keyboard|headphones?|business card|paper ?clips?|book ?end|cable (clip|holder|tidy)|office|schreibtisch|handy|stift)\b/],
  ['home', /\b(vase|lamp|lampshade|candle|planter|plant|picture frame|coat hook|shelf|side table|stool|chair|clock|ornament|door|curtain|regal|haken|blume)\b/],
];
const MACHINE = /\b(robot(ic)? arm|gripper|gear ?box|gears?|servo|motor|bracket|clamp|jig|fixture|enclosure|adapter|mount|pump|sensor|tool|winch|drill|halterung|getriebe|werkzeug)\b/;
/** The place for a design: its own word, else a guess from its title and what it says about itself. */
export function settingOf({ setting, title = '', about = '', wires = [], scenes = {} } = {}, scene) {
  const said = scene?.setting ?? setting; if (SETTINGS.includes(said)) return said;
  for (const text of [title, about]) { const t = String(text).toLowerCase(); if (MACHINE.test(t)) return 'workshop'; for (const [place, words] of WORDS) if (words.test(t)) return place; }
  return wires.length ? 'workshop' : (scene?.place ?? Object.values(scenes)[0]?.place) === 'floor' ? 'home' : 'desk';
}

/** Small things that say who made this and what else they love. The physics sees the plain shape. */
export const THINGS = {
  coffee: { shape: 'cylinder', size: [82, 95], mass: 380, color: '#d8492f', look: 'mug' }, glasses: { shape: 'box', size: [138, 60, 34], mass: 25, color: '#2b2f36' }, headphones: { shape: 'box', size: [170, 185, 40], mass: 230, color: '#e9dfca' },
  camera: { shape: 'box', size: [122, 52, 74], mass: 480, color: '#2c3033' }, yarn: { shape: 'box', size: [74, 74, 70], mass: 60, color: '#d9688a' }, car: { shape: 'box', size: [92, 42, 36], mass: 45, color: '#d8492f' }, ball: { shape: 'ball', size: [64], mass: 58, color: '#f0b429' },
  cassette: { shape: 'box', size: [102, 64, 12], mass: 40, color: '#e9dfca' }, tape: { shape: 'box', size: [66, 32, 64], mass: 220, color: '#f0b429' }, keys: { shape: 'box', size: [84, 46, 6], mass: 45, color: '#c79a4b' }, cube: { shape: 'box', size: [57, 57, 57], mass: 90, color: '#1f2326' },
  brush: { shape: 'box', size: [205, 14, 12], mass: 20, color: '#2f6fd0' }, cookie: { shape: 'cylinder', size: [66, 13], mass: 25, color: '#c48a4c' }, succulent: { shape: 'cylinder', size: [64, 86], mass: 260, color: '#f3ead8' }, brick: { shape: 'box', size: [64, 32, 24], mass: 12, color: '#2f6fd0' }, screwdriver: { shape: 'box', size: [190, 26, 26], mass: 90, color: '#d8492f' },
};
export const MOST = 3;
