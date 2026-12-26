// The library of the workshop. Every visit shuffles it.
import * as THREE from 'three';
export const TITLES = [
  ['Gears and Loathing', 'Cog Whitworth'], ['The Old Man and the CAD', 'Ernest Hemmingbolt'], ['Warp and Peace', 'Leo Toolstoy'], ['Of Mice and M3', 'John Steinbench'], ['Lord of the O-Rings', 'J. R. R. Tolerance'], ['The Great Gasket', 'F. Scott Fitsgerald'], ['One Flew Over the Gear Nest', 'Ken Keyway'],
  ['Much Ado About Nozzling', 'Will Shakesprint'], ['To Kill a Mocking Bolt', 'Harper Lead'], ['Crime and Tolerances', 'Fyodor Dowelyevsky'], ['A Brief History of Layer Time', 'Stephen Hotend'], ['Brave New Weld', 'Aldous Buckley'], ['The Catcher in the Drive', 'J. D. Spanner'], ['Pride and Precision', 'Jane Austenite'],
  ['It Worked in the Simulation', 'Vol. 1 of 9'], ['Measure Once, Cry Twice', 'A memoir'], ['Glue: A Love Story', 'P. V. Acetate'], ['Where Is the 10 mm Socket?', 'An unsolved mystery'], ['The Joy of Sanding', '80 to 2000 grit'], ['Just One More Prototype', 'Rev. 47'], ['Leftover Screws', 'and other horror stories'], ['Zen and the Art of Support Removal', 'Second edition, fewer cuts'],
  ['How to Finish a Project', '(unfinished)'], ['Fully Constrained', 'A self-help guide'], ['Righty Tighty', 'Lefty Loosey'], ['Is It Level?', 'A philosophical inquiry'], ['Spaghetti', 'Not a cookbook'], ['Hot Glue for the Soul', 'With burns'], ['Undo', 'The autobiography'], ['Teach Your Cat to Stay Off the Print Bed', 'Chapter 1: You can’t'],
];
const deck = TITLES.map((t) => [Math.random(), t]).sort((a, b) => a[0] - b[0]).map((q) => q[1]), given = new Map();
/** The same book keeps its title for as long as the page is open. */
export function titled(key) { if (!given.has(key)) given.set(key, deck[given.size % deck.length]); return given.get(key); }

// For a design that brings no joke of its own: something made from its name.
const ABOUT = [(t) => [`Zen and the Art of ${t}`, 'Breathe in, tighten, breathe out'], (t) => [`${t}: The Untold Story`, 'Now with footnotes'], (t) => ['Honey, I Printed Another One', `${t}, vol. 12`], (t) => [`${t} for People in a Hurry`, 'Print time: 9 hours'], (t) => ['You Could Have Bought One', `${t}: a defence`], (t) => [`The Secret Life of ${t}`, 'By its neighbour, the mug']], picks = new Map();
/** A punch line on what is being built. The same one for as long as the page is open. */
export function joke({ title, desk }) { const books = desk?.books ?? [];
  const key = JSON.stringify([title, books]); if (!picks.has(key)) { const any = (l) => l[Math.floor(Math.random() * l.length)], name = title.length > 34 ? `${title.slice(0, 33).trim()}…` : title; picks.set(key, books.length ? any(books) : title && title !== 'Untitled' ? any(ABOUT)(name) : any(TITLES)); } return picks.get(key);
}

const NOTES = [['[x] have idea', '[x] draw it', '[ ] build it', '[ ] find screwdriver'], ['v1: too big', 'v2: too small', 'v3: this one!', '~~v3 final~~', 'v3 final FINAL'], ['measure twice', 'print once', '~~print once~~', 'print five times']], STICKS = ['Do not touch! (OK, touch it)', 'It fits. On paper.', 'Ask the cat first', 'Looks easy. Famous last words', 'Order more screws', 'Whose idea was this?'];
/** What lies about: one or two of a book, a note and stickies. The design's own if it brings any, else something that suits anything. The same for as long as the page is open. */
export function litter({ title, desk = {} }) {
  const key = `litter ${JSON.stringify([title, desk])}`; if (picks.has(key)) return picks.get(key); const mix = (l) => l.map((t) => [Math.random(), t]).sort((a, b) => a[0] - b[0]).map((q) => q[1]);
  const own = ['books', 'note', 'stickies'].filter((k) => desk[k]?.length), kinds = own.length ? mix(own).slice(0, 2) : mix(['books', 'note', 'stickies']).slice(0, 1), has = (k) => kinds.includes(k);
  const o = { book: has('books'), note: has('note') ? (desk.note?.length ? desk.note : mix(NOTES)[0]) : null, stickies: has('stickies') ? (desk.stickies?.length ? desk.stickies : mix(STICKS).slice(0, 2)) : [] }; picks.set(key, o); return o;
}

const FACES = ['600 {} "Avenir Next", "Futura", sans-serif', '700 {} Georgia, "Times New Roman", serif', '700 {} "Rockwell", "Courier New", serif'], face = (n, px) => FACES[n % FACES.length].replace('{}', `${px}px`);
/** Print on a cover (w by h, mm) or along a spine. Lies in the xy plane, read from +z. */
export function print([title, by], w, h, { spine = false, ink = '#f3dfae' } = {}) {
  const c = document.createElement('canvas'), k = Math.min(8, 1024 / Math.max(w, h)); c.width = Math.max(8, Math.round(w * k)); c.height = Math.max(8, Math.round(h * k)); const g = c.getContext('2d'), W = c.width, H = c.height, n = title.length; g.fillStyle = g.strokeStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (spine) { let px = H * 0.62; g.font = face(n, px); const long = g.measureText(title).width; if (long > W * 0.84) px *= (W * 0.84) / long; g.font = face(n, px); g.fillText(title, W / 2, H * 0.53); for (const x of [0.035, 0.05, 0.95, 0.965]) g.fillRect(W * x, H * 0.08, Math.max(1, W * 0.006), H * 0.84); }
  else {
    g.lineWidth = W * 0.012; g.strokeRect(W * 0.07, W * 0.07, W * 0.86, H - W * 0.14); let lines, px = W * 0.2; const words = title.split(' ');
    for (; px > 6; px *= 0.94) { g.font = face(n, px); lines = ['']; for (const q of words) { const next = `${lines.at(-1)} ${q}`.trim(); if (lines.at(-1) && g.measureText(next).width > W * 0.76) lines.push(q); else lines[lines.length - 1] = next; } if (lines.every((l) => g.measureText(l).width <= W * 0.76) && lines.length * px * 1.12 < H * 0.56) break; }
    const top = H * 0.42 - ((lines.length - 1) * px * 1.12) / 2; lines.forEach((l, i) => g.fillText(l, W / 2, top + i * px * 1.12)); g.fillRect(W * 0.42, H * 0.76, W * 0.16, W * 0.012); let small = W * 0.075; g.font = `500 ${small}px "Avenir Next", sans-serif`; const long = g.measureText(by).width; if (long > W * 0.76) small *= (W * 0.76) / long; g.font = `500 ${small}px "Avenir Next", sans-serif`; g.fillText(by, W / 2, H * 0.84);
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.45, metalness: 0.15, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.userData.flat = true; return m;
}
