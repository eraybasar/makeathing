// The printers as one knows them: each drawn from its outer size and what tells it from the others (its frame, its
// colours, where its screen and its spool sit), as seen on photos of it. Our own simple drawing of each, with no maker's
// model and no logo. One we have no drawing of gets a plain machine of its kind around its build volume.

import type { Setup } from "./contract.ts";
import { type Block, type Part, type Show, type Solid, type Spot, solidOf } from "./solid.ts";

/** `bridge`: the bed slides under a crossbar on two columns; `arm`: on one column; `box`: a frame on all sides. */
export type Look = {
	readonly kind: "bridge" | "arm" | "box";
	/** Outer width, depth and height in mm, without a spool on top. */
	readonly out: Spot;
	readonly shell: string;
	/** The front frame of a box, or the columns of a bridge. */
	readonly frame: string;
	readonly head: string;
	readonly sheet: string;
	readonly screen: "top-left" | "top-left-large" | "on-top" | "bottom-right" | "bottom";
	/** A colour on edges and corners. */
	readonly accent?: string;
	readonly spool?: "top" | "side";
	/** The hose to the head. */
	readonly hose?: string;
	/** A box's sides: closed, with a window, or none at all. */
	readonly sides?: "closed" | "window" | "none";
};

const [SILVER, STEEL, COAL, INK] = ["#b9bcc0", "#83878c", "#3a3d42", "#1b1d21"];
const [GOLD, DARK_SHEET, ORANGE] = ["#8d7440", "#2a2b2e", "#f26a21"];

const A1: Look = {
	kind: "bridge",
	out: [385, 410, 430],
	shell: SILVER,
	frame: SILVER,
	head: "#a4a8ad",
	sheet: GOLD,
	screen: "bottom-right",
	hose: INK,
};
const P1S: Look = {
	kind: "box",
	out: [389, 389, 458],
	shell: COAL,
	frame: "#303338",
	head: "#c9ccd0",
	sheet: GOLD,
	screen: "top-left",
	sides: "closed",
};
const H2D: Look = {
	kind: "box",
	out: [492, 514, 626],
	shell: SILVER,
	frame: SILVER,
	head: "#5a5e64",
	sheet: GOLD,
	screen: "top-left",
	sides: "window",
};
const ENDER: Look = {
	kind: "bridge",
	out: [400, 366, 440],
	shell: INK,
	frame: COAL,
	head: "#25272b",
	sheet: DARK_SHEET,
	screen: "bottom-right",
	spool: "top",
};
const K1C: Look = {
	kind: "box",
	out: [355, 355, 480],
	shell: "#2c2f34",
	frame: "#9a9da2",
	head: "#24262a",
	sheet: DARK_SHEET,
	screen: "bottom-right",
	sides: "window",
};
const CORE_ONE: Look = {
	kind: "box",
	out: [415, 444, 555],
	shell: INK,
	frame: "#17181b",
	head: "#2b2d31",
	sheet: GOLD,
	screen: "bottom",
	accent: ORANGE,
	sides: "window",
};

