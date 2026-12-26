// A comment pinned in the viewer, passed to the main agent of the session the design lives in, as the message of the
// person who pinned it. The page says only which comment; its words come from the design's folder.

import {
	agentTool,
	type Ctx,
	forbidden,
	type Host,
	invalid,
	type KindName,
	type PiRoamPrincipal,
	sessionOf,
	until,
	type Watchable,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { callerKey, SessionAccess } from "@earendil-works/pi-roam/v1/server";
import { SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { type DesignId, DesignKind, Pinned } from "./contract.ts";
import { messages } from "./messages.ts";

/** A comment as the viewer lists it. */
type Note = {
	readonly id: string;
	readonly text: string;
	readonly status: string;
	readonly parts?: readonly string[];
};

/** Where a comment goes: the design as its caller sees it. */
export type Target = {
	/** The server's host: `SessionControl` admits the server alone. */
	readonly host: Pick<Host<PiRoamPrincipal>, "root">;
	readonly workspace: WorkspaceId;
	readonly design: DesignId;
	readonly viewer: string;
	readonly given: Watchable<Readonly<Record<string, { readonly depth: number; readonly name: string }>>>;
	readonly place: Watchable<KindName | null>;
};

/** Passes comment `id` on; refused for a caller who may not send to that session's agent. */
export async function passOn(target: Target, id: string, ctx: Ctx<PiRoamPrincipal>): Promise<null> {
	const person = ctx.principal;
	if (person?.kind !== "person") throw forbidden("makeathing: only a person comments");
	const answers = await until(target.given, () => true, ctx);
	const seen = Object.hasOwn(answers, target.design) ? answers[target.design] : undefined;
	// Living in this very place (not coming down to it from above), and that place a session.
	if (seen?.depth !== 0 || (await until(target.place, () => true, ctx)) !== SessionWorkspace.name) {
		throw invalid("args", "makeathing: the design is in no session", { message: messages.message("noSession") });
	}
	const session = sessionOf(target.workspace);
	const access = await ctx.get(SessionAccess, { session, callerKey: callerKey(person) });
	try {
		const answer = await until(access.answer, (now) => now !== undefined, ctx);
		if (answer?.ticks.includes("send") !== true) {
			throw forbidden("makeathing: may not send to this session's agent", { message: messages.message("noSend") });
		}
		const note = (await notesOf(target.viewer, ctx.abortSignal)).find((each) => each.id === id);
		if (note === undefined || note.status !== "open") throw invalid("args", "makeathing: no such open comment");
		await target.host.root(
			async (root) =>
				(await root.get(SessionControl, { session })).send(
					{
						text: wordsOf(target.design, seen.name, note),
						entry: {
							kind: Pinned.kind,
							data: { design: target.design, name: seen.name, text: note.text, parts: partsOf(note) },
						},
						author: { kind: "person", person: person.person, name: person.name },
						// Per design: a comment sent twice arrives once.
						requestId: `${target.design}:${id}`,
						whenBusy: "followUp",
					},
					root,
				),
			ctx,
		);
	} finally {
		access.release();
	}
	return null;
}

/** The message: the person's words first, then where the agent finds the part and the picture. */
export function wordsOf(design: DesignId, name: string, note: Pick<Note, "id" | "text">): string {
	const read = agentTool(DesignKind.name, "feedback");
	return `${note.text}\n\n(Pinned on the 3D design "${name}". ${read}({ design: "${design}" }) shows the part and a picture; comment id ${note.id}.)`;
}

/** The parts a comment is on, their ids as words: `baseLid` is "Base lid". */
export function partsOf({ parts = [] }: Pick<Note, "parts">): string[] {
	return parts.slice(0, 8).map((id) => {
		const words = id
			.replace(/([a-z0-9])([A-Z])/g, "$1 $2")
			.replace(/[-_]+/g, " ")
			.toLowerCase();
		return words.charAt(0).toUpperCase() + words.slice(1);
	});
}

/** The comments the viewer at `url` lists. */
async function notesOf(url: string, signal: AbortSignal | undefined): Promise<readonly Note[]> {
	const answer = await fetch(`${url}/api/extras`, signal === undefined ? {} : { signal });
	const { feedback } = (await answer.json()) as { feedback?: readonly Note[] };
	return feedback ?? [];
}
