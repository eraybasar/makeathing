// A 3D model as the scene draws it: corners of 16 bytes (place, the two groups it moves with, normal,
// how much of the second, colour) and the triangles between them. The
// projects' come from Makeathing's shelf; the printers and the stand-ins are made here, of plain boxes.

import type { Shape } from "./contract.ts";

/** How the groups of a solid move while it shows itself, from rest to rest. */
export type Moves = {
	readonly ms: number;
	/** Each group's matrix by rows, 12 numbers, the still one first, at `t` of 0 to 1; `much` of 1 is all of it. */
	readonly at: (t: number, much: number) => Float32Array;
};

export type Solid = {
	readonly corners: ArrayBuffer;
	readonly triangles: Uint32Array;
	/** How many of the triangles' corners are of solid parts: they come first, the see-through ones after. */
	readonly solid: number;
	/** Width, depth and height, the largest 1. */
	readonly size: readonly number[];
	/** Turned by this about its upright axis, it shows its best side, in radians. */
	readonly face: number;
	/** Shown this large; without it, as large as fits. */
	readonly fit?: number;
	readonly moves?: Moves;
	/** Marks a place and is no thing: it throws no shadow. */
	readonly airy?: boolean;
};

const CORNER = 16;
const STILL = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
/** How long a project shows what moves. */
const SHOW_MS = 3_200;

/** The movement in `kept`: `frames` moments of `groups` matrices, and what is between them. */
function played(kept: Float32Array, groups: number, frames: number): Moves {
	const out = new Float32Array((groups + 1) * 12);
	out.set(STILL);
	const long = groups * 12;
	return {
		ms: SHOW_MS,
		at: (t, much) => {
			const f = Math.max(0, Math.min(1, t)) * (frames - 1);
			const [n, part] = [Math.min(Math.floor(f), frames - 2), f - Math.min(Math.floor(f), frames - 2)];
			for (let k = 0; k < long; k++) {
				const [a, b, rest] = [kept[n * long + k]!, kept[(n + 1) * long + k]!, STILL[k % 12]!];
				out[12 + k] = rest + (a + (b - a) * part - rest) * much;
			}
			return out;
		},
	};
}

/** The solid in `data`, base64 of gzip, as the shelf packs it. */
export async function unpacked(
	data: string,
	{ corners, solid, clear, size, face, groups, frames }: Shape,
): Promise<Solid> {
	const packed = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
	const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream("gzip"));
	const all = await new Response(stream).arrayBuffer();
	const cut = corners * CORNER;
	const end = cut + (solid + clear) * 4;
	if (all.byteLength !== end + groups * frames * 48)
		throw new Error("makeathing studio: a model of another size than it says");
	return {
		corners: all.slice(0, cut),
		triangles: new Uint32Array(all.slice(cut, end)),
		solid,
		size,
		face,
		...(groups > 0 && frames > 1 ? { moves: played(new Float32Array(all.slice(end)), groups, frames) } : {}),
	};
}

export type Spot = readonly [number, number, number];
/** `see`: how much of it one sees, 255 all of it. */
type Paint = {
	readonly color: string;
	readonly see?: number;
	/** The group it moves with; for a hose, the one at each end. */
	readonly on?: number | readonly [number, number];
};
/** A box from its lowest to its highest corner, its edges rounded by `round`, leaning back by `lean` radians. */
export type Block = Paint & {
	readonly from: Spot;
	readonly to: Spot;
	readonly round?: number;
	readonly lean?: number;
};
/** A wheel round `at`, `long` along `axis` (0 x, 1 y, 2 z), with a hole through it. */
export type Drum = Paint & {
	readonly at: Spot;
	readonly axis: 0 | 1 | 2;
	readonly r: number;
	readonly hole?: number;
	readonly long: number;
};
/** A hose along `path`. */
export type Tube = Paint & { readonly path: readonly Spot[]; readonly r: number };
export type Part = Block | Drum | Tube;

/** What one group does: a turn about an upright axis through `pin`, in radians, and a shift. */
export type Step = { readonly pin?: readonly [number, number]; readonly turn?: number; readonly by?: Spot };
/** What each group does at `t` of 0 to 1, the first group first. */
export type Show = { readonly ms: number; readonly steps: (t: number) => readonly Step[] };

type Corner = {
	readonly at: readonly number[];
	readonly out: readonly number[];
	/** On a hose: how far along it is, 0 to 1. */
	readonly along?: number;
};
type Mesh = { readonly corners: Corner[]; readonly triangles: number[] };
const ROUND = 40;