const LOOKS: Readonly<Record<string, Look>> = {
	"Bambu Lab A1 mini": { ...A1, kind: "arm", out: [347, 315, 365] },
	"Bambu Lab A1": A1,
	"Bambu Lab A2L": { ...A1, out: [470, 490, 510] },
	"Bambu Lab P1P": { ...P1S, sides: "none" },
	"Bambu Lab P1S": P1S,
	"Bambu Lab P2S": { ...P1S, out: [392, 406, 478], shell: STEEL, frame: "#5d6166", screen: "top-left-large" },
	"Bambu Lab X1 Carbon": { ...P1S, shell: SILVER, frame: SILVER, screen: "top-left-large" },
	"Bambu Lab X2D": { ...P1S, out: [392, 406, 478], shell: STEEL, screen: "top-left-large" },
	"Bambu Lab H2S": H2D,
	"Bambu Lab H2D": H2D,
	"Bambu Lab H2C": H2D,
	"Prusa MINI+": { ...A1, kind: "arm", out: [380, 330, 380], shell: INK, frame: INK, head: INK, accent: ORANGE },
	"Prusa MK4S": {
		...A1,
		out: [420, 400, 400],
		shell: INK,
		frame: "#222428",
		head: "#2b2d31",
		accent: ORANGE,
		spool: "top",
		hose: "#e9e9e6",
	},
	"Prusa CORE One": CORE_ONE,
	"Prusa CORE One L": { ...CORE_ONE, out: [490, 520, 620] },
	"Prusa XL": { ...CORE_ONE, out: [600, 560, 620], sides: "none" },
	"Creality Ender-3": ENDER,
	"Creality Ender-3 V3 SE": ENDER,
	"Creality K1C": K1C,
	"Creality K1 Max": { ...K1C, out: [435, 462, 526] },
	"Creality K2 Plus": { ...K1C, out: [495, 515, 640], frame: SILVER },
	"Elegoo Neptune 4 Pro": { ...ENDER, out: [440, 400, 450] },
	"Elegoo Centauri Carbon": {
		...K1C,
		out: [398, 404, 490],
		shell: "#46494e",
		frame: "#4e5156",
		spool: "side",
		sides: "closed",
	},
	"Anycubic Kobra 3": {
		...A1,
		out: [453, 440, 483],
		shell: "#26282c",
		frame: "#c9ccd0",
		head: "#202226",
		sheet: DARK_SHEET,
		hose: "#e8883a",
	},
	"Anycubic Kobra S1": {
		...K1C,
		out: [400, 410, 490],
		shell: "#24262a",
		frame: "#2e3135",
		head: "#dfe2e5",
		screen: "on-top",
		sides: "closed",
	},
	"Voron 2.4 350": { ...CORE_ONE, out: [510, 510, 560], accent: "#c62f2f" },
};

/** How `printer` looks: as drawn above, or a plain machine of its kind. */
export function lookOf(printer: Pick<Setup["printer"], "name" | "size" | "chamber" | "slings">): Look {
	const known = LOOKS[printer.name];
	if (known !== undefined) return known;
	const [w = 200, d = 200, h = 200] = printer.size;
	const out = [w + 140, d + 150, h + 200] as const;
	if (printer.slings) return { ...A1, out, shell: COAL, frame: STEEL, sheet: DARK_SHEET };
	return { ...P1S, out, shell: STEEL, frame: COAL, sides: printer.chamber === "open" ? "none" : "closed" };
}

/** What moves: the bed, the rail with the head on it, the head along the rail, and a box's door. */
const [BED, RAIL, HEAD, DOOR] = [1, 2, 3, 4];
const on = (group: number, parts: readonly Part[]): Part[] => parts.map((part) => ({ ...part, on: group }));

const block = (from: Spot, to: Spot, color: string, more: Partial<Block> = {}): Block => ({
	from,
	to,
	color,
	...(more.see === undefined ? { round: 5 } : {}),
	...more,
});
const glass = (from: Spot, to: Spot, see = 120) => block(from, to, "#0d1014", { see });

/** A full spool, its flat side along `axis`. */
function spoolAt(at: Spot, axis: 0 | 1, color: string): Part[] {
	const side = (off: number): Spot => (axis === 0 ? [at[0] + off, at[1], at[2]] : [at[0], at[1] + off, at[2]]);
	return [
		{ at, axis, r: 84, hole: 30, long: 50, color },
		{ at: side(-28), axis, r: 98, hole: 27, long: 6, color: "#b08a5b" },
		{ at: side(28), axis, r: 98, hole: 27, long: 6, color: "#b08a5b" },
	];
}

/** A screen leaning back, lit. */
const screenAt = ([x, y, z]: Spot, wide: number, tall: number, lean: number): Part[] => [
	block([x, y, z], [x + wide, y + 13, z + tall], INK, { lean, round: 4 }),
	block([x + 7, y - 1.5, z + 6], [x + wide - 7, y + 11, z + tall - 6], "#31566b", { lean, round: 1 }),
];

/** The print head with its nozzle, `x` its middle, `y` its back. */
const headAt = (x: number, y: number, z: number, color: string, accent = "#d9dce0"): Part[] => [
	block([x - 31, y - 56, z - 22], [x + 31, y, z + 66], color, { round: 9 }),
	{ at: [x, y - 57, z + 34], axis: 1, r: 17, hole: 6, long: 5, color: INK },
	block([x - 20, y - 59, z - 12], [x + 20, y - 50, z + 4], accent, { round: 2 }),
	{ at: [x, y - 28, z - 28], axis: 2, r: 9, long: 14, color: "#c59a4a" },
];

