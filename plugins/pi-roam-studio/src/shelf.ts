// Makeathing's shelf (`src/shelf.js`) as a process of its own, started at its first use: a model is made by the CAD
// kernel, which is large, from a design, which is a program. Neither belongs in Pi's server.

import { type ChildProcess, fork } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { ChordError, type MessageData } from "@earendil-works/pi-roam/v1";
import { locate } from "./locate.ts";
import { messages } from "./messages.ts";

type Waiting = { readonly done: (answer: unknown) => void; readonly failed: (error: Error) => void };

function unavailable(text: string, message: MessageData): ChordError {
	return new ChordError({ code: "unavailable", message: `makeathing studio: ${text}`, details: { message } });
}

export class Shelf {
	readonly #own: string;
	#child: ChildProcess | undefined;
	#ended = false;
	#asked = 0;
	readonly #waiting = new Map<number, Waiting>();

	/** `own`: the plugin's folder, for the Makeathing it came with. */
	constructor(own: string) {
		this.#own = own;
	}

	/** Asks the shelf `ask`; it answers in its own words, checked against the contract on the way to the page. */
	ask<T>(ask: string, args: object = {}): Promise<T> {
		return new Promise<T>((done, failed) => {
			const child = this.#running();
			const n = ++this.#asked;
			this.#waiting.set(n, { done: done as (answer: unknown) => void, failed });
			child.send({ n, ask, args });
		});
	}

	#running(): ChildProcess {
		if (this.#ended) throw unavailable("stopped", messages.message("stopped"));
		if (this.#child !== undefined) return this.#child;
		const bin = locate(this.#own);
		if (bin === undefined) throw unavailable("Makeathing is not installed", messages.message("notFound"));
		const script = join(bin, "../../src/shelf.js");
		if (!existsSync(script)) throw unavailable(`no ${script}`, messages.message("tooOld"));
		// Pi's own Node: a desktop app's PATH may hold none, or an old one.
		const child = fork(script, [], {
			execPath: process.execPath,
			execArgv: [],
			cwd: homedir(),
			stdio: ["ignore", "ignore", "ignore", "ipc"],
		});
		const over = () => {
			if (this.#child !== child) return;
			this.#child = undefined;
			for (const { failed } of this.#waiting.values()) failed(unavailable("stopped", messages.message("stopped")));
			this.#waiting.clear();
		};
		child.on("exit", over);
		child.on("error", over);
		child.on("message", (said: { n: number; answer?: unknown; failed?: string }) => {
			const waiting = this.#waiting.get(said.n);
			this.#waiting.delete(said.n);
			if (said.failed === undefined) waiting?.done(said.answer);
			else waiting?.failed(unavailable(said.failed, messages.message("failed", said.failed)));
		});
		this.#child = child;
		return child;
	}

	close(): void {
		this.#ended = true;
		this.#child?.kill();
	}
}
