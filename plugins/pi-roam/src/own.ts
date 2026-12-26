// What a framed viewer says to its view, checked: the frame's page is untrusted.

import type { Asked } from "./contract.ts";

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
