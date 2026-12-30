// The parts that need no Pi: where the flow's objects stand, which model comes next, what a printer is built of, what
// can be picked for it, and the lines under a name.
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { gzipSync } from "node:zlib";
// @ts-expect-error: Makeathing is plain JavaScript.
import { POPULAR, PRINTERS, slings } from "../../../src/printers.js";
import { DesignKind as Real } from "../../pi-roam/src/contract.ts";
import type { Setup } from "../src/contract.ts";
import { DesignKind } from "../src/design.ts";
import { cameraOf, fitOf, keyed, onScreen, restOf, standOf } from "../src/flow-math.ts";
import { temporary } from "../src/open.ts";
import { type Look, lookOf, partsOf, printerSolid, standing } from "../src/printer-solid.ts";
import { shopRoute } from "../src/route.ts";
import { nextModel, usedBy } from "../src/shop-data.ts";
import { solidOf, unpacked } from "../src/solid.ts";
import { ago, nameOf } from "../src/words.ts";

it("names the very kind of thing the Makeathing plugin serves", () => {
	assert.equal(DesignKind.name, Real.name);
	assert.equal(DesignKind.contract.fingerprint, Real.contract.fingerprint);
});

it("stands one in front, the others behind it on both sides", () => {
	assert.deepEqual(standOf(0), { x: 0, z: -0, turn: -0, here: 1, lit: 1 });
	const [left, right, far] = [standOf(-1), standOf(1), standOf(2)];
	assert.equal(left.x, -right.x);
	assert.equal(left.turn, -right.turn);
	assert.ok(right.x > 1 && right.z < 0 && far.x > right.x && far.z < right.z && far.lit < right.lit);
	assert.equal(standOf(5).here, 0);
});

it("comes to rest at a place, and stays inside", () => {
	assert.equal(restOf(2, 2.05, 5), 2);
	assert.equal(restOf(2, 2.2, 5), 3);
	assert.equal(restOf(2, 1.7, 5), 1);
	assert.equal(restOf(2, 4.4, 5), 4);
	assert.equal(restOf(4, 4.3, 5), 4);
	assert.deepEqual(
		["ArrowRight", "ArrowLeft", "Home", "End", "PageDown", "x"].map((key) => keyed(key, 1, 4)),
		[2, 0, 0, 3, 3, undefined],
	);
	assert.equal(keyed("ArrowRight", 3, 4), 3);
});

it("draws the front object as large as asked, at the middle of its part of the room", () => {
	const frame = { wide: 1000, tall: 800, middle: 300, unit: 400 };
	const camera = cameraOf(frame);
	const [low, high] = [onScreen(camera, frame, [0, 0, 0]), onScreen(camera, frame, [0, 1, 0])];
	assert.ok(Math.abs(low.x - 500) < 1e-6 && Math.abs((low.y + high.y) / 2 - 300) < 6);
	assert.ok(Math.abs(low.y - high.y - 400) < 12);
	const back = onScreen(camera, frame, [0, 1, -2]);
	assert.ok(back.y > high.y - 60 && onScreen(camera, frame, [0, 0, -2]).y < low.y, "the floor goes up into the room");
	assert.equal(fitOf([0.4, 0.3, 1]), 1);
	assert.ok(fitOf([1, 0.5, 0.2]) <= 1.12 && fitOf([1, 0.5, 0.2]) > 0.9);
});

it("asks for the made models first, then the nearest", () => {
	const list = (...models: ("ready" | "old" | "failed" | "none")[]) =>
		models.map((model, n) => ({ folder: `/${n}`, stamp: "", model }));
	const none = () => false;
	assert.equal(nextModel(list("none", "none", "ready"), 0, none), 2);
	assert.equal(nextModel(list("none", "none", "none"), 1, none), 1);
	assert.equal(
		nextModel(list("none", "none"), 0, ({ folder }) => folder === "/0"),
		1,
	);
	assert.equal(
		nextModel(list("ready"), 0, () => true),
		-1,
	);
	assert.equal(
		nextModel(list("none", ...Array<"ready">(9).fill("ready")), 0, (p) => p.folder !== "/9"),
		-1,
		"too far",
	);
});

