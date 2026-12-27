// Large requests and answers in parts: Pi carries no message over 16 MB, and a detailed design, a big export or an added
// file is larger. Whoever has the large text cuts it; the other side asks for, or gathers, one part after another.

/** Letters in one part: even where each is written as three bytes, a part stays well under Pi's limit. */
export const PART = 4_000_000;
const KEEP_MS = 120_000;
const MOST = 400_000_000;

/** `text` in parts of at most `size`, no letter cut in two. */
export function cut(text: string, size = PART): string[] {
	const parts: string[] = [];
	for (let at = 0; at < text.length; ) {
		let end = Math.min(text.length, at + size);
		const last = text.charCodeAt(end - 1);
		if (end < text.length && end - at > 1 && last >= 0xd800 && last < 0xdc00) end--;
		parts.push(text.slice(at, end));
		at = end;
	}
	return parts.length > 0 ? parts : [""];
}

/** Parts waiting for the rest of a request, or for someone to fetch them. Forgotten after a while, oldest first. */
export class Parts {
	readonly #held = new Map<string, { parts: (string | undefined)[]; at: number }>();

	#tidy(): void {
		let size = 0;
		for (const [key, { parts, at }] of [...this.#held].reverse()) {
			size += parts.reduce((sum, part) => sum + (part?.length ?? 0), 0);
			if (Date.now() - at > KEEP_MS || (size > MOST && this.#held.size > 1)) this.#held.delete(key);
		}
	}

	/** Keeps an answer's parts under `key`. */
	keep(key: string, parts: string[]): void {
		this.#held.set(key, { parts: [...parts], at: Date.now() });
		this.#tidy();
	}

	/** Part `n` of what is kept under `key`; the last one ends it. */
	take(key: string, n: number): string | undefined {
		const entry = this.#held.get(key);
		const part = entry?.parts[n];
		if (entry === undefined || part === undefined) return undefined;
		entry.at = Date.now();
		if (n === entry.parts.length - 1) this.#held.delete(key);
		return part;
	}

	/** Adds part `n` of `of` to a request; answers the whole of it once every part is there. */
	gather(key: string, n: number, of: number, part: string): string | undefined {
		const entry = this.#held.get(key) ?? { parts: new Array<string | undefined>(of).fill(undefined), at: 0 };
		if (n >= of || entry.parts.length !== of) return undefined;
		entry.parts[n] = part;
		entry.at = Date.now();
		this.#held.delete(key);
		this.#held.set(key, entry);
		if (entry.parts.every((one) => one !== undefined)) {
			this.#held.delete(key);
			return entry.parts.join("");
		}
		this.#tidy();
		return undefined;
	}
}
