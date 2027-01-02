// The design kind's tools for a session's agents: Makeathing's own, each run on a design's folder through the server.

import {
	agentTool,
	arr,
	bool,
	defineFacet,
	int,
	type JsonObject,
	lit,
	map,
	num,
	obj,
	oneOf,
	opt,
	str,
	TypedPath,
	Workspace,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { chord, type ToolOutcome } from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	defineTool,
	getThingWith,
	MAKER_NOTE,
	makeAsAgents,
	type SessionObjects,
	thingTools,
	WORKSPACE_FROM,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { DesignId, DesignKind, type Step } from "./contract.ts";

export default defineFacet((_host, self) => {
	thingTools(self, DesignKind, {
		description:
			"3D designs: real, parametric objects to print, cut or build, with physics, stress tests, files and build steps, " +
			"shown live. Use it when someone wants a physical object made or changed.",
		instructions: INSTRUCTIONS,
		tools: ({ here }) => [make(here), ...STEPS.map(stepTool)],
	});
});

const OPEN = agentTool(Workspace.name, "open");
const named = (verb: string) => agentTool(DesignKind.name, verb);

const INSTRUCTIONS = [
	"You write one file, `design.mjs`, in the design's folder; Makeathing turns it into exact solids and shows them live.",
	`1. ${named("guide")} once before your first design: how to write a design, its tests and its plan.`,
	"2. If it will be 3D printed, ask which printer and filament they have, in one message with anything else that " +
		`decides the design. Never guess. Record the answer with ${named("setup")}.`,
	`3. ${named("make")}, then ${OPEN}({ thing: design }) at once, so they watch it take shape beside the chat.`,
	`4. ${named("sketch")} the idea within the first minute. Then write design.mjs (your file tools, in the folder make ` +
		`answered, or ${named("write")}), ${named("build")}, and look at the picture every time: \`image(answer.pictures[0])\`.`,
	`5. Fix every CLASH and WARNING, then ${named("check")}; ${named("simulate")} what moves or stands, ${named("stress")} ` +
		`what carries a load. Save a ${named("version")} after each change worth keeping.`,
	"6. A comment they pin on the design arrives as their message. Read it with " +
		`${named("feedback")} (the part, the place, a picture), change only that, then call it again with \`done\` and a short \`reply\`.`,
	"Say results as estimates: nothing here proves a part is safe.",
].join("\n");

const FROM = `\`design\` from ${agentTool(Workspace.name, "things")} or a make's answer`;

/** A picture as code mode's `image()` takes it. */
const Picture = obj({ type: lit("image"), data: str(), mimeType: str() });
const Report = obj({ text: str(), pictures: arr(Picture) });

/** Fields as an object schema takes them. */
type Fields = Parameters<typeof obj>[0];

/** One of Makeathing's tools: its name, what it does and what it takes besides the design. */
type Spec = {
	readonly step: Step;
	readonly about: string;
	readonly takes: Fields;
	readonly reads?: true;
};

const point = arr(num(), { min: 3, max: 3 });

const STEPS: readonly Spec[] = [
	{
		step: "guide",
		reads: true,
		about: "How to write a design, its tests and its plan. Read it once before your first.",
		takes: {},
	},
	{
		step: "setup",
		about:
			"What they will print with. With nothing but the design it says what is settled and what they used last time; with " +
			"their answers it records them and lists the filaments that printer can use. Ask the person first.",
		takes: {
			printer: opt(str({ max: 100 })),
			custom: opt(
				obj({
					name: str({ max: 100 }),
					size: point,
					nozzle: opt(num()),
					bed: opt(num()),
					chamber: opt(oneOf("open", "closed", "heated")),
					hard: opt(bool()),
				}),
			),
			filament: opt(str({ max: 40 })),
			extras: opt(arr(str({ max: 40 }))),
			needs: opt(arr(str({ max: 40 }))),
			printing: opt(bool()),
		},
	},
	{
		step: "sketch",
		about:
			"Shows the idea at once as rough see-through shapes. `text`, one item a line, mm: `part NAME`, then `box x y z width " +
			"depth height [round r]`, `cylinder x y z diameter height [axis x|y|z]`, `ball x y z diameter`, `rod x y z x y z " +
			"diameter`, `ring x y z diameter thickness`; `mirror x|y`; `drop NAME`. `doing`: up to six words.",
		takes: {
			text: opt(str({ max: 20_000 })),
			doing: opt(str({ max: 60 })),
			part: opt(str({ max: 80 })),
			clear: opt(bool()),
		},
	},
	{
		step: "write",
		about: "Writes a design file (`design.mjs` when `file` is left out). Builds nothing.",
		takes: { file: opt(str({ max: 200 })), content: str({ max: 500_000 }) },
	},
	{
		step: "build",
		reads: true,
		about:
			"Builds it: sizes, mass, clashes and a picture. `views`: iso, isoback, under, front, back, left, right, top, bottom; " +
			"`only`: these parts; `section`: cut away along an axis; `explode`: 0 to 1; `joints`: a pose, `{ lid: 90 }`.",
		takes: {
			views: opt(arr(str({ max: 20 }), { max: 6 })),
			only: opt(arr(str({ max: 80 }))),
			section: opt(obj({ axis: oneOf("x", "y", "z"), at: opt(num()), flip: opt(bool()) })),
			explode: opt(num({ min: 0, max: 1 })),
			joints: opt(map(num())),
		},
	},
	{
		step: "check",
		reads: true,
		about: "Slower checks: clashes at rest and through each joint, broken geometry, how each part lies on the bed, supports, thin walls, bed fit.",
		takes: { printer: opt(str({ max: 100 })) },
	},
	{
		step: "simulate",
		reads: true,
		about: "Runs its physics scenes: standing, rolling, tipping, joints, dropped objects.",
		takes: { scene: opt(str({ max: 80 })) },
	},
	{
		step: "stress",
		reads: true,
		about: "Estimates whether a part holds a steady load: margin, bend and a coloured picture.",
		takes: { test: str({ max: 80 }), cells: opt(int({ min: 500, max: 80_000 })) },
	},
	{ step: "plan", reads: true, about: "Shopping list, cut list, filament and assembly steps.", takes: {} },
	{
		step: "slice",
		reads: true,
		about: "What the print really takes: time, layers and grams for each plate, from Bambu Studio on this computer. Can take a minute. Sends nothing to a printer.",
		takes: { printer: opt(str({ max: 100 })) },
	},
	{
		step: "export",
		about: "Writes files into the design's `exports` folder: step, stl, 3mf (print beds), bambu (one Bambu Studio project with every plate, filament and setting; needs Bambu Studio on this computer), dxf, svg, or html (the viewer in one file).",
		takes: {
			format: oneOf("step", "stl", "3mf", "bambu", "dxf", "svg", "html"),
			part: opt(str({ max: 80 })),
			make: opt(str({ max: 20 })),
			printer: opt(str({ max: 100 })),
		},
	},
	{
		step: "version",
		about: "Saves a version, lists them, or goes back to one (the current state is saved first).",
		takes: {
			action: oneOf("save", "list", "restore"),
			title: opt(str({ max: 200 })),
			reason: opt(str({ max: 500 })),
			n: opt(int({ min: 1 })),
		},
	},
	{
		step: "feedback",
		about: "The open comments pinned in the viewer, with the part and a picture. `done`: ids you dealt with; `reply`: a short answer shown there.",
		takes: { done: opt(arr(str({ max: 100 }))), reply: opt(str({ max: 500 })) },
	},
];

/** A step's call is about its design: its card finds it once the script settled. */
const about = (args: object): JsonObject =>
	"design" in args && typeof args.design === "string" ? { design: args.design } : {};

/** The agents' tool for one of Makeathing's. */
function stepTool({ step, about: says, takes, reads }: Spec) {
	return defineTool({
		name: step,
		description: `${says} ${FROM}. Answers \`{ text, pictures }\`.`,
		parameters: obj({ design: DesignId, ...takes }),
		structuredOutputSchema: Report,
		subject: about,
		...(reads === true ? { replay: "safe" as const } : {}),
		execute: async ({ design, ...given }, _api, context) => {
			// Another printer than the known ones goes to Makeathing under the same name.
			const { custom, ...args } = given as Record<string, unknown>;
			if (custom !== undefined) args.printer = custom;
			const { text, pictures, failed } = await chord(
				async (ctx) => (await getThingWith(DesignKind, design as DesignId, "work", ctx)).run({ step, args }, ctx),
				context,
			);
			// What is wrong with a design is the agent's to read and mend.
			if (failed) throw new Error(text);
			const shown = pictures.map((data) => ({ type: "image" as const, data, mimeType: "image/png" }));
			return { output: [...shown, { type: "text" as const, text }], structuredOutput: { text, pictures: shown } };
		},
	});
}

/** A make's subject: the design it made, from its answer; none for a make that failed. */
function made(_args: object, outcome: ToolOutcome | undefined): JsonObject {
	const answer = outcome?.structuredOutput;
	const design = answer !== null && typeof answer === "object" && !Array.isArray(answer) ? answer.design : undefined;
	return typeof design === "string" ? { design } : {};
}

/** `make`: a design in the session, or at `workspace`. */
function make(here: SessionObjects["here"]) {
	return defineTool({
		name: "make",
		description:
			`Starts a 3D design in your session, or in a place (${WORKSPACE_FROM}). \`folder\`: a full path on This device, to ` +
			"open a design that is there or keep it in a project; left out, a new folder in ~/Makeathing. Answers `{ design, " +
			`folder }\`. They see nothing until you show it: next, ${OPEN}({ thing: design }). ${MAKER_NOTE}`,
		parameters: obj({ workspace: opt(WorkspaceId), name: str({ min: 1, max: 200 }), folder: opt(TypedPath) }),
		structuredOutputSchema: obj({ design: DesignId, folder: str() }),
		subject: made,
		execute: async ({ workspace, name, ...input }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const design = await makeAsAgents(here, workspace, DesignKind, { name, input }, ctx);
					return { design, folder: (await getThingWith(DesignKind, design, "read", ctx)).folder.value };
				}, context),
			),
	});
}
