// What a framed viewer says to its view, checked: the frame's page is untrusted.

import type { Answered, Asked } from "./contract.ts";
import { cut, PART } from "./parts.ts";

/** One message of a viewer: a request for Makeathing, a comment pinned, a file to save, or that it listens for news. */
export type Said =
	| { readonly kind: "ask"; readonly n: number; readonly asked: Asked }
	| { readonly kind: "comment"; readonly id: string }
	| { readonly kind: "file"; readonly name: string; readonly blob: Blob }
	| { readonly kind: "listen" };

/** What `data` says; `undefined` for anything else. */
export function saidBy(data: unknown): Said | undefined {
	if (typeof data !== "object" || data === null) return undefined;
	const { makeathing, n, method, path, body, packed, id, name, blob } = data as Record<string, unknown>;
	switch (makeathing) {
		case "listen":
			return { kind: "listen" };
		case "comment":
			return typeof id === "string" && /^[\w-]{1,100}$/.test(id) ? { kind: "comment", id } : undefined;
		case "file":
			return typeof name === "string" && blob instanceof Blob
				? { kind: "file", name: name.replace(/[/\\]/g, "_").slice(0, 200), blob }
				: undefined;
		case "ask":
			if (typeof n !== "number" || typeof path !== "string" || (method !== "GET" && method !== "POST"))
				return undefined;
			return {
				kind: "ask",
				n,
				asked: { method, path, ...(typeof body === "string" ? { body } : {}), packed: packed === true },
			};
		default:
			return undefined;
	}
}

/** Asks for `asked` through `ask`, in as many messages as its size needs, and answers the whole. */
export async function whole(asked: Asked, ask: (one: Asked) => Promise<Answered>, size = PART): Promise<Answered> {
	const sent = cut(asked.body ?? "", size);
	let answer: Answered | undefined;
	if (sent.length === 1) answer = await ask(asked);
	else {
		const id = crypto.randomUUID();
		for (const [n, body] of sent.entries()) answer = await ask({ ...asked, body, part: { id, n, of: sent.length } });
	}
	const { held, ...first } = answer!;
	if (held === undefined) return first;
	const got = [first.body];
	for (let n = 1; n < held.of; n++) {
		got.push((await ask({ method: "GET", path: asked.path, rest: { id: held.id, n } })).body);
	}
	return { ...first, body: got.join("") };
}
