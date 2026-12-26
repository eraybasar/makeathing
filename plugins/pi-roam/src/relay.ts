// The viewer's requests, passed on to Makeathing on this computer by Pi for the person who may use the design.

import { invalid } from "@earendil-works/pi-roam/v1";
import type { Answered, Asked } from "./contract.ts";

/** The viewer's page in one file, for a frame inside Pi. */
export async function pageOf(viewer: string, signal: AbortSignal | undefined): Promise<string> {
	const answer = await fetch(`${viewer}/page?within=pi-roam`, signal === undefined ? {} : { signal });
	if (!answer.ok) throw invalid("args", "makeathing: this Makeathing is too old for the plugin; update it");
	return answer.text();
}

/** Whether `path` is one of Makeathing's own requests, and no way to anywhere else. */
export function known(path: string): boolean {
	return /^\/api\/[a-z]+(\?[^#\s\\]*)?$/.test(path);
}

/** Passes one request on. A file comes back as base64 with its name, anything else as its text. */
export async function passed(viewer: string, asked: Asked, signal: AbortSignal | undefined): Promise<Answered> {
	if (!known(asked.path)) throw invalid("args", "makeathing: not one of the viewer's requests");
	const answer = await fetch(`${viewer}${asked.path}`, {
		method: asked.method,
		// Makeathing takes changes from its own page alone; Pi asks in its place, for a person it let in.
		headers: { origin: viewer, "x-makeathing": "1" },
		...(asked.method === "POST"
			? { body: asked.packed === true ? Buffer.from(asked.body ?? "", "base64") : (asked.body ?? "") }
			: {}),
		...(signal === undefined ? {} : { signal }),
	});
	const named = answer.headers.get("content-disposition") ?? undefined;
	if (named === undefined) return { status: answer.status, body: await answer.text(), packed: false };
	const body = Buffer.from(await answer.arrayBuffer()).toString("base64");
	return { status: answer.status, body, packed: true, named };
}
