// The app's piece of the address: none is the gallery (or an opened project), `~printers` the printers, `~chat` an
// opened project with its session beside it. What follows belongs to the 3D view.

import type { RouteShape } from "@earendil-works/pi-roam/v1/web";

export type ShopRoute = "start" | "printers" | "chat";

export const shopRoute: RouteShape<ShopRoute> = {
	parse: ([first, ...rest]) =>
		first === "~printers" && rest.length === 0
			? { value: "printers", inner: [] }
			: first === "~chat"
				? { value: "chat", inner: rest }
				: { value: "start", inner: first === undefined ? [] : [first, ...rest] },
	format: (value) => (value === "start" ? [] : [`~${value}`]),
};
