// Makeathing's process on the server: one `makeathing mcp` for this Pi, started at its first use. It draws, tests and
// serves the live viewers; ending the plugin ends it, and one that died starts again at the next call.
// A process of its own because the CAD kernel is large and a design is a program: neither belongs in Pi's server.

import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname } from "node:path";
import { pluginFile } from "@earendil-works/chord/plugins";
import {
	arr,
	bool,
	ChordError,
	contribute,
	type FacetHost,
	int,
	invalid,
	type MessageData,
	map,
	method,
	obj,
	opt,
	type PiRoamPrincipal,
	str,
	unknown,
} from "@earendil-works/pi-roam/v1";
import { McpClient, StdioTransport } from "@earendil-works/pi-roam/v1/server";
import { StepAnswer } from "./contract.ts";
import { locate } from "./locate.ts";
import { messages } from "./messages.ts";
import { News } from "./news.ts";
import { makeathing } from "./plugin.ts";

/** The longest a step may take: a fine stress test of a large design takes minutes. */
const STEP_MS = 10 * 60_000;

export const Engine = makeathing.local("engine", {
	version: 1,
	params: {},
	members: {
		/** The live viewers' addresses, by folder; empty once the process ended. */
		viewers: map(str()),
		/** Opens `folder`, starting a design in it if it has none; answers its viewer's address. */
		open: method(obj({ folder: str() }), obj({ url: str(), text: str() })),
		/** What the viewer at `url` told after `after` (see `News`). */
		news: method(
			obj({ url: str(), after: opt(int()) }),
			obj({ at: int(), lost: bool(), told: arr(obj({ event: str(), data: unknown() })) }),
		),
		/** Runs Makeathing's tool `step` on `folder`. */
		run: method(obj({ folder: str(), step: str(), args: unknown() }), StepAnswer),
	},
});

/** A failure that may pass, in words for people. */
function unavailable(text: string, message: MessageData): ChordError {
	return new ChordError({ code: "unavailable", message: `makeathing: ${text}`, details: { message } });
}

/** Serves the engine on `host` and keeps it for the plugin's life. */
export function serveEngine(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Engine, (_params, self) => {
		const viewers = self.writable<Record<string, string>>({});
		let running: Promise<McpClient> | undefined;
		let ended = false;
		const news = new Map<string, News>();

		const start = async (): Promise<McpClient> => {
			const script = locate(dirname(pluginFile("package.json")));
			if (script === undefined) {
				throw unavailable(
					"not installed: put the makeathing command on the PATH, or set MAKEATHING_BIN to its bin/makeathing.js",
					messages.message("notFound"),
				);
			}
			const client = new McpClient({ name: "pi-roam", version: "0.1.0", requestTimeoutMs: STEP_MS });
			client.onClose(() => {
				running = undefined;
				if (!ended) viewers.set({});
			});
			await client.connect(
				// Pi's own Node: a desktop app's PATH may hold none, or an old one.
				new StdioTransport({ command: process.execPath, args: [script, "mcp"], cwd: homedir(), inheritEnv: true }),
			);
			return client;
		};
		const client = (): Promise<McpClient> => {
			if (ended) throw unavailable("stopped", messages.message("stopped"));
			if (running === undefined) {
				const starting = start();
				running = starting;
				// A failed start is told to its caller; the next call tries again.
				starting.catch(() => {
					if (running === starting) running = undefined;
				});
			}
			return running;
		};
		const call = async (step: string, args: Record<string, unknown>, signal: AbortSignal | undefined) => {
			const { content, isError } = await (await client()).callTool(
				step,
				args,
				signal === undefined ? {} : { signal },
			);
			const texts: string[] = [];
			const pictures: string[] = [];
			for (const part of content) {
				if (part.type === "text") texts.push(part.text);
				if (part.type === "image") pictures.push(part.data);
			}
			return { text: texts.join("\n"), pictures, failed: isError === true };
		};

		self.open(
			async () => null,
			async () => {
				ended = true;
				for (const each of news.values()) each.close();
				const last = running;
				running = undefined;
				await (await last?.catch(() => undefined))?.close();
			},
		);

		return {
			viewers: self.derive([viewers], ([now]) => now),
			open: async ({ folder }, ctx) => {
				mkdirSync(folder, { recursive: true });
				const { text, failed } = await call("open", { dir: folder }, ctx.abortSignal);
				const url = /Live viewer: (http:\/\/127\.0\.0\.1:\d+)/.exec(text)?.[1];
				if (failed || url === undefined) throw invalid("args", `makeathing: ${text}`);
				if (viewers.value[folder] !== url) viewers.set({ ...viewers.value, [folder]: url });
				return { url, text };
			},
			news: async ({ url, after }, ctx) => {
				let told = news.get(url);
				if (told === undefined) {
					const fresh = new News(url, () => {
						if (news.get(url) === fresh) news.delete(url);
					});
					news.set(url, fresh);
					told = fresh;
				}
				return told.since(after, ctx.abortSignal);
			},
			// The folder is the design's, whatever the arguments say.
			run: async ({ folder, step, args }, ctx) =>
				call(
					step,
					{ ...(args as Record<string, unknown>), ...(step === "guide" ? {} : { dir: folder }) },
					ctx.abortSignal,
				),
		};
	});
	contribute(host, makeathing.id("engine-held"), (self) => void self.get(Engine, {}));
}