/** A hose from the head at `a` to `b`, bent towards `over`. */
const hoseOf = (a: Spot, over: Spot, b: Spot, color: string): Part => ({
	path: Array.from({ length: 25 }, (_, n) => {
		const t = n / 24;
		return a.map((from, k) => from * (1 - t) ** 2 + 2 * over[k]! * t * (1 - t) + b[k]! * t * t) as unknown as Spot;
	}),
	r: 3.4,
	color,
	on: [HEAD, 0],
});

function bridge(look: Look, [bx, by]: Spot): Part[] {
	const [w, d, h] = look.out;
	const { shell, frame, accent = shell } = look;
	const [cx, mid, one] = [w / 2, d * 0.56, look.kind === "arm"];
	const post = one ? 58 : 40;
	const at = one ? h * 0.62 : h * 0.55;
	const head = one ? cx - 20 : cx + 24;
	const parts: Part[] = [
		block([cx - w * 0.27, 0, 6], [cx + w * 0.27, d, 50], shell, { round: 9 }),
		block([one ? cx - w * 0.27 : 0, mid - 58, 0], [w, mid + 58, 64], shell, { round: 10 }),
		// The bed on its rails.
		block([cx - bx / 2, mid - by / 2 - 18, 66], [cx + bx / 2, mid + by / 2 - 18, 75], INK, { round: 3, on: BED }),
		block([cx - bx / 2 + 2, mid - by / 2 - 16, 75], [cx + bx / 2 - 2, mid + by / 2 - 20, 78], look.sheet, {
			round: 1,
			on: BED,
		}),
		block([w - post, mid - 27, 60], [w, mid + 27, h], frame, { round: 6 }),
		block([one ? 6 : 24, mid - 56, at], [w - (one ? 8 : 24), mid - 28, at + 34], one ? frame : "#8f9499", {
			round: 4,
			on: RAIL,
		}),
		block([one ? 12 : 44, mid - 58, at + 12], [w - 50, mid - 55, at + 20], INK, { round: 1, on: RAIL }),
		...on(HEAD, headAt(head, mid - 57, at, look.head)),
		...screenAt([w - 116, mid - 112, 30], 104, 62, 0.7),
	];
	if (!one)
		parts.push(
			block([0, mid - 27, 60], [post, mid + 27, h], frame, { round: 6 }),
			block([0, mid - 24, h - 34], [w, mid + 24, h], frame, { round: 6 }),
		);
	if (look.accent !== undefined) {
		for (const x of one ? [w - post - 6] : [-5, w - post - 6])
			parts.push(block([x, mid - 60, at - 10], [x + post + 11, mid + 30, at + 46], accent, { round: 5, on: RAIL }));
		parts.push(block([head - 33, mid - 90, at - 24], [head + 33, mid - 54, at - 2], accent, { round: 5, on: HEAD }));
	}
	if (look.hose !== undefined)
		parts.push(hoseOf([head, mid - 70, at + 60], [w * 0.74, mid, h * 1.62], [w - 12, mid + 34, h * 0.5], look.hose));
	if (look.spool === "top")
		parts.push(
			block([cx - 9, mid - 8, h - 6], [cx + 9, mid + 8, h + 108], INK),
			...spoolAt([cx, mid - 10, h + 104], 1, look.accent ?? "#e9e4da"),
		);
	return parts;
}

/** Where a door hangs, from the left side and the front. */
const HINGE = [18, 0] as const;
/** A glass door with a slim dark rim and its handle. */
const doorOf = (w: number, low: number, high: number): Part[] => {
	const [left, right, mid] = [HINGE[0], w - HINGE[0], (low + high) / 2 - 20];
	return on(DOOR, [
		glass([left, -6, low], [right, 0, high], 92),
		block([left, -7, low], [left + 5, 1, high], INK, { round: 2 }),
		block([right - 5, -7, low], [right, 1, high], INK, { round: 2 }),
		block([left, -7, low], [right, 1, low + 5], INK, { round: 2 }),
		block([left, -7, high - 5], [right, 1, high], INK, { round: 2 }),
		block([right - 28, -17, mid - 27], [right - 19, -5, mid + 27], "#d5d8dc", { round: 4 }),
	]);
};

