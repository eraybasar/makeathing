// A session's agent designs with the real Makeathing on a real server: makes a design, writes and builds it, and sees
// the picture; a step that fails tells it why; without Work on This device it can't. A comment pinned in the viewer
// reaches the agent once, and a Makeathing that died starts again.
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	type PiRoamPrincipal,
	ThingsList,
	until,
	Workspace,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { OneThing } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, AgentKind } from "@earendil-works/pi-roam/v1/sessions";
import {
	owner,
	person,
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";
import { type DesignId, DesignKind } from "../src/contract.ts";

const HERE = fileURLToPath(new URL("../", import.meta.url));
const DESIGN = `export default (_, k) => ({ title: 'Block', parts: { block: { shape: k.cylinder(30, 10), material: 'PLA', make: 'print' } } });\n`;

let t: TestServer;
let h: TestHarness;
let root: string;
let plugin: string;
let folder: string;
beforeEach(async () => {
	root = realpathSync(mkdtempSync(join(tmpdir(), "makeathing-pi-")));
	folder = join(root, "block");
	// The plugin as an install lays it out: here its folder holds Pi Roam's own plugins too, and none may hold another.
	plugin = join(root, "plugin");
	for (const each of ["src", "package.json", "plugin.json", "README.md"])
		cpSync(join(HERE, each), join(plugin, each), { recursive: true });
	process.env.MAKEATHING_BIN = join(HERE, "../../bin/makeathing.js");
	t = await testServer({ plugins: [plugin, TEST_MODEL_PROVIDER] }, context);
	h = await testHarness(t, { plugins: [plugin] }, context);
});
afterEach(async () => {
	try {
		await h?.close(context);
	} finally {
		await t?.close(context);
		rmSync(root, { recursive: true, force: true });
	}
});

/** Runs `code` as the agent's script; answers what the model reads of it. */
async function script(code: string): Promise<string> {
	h.respond([
		fauxAssistantMessage([fauxToolCall("codemode", { code })], { stopReason: "toolUse" }),
		fauxAssistantMessage([fauxText("Done.")]),
	]);
	assert.equal((await h.ask("Go on.", context)).status, "done");
	return h.results().at(-1)!.text;
}

it("makes, writes and builds a design, and sees it", async () => {
	const said = await script(`
		const { design, folder } = await tools.partwright__cad__design__make({ name: "Block", folder: ${JSON.stringify(folder)} });
		await tools.partwright__cad__design__write({ design, content: ${JSON.stringify(DESIGN)} });
		const built = await tools.partwright__cad__design__build({ design, views: ["iso"] });
		let wrong = "";
		try { await tools.partwright__cad__design__stress({ design, test: "none" }); } catch (error) { wrong = error.message; }
		return { folder, text: built.text, pictures: built.pictures.length, png: built.pictures[0].data.slice(0, 8), wrong };
	`);
	const answer = JSON.parse(said.slice(said.indexOf("{")));
	assert.equal(answer.folder, folder);
	assert.equal(readFileSync(join(folder, "design.mjs"), "utf8"), DESIGN);
	assert.match(answer.text, /30/);
	assert.equal(answer.pictures, 1);
	assert.equal(answer.png, "iVBORw0K");
	assert.notEqual(answer.wrong, "");
	assert.ok(existsSync(join(folder, ".makeathing")));
});

/** A design made by the agent in its session, built once. */
async function made(): Promise<DesignId> {
	const said = await script(`
		const { design } = await tools.partwright__cad__design__make({ name: "Block", folder: ${JSON.stringify(folder)} });
		await tools.partwright__cad__design__write({ design, content: ${JSON.stringify(DESIGN)} });
		await tools.partwright__cad__design__build({ design });
		return { design };
	`);
	return JSON.parse(said.slice(said.indexOf("{"))).design;
}

it("refuses an agent without Work on This device", async () => {
	const design = await made();
	await t.host.root(
		async (ctx) => {
			const device = (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value;
			assert.notEqual(device, "");
			const session = await ctx.get(Workspace, { workspace: h.workspace });
			const share = withTicks(session, "share");
			assert.ok(share);
			if (device !== "")
				await share.setRole({ thing: device, party: { kind: "agent", session: h.session }, role: "none" }, ctx);
		},
		context,
		{ principal: await owner(t, context) },
	);
	const said = await script(`await tools.partwright__cad__design__build({ design: ${JSON.stringify(design)} });`);
	assert.match(said, /Script failed/);
	assert.match(said, /machine/i);
});

/** The entries of the session's main conversation as its reader has them, each as JSON. */
async function transcript(ctx: Ctx<PiRoamPrincipal>): Promise<string[]> {
	const things = await ctx.get(ThingsList, { workspace: h.workspace, kind: AgentKind.name, from: "" });
	const [row] = (await until(things.list, (list) => list.rows.length > 0, within("the agent", ctx))).rows;
	const agent = await ctx.get(AgentKind.contract, { workspace: h.workspace, thing: idOf(AgentKind, row!)! });
	const conversation = (await until(agent.main, (key) => key !== null, within("its conversation", ctx)))!;
	const feed = withTicks(await ctx.get(AgentConversation, { session: h.session, conversation }), "read");
	assert.ok(feed);
	return (await feed.entries({ limit: 100, order: "descending" }, ctx)).items.map((entry) => JSON.stringify(entry));
}

it("passes a pinned comment to the agent once, and starts again after its process died", async () => {
	const design = await made();
	const mine = await owner(t, context);
	await t.host.root(
		async (ctx) => {
			const ref = await ctx.get(DesignKind.contract, { workspace: h.workspace, thing: design });
			const use = withTicks(ref, "use");
			assert.ok(use, "an owner may adjust and comment");
			const before = await use.news({}, ctx);
			const pin = async (text: string) => {
				const body = JSON.stringify({ kind: "point", text, targets: [{ part: "block" }] });
				const answer = await use.ask({ method: "POST", path: "/api/feedback", body }, ctx);
				assert.equal(answer.status, 200, answer.body);
				return (JSON.parse(answer.body) as { id: string }).id;
			};
			const id = await pin("Rounder edges here");
			const news = await use.news({ after: before.at }, ctx);
			assert.ok(news.told.some(({ event }) => event === "extras"));
			await assert.rejects(use.ask({ method: "GET", path: "/page" }, ctx), /not one of the viewer/);
			const file = await use.ask({ method: "GET", path: "/api/export?format=stl" }, ctx);
			assert.match(file.named ?? "", /\.stl/);
			assert.ok(file.packed && file.body.length > 100);
			await use.comment({ id }, ctx);
			await use.comment({ id }, ctx);
			const said = (await transcript(ctx)).filter((entry) => entry.includes("Rounder edges here"));
			assert.equal(said.length, 1, "a comment passed on twice arrives once");
			assert.match(said[0]!, /partwright__cad__design__feedback/);
			assert.match(said[0]!, /"parts":\["Block"\]/);
			await assert.rejects(use.comment({ id: "nothere" }, ctx), /no such open comment/);

			const { pid } = JSON.parse(readFileSync(join(folder, ".makeathing/server.json"), "utf8")) as { pid: number };
			process.kill(pid, "SIGKILL");
			await new Promise((ok) => setTimeout(ok, 500));
			assert.equal((await use.ask({ method: "GET", path: "/api/ping" }, ctx)).status, 200);
			const now = JSON.parse(readFileSync(join(folder, ".makeathing/server.json"), "utf8")) as { pid: number };
			assert.notEqual(now.pid, pid);
		},
		context,
		{ principal: mine },
	);
});

it("serves the live view from Pi in a sandbox, to who may use the design", async () => {
	const design = await made();
	const address = `http://127.0.0.1:${t.port}/makeathing/design/${h.workspace}/${design}`;
	const as = async (who: PiRoamPrincipal) => fetch(address, { headers: { authorization: `Bearer ${t.token(who)}` } });
	const shown = await as(await owner(t, context));
	assert.equal(shown.status, 200);
	assert.match(shown.headers.get("content-security-policy") ?? "", /sandbox allow-scripts;/);
	assert.match(await shown.text(), /data-within="pi-roam"/);
	assert.equal((await as(await person(t, { name: "Leo" }, context))).status, 403);
});
