// From a project's folder to its design in Pi: the one that is there, or a new one in a session of its own that works in
// the folder, so that the agent there reads the comments pinned in the 3D view.

import { mkdirSync, realpathSync, rmdirSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, sep } from "node:path";
import {
	type Ctx,
	type PersonId,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	RolePlaces,
	type ThingId,
	ThingsList,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { InstructionsKind } from "@earendil-works/pi-roam/v1/prompt";
import { makeThing, makeWorkspace, OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { DesignKind } from "./design.ts";

export type InPi = {
	readonly workspace: WorkspaceId;
	readonly thing: ThingId;
	readonly folder: string;
	readonly name: string;
};

/** The folder as the disk names it, so that a link and its target are one project. */
export function real(folder: string): string {
	try {
		return realpathSync(folder);
	} catch {
		return folder;
	}
}

/** Whether `folder` is only for a while: a copy an agent tries something on is no project of anyone's. */
export function temporary(folder: string, home = homedir()): boolean {
	// By either name of the root: a folder that is gone already has only the one it was given.
	const under = (root: string) => [root, real(root)].some((each) => real(folder).startsWith(each + sep));
	return (under(tmpdir()) || under("/tmp")) && !under(home);
}

/** `unread`: some did not answer, as when the plugin that serves them runs in another version than this one knows. */
export type Found = { readonly designs: readonly InPi[]; readonly unread: boolean };

/** Every design in Pi the caller can reach, with its folder; each has `ms` to answer. */
export async function designs(ctx: Ctx<PiRoamPrincipal>, ms: number): Promise<Found> {
	const places = await ctx.get(RolePlaces, {
		under: PI_WORKSPACE,
		kind: "" as never,
		containers: false,
		makes: "" as never,
		activity: false,
	});
	try {
		const listed = await places.list.watch(ctx);
		const all = await Promise.all(
			listed.value.rows.map(({ workspace, path }) => designsAt(workspace, path.at(-1)?.name ?? "", ctx, ms)),
		);
		await listed.stop();
		const each = all.flat();
		return { designs: each.filter((one) => one !== undefined), unread: each.includes(undefined) };
	} finally {
		places.release();
	}
}

async function designsAt(
	workspace: WorkspaceId,
	name: string,
	ctx: Ctx<PiRoamPrincipal>,
	ms: number,
): Promise<(InPi | undefined)[]> {
	const things = await ctx.get(ThingsList, { workspace, kind: DesignKind.name, from: "here" });
	try {
		const listed = await things.list.watch(ctx);
		const { rows } = listed.value;
		await listed.stop();
		return await Promise.all(rows.map(({ thing }) => soon(designAt(workspace, thing, name, ctx), ms)));
	} finally {
		things.release();
	}
}

/** The design with its folder and its place's name, or `undefined` for one the caller can't read. */
async function designAt(
	workspace: WorkspaceId,
	thing: ThingId,
	name: string,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<InPi | undefined> {
	const read = withTicks(await ctx.get(DesignKind.contract, { workspace, thing: thing as never }), "read");
	return read === undefined ? undefined : { workspace, thing, folder: real(read.folder.value), name };
}

/** `answer`, or `undefined` where it fails or takes longer: Pi waits for a contract's own version without an end. */
async function soon<T>(answer: Promise<T>, ms: number): Promise<T | undefined> {
	let timer: NodeJS.Timeout | undefined;
	const over = new Promise<undefined>((done) => {
		timer = setTimeout(done, ms, undefined);
	});
	try {
		return await Promise.race([answer.catch(() => undefined), over]);
	} finally {
		clearTimeout(timer);
	}
}

/** A new project: a folder of its own under ~/Makeathing, and an empty design there whose session's agent knows of it. */
export async function start(
	name: string,
	model: ModelChoice,
	person: PersonId,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<InPi> {
	const folder = freshFolder(name);
	try {
		return await make(folder, name, person, ctx, model);
	} catch (error) {
		// Only an empty one goes: `rmdir` refuses any other.
		try {
			rmdirSync(folder);
		} catch {}
		throw error;
	}
}

/** Makes ~/Makeathing/<name in plain letters>, or the next free one after it. */
function freshFolder(name: string): string {
	const root = join(homedir(), "Makeathing");
	mkdirSync(root, { recursive: true });
	const plain = name.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
	const words = plain.split(/[^a-z0-9]+/).filter((word) => word !== "");
	const base = words.slice(0, 5).join("-").slice(0, 40) || new Date().toISOString().slice(0, 10);
	for (let n = 1; ; n++) {
		const folder = join(root, n === 1 ? base : `${base}-${n}`);
		try {
			mkdirSync(folder);
			return real(folder);
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
		}
	}
}

/** What the agent of a new project is told, so that it makes no second design beside the one they are looking at. */
const told = (design: ThingId) =>
	`This session is for one 3D project. Its design is here already: ${design}, in your working folder, with a placeholder block at most. The person ` +
	"watches it live beside this chat, so there is no need to make or open one. Make another design only if they ask for it.";

/**
 * Makes the project in `folder` a design in Pi, in a session named after it. With `model` it is a new project: the
 * session's first message, about to come, names it, and `model` answers.
 */
export async function make(
	folder: string,
	name: string,
	person: PersonId,
	ctx: Ctx<PiRoamPrincipal>,
	model?: ModelChoice,
): Promise<InPi> {
	const things = await ctx.get(Things, {});
	const by = { kind: "person", person } as const;
	const machine = (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value;
	const { workspace } = await makeWorkspace(
		things,
		SessionWorkspace,
		{
			workspace: await things.pi({}, ctx),
			name,
			input: {
				...(machine === ""
					? {}
					: { location: { kind: "folder", location: { machine: machine as never, folder } } }),
				...(model === undefined ? {} : { model, nameFromFirstMessage: true }),
			},
			by,
		},
		ctx,
	);
	const { thing } = await makeThing(things, DesignKind, { workspace, name, input: { folder }, by }, ctx);
	if (model !== undefined)
		await makeThing(things, InstructionsKind, { workspace, name, input: { text: told(thing) }, by }, ctx);
	return { workspace, thing, folder, name };
}