/** A printer showing itself: the door opens, bed and head move a little as if printing, the door closes. */
export function showOf({ kind, sides, out: [w, d, h] }: Look): Show {
	const smooth = (from: number, to: number, t: number) => {
		const part = Math.max(0, Math.min(1, (t - from) / (to - from)));
		return part * part * (3 - 2 * part);
	};
	const door = kind === "box" && sides !== "none";
	return {
		ms: door ? 5_000 : 3_800,
		steps: (t) => {
			const work = door ? Math.max(0, Math.min(1, (t - 0.16) / 0.66)) : Math.max(0, Math.min(1, t));
			const much = Math.sin(Math.PI * work) ** 2;
			const [across, along] = [
				Math.sin(work * Math.PI * 6) * much * w * 0.15,
				Math.sin(work * Math.PI * 4) * much * d,
			];
			const [bed, rail]: [Spot, Spot] =
				kind === "box"
					? [
							[0, 0, -h * 0.09 * much],
							[0, along * 0.1, 0],
						]
					: [
							[0, along * 0.15, 0],
							[0, 0, h * 0.09 * much],
						];
			const head: Spot = [across, rail[1], rail[2]];
			const open = door ? smooth(0, 0.24, t) - smooth(0.76, 1, t) : 0;
			return [{ by: bed }, { by: rail }, { by: head }, { pin: HINGE, turn: -1.95 * open }];
		},
	};
}

function box(look: Look, [bx, by]: Spot): Part[] {
	const [w, d, tall] = look.out;
	const { shell, frame, sides = "closed" } = look;
	const [low, h, band, post] = [16, tall, 52, 24];
	const [cx, floor] = [w / 2, low + 56];
	const bed = h * 0.4;
	const rail = h - band - 56;
	// The door swings clear of a screen under it.
	const sill = look.screen.startsWith("bottom") ? floor + 16 : floor - 26;
	const parts: Part[] = [
		...[40, w - 40].flatMap((x) =>
			[40, d - 40].map((y): Part => ({ at: [x, y, 9], axis: 2, r: 17, long: 18, color: INK })),
		),
		block([0, 0, low], [w, d, floor], shell, { round: 8 }),
		// The front frame, and the rim round the lid.
		block([0, 0, low], [post, 28, h], frame, { round: 7 }),
		block([w - post, 0, low], [w, 28, h], frame, { round: 7 }),
		block([0, 0, h - band], [w, 28, h], frame, { round: 7 }),
		block([0, d - 24, h - band], [w, d, h], shell, { round: 7 }),
		block([0, 10, h - band], [22, d - 6, h], shell, { round: 7 }),
		block([w - 22, 10, h - band], [w, d - 6, h], shell, { round: 7 }),
		// Inside: the bed on its screws, the rails and the head.
		block([cx - bx / 2, d / 2 - by / 2, bed], [cx + bx / 2, d / 2 + by / 2, bed + 9], INK, { round: 3, on: BED }),
		block(
			[cx - bx / 2 + 2, d / 2 - by / 2 + 2, bed + 9],
			[cx + bx / 2 - 2, d / 2 + by / 2 - 2, bed + 12],
			look.sheet,
			{
				round: 1,
				on: BED,
			},
		),
		...[w * 0.2, w * 0.8].map(
			(x): Part => ({ at: [x, d - 44, (floor + rail) / 2], axis: 2, r: 6, long: rail - floor, color: "#c3c7cc" }),
		),
		block([24, d * 0.46, rail], [w - 24, d * 0.46 + 16, rail + 18], "#8f9499", { round: 3, on: RAIL }),
		...on(HEAD, headAt(cx + w * 0.1, d * 0.46, rail - 8, look.head)),
	];
	if (sides === "none")
		for (const x of [0, w - post]) parts.push(block([x, d - 26, low], [x + post, d, h], shell, { round: 7 }));
	else {
		parts.push(
			block([3, d - 11, low + 2], [w - 3, d - 2, h - 20], shell, { round: 4 }),
			block([18, 24, h - 7], [w - 18, d - 20, h - 1], "#1a1d21", { round: 2 }),
			// A strip of light, then the door over all of it.
			block([w * 0.16, 30, h - band - 5], [w * 0.84, 36, h - band + 1], "#f4f8fc", { round: 1 }),
			...doorOf(w, sill, h - band + 6),
			block([post - 4, 2, floor - 6], [w - post + 4, 22, Math.max(sill, floor) + 4], frame, { round: 3 }),
		);
		// A little inside the frame: two surfaces in one plane would flicker.
		for (const x of [2, w - 11]) {
			if (sides === "closed") {
				parts.push(block([x, 12, low], [x + 9, d - 4, h - 20], shell, { round: 4 }));
				continue;
			}
			const [front, back, sill, top] = [d * 0.2, d * 0.8, h * 0.38, h - band - 24];
			parts.push(
				block([x, 12, low], [x + 9, d - 4, sill], shell, { round: 3 }),
				block([x, 12, top], [x + 9, d - 4, h - 20], shell, { round: 3 }),
				block([x, 12, sill - 6], [x + 9, front, top + 6], shell, { round: 3 }),
				block([x, back, sill - 6], [x + 9, d - 4, top + 6], shell, { round: 3 }),
				glass([x + 2, front - 4, sill - 4], [x + 7, back + 4, top + 4]),
			);
		}
	}
	if (look.accent !== undefined)
		parts.push(block([w - 15, -8, low + 8], [w + 3, 9, h - 8], look.accent, { round: 6 }), {
			at: [cx + 66, -4, low + 28],
			axis: 1,
			r: 14,
			long: 16,
			color: look.accent,
		});
	if (look.screen === "top-left") parts.push(...screenAt([14, -7, h - 46], 112, 38, 0));
	if (look.screen === "top-left-large") parts.push(...screenAt([10, -12, h - 34], 138, 78, 0.32));
	if (look.screen === "on-top") parts.push(...screenAt([w - 150, 16, h - 4], 118, 72, 0.2));
	if (look.screen === "bottom-right") parts.push(...screenAt([w - 138, -30, low + 4], 118, 66, 0.42));
	if (look.screen === "bottom") parts.push(...screenAt([cx - 58, -7, low + 6], 100, 44, 0));
	if (look.spool === "side")
		parts.push(
			block([w - 4, d * 0.5 - 9, h * 0.46], [w + 74, d * 0.5 + 9, h * 0.46 + 16], INK),
			...spoolAt([w + 42, d * 0.5, h * 0.44], 0, "#d8b13c"),
		);
	return parts;
}

