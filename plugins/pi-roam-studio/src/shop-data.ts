// What the page keeps of the shop: the projects, looked for again while someone is looking, and their 3D models, the
// ones nearest the front first. Models outlive the screen: coming back from a project shows them at once.

import { type PlainAccess, useAction } from "@earendil-works/pi-roam/v1/web";
import { useCallback, useEffect, useEffectEvent, useState } from "react";
import type { Catalog, Link, Model, Project, Setups, Shop } from "./contract.ts";
import { type Solid, unpacked } from "./solid.ts";

export type ShopAccess = PlainAccess<typeof Shop>;
export type Loaded<T> = { readonly value?: T; readonly error?: string };

const AGAIN_MS = 15_000;
/** Models asked for at once: the shelf makes one at a time, but hands out a made one at any time. */
const AT_ONCE = 3;

/** A list the shop answers, asked for now, whenever the page is looked at again, and every so often in between. */
function useAsked<T>(
	ask: (ctx: never) => Promise<T>,
	own: ShopAccess,
	every = AGAIN_MS,
): Loaded<T> & { readonly again: () => void } {
	const action = useAction(own);
	const [loaded, setLoaded] = useState<Loaded<T>>({});
	const load = useEffectEvent(async () => {
		const answer = await action.overlap((ctx) => ask(ctx as never));
		if (answer.kind === "done")
			setLoaded((last) =>
				JSON.stringify(last.value) === JSON.stringify(answer.value) && last.error === undefined
					? last
					: { value: answer.value },
			);
		else if (answer.kind === "failed") setLoaded((last) => ({ ...last, error: answer.error }));
	});
	const [turn, setTurn] = useState(0);
	// biome-ignore lint/correctness/useExhaustiveDependencies: `turn` asks again.
	useEffect(() => {
		const look = () => {
			if (document.visibilityState === "visible") void load();
		};
		void load();
		const timer = setInterval(look, every);
		document.addEventListener("visibilitychange", look);
		return () => {
			clearInterval(timer);
			document.removeEventListener("visibilitychange", look);
		};
	}, [turn, every]);
	return { ...loaded, again: useCallback(() => setTurn((n) => n + 1), []) };
}

export const useProjects = (shop: ShopAccess) => useAsked<Project[]>((ctx) => shop.projects({}, ctx), shop);
export const useSetups = (shop: ShopAccess) => useAsked<Setups>((ctx) => shop.setups({}, ctx), shop);

/** The connected printers, looked at often: a print moves on. */
export const useLinks = (shop: ShopAccess) => useAsked<Link[]>((ctx) => shop.links({}, ctx), shop, 5_000);

/** The name of the project in `folder`, also after its agent gave it another; `null` where it is none. */
export const useCalled = (shop: ShopAccess, folder: string) =>
	useAsked<string | null>((ctx) => shop.called({ folder }, ctx), shop);

export const useCatalog = (shop: ShopAccess) => useAsked<Catalog>((ctx) => shop.catalog({}, ctx), shop);

export type Made = {
	readonly facts: Model["facts"];
	readonly why: string;
	readonly stamp: string;
	readonly solid?: Solid;
};
const models = new Map<string, Made>();
/** Models kept: the ones used longest ago go first. */
const KEPT = 24;
/** How far from the front a model is asked for. */
const REACH = 5;

/** The project last in front: the gallery opens there again after a visit to one. */
let front: string | undefined;
export const lastFront = {
	get: () => front,
	set: (folder: string) => {
		front = folder;
	},
	/** Its model, to show while its 3D view starts. */
	solid: () => (front === undefined ? undefined : models.get(front)?.solid),
};

/** What the last model made of `folder` calls it, to show until the shop says. */
export const titleOf = (folder: string): string | undefined => models.get(folder)?.facts?.title;

/** The next project to ask a model for: the made ones first, then the nearest to the front. */
export function nextModel(
	projects: readonly Pick<Project, "folder" | "stamp" | "model">[],
	at: number,
	has: (project: Pick<Project, "folder" | "stamp">) => boolean,
): number {
	let best = -1;
	let least = Number.POSITIVE_INFINITY;
	for (const [n, project] of projects.entries()) {
		const off = Math.abs(n - at);
		if (off > REACH) continue;
		const cost = off + (project.model === "ready" || project.model === "failed" ? 0 : 1_000);
		if (cost < least && !has(project)) [best, least] = [n, cost];
	}
	return best;
}

const keyOf = ({ folder, stamp }: Pick<Project, "folder" | "stamp">) => `${stamp} ${folder}`;

/** The models as they come; `again` makes a failed one anew. */
export function useModels(shop: ShopAccess, projects: readonly Project[], at: number) {
	const action = useAction(shop);
	const [asking, setAsking] = useState<ReadonlySet<string>>(new Set());
	const ask = useEffectEvent(async (project: Project, again: boolean) => {
		const key = keyOf(project);
		setAsking((now) => new Set(now).add(key));
		const answer = await action.overlap((ctx) => shop.model({ folder: project.folder, again }, ctx));
		const { stamp, folder } = project;
		if (answer.kind === "failed") models.set(folder, { facts: project.facts, why: answer.error, stamp });
		if (answer.kind === "done") {
			const { facts, why, shape, data } = answer.value;
			try {
				const solid = shape === null || data === null ? undefined : await unpacked(data, shape);
				models.delete(folder);
				models.set(folder, { facts, why, stamp, ...(solid === undefined ? {} : { solid }) });
			} catch (error) {
				models.set(folder, { facts, why: String(error), stamp });
			}
			for (const old of models.keys()) {
				if (models.size <= KEPT) break;
				models.delete(old);
			}
		}
		setAsking((now) => {
			const left = new Set(now);
			left.delete(key);
			return left;
		});
	});
	useEffect(() => {
		if (asking.size >= AT_ONCE) return;
		const n = nextModel(
			projects,
			at,
			(project) =>
				!(project as Project).begun ||
				models.get(project.folder)?.stamp === project.stamp ||
				asking.has(keyOf(project)),
		);
		if (n >= 0) void ask(projects[n]!, false);
	}, [projects, at, asking]);
	return {
		/** The last model made, also while a newer one is on its way. */
		of: (project: Project): Made | undefined => models.get(project.folder),
		again: (project: Project) => void ask(project, true),
		making: (project: Project) => asking.has(keyOf(project)),
	};
}

/** The setup `project` prints with, or the usual one without a project; `null` where it is none of the kept ones. */
export function usedBy(project: Pick<Project, "setup"> | undefined, { chosen, list }: Setups): string | null {
	const own = project?.setup;
	if (!own) return chosen;
	const same = list.filter(({ printer }) => printer.name === own.printer);
	return (same.find(({ filament }) => filament === own.filament) ?? same[0])?.id ?? null;
}
