// The viewer as Pi serves it into a design's view: one page from Pi's own address (the desktop apps frame nothing else),
// in a sandbox with an origin of its own. It reaches neither Pi nor the network; what it needs it asks the view for.

import {
	type Ctx as Context,
	checkValue,
	forbidden,
	isChordError,
	type PiRoamPrincipal,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import type { HttpRequest, HttpResponse } from "@earendil-works/pi-roam/v1/server";
import { SignIns } from "@earendil-works/pi-roam/v1/server/sign-in";
import { DesignId, DesignKind } from "./contract.ts";
import { messages } from "./messages.ts";

type Ctx = Context<PiRoamPrincipal>;

const PATH = "/makeathing/design";
export const FRAME_ROUTE = `GET ${PATH}/:workspace/:design`;

const CSP = [
	"default-src 'none'",
	"script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:",
	"style-src 'unsafe-inline'",
	"img-src data: blob:",
	"font-src data:",
	"connect-src data: blob:",
	"worker-src blob:",
	"base-uri 'none'",
	"form-action 'none'",
	"sandbox allow-scripts",
].join("; ");

/** An address of the design's page, good for one load by the person asking. */
export async function frameUrl(workspace: WorkspaceId, design: DesignId, ctx: Ctx): Promise<string> {
	const person = ctx.principal;
	if (person?.kind !== "person" || person.signIn === undefined) {
		throw forbidden("makeathing: the live view needs a person's sign-in", { message: messages.message("noSignIn") });
	}
	const path = `${PATH}/${workspace}/${design}`;
	return (await (await ctx.get(SignIns, {})).urlToken({ signIn: person.signIn, path }, ctx)).url;
}

/** Answers the route: the page for a person who may use the design, 403 for anyone else. */
export async function framed(request: HttpRequest, ctx: Context): Promise<HttpResponse> {
	const { workspace, design } = request.params;
	if (checkValue(WorkspaceId, workspace) !== undefined || checkValue(DesignId, design) !== undefined) {
		return { kind: "error", status: 400 };
	}
	try {
		// Checked against their schemas just above.
		const held = await ctx.get(DesignKind.contract, {
			workspace: workspace as WorkspaceId,
			thing: design as DesignId,
		});
		try {
			if (held.page === undefined) return { kind: "error", status: 403 };
			const { html } = await held.page({}, ctx);
			return { kind: "html", body: html, headers: headers(request.framer) };
		} finally {
			held.release();
		}
	} catch (error) {
		if (isChordError(error) && error.code === "forbidden") return { kind: "error", status: 403 };
		throw error;
	}
}

/** Framed by Pi's page, and by what frames that (Radius). */
function headers(framer: string | undefined): Readonly<Record<string, string>> {
	return framer === undefined
		? { "Content-Security-Policy": `${CSP}; frame-ancestors 'self'`, "X-Frame-Options": "SAMEORIGIN" }
		: { "Content-Security-Policy": `${CSP}; frame-ancestors 'self' ${framer}` };
}