/** A printer's parts in mm; `enclosed`: an enclosure was put round an open one. */
export function partsOf(look: Look, size: readonly number[], enclosed: boolean): Part[] {
	const [w, d, h] = look.out;
	const plate: Spot = [Math.min((size[0] ?? 200) + 8, w - 60), Math.min((size[1] ?? 200) + 8, d - 40), 0];
	const parts = look.kind === "box" ? box(look, plate) : bridge(look, plate);
	if (!enclosed || (look.kind === "box" && look.sides !== "none")) return parts;
	const [e, top] = [46, h + (look.spool === "top" ? 216 : look.hose === undefined ? 40 : 150)];
	const bars = [-e, w + e - 12].flatMap((x) =>
		[-e, d + e - 12].map((y) => block([x, y, 0], [x + 12, y + 12, top], INK)),
	);
	const rims = [0, top - 12].flatMap((z) => [
		...[-e, d + e - 12].map((y) => block([-e, y, z], [w + e, y + 12, z + 12], INK)),
		...[-e, w + e - 12].map((x) => block([x, -e, z], [x + 12, d + e, z + 12], INK)),
	]);
	const pane = (from: Spot, to: Spot) => block(from, to, "#9fb6c6", { see: 34 });
	return [
		...parts,
		...bars,
		...rims,
		pane([-e, -e + 4, 0], [w + e, -e + 7, top]),
		pane([-e, d + e - 7, 0], [w + e, d + e - 4, top]),
		pane([-e + 4, -e, 0], [-e + 7, d + e, top]),
		pane([w + e - 7, -e, 0], [w + e - 4, d + e, top]),
	];
}

/** How large a machine `tall` mm high stands in the room: a small one is smaller, but still easy to see. */
export const standing = (tall: number) => 0.96 * (tall / 626) ** 0.6;

const made = new Map<string, Solid>();
/** The printer's model: the same object for the same printer, so that the scene keeps it. */
export function printerSolid(printer: Setup["printer"], enclosed: boolean): Solid {
	const key = `${enclosed} ${printer.name} ${printer.size.join()} ${printer.chamber}`;
	const look = lookOf(printer);
	const solid =
		made.get(key) ??
		solidOf(partsOf(look, printer.size, enclosed), look.out[2] / standing(look.out[2]), -0.5, showOf(look));
	made.set(key, solid);
	return solid;
}
