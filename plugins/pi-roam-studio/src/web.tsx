// Makeathing Studio on the page: its app, its tile on Pi's home, and its texts.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { appView, LayersIcon } from "@earendil-works/pi-roam/v1/web";
import { homePart } from "@earendil-works/pi-roam/v1/web/home";
import { ShopApp } from "./contract.ts";
import { messages } from "./messages.ts";
import { shop } from "./plugin.ts";
import { shopRoute } from "./route.ts";
import { ShopAppView, ShopTile } from "./shop-app.tsx";

export default defineFacet((_host, self) => {
	appView(self, {
		id: ShopApp,
		title: messages.message("app"),
		icon: LayersIcon,
		component: ShopAppView,
		route: shopRoute,
	});
	homePart(self, { slot: "tile", part: shop.id("tile"), component: ShopTile });
	self.contribute(Translations, messages.translations);
});