/** Joins a grid of corners, `wide` in a row, to triangles; `from` is its first corner. */
function joined(from: number, wide: number, rows: number): number[] {
	const triangles: number[] = [];
	for (let row = 0; row < rows - 1; row++)
		for (let c = 0; c < wide - 1; c++)
			triangles.push(...[0, 1, wide, 1, wide + 1, wide].map((step) => from + row * wide + c + step));
	return triangles;
}

/** Each side is a grid of 4 by 4 corners: its flat middle, and a rim that bends halfway to the next side. */
function blockMesh({ from, to, round = 0, lean = 0 }: Block): Mesh {
	const mesh: Mesh = { corners: [], triangles: [] };
	const bend = Math.max(1e-6, Math.min(round, ...from.map((low, k) => (to[k]! - low) / 2)));
	const lines = from.map((low, k) => [low, low + bend, to[k]! - bend, to[k]!]);
	const middle = from.map((low, k) => (low + to[k]!) / 2);
	const [sin, cos] = [Math.sin(lean), Math.cos(lean)];
	const leaning = ([x = 0, y = 0, z = 0]: readonly number[]) => [x, y * cos + z * sin, z * cos - y * sin];
	for (let axis = 0; axis < 3; axis++)
		for (const side of [0, 3]) {
			const u = (axis + 1) % 3;
			mesh.triangles.push(...joined(mesh.corners.length, 4, 4));
			for (let c = 0; c < 16; c++) {
				const spot = lines.map((line, k) => line[k === axis ? side : k === u ? c % 4 : c >> 2]!);
				const inner = spot.map((x, k) => Math.max(lines[k]![1]!, Math.min(lines[k]![2]!, x)));
				const out = spot.map((x, k) => x - inner[k]!);
				const long = Math.hypot(...out) || 1;
				const place = inner.map((x, k) => x + (out[k]! / long) * bend - middle[k]!);
				mesh.corners.push({
					at: leaning(place).map((x, k) => x + middle[k]!),
					// A sharp edge stays sharp: its corners look straight out of their own side.
					out: leaning(
						round === 0 ? out.map((_, k) => (k === axis ? Math.sign(side - 1) : 0)) : out.map((x) => x / long),
					),
				});
			}
		}
	return mesh;
}

function drumMesh({ at, axis, r, hole = 0, long }: Drum): Mesh {
	const mesh: Mesh = { corners: [], triangles: [] };
	const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
	const [a, b] = [-long / 2, long / 2];
	// Its section, side by side: outside, one face, inside, the other face; each with the way it looks.
	const sides = [
		[r, a, r, b, 1, 0],
		[r, b, hole, b, 0, 1],
		[hole, b, hole, a, -1, 0],
		[hole, a, r, a, 0, -1],
	] as const;
	for (const [r1, l1, r2, l2, outward, along] of sides) {
		if (r1 === 0 && r2 === 0) continue;
		mesh.triangles.push(...joined(mesh.corners.length, 2, ROUND + 1));
		for (let n = 0; n <= ROUND; n++) {
			const [sin, cos] = [Math.sin((n / ROUND) * Math.PI * 2), Math.cos((n / ROUND) * Math.PI * 2)];
			for (const [radius, l] of [
				[r1, l1],
				[r2, l2],
			] as const) {
				const [spot, out] = [[...at], [0, 0, 0]];
				spot[u]! += cos * radius;
				spot[v]! += sin * radius;
				spot[axis]! += l;
				out[u] = cos * outward;
				out[v] = sin * outward;
				out[axis] = along;
				mesh.corners.push({ at: spot, out });
			}
		}
	}
	return mesh;
}

function tubeMesh({ path, r }: Tube): Mesh {
	const around = 9;
	const mesh: Mesh = { corners: [], triangles: joined(0, around, path.length) };
	for (const [n, spot] of path.entries()) {
		const [before, after] = [path[Math.max(0, n - 1)]!, path[Math.min(path.length - 1, n + 1)]!];
		const way = after.map((x, k) => x - before[k]!);
		const long = Math.hypot(...way) || 1;
		const [x = 0, y = 0, z = 0] = way.map((each) => each / long);
		// Two directions across it; none of these hoses runs straight along y.
		const flat = Math.hypot(x, z) || 1;
		const [side, up] = [
			[z / flat, 0, -x / flat],
			[(-x * y) / flat, flat, (-z * y) / flat],
		];
		for (let c = 0; c < around; c++) {
			const turn = (c / (around - 1)) * Math.PI * 2;
			const out = side.map((each, k) => each * Math.cos(turn) + up[k]! * Math.sin(turn));
			mesh.corners.push({ at: spot.map((each, k) => each + out[k]! * r), out, along: n / (path.length - 1) });
		}
	}
	return mesh;
}

