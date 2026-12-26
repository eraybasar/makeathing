// What a live viewer tells its page as it happens (a new shape, a note, a version), kept for the pages that ask for it
// through Pi: a page asks for what came after what it has, and waits until something does.

/** One thing a viewer told: its event's name and its data. */
export type Told = { readonly event: string; readonly data: unknown };

/** How long a page waits for news before it asks again, and how long nobody has to ask before the viewer is let go. */
const WAIT_MS = 20_000;
const IDLE_MS = 60_000;
/** The most a page that fell behind gets; it then draws the design anew. */
const KEPT = 50;

/** Splits a server-sent event stream's text: the whole events in it, and the rest to go on from. */
export function toldIn(text: string): { readonly told: Told[]; readonly rest: string } {
	const blocks = text.split("\n\n");
	const rest = blocks.pop() ?? "";
	const told: Told[] = [];
	for (const block of blocks) {
		const event = /^event: (.+)$/m.exec(block)?.[1];
		const data = /^data: (.*)$/m.exec(block)?.[1];
		if (event !== undefined && data !== undefined) told.push({ event, data: JSON.parse(data) });
	}
	return { told, rest };
}

/** The news of the viewer at one address, from the first ask on. */
export class News {
	#told: Told[] = [];
	#at = 0;
	#waiting = new Set<() => void>();
	#ending = new AbortController();
	#idle: ReturnType<typeof setTimeout> | undefined;

	constructor(url: string, ended: () => void) {
		void this.#listen(url).finally(() => {
			this.close();
			ended();
		});
	}

	/** What came after `after`, waiting for it; `lost` when that is no longer known. Left out: only where it stands. */
	async since(after: number | undefined, signal: AbortSignal | undefined) {
		clearTimeout(this.#idle);
		if (after === this.#at && !this.#ending.signal.aborted) await this.#next(signal);
		this.#idle = setTimeout(() => this.close(), IDLE_MS);
		this.#idle.unref();
		const missed = after === undefined ? 0 : this.#at - after;
		const lost = missed < 0 || missed > this.#told.length;
		return { at: this.#at, lost, told: lost || missed === 0 ? [] : this.#told.slice(-missed) };
	}

	close(): void {
		clearTimeout(this.#idle);
		this.#ending.abort();
		for (const wake of this.#waiting) wake();
	}

	#next(signal: AbortSignal | undefined): Promise<void> {
		return new Promise((resolve) => {
			const wake = () => {
				clearTimeout(late);
				signal?.removeEventListener("abort", wake);
				this.#waiting.delete(wake);
				resolve();
			};
			const late = setTimeout(wake, WAIT_MS);
			signal?.addEventListener("abort", wake);
			this.#waiting.add(wake);
		});
	}

	async #listen(url: string): Promise<void> {
		try {
			const { body } = await fetch(`${url}/events`, { signal: this.#ending.signal });
			if (body === null) return;
			let text = "";
			for await (const chunk of body.pipeThrough(new TextDecoderStream())) {
				const { told, rest } = toldIn(text + chunk);
				text = rest;
				if (told.length === 0) continue;
				this.#told = [...this.#told, ...told].slice(-KEPT);
				this.#at += told.length;
				for (const wake of [...this.#waiting]) wake();
			}
		} catch {
			// The viewer ended, or nobody asked for a while: the next ask starts again.
		}
	}
}
