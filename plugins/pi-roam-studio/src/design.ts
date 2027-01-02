// The design kind of the Makeathing plugin (`partwright.cad`), written out again: a plugin can't import another's files,
// and Pi knows a kind by its name, version and shape. So the gallery finds the designs in Pi and makes one without that
// plugin's code; without the plugin nothing serves the kind, and the gallery says so. A test holds this against the real
// one: a changed shape there is a change here.

import {
	arr,
	bool,
	editor,
	int,
	method,
	nul,
	obj,
	oneOf,
	opt,
	participant,
	plugin,
	str,
	TypedPath,
	unknown,
	viewer,
} from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";

const Part = obj({ id: str({ min: 8, max: 64 }), n: int(), of: int({ min: 1, max: 100 }) });
const Asked = obj({
	method: oneOf("GET", "POST"),
	path: str({ max: 2_000 }),
	body: opt(str()),
	packed: opt(bool()),
	part: opt(Part),
	rest: opt(obj({ id: str({ min: 8, max: 64 }), n: int() })),
});
const Answered = obj({
	status: int(),
	body: str(),
	packed: bool(),
	named: opt(str()),
	held: opt(obj({ id: str(), of: int() })),
});
const Step = oneOf(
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
const label = messages.message("see");

export const DesignKind = plugin("partwright.cad").thing("design", {
	version: 1,
	make: { atLeast: editor },
	state: { folder: str() },
	methods: {
		frame: method(obj({}), obj({ url: str() })),
		page: method(obj({}), obj({ html: str() })),
		ask: method(Asked, Answered),
		news: method(
			obj({ after: opt(int()) }),
			obj({ at: int(), lost: bool(), told: arr(obj({ event: str(), data: unknown() })) }),
		),
		comment: method(obj({ id: str({ min: 1, max: 100 }) }), nul()),
		run: method(obj({ step: Step, args: unknown() }), obj({ text: str(), pictures: arr(str()), failed: bool() })),
	},
	ticks: {
		read: { label, gives: ["folder"], atLeast: viewer },
		use: {
			label,
			for: "people",
			gives: ["read", "frame", "page", "ask", "news", "comment"],
			atLeast: participant,
		},
		work: { label, for: "agents", gives: ["read", "run"], atLeast: participant },
	},
	input: obj({ folder: opt(TypedPath) }),
});