/** One solid of `parts`, in any unit; `most`: the length that is 1 in the scene. */
export function solidOf(parts: readonly Part[], most: number, face = -Math.PI / 5, show?: Show): Solid {
	// The see-through ones last.
	const made = [...parts]
		.sort((a, b) => (b.see ?? 255) - (a.see ?? 255))
		.map((part) => ({
			part,
			...("from" in part ? blockMesh(part) : "axis" in part ? drumMesh(part) : tubeMesh(part)),
		}));
	const lo = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
	const hi = lo.map((x) => -x);
	for (const { corners } of made)
		for (const { at } of corners)
			for (const [k, x] of at.entries()) {
				lo[k] = Math.min(lo[k]!, x);
				hi[k] = Math.max(hi[k]!, x);
			}
	// A corner is stored as a part of 1: what is larger is stored smaller, and drawn at its size.
	const fit = Math.max(1, ...lo.map((low, k) => (hi[k]! - low) / most));
	const unit = most * fit;
	const foot = [(lo[0]! + hi[0]!) / 2, (lo[1]! + hi[1]!) / 2, lo[2]!];
	const corners = new DataView(new ArrayBuffer(made.reduce((sum, mesh) => sum + mesh.corners.length, 0) * CORNER));
	const triangles: number[] = [];
	let n = 0;
	let solid = 0;
	for (const { part, ...mesh } of made) {
		const { color, see = 255, on = 0 } = part;
		const [first, second] = typeof on === "number" ? [on, 0] : on;
		for (const each of mesh.triangles) triangles.push(n + each);
		if (see === 255) solid = triangles.length;
		for (const { at, out, along = 0 } of mesh.corners) {
			const byte = n++ * CORNER;
			corners.setUint8(byte + 6, first);
			corners.setUint8(byte + 7, second);
			corners.setUint8(byte + 11, along * 255);
			for (let k = 0; k < 3; k++) {
				corners.setInt16(byte + k * 2, ((at[k]! - foot[k]!) / unit) * 32_767, true);
				corners.setInt8(byte + 8 + k, out[k]! * 127);
				corners.setUint8(byte + 12 + k, Number.parseInt(color.slice(1 + k * 2, 3 + k * 2), 16));
			}
			corners.setUint8(byte + 15, see);
		}
	}
	const size = lo.map((low, k) => (hi[k]! - low) / unit);
	return {
		corners: corners.buffer,
		triangles: new Uint32Array(triangles),
		solid,
		size,
		face,
		fit,
		...(show ? { moves: shown(show, foot, unit) } : {}),
	};
}

/** `show`, given in the parts' own unit, as the scene takes it: about `foot`, with `unit` as 1. */
function shown({ ms, steps }: Show, [fx = 0, fy = 0]: readonly number[], unit: number): Moves {
	return {
		ms,
		at: (t, much) => {
			const rows = steps(t).flatMap(({ pin = [0, 0], turn = 0, by = [0, 0, 0] }) => {
				const [sin, cos] = [Math.sin(turn * much), Math.cos(turn * much)];
				const [x, y] = [fx - pin[0], fy - pin[1]];
				const go = [cos * x - sin * y - x, sin * x + cos * y - y, 0].map(
					(each, k) => (each + by[k]! * much) / unit,
				);
				return [cos, -sin, 0, go[0]!, sin, cos, 0, go[1]!, 0, 0, 1, go[2]!];
			});
			return new Float32Array([...STILL, ...rows]);
		},
	};
}

/** Stands where a project's model is not here (yet): only the edges of a cube, so that nobody takes it for the thing itself. */
export const GHOST: Solid = { ...solidOf(edges(3, 0.024), 9), airy: true };

/** The twelve edges of a cube with sides of `side`, as bars of `thick`. */
function edges(side: number, thick: number): Block[] {
	const ends = [0, side - thick];
	return [0, 1, 2].flatMap((along) =>
		ends.flatMap((a) =>
			ends.map((b) => {
				const at = (l: number, more: number): Spot => {
					const spot = [a + more, b + more];
					spot.splice(along, 0, l);
					return spot as unknown as Spot;
				};
				return { from: at(0, 0), to: at(side, thick), color: "#8296aa" };
			}),
		),
	);
}
