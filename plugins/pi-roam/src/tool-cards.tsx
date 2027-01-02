// The transcript's cards of the agents' tools; a make's ends in the design with its Open.

import { agentTool, type FacetSelf } from "@earendil-works/pi-roam/v1";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ItemCall, ThingItem, type ToolCard, toolCard } from "@earendil-works/pi-roam/v1/web/transcript";
import { type DesignId, DesignKind, type Step } from "./contract.ts";
import { messages } from "./messages.ts";

const WORDS = {
	make: ["cardMade", "cardMaking"],
	guide: ["cardGuide", "cardGuiding"],
	setup: ["cardSetUp", "cardSettingUp"],
	sketch: ["cardSketched", "cardSketching"],
	write: ["cardWrote", "cardWriting"],
	build: ["cardBuilt", "cardBuilding"],
	check: ["cardChecked", "cardChecking"],
	simulate: ["cardSimulated", "cardSimulating"],
	stress: ["cardStressed", "cardStressing"],
	plan: ["cardPlanned", "cardPlanning"],
	slice: ["cardSliced", "cardSlicing"],
	export: ["cardExported", "cardExporting"],
	version: ["cardSaved", "cardSaving"],
	feedback: ["cardFeedback", "cardReading"],
} as const satisfies Record<Step | "make", readonly [string, string]>;

export function designCards(self: FacetSelf): void {
	for (const [verb, [done, running]] of Object.entries(WORDS)) {
		const card: ToolCard = {
			describe: () => ({ kind: "tool", verb: messages.message(done) }),
			running: () => ({ kind: "tool", verb: messages.message(running) }),
			summary: (count) => ({ message: messages.message("cardSteps", count), count }),
		};
		toolCard(
			self,
			agentTool(DesignKind.name, verb),
			verb === "make" ? { ...card, standalone: true, item: Made } : card,
		);
	}
}

/** The design a make made: its subject's once its script settled, its answer's while the call is live. */
function Made({ call }: { readonly call: ItemCall }) {
	const { t } = useMessages(messages);
	const design = designOf(call.subject) ?? designOf(parsed(call.output));
	return design === undefined ? null : (
		<ThingItem said={t("itemMade")} session={call.session} thing={design} unseen={t("itemUnseen")} />
	);
}

function designOf(value: unknown): DesignId | undefined {
	if (typeof value !== "object" || value === null || !("design" in value)) return undefined;
	return typeof value.design === "string" ? (value.design as DesignId) : undefined;
}

function parsed(text: string | undefined): unknown {
	try {
		return text === undefined ? undefined : JSON.parse(text);
	} catch {
		return undefined;
	}
}
