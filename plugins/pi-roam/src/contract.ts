// The design kind (`partwright.cad.design`): a folder on This device holding one Makeathing design. People see it live,
// turn it, drag its sizes and pin comments; agents design it with the kind's tools. Data only: every facet imports it.

import {
	arr,
	bool,
	editor,
	type IdOf,
	int,
	method,
	nul,
	obj,
	oneOf,
	opt,
	participant,
	type Static,
	str,
	TypedPath,
	unknown,
	viewer,
} from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";
import { makeathing } from "./plugin.ts";

/** The design's one view: Makeathing's live viewer. */
export const DesignView = makeathing.view("design");

/** Makeathing's own tools an agent's call may name. */
export const Step = oneOf(
	"setup",
	"sketch",
	"write",
	"build",
	"check",
	"simulate",
	"stress",
	"plan",
	"slice",
	"export",
	"version",
	"feedback",
	"guide",
);
export type Step = Static<typeof Step>;

/** What a step answers: its report, and its pictures as PNG in base64. */
export const StepAnswer = obj({ text: str(), pictures: arr(str()), failed: bool() });
export type StepAnswer = Static<typeof StepAnswer>;

/** One of the viewer's requests, to Makeathing's own `/api/` alone. */
export const Asked = obj({
	method: oneOf("GET", "POST"),
	path: str({ max: 2_000 }),
	body: opt(str()),
	packed: opt(bool()),
	/** `body` is one part of a larger one, sent under an id of the asker's. */
	part: opt(obj({ id: str({ min: 8, max: 64 }), n: int(), of: int({ min: 1, max: 100 }) })),
	/** Asks for part `n` of an answer that was too large for one message. */
	rest: opt(obj({ id: str({ min: 8, max: 64 }), n: int() })),
});
export type Asked = Static<typeof Asked>;
export const Answered = obj({
	status: int(),
	body: str(),
	packed: bool(),
	named: opt(str()),
	/** `body` is the first of `of` parts; the others are asked for with `rest`. */
	held: opt(obj({ id: str(), of: int() })),
});
export type Answered = Static<typeof Answered>;

/**
 * A design. Read shows where it is; Use opens the live viewer and passes a comment pinned there to the session's agent;
 * Work, agents' only, runs Makeathing's steps on it.
 */
export const DesignKind = makeathing.thing("design", {
	version: 1,
	make: { atLeast: editor },
	state: { folder: str() },
	methods: {
		/** Starts Makeathing if needed; answers an address of the live viewer on this Pi, good for one load. */
		frame: method(obj({}), obj({ url: str() })),
		/** The live viewer's page, for the route `frame` answers. */
		page: method(obj({}), obj({ html: str() })),
		/** What the viewer asks of Makeathing: its own requests, passed on. `packed`: the body is base64. */
		ask: method(Asked, Answered),
		/** What happened to the design after `after`, waiting a while for it; `lost`: too much, draw it anew. */
		news: method(
			obj({ after: opt(int()) }),
			obj({ at: int(), lost: bool(), told: arr(obj({ event: str(), data: unknown() })) }),
		),
		/** Passes the comment `id`, pinned in the viewer, to the agent of the session the design lives in. */
		comment: method(obj({ id: str({ min: 1, max: 100 }) }), nul()),
		/** Runs one of Makeathing's tools on the design's folder. */
		run: method(obj({ step: Step, args: unknown() }), StepAnswer),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["folder"], atLeast: viewer },
		use: {
			label: messages.message("tickUse"),
			for: "people",
			gives: ["read", "frame", "page", "ask", "news", "comment"],
			atLeast: participant,
		},
		work: { label: messages.message("tickWork"), for: "agents", gives: ["read", "run"], atLeast: participant },
	},
	/** Where it is kept; left out, a new folder in ~/Makeathing. */
	input: obj({ folder: opt(TypedPath) }),
});

export type DesignId = IdOf<typeof DesignKind>;
export const DesignId = str<DesignId>();

/** A comment pinned in the viewer, as the transcript draws it: a changed shape is a new entry kind. */
export type PinnedData = {
	readonly design: DesignId;
	readonly name: string;
	readonly text: string;
	/** The parts it points at, by name. */
	readonly parts: string[];
};

/** A pinned comment in a session's transcript. */
export const Pinned = makeathing.entry<PinnedData>("pinned");
