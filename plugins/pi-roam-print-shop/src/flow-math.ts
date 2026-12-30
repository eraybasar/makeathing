// Where an object of the flow stands, how the room is framed, and where a swipe comes to rest. One unit is as tall as an
// object may be; x goes right, y up, z towards the one who looks.

export type Stand = {
	readonly x: number;
	readonly z: number;
	/** Turned about its upright axis besides its own, in radians. */
	readonly turn: number;
	/** 1 is all there, 0 gone. */
	readonly here: number;
	/** 1 in full light. */
	readonly lit: number;
};

/** The object `off` places from the front one (between places while it moves). */
export function standOf(off: number): Stand {
	const side = Math.sign(off);
	const far = Math.abs(off);
	const near = Math.min(far, 1);
	// Out of the way of the front one at once, then one behind another.
	const ease = near * near * (3 - 2 * near);
	const rest = Math.max(far - 1, 0);
	return {
		x: side * (ease * 1.12 + rest * 0.82),
		z: -(ease * 0.95 + rest * 0.6),
		turn: -side * ease * 0.5,
		here: Math.max(0, Math.min(1, 4.8 - far)),
		lit: 1 - 0.32 * ease - 0.05 * Math.min(rest, 4),
	};
}

/** The place a move from `from` to `to` rests at: a small one goes back, any other goes on at least one. */
export function restOf(from: number, to: number, count: number): number {
	const moved = to - from;
	const steps = Math.abs(moved) < 0.12 ? 0 : Math.sign(moved) * Math.max(1, Math.round(Math.abs(moved)));
	return Math.max(0, Math.min(count - 1, from + steps));
}

/** Where `key` leads from `at`; `undefined` for a key of someone else's. */
export function keyed(key: string, at: number, count: number): number | undefined {
	const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: count - 1, PageUp: at - 5, PageDown: at + 5 }[key];
	return to === undefined ? undefined : Math.max(0, Math.min(count - 1, to));
}

/** The camera: how far away, and how far it looks down (sine and cosine). */
const FAR = 5.2;
const DOWN = [Math.sin(0.17), Math.cos(0.17)] as const;
const NEAR_FAR = [1, 20] as const;

/** The room on screen, in pixels: its size, the middle of the objects' part of it, and how large one unit is there. */
export type Frame = {
	readonly wide: number;
	readonly tall: number;
	readonly middle: number;
	readonly unit: number;
};

/** The camera's matrix for `frame`, by columns; what stands at the front is `unit` pixels large. */
export function cameraOf({ wide, tall, middle, unit }: Frame): number[] {
	const [sin, cos] = DOWN;
	const [near, far] = NEAR_FAR;
	const fx = (2 * FAR * unit) / wide;
	const fy = (2 * FAR * unit) / tall;
	const shift = 1 - (2 * middle) / tall;
	const a = (near + far) / (near - far);
	const b = (2 * near * far) / (near - far);
	// Looks at the middle of an object, half a unit up.
	const up = -0.5 * cos;
	const back = -0.5 * sin - FAR;
	const row = (x: number, y: number, z: number, w: number) => [x, y, z, w];
	return [
		row(fx, 0, 0, 0),
		row(0, fy * cos - shift * sin, a * sin, -sin),
		row(0, -fy * sin - shift * cos, a * cos, -cos),
		row(0, fy * up - shift * back, a * back + b, -back),
	].flat();
}

/** Where a spot of the room is on screen, in pixels. */
export function onScreen(
	camera: readonly number[],
	{ wide, tall }: Frame,
	[x, y, z]: readonly [number, number, number],
) {
	const [X, Y, , W] = [0, 1, 2, 3].map(
		(r) => camera[r]! * x + camera[4 + r]! * y + camera[8 + r]! * z + camera[12 + r]!,
	) as [number, number, number, number];
	return { x: ((X / W + 1) / 2) * wide, y: ((1 - Y / W) / 2) * tall };
}

/** How much a model is made larger to stand in the flow: one unit tall at most, and not much wider. */
export const fitOf = (size: readonly number[]) =>
	Math.min(1 / (size[2] || 1), 1.12 / (Math.hypot(size[0] ?? 0, size[1] ?? 0) || 1), 1.6);
