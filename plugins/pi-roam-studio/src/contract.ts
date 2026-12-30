// Makeathing Studio's app and its one object: the owner's projects on This device, their 3D models, and the printer setups.
// Data only: every facet imports it. The shapes are what Makeathing's `src/shelf.js` answers.

import {
	arr,
	bool,
	int,
	map,
	method,
	nullable,
	num,
	obj,
	oneOf,
	opt,
	Server,
	type Static,
	str,
	ThingId,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { shop } from "./plugin.ts";

export const ShopApp = shop.app("app");

/** What a built project says of itself: overall size in mm, how many pieces, how many of them printed, and their weight. */
export const Facts = obj({
	title: str(),
	about: str(),
	size: arr(num()),
	pieces: int(),
	printed: int(),
	grams: num(),
	tint: str(),
});
export type Facts = Static<typeof Facts>;

export const Project = obj({
	folder: str(),
	/** `false`: nobody has written its design yet. */
	begun: bool(),
	name: str(),
	/** When its files last changed, in ms. */
	changed: num(),
	/** Tells one state of its files from another: a model is of one of them. */
	stamp: str(),
	versions: int(),
	/** The printer it is set up for; `any`: for any printer; `null`: the usual one. */
	setup: nullable(
		obj({
			printer: nullable(str()),
			any: bool(),
			filament: nullable(str()),
			extras: arr(str()),
			printing: bool(),
		}),
	),
	facts: nullable(Facts),
	model: oneOf("ready", "old", "failed", "none"),
	why: str(),
});
export type Project = Static<typeof Project>;

/** What a model's bytes are: how many corners, how many of the triangles' corners are solid and see-through, how many groups of it move and over how many moments (see `Solid`). */
export const Shape = obj({
	corners: int(),
	solid: int(),
	clear: int(),
	size: arr(num()),
	face: num(),
	groups: int(),
	frames: int(),
});
export type Shape = Static<typeof Shape>;

/** `data`: base64 of gzip; `null`, as `shape`, where the project can't be built, `why` says. */
export const Model = obj({ facts: nullable(Facts), why: str(), shape: nullable(Shape), data: nullable(str()) });
export type Model = Static<typeof Model>;

const PRINTER = {
	name: str(),
	/** The build volume in mm. */
	size: arr(num()),
	/** The hottest nozzle and bed, in °C. */
	nozzle: num(),
	bed: num(),
	chamber: str(),
	/** The bed moves front to back under the nozzle. */
	slings: bool(),
};
export const Setup = obj({
	id: str(),
	name: str(),
	/** The nozzle's opening in mm. */
	tip: num(),
	printer: obj(PRINTER),
	extras: arr(str()),
	filament: nullable(str()),
	/** `false`: used last, but never kept. */
	kept: bool(),
});
export type Setup = Static<typeof Setup>;
export const Setups = obj({ chosen: nullable(str()), list: arr(Setup) });
export type Setups = Static<typeof Setups>;

export const Catalog = obj({
	/** The names of the ones to offer first. */
	popular: arr(str()),
	printers: arr(
		obj({
			...PRINTER,
			maker: str(),
			/** Its nozzle is hardened as sold. */
			hard: bool(),
			/** By extras (sorted, joined by commas), then by filament: whether it works, and why not. */
			fits: map(map(obj({ ok: bool(), why: opt(str()), note: opt(str()) }))),
		}),
	),
	filaments: arr(obj({ id: str(), label: str(), about: str() })),
	extras: arr(obj({ id: str(), label: str() })),
	tips: arr(num()),
});
export type Catalog = Static<typeof Catalog>;
export type Printer = Catalog["printers"][number];

const Folder = str({ min: 1, max: 4_000 });

/**
 * The shop, for Pi's owners only: it lists folders on This device, and making a model of one runs the design in it.
 */
export const Shop = shop.remote("shop", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	/** Whether the plugin with the 3D view is here. */
	state: { viewer: bool() },
	methods: {
		projects: method(obj({}), arr(Project)),
		/** The model of the project as it is now, made first where there is none. `again`: also if it failed before. */
		model: method(obj({ folder: Folder, again: opt(bool()) }), Model),
		setups: method(obj({}), Setups),
		catalog: method(obj({}), Catalog),
		/** Keeps a setup, a new one without `id`; answers its id. */
		keep: method(
			obj({
				id: opt(str()),
				name: str({ max: 60 }),
				printer: str({ min: 1, max: 100 }),
				tip: num(),
				extras: arr(str()),
				filament: nullable(str()),
			}),
			str(),
		),
		drop: method(obj({ id: str() })),
		/** Uses a setup from now on, or for the project in `folder` as well. */
		choose: method(obj({ id: str(), folder: opt(Folder) })),
		/** A new project: an empty design in a session of its own, whose agent `model` is. */
		start: method(
			obj({ name: str({ min: 1, max: 100 }), model: ModelChoice }),
			obj({ workspace: WorkspaceId, thing: ThingId, folder: str() }),
		),
		/** The design in Pi for the project in `folder`, made in a session of its own where there is none. */
		open: method(obj({ folder: Folder }), obj({ workspace: WorkspaceId, thing: ThingId })),
	},
});
