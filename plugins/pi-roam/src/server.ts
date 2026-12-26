// The design kind on the server: where each design is kept, who may run it, and Makeathing's process behind it.
// A design is a program that runs on This device, so making one and every step of an agent needs that machine too: a
// person's Use of it, an agent's Work, as for a terminal.

import { existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import {
	type Caller,
	type Ctx,
	callerKeyOf,
	contribute,
	defineFacet,
	invalid,
	type PiRoamPrincipal,
	str,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import {
	Gives,
	Http,
	OneThing,
	ServerRuntime,
	Things,
	thingServer,
	WorkspaceKindOf,
} from "@earendil-works/pi-roam/v1/server";
import { checkMachine, machineAnswer } from "@earendil-works/pi-roam/v1/server/environments";
import { passOn } from "./comments.ts";
import { DesignKind } from "./contract.ts";
import { Engine, serveEngine } from "./engine.ts";
import { FRAME_ROUTE, framed, frameUrl } from "./frame.ts";
import { messages } from "./messages.ts";
import { makeathing } from "./plugin.ts";
import { pageOf, passed } from "./relay.ts";

/** Where a design is kept: a full path on This device. */
const Folder = makeathing.thingValue(DesignKind, "folder", { version: 1, schema: str(), empty: "" });

export default defineFacet((host) => {
	serveEngine(host);
	thingServer(host, DesignKind, {
		values: [Folder],
		implement: ({ thing, workspace, caller, self }) => {
			const folder = Folder.at(self, thing).value;
			const engine = self.get(Engine, {});
			const given = self.get(Gives, { workspace, callerKey: callerKeyOf(caller) }).answers;
			const place = self.get(WorkspaceKindOf, { workspace }).kind;
			const runtime = self.registry(ServerRuntime);
			/** The design's viewer, started where it isn't running. */
			const viewer = async (ctx: Ctx<PiRoamPrincipal>): Promise<string> =>
				engine.viewers.value[folder.value] ?? (await engine.open({ folder: folder.value }, ctx)).url;
			return {
				folder: () => folder,
				frame: async (_args, ctx) => {
					await engine.open({ folder: folder.value }, ctx);
					return { url: await frameUrl(workspace, thing, ctx) };
				},
				page: async (_args, ctx) => ({ html: await pageOf(await viewer(ctx), ctx.abortSignal) }),
				ask: async (asked, ctx) => {
					// Adding a file writes to this computer, beside a program it runs: that needs the machine too.
					if (asked.path.startsWith("/api/import")) await checkDevice(workspace, caller, ctx);
					return passed(await viewer(ctx), asked, ctx.abortSignal);
				},
				news: async ({ after }, ctx) => engine.news({ url: await viewer(ctx), after }, ctx),
				comment: async ({ id }, ctx) => {
					const { url } = await engine.open({ folder: folder.value }, ctx);
					return passOn(
						{ host: runtime.value.host, workspace, design: thing, viewer: url, given, place },
						id,
						ctx,
					);
				},
				run: async ({ step, args }, ctx) => {
					await checkDevice(workspace, caller, ctx);
					// The first step opens the project, so the viewer is there before anything is drawn.
					if (engine.viewers.value[folder.value] === undefined) await engine.open({ folder: folder.value }, ctx);
					return engine.run({ folder: folder.value, step, args: args ?? {} }, ctx);
				},
			};
		},
		making: async ({ thing, workspace, input, by }, ctx) => {
			// A person's or an agent's make; the server's own and a plugin's are trusted code.
			if (by.kind === "person" || by.kind === "agent") await checkDevice(workspace, by, ctx);
			const folder = input.folder ?? freshFolder(thing);
			try {
				mkdirSync(folder, { recursive: true });
			} catch (error) {
				throw invalid("args", `makeathing: ${folder}: ${error instanceof Error ? error.message : String(error)}`, {
					message: messages.message("noFolder"),
				});
			}
			await Folder.start(thing, folder, ctx);
		},
		// The folder stays when the design goes from Pi: its files are the person's.
	});
	contribute(host, makeathing.id("frames"), (self) => {
		self.contribute(Http, {
			csp: { "frame-src": ["'self'"] },
			routes: { [FRAME_ROUTE]: { handler: (request, ctx) => framed(request, ctx) } },
		});
	});
});

/** Refuses a caller who may not use This device in `workspace`. */
async function checkDevice(workspace: WorkspaceId, caller: Caller, ctx: Ctx<PiRoamPrincipal>): Promise<void> {
	const device = (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value;
	if (device === "") throw invalid("args", "makeathing: This device is not ready");
	checkMachine(device, caller, await machineAnswer(await ctx.get(Things, {}), workspace, device, caller, ctx));
}

/** A folder of its own for a new design: today's date and the end of its id. */
function freshFolder(thing: string): string {
	const root = join(homedir(), "Makeathing");
	const day = new Date().toISOString().slice(0, 10);
	const name = `${day}-${thing.slice(-6).toLowerCase()}`;
	let folder = join(root, name);
	for (let n = 2; existsSync(folder); n++) folder = join(root, `${name}-${n}`);
	return folder;
}