it("reads a packed model, and refuses one of another size", async () => {
	const { corners, triangles, solid, size, face } = solidOf(
		[
			{ from: [0, 0, 0], to: [2, 2, 2], color: "#ffffff", see: 60 },
			{ from: [0, 0, 0], to: [4, 2, 1], color: "#ff0000", round: 0.2 },
		],
		4,
	);
	assert.deepEqual(size, [1, 0.5, 0.5]);
	assert.ok(solid > 0 && solid < triangles.length);
	const bytes = new Uint8Array(corners);
	assert.equal(bytes[triangles[0]! * 16 + 15], 255, "the solid ones first");
	assert.equal(bytes[triangles[solid]! * 16 + 15], 60);
	const data = gzipSync(Buffer.concat([bytes, new Uint8Array(triangles.buffer)])).toString("base64");
	const shape = {
		corners: bytes.length / 16,
		solid,
		clear: triangles.length - solid,
		size: [...size],
		face,
		groups: 0,
		frames: 0,
	};
	const back = await unpacked(data, shape);
	assert.deepEqual([...back.triangles], [...triangles]);
	assert.deepEqual(new Uint8Array(back.corners), bytes);
	await assert.rejects(unpacked(data, { ...shape, solid: solid + 3 }), /another size/);
});

const printer = (more: object = {}) =>
	({
		name: "A",
		maker: "",
		short: "A",
		size: [256, 256, 256],
		nozzle: 300,
		bed: 100,
		chamber: "open",
		slings: true,
		...more,
	}) as Setup["printer"];

it("draws every printer Makeathing knows, each its own way, and any other by its kind", () => {
	const seen = new Set<Look>();
	for (const known of PRINTERS as (Setup["printer"] & object)[]) {
		const look = lookOf({ ...known, slings: slings(known) } as never);
		seen.add(look);
		assert.equal(look.kind !== "box", slings(known), `${known.name}: its bed slides or not`);
		assert.equal(
			look.sides === "none",
			look.kind === "box" && known.chamber === "open",
			`${known.name}: open or closed`,
		);
		for (const [k, side] of known.size.entries())
			assert.ok(look.out[k]! > side + 20, `${known.name} holds what it prints`);
		for (const enclosed of [false, true]) {
			const solid = solidOf(partsOf(look, known.size, enclosed), look.out[2]);
			assert.ok(Math.max(...solid.triangles) < solid.corners.byteLength / 16);
			assert.ok(Math.max(...solid.size) <= 1.0001 && Math.min(...solid.size) > 0.2);
			assert.ok(solid.solid > 0 && solid.solid <= solid.triangles.length);
		}
	}
	assert.ok(seen.size > 12);
	for (const name of POPULAR)
		assert.ok(
			PRINTERS.some((known: { name: string }) => known.name === name),
			name,
		);
	assert.equal(POPULAR.length, 12);
	const own = (more: object) => lookOf(printer({ name: "Mine", ...more }));
	assert.deepEqual(
		[own({}).kind, own({ slings: false }).sides, own({ slings: false, chamber: "heated" }).sides],
		["bridge", "none", "closed"],
	);
	assert.equal(printerSolid(printer(), false), printerSolid(printer(), false), "the same object for the same printer");
	assert.ok(standing(365) < standing(458) && standing(626) < 1);
});

it("shows a printer: its door opens and closes, bed and head move, all of it ends where it was", () => {
	const place = (rows: Float32Array, group: number, [x = 0, y = 0, z = 0]: readonly number[]) =>
		[0, 1, 2].map((r) => {
			const [a = 0, b = 0, c = 0, d = 0] = rows.slice((group * 3 + r) * 4, (group * 3 + r) * 4 + 4);
			return a * x + b * y + c * z + d;
		});
	const near = (a: readonly number[], b: readonly number[]) => a.every((x, k) => Math.abs(x - b[k]!) < 1e-5);
	const { moves } = printerSolid(printer({ name: "Bambu Lab P1S", slings: false, chamber: "closed" }), false);
	const handle = [0.3, -0.42, 0.4];
	for (const t of [0, 1])
		for (const group of [0, 1, 2, 3, 4]) assert.ok(near(place(moves!.at(t, 1), group, handle), handle));
	const [x = 0, y = 0, z = 0] = place(moves!.at(0.5, 1), 4, handle);
	assert.ok(
		y < handle[1]! - 0.4 && x < 0 && Math.abs(z - 0.4) < 1e-5,
		"towards the one who looks, about its left side",
	);
	assert.ok(near(place(moves!.at(0.5, 0), 4, handle), handle), "none of it");
	assert.ok(place(moves!.at(0.5, 1), 1, handle)[2]! < 0.4, "the bed goes down");
	for (const known of PRINTERS as Setup["printer"][]) {
		const look = lookOf({ ...known, slings: slings(known) });
		const used = new Set(partsOf(look, known.size, false).flatMap(({ on = 0 }) => on));
		assert.equal(used.has(4), look.kind === "box" && look.sides !== "none", `${known.name}: a door`);
		for (const group of [1, 2, 3]) assert.ok(used.has(group), `${known.name}: moves`);
	}
});

