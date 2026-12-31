// The shop on the server: Makeathing's shelf behind an object for Pi's owners, and the way from a folder to its design.

import { dirname } from "node:path";
import { pluginFile } from "@earendil-works/chord/plugins";
import { type Ctx, defineFacet, invalid, type PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { admitOwner, ThingKinds } from "@earendil-works/pi-roam/v1/server";
import { type Catalog, type Heard, type Link, type Model, type Project, type Setups, Shop } from "./contract.ts";
import { DesignKind } from "./design.ts";
import { messages } from "./messages.ts";
import { designs, type InPi, make, real, start, temporary } from "./open.ts";
import { Shelf } from "./shelf.ts";

/** What Makeathing calls a design that nobody has written yet: nothing of theirs to show, only its session's name. */
const STARTER = "New design";

export default defineFacet((host) => {
	host.serve(
		Shop,
		(_params, principal, _admitted, self) => {
			// Admitted by `admitOwner`: the caller is a person, an owner.
			const { person } = principal as Extract<PiRoamPrincipal, { kind: "person" }>;
			const shelf = new Shelf(dirname(pluginFile("package.json")));
			self.open(
				async () => null,
				async () => shelf.close(),
			);
			const viewer = self.derive([self.registry(ThingKinds)], ([kinds]) => kinds.has(DesignKind.name));
			/** The projects last listed: a page names one of these and no other folder. */
			let known = new Map<string, Project>();
			const list = async (ctx: Ctx<PiRoamPrincipal>): Promise<Project[]> => {
				const made = viewer.value ? (await designs(ctx, 3_000)).designs : [];
				const inPi = new Map(
					made.filter(({ folder }) => !temporary(folder)).map(({ folder, name }) => [folder, name]),
				);
				const all = (await shelf.ask<Project[]>("projects", { folders: [...inPi.keys()] })).map((each) =>
					each.begun && each.name !== STARTER
						? each
						: { ...each, begun: false, name: inPi.get(each.folder) || each.name },
				);
				known = new Map(all.map((project) => [project.folder, project]));
				return all;
			};
			const project = async (folder: string, ctx: Ctx<PiRoamPrincipal>): Promise<Project> => {
				if (!known.has(folder)) await list(ctx);
				const found = known.get(folder);
				if (found === undefined)
					throw invalid("args", `makeathing studio: no project in ${folder}`, {
						message: messages.message("gone"),
					});
				return found;
			};
			/** Refuses where nothing could show a design. */
			const viewed = () => {
				if (!viewer.value)
					throw invalid("args", "makeathing studio: no plugin serves the 3D view", {
						message: messages.message("noViewer"),
					});
			};
			/** One at a time per folder: pressed twice, a project gets one session. */
			const opening = new Map<string, Promise<InPi>>();
			const design = async (folder: string, name: string, ctx: Ctx<PiRoamPrincipal>): Promise<InPi> => {
				const { designs: all, unread } = await designs(ctx, 10_000);
				const here = all.find((each) => each.folder === real(folder));
				if (here !== undefined) return here;
				// It may be one of those: a second session for it would be worse than a word about why.
				if (unread)
					throw invalid("args", "makeathing studio: a design in this Pi does not answer", {
						message: messages.message("otherVersion"),
					});
				return make(folder, name, person, ctx);
			};
			return {
				viewer,
				projects: (_args, ctx) => list(ctx),
				called: async ({ folder }, ctx) => {
					await list(ctx);
					return known.get(real(folder))?.name ?? null;
				},
				model: async ({ folder, again }, ctx) => {
					await project(folder, ctx);
					return shelf.ask<Model>("model", { folder, again: again === true });
				},
				setups: () => shelf.ask<Setups>("setups"),
				catalog: () => shelf.ask<Catalog>("catalog"),
				keep: (setup) => shelf.ask<string>("keep", setup),
				drop: ({ id }) => shelf.ask<null>("drop", { id }),
				links: () => shelf.ask<Link[]>("links"),
				nearby: () => shelf.ask<Heard[]>("nearby"),
				link: ({ host, serial, code, name, printer }) =>
					shelf.ask<string>("link", { host, serial, code, name, printer }),
				unlink: ({ serial }) => shelf.ask<null>("unlink", { serial }),
				picture: ({ serial }) => shelf.ask<string>("picture", { serial }),
				choose: async ({ id, folder }, ctx) => {
					if (folder !== undefined) await project(folder, ctx);
					return shelf.ask<null>("choose", { id, folder });
				},
				start: async ({ name, model }, ctx) => {
					viewed();
					const { workspace, thing, folder } = await start(name, model, person, ctx);
					return { workspace, thing, folder };
				},
				open: async ({ folder }, ctx) => {
					viewed();
					const { name } = await project(folder, ctx);
					const running = opening.get(folder) ?? design(folder, name, ctx).finally(() => opening.delete(folder));
					opening.set(folder, running);
					const { workspace, thing } = await running;
					return { workspace, thing };
				},
			};
		},
		{ admit: admitOwner },
	);
});
