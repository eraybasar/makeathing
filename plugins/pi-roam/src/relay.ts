// The viewer's requests, passed on to Makeathing on this computer by Pi for the person who may use the design.

import { invalid } from "@earendil-works/pi-roam/v1";
import type { Answered, Asked } from "./contract.ts";
import { cut, PART, Parts } from "./parts.ts";

const parts = new Parts();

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

/** An answer as it goes to the asker: whole, or its first part with the others kept for them. */
function sized(viewer: string, answer: Answered, size: number): Answered {
	if (answer.body.length <= size) return answer;
	const id = crypto.randomUUID();
	const all = cut(answer.body, size);
	parts.keep(`${viewer} ${id}`, all);
	return { ...answer, body: all[0]!, held: { id, of: all.length } };
}

/** Passes one request on. A file comes back as base64 with its name, anything else as its text. */
export async function passed(
	viewer: string,
	asked: Asked,
	signal: AbortSignal | undefined,
	size = PART,
): Promise<Answered> {
	if (!known(asked.path)) throw invalid("args", "makeathing: not one of the viewer's requests");
	if (asked.rest !== undefined) {
		const body = parts.take(`${viewer} ${asked.rest.id}`, asked.rest.n);
		if (body === undefined) throw invalid("args", "makeathing: that answer is gone; ask again");
		return { status: 200, body, packed: false };
	}
	let sent = asked.body ?? "";
	if (asked.part !== undefined) {
		const { id, n, of } = asked.part;
		const whole = parts.gather(`${viewer} ${id}`, n, of, sent);
		if (whole === undefined) return { status: 202, body: "", packed: false };
		sent = whole;
	}
	const answer = await fetch(`${viewer}${asked.path}`, {
		method: asked.method,
		// Makeathing takes changes from its own page alone; Pi asks in its place, for a person it let in.
		headers: { origin: viewer, "x-makeathing": "1" },
		...(asked.method === "POST" ? { body: asked.packed === true ? Buffer.from(sent, "base64") : sent } : {}),
		...(signal === undefined ? {} : { signal }),
	});
	const named = answer.headers.get("content-disposition") ?? undefined;
	if (named === undefined) {
		return sized(viewer, { status: answer.status, body: await answer.text(), packed: false }, size);
	}
	const body = Buffer.from(await answer.arrayBuffer()).toString("base64");
	return sized(viewer, { status: answer.status, body, packed: true, named }, size);
}