it("plays a project's movement between its moments", async () => {
	const shape = { corners: 0, solid: 0, clear: 0, size: [1, 1, 1], face: 0, groups: 1, frames: 3 };
	const rows = [0, 0.2, 0].flatMap((x) => [1, 0, 0, x, 0, 1, 0, 0, 0, 0, 1, 0]);
	const data = gzipSync(new Uint8Array(new Float32Array(rows).buffer)).toString("base64");
	const { moves } = await unpacked(data, shape);
	const x = (t: number, much = 1) => Math.round(moves!.at(t, much)[15]! * 1_000) / 1_000;
	assert.deepEqual([x(0), x(0.25), x(0.5), x(1), x(0.5, 0.5), x(2)], [0, 0.1, 0.2, 0, 0.1, 0]);
});

it("takes a folder of the computer's temporary ones for no project, unless home is there too", () => {
	assert.equal(temporary(join(tmpdir(), "a", "stand"), "/home/me"), true);
	assert.equal(temporary("/tmp/stand", "/home/me"), true);
	assert.equal(temporary("/home/me/Makeathing/stand", "/home/me"), false);
	assert.equal(temporary("/tmpest/stand", "/home/me"), false);
	assert.equal(temporary(join(tmpdir(), "me", "stand"), join(tmpdir(), "me")), false);
});

it("stores what is larger than the room smaller, and draws it at its size", () => {
	const { size, fit } = solidOf([{ at: [0, 0, 0], axis: 0, r: 100, hole: 20, long: 30, color: "#ffffff" }], 100);
	assert.ok(Math.abs(size[2]! * fit! - 2) < 1e-6 && size[2]! <= 1);
});

it("knows the setup a project prints with", () => {
	const setup = (id: string, name: string, filament: string) =>
		({ id, name: "", tip: 0.4, extras: [], filament, kept: true, printer: printer({ name }) }) as Setup;
	const setups = { chosen: "a", list: [setup("a", "A", "PLA"), setup("b", "B", "PLA"), setup("c", "B", "PETG")] };
	const own = (name: string | null, filament: string | null) => ({
		setup: { printer: name, any: name === null, filament, extras: [], printing: true },
	});
	assert.equal(usedBy(undefined, setups), "a");
	assert.equal(usedBy({ setup: null }, setups), "a");
	assert.equal(usedBy(own("B", "PETG"), setups), "c");
	assert.equal(usedBy(own("B", "ABS"), setups), "b");
	assert.equal(usedBy(own(null, "PLA"), setups), null);
});

it("reads and writes its piece of the address, and leaves the rest to the 3D view", () => {
	assert.deepEqual(shopRoute.parse([]), { value: "start", inner: [] });
	assert.deepEqual(shopRoute.parse(["~printers"]), { value: "printers", inner: [] });
	assert.deepEqual(shopRoute.parse(["~chat", "part"]), { value: "chat", inner: ["part"] });
	assert.deepEqual(shopRoute.parse(["part", "a"]), { value: "start", inner: ["part", "a"] });
	assert.deepEqual(shopRoute.format("chat"), ["~chat"]);
	assert.deepEqual(shopRoute.format("start"), []);
});

it("says how long ago, in the page's language", () => {
	const now = Date.UTC(2026, 0, 10);
	assert.equal(ago(now - 86_400_000, now, "en"), "yesterday");
	assert.equal(ago(now - 2 * 86_400_000, now, "de"), "vorgestern");
	assert.equal(ago(now - 3 * 3_600_000, now, "en"), "3 hours ago");
});

it("names a new project by the start of what was said", () => {
	assert.equal(nameOf("  A phone stand\nwith a hole"), "A phone stand");
	assert.equal(nameOf(`${"word ".repeat(30)}`), `${"word ".repeat(12).trim()}…`);
	assert.equal(nameOf(""), "");
});
