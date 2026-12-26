// Typical room-temperature figures. Real stock varies: treat results as estimates.
// density g/cm3, E and strength in MPa. strength = yield, or break for brittle materials.
// layer = share of strength left when pulling printed layers apart.
const m = (density, E, nu, strength, color, extra = {}) => ({ density, E, nu, strength, color, ...extra });
export const MATERIALS = {
  PLA: m(1.24, 3000, 0.35, 48, '#e8e4da', { layer: 0.55 }),
  PETG: m(1.27, 2000, 0.38, 45, '#cfe0e6', { layer: 0.6 }),
  ABS: m(1.04, 2100, 0.36, 38, '#d9d4c7', { layer: 0.5 }),
  ASA: m(1.07, 2100, 0.36, 40, '#d5d8d6', { layer: 0.5 }),
  PC: m(1.2, 2300, 0.37, 58, '#dfe7ea', { layer: 0.55 }),
  PA12: m(1.01, 1700, 0.39, 45, '#ecebe6', { layer: 0.85 }),
  TPU: m(1.21, 60, 0.45, 25, '#4c5b61', { layer: 0.7, soft: true }),
  // Fibre-filled filaments: low-side figures, since dampness and print settings change them a lot.
  'PLA-CF': m(1.22, 2800, 0.35, 36, '#4a4d50', { layer: 0.45 }),
  'PETG-CF': m(1.25, 2400, 0.37, 34, '#4b5054', { layer: 0.5 }),
  'PA-CF': m(1.09, 3500, 0.37, 60, '#46494b', { layer: 0.4 }),
  Plywood: m(0.68, 7000, 0.3, 28, '#d9b98a', { grain: true }),
  MDF: m(0.75, 2800, 0.25, 18, '#b8946a'),
  Pine: m(0.5, 9000, 0.35, 32, '#e3c08c', { grain: true }),
  Oak: m(0.72, 12000, 0.35, 50, '#b98a54', { grain: true }),
  Birch: m(0.65, 13000, 0.35, 50, '#e6cda2', { grain: true }),
  Acrylic: m(1.19, 3100, 0.37, 60, '#bfe3ea'),
  Cardboard: m(0.15, 300, 0.3, 2, '#c39a6b', { grain: true }),
  Aluminium: m(2.7, 69000, 0.33, 240, '#c3c9cd'),
  Steel: m(7.85, 205000, 0.29, 235, '#8d979e'),
  Stainless: m(8.0, 193000, 0.29, 215, '#aab3b8'),
  Brass: m(8.5, 100000, 0.34, 200, '#d0a94a'),
  Rubber: m(1.15, 5, 0.47, 10, '#33383a', { soft: true }),
  Generic: m(1, 2000, 0.35, 30, '#c9cfcc'),
};
/** For picking by hand, and to notice a choice that does not suit how a part is made. */
export const KINDS = {
  Printed: ['PLA', 'PETG', 'ABS', 'ASA', 'PC', 'PA12', 'TPU', 'PLA-CF', 'PETG-CF', 'PA-CF'],
  Wood: ['Pine', 'Birch', 'Oak', 'Plywood', 'MDF', 'Cardboard'],
  Metal: ['Aluminium', 'Steel', 'Stainless', 'Brass'],
  Other: ['Acrylic', 'Rubber', 'Generic'],
};
/** Ways to get a part, and what each is offered in. How it is made comes first: the material follows from it. */
export const MAKES = {
  print: { label: '3D printed', from: KINDS.Printed },
  order: { label: 'Ordered', from: ['PA12', 'TPU', 'Aluminium', 'Stainless'], about: 'Printed by an online service, from the STEP file.', file: 'step', wall: 1 },
  machine: { label: 'Machined', from: ['Aluminium', 'Steel', 'Stainless', 'Brass', 'Acrylic'], about: 'Milled from solid by a workshop, from the STEP file.', file: 'step', wall: 1 },
  laser: { label: 'Laser cut', from: ['Plywood', 'MDF', 'Acrylic', 'Cardboard', 'Aluminium', 'Steel', 'Stainless'], about: 'Cut from sheet, from the DXF outline.', file: 'dxf' },
  saw: { label: 'Sawn', from: KINDS.Wood }, hand: { label: 'Cut by hand', from: [...KINDS.Wood, 'Acrylic', 'Rubber'] }, buy: { label: 'Bought', from: [] },
};
/** What can be picked by hand. The others need a shape drawn for them, or a shop's own part. */
export const PICKS = ['print', 'order', 'machine', 'laser'];
export const suits = (make, name) => (['order', 'machine'].includes(make) ? MAKES[make].from.includes(name) || name === 'Generic' || !MATERIALS[name] : make === 'print' ? [...KINDS.Printed, 'Generic'].includes(name) || !MATERIALS[name] : !(KINDS.Printed.includes(name) && ['saw', 'laser'].includes(make)));
const lookup = Object.fromEntries(Object.entries(MATERIALS).map(([k, v]) => [k.toLowerCase(), { name: k, ...v }]));
lookup.aluminum = lookup.aluminium;

/** Accepts a name, or an object with your own figures ({ name, density, E, nu, strength }). */
export function material(input) {
  if (input && typeof input === 'object') return { ...lookup.generic, layer: undefined, ...input, name: input.name ?? 'Custom' };
  const found = lookup[String(input ?? 'Generic').toLowerCase()];
  if (!found) throw new Error(`Unknown material "${input}". Use one of ${Object.keys(MATERIALS).join(', ')}, or an object with density, E, nu and strength.`);
  return found;
}
