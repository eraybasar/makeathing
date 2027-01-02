// The shop on a real server with the real Makeathing: it lists projects, hands out their models, keeps printers and
// opens a project in one session however often it is pressed; without the 3D view's plugin it says so; and it is the
// owner's alone.
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	ThingsList,
	until,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { InstructionsKind } from "@earendil-works/pi-roam/v1/prompt";
import { Things } from "@earendil-works/pi-roam/v1/server";
import {
	owner,
	person,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testModelProvider,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { Shop } from "../src/contract.ts";
import { DesignKind } from "../src/design.ts";
import { make } from "../src/open.ts";

const HERE = fileURLToPath(new URL("../", import.meta.url));
const DESIGN = `export default (_, k) => ({ title: 'Block', parts: { block: { shape: k.cylinder(30, 10), material: 'PLA', make: 'print' } } });\n`;

let t: TestServer | undefined;
let root: string;
let folder: string;
const before = { HOME: process.env.HOME, MAKEATHING_HOME: process.env.MAKEATHING_HOME };
beforeEach(() => {
	root = realpathSync(mkdtempSync(join(tmpdir(), "print-shop-")));
	folder = join(root, "Makeathing/block");
	mkdirSync(folder, { recursive: true });
	writeFileSync(join(folder, "design.mjs"), DESIGN);
	// A home of its own: a test never sees the projects and printers of who runs it.
	process.env.HOME = root;
	process.env.MAKEATHING_HOME = join(root, "kept");
	process.env.MAKEATHING_BIN = join(HERE, "../../bin/makeathing.js");
});
afterEach(async () => {
	await t?.close(context);
	t = undefined;
	for (const [name, value] of Object.entries(before)) {
		if (value === undefined) delete process.env[name];
		else process.env[name] = value;
	}
	rmSync(root, { recursive: true, force: true });
});

/** These plugins, laid out as an install does: here their folders hold Pi Roam's own plugins too. */
function stage(...names: string[]): string[] {
	return names.map((name) => {
		for (const each of ["src", "package.json", "plugin.json", "README.md"])
			cpSync(join(HERE, "..", name, each), join(root, name, each), { recursive: true });
		return join(root, name);
	});
}
async function serve(...names: string[]): Promise<void> {
	t = await testServer({ plugins: stage(...names) }, context);
}
const as = <T>(who: PiRoamPrincipal, call: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) =>
	t!.host.root(call, context, { principal: who });

it("lists the projects, makes a model, and opens one in one session", async () => {
	await serve("pi-roam", "pi-roam-studio");
	await as(await owner(t!, context), async (ctx) => {
		const shop = await ctx.get(Shop, {});
		assert.equal(await until(shop.viewer, (on) => on, within("the 3D view", ctx)), true);
		const [project, ...others] = await shop.projects({}, ctx);
		assert.deepEqual(others, []);
		assert.equal(project!.name, "Block");
		assert.equal(project!.folder, folder);
		const model = await shop.model({ folder }, ctx);
		assert.equal(model.why, "");
		assert.ok(model.data!.length > 100 && model.shape!.solid > 0);
		assert.equal((await shop.projects({}, ctx))[0]!.model, "ready");
		await assert.rejects(shop.model({ folder: root }, ctx), /no project in/);

		const [one, two] = await Promise.all([shop.open({ folder }, ctx), shop.open({ folder }, ctx)]);
		assert.deepEqual(one, two, "pressed twice, it opens once");
		assert.deepEqual(await shop.open({ folder }, ctx), one, "and is found again");
		const design = withTicks(await ctx.get(DesignKind.contract, one as never), "read");
		assert.equal(design?.folder.value, folder);
	});
});

it("calls a project by its own name, whatever the session it is in is about", async () => {
	await serve("pi-roam", "pi-roam-studio");
	const mine = (await owner(t!, context)) as Extract<PiRoamPrincipal, { kind: "person" }>;
	await as(mine, async (ctx) => {
		await make(folder, "Design a small cable clip", mine.person, ctx);
		const shop = await ctx.get(Shop, {});
		await until(shop.viewer, (on) => on, within("the 3D view", ctx));
		assert.equal(await shop.called({ folder }, ctx), "Block");
		await shop.model({ folder }, ctx);
		writeFileSync(join(folder, "design.mjs"), DESIGN.replace("'Block'", "'Round block'"));
		assert.equal(await shop.called({ folder }, ctx), "Round block", "renamed, before it is built again");
		assert.equal(await shop.called({ folder: root }, ctx), null);
	});
});

it("starts a new project in a folder and a session of its own, and tells its agent so", async () => {
	t = await testServer({ plugins: [...stage("pi-roam", "pi-roam-studio"), TEST_MODEL_PROVIDER] }, context);
	const mine = (await owner(t, context)) as Extract<PiRoamPrincipal, { kind: "person" }>;
	const pi = await t.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
	const provider = await testModelProvider(t, { workspace: pi, by: mine }, context);
	await as(mine, async (ctx) => {
		const shop = await ctx.get(Shop, {});
		await until(shop.viewer, (on) => on, within("the 3D view", ctx));
		const model = { provider, model: "faux-1", thinking: "medium" } as never;
		const one = await shop.start({ name: "Ein Ständer für mein Handy, 70° steil", model }, ctx);
		assert.equal(one.folder, join(root, "Makeathing/ein-stander-fur-mein-handy"));
		const { workspace, thing } = one;
		const design = withTicks(await ctx.get(DesignKind.contract, { workspace, thing } as never), "read");
		assert.equal(design?.folder.value, one.folder);
		const told = await ctx.get(ThingsList, { workspace: one.workspace, kind: InstructionsKind.name, from: "here" });
		const { rows } = (await told.list.watch(ctx)).value;
		const text = withTicks(
			await ctx.get(InstructionsKind.contract, { workspace: one.workspace, thing: rows[0]!.thing as never }),
			"read",
		);
		assert.match(text!.text.value, new RegExp(one.thing));

		const two = await shop.start({ name: "Ein Ständer für mein Handy, 70° steil", model }, ctx);
		assert.equal(two.folder, `${one.folder}-2`, "one of the same name gets its own folder");
		const listed = await shop.projects({}, ctx);
		assert.deepEqual(listed.map(({ begun }) => begun).sort(), [false, false, true]);
		assert.equal(listed.find((each) => each.folder === one.folder)!.name, "Ein Ständer für mein Handy, 70° steil");
		assert.deepEqual(await shop.open({ folder: one.folder }, ctx), { workspace, thing });
		writeFileSync(join(one.folder, "design.mjs"), DESIGN);
		assert.equal((await shop.projects({}, ctx)).find((each) => each.folder === one.folder)!.name, "Block");
	});
});

it("keeps, uses and removes printers", async () => {
	await serve("pi-roam-studio");
	await as(await owner(t!, context), async (ctx) => {
		const shop = await ctx.get(Shop, {});
		assert.ok((await shop.catalog({}, ctx)).printers.length > 3);
		const id = await shop.keep({ name: "Desk", printer: "Bambu Lab A1", tip: 0.4, extras: [], filament: "PLA" }, ctx);
		await shop.choose({ id, folder }, ctx);
		assert.equal((await shop.setups({}, ctx)).chosen, id);
		assert.equal((await shop.projects({}, ctx))[0]!.setup?.printer, "Bambu Lab A1");
		await assert.rejects(shop.choose({ id, folder: root }, ctx), /no project in/);
		await shop.drop({ id }, ctx);
		assert.ok((await shop.setups({}, ctx)).list.every((setup) => !setup.kept));
	});
});

it("has no printer connected at first, and says why one can't be", async () => {
	await serve("pi-roam-studio");
	await as(await owner(t!, context), async (ctx) => {
		const shop = await ctx.get(Shop, {});
		assert.deepEqual(await shop.links({}, ctx), []);
		const one = { host: "printer", serial: "01P00TEST00001", code: "12345678", name: "", printer: "Bambu Lab A1" };
		await assert.rejects(shop.link(one, ctx), /address looks like/);
		await assert.rejects(shop.picture({ serial: one.serial }, ctx), /not connected any more/);
		await shop.unlink({ serial: one.serial }, ctx);
	});
});

it("says so without the plugin that draws the 3D view", async () => {
	await serve("pi-roam-studio");
	await as(await owner(t!, context), async (ctx) => {
		const shop = await ctx.get(Shop, {});
		assert.equal((await shop.projects({}, ctx)).length, 1);
		assert.equal(shop.viewer.value, false);
		await assert.rejects(shop.open({ folder }, ctx), /no plugin serves the 3D view/);
	});
});

it("lists the projects beside a 3D plugin of another version, and makes no second session", async () => {
	stage("pi-roam", "pi-roam-studio");
	// This shop knows the designs by a contract that is not theirs.
	const design = join(root, "pi-roam-studio/src/design.ts");
	const text = readFileSync(design, "utf8");
	const other = text.replace("state: { folder: str() }", "state: { folder: str(), other: str() }");
	assert.notEqual(other, text);
	writeFileSync(design, other);
	t = await testServer({ plugins: [join(root, "pi-roam"), join(root, "pi-roam-studio")] }, context);
	const mine = await owner(t, context);
	await as(mine, async (ctx) => {
		await make(folder, "Block", (mine as Extract<PiRoamPrincipal, { kind: "person" }>).person, ctx);
		const shop = await ctx.get(Shop, {});
		assert.equal((await shop.projects({}, ctx)).length, 1);
		await assert.rejects(shop.open({ folder }, ctx), /does not answer/);
	});
});

it("is the owner's alone", async () => {
	await serve("pi-roam-studio");
	await as(await person(t!, { name: "Leo" }, context), async (ctx) => {
		await assert.rejects(async () => (await ctx.get(Shop, {})).projects({}, ctx));
	});
});
