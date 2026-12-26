// The plugin on the page: the design kind's view, its form, its mentions and the agents' cards.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { BuildIcon, Recommended, thingPage } from "@earendil-works/pi-roam/v1/web";
import { thingMention } from "@earendil-works/pi-roam/v1/web/mentions";
import { entryRenderer } from "@earendil-works/pi-roam/v1/web/transcript";
import { DesignKind, DesignView, Pinned } from "./contract.ts";
import { DesignMake } from "./design-make.tsx";
import { DESIGN_READ, DesignScreen } from "./design-view.tsx";
import { messages } from "./messages.ts";
import { PinnedBody } from "./pinned-row.tsx";
import { designCards } from "./tool-cards.tsx";

export default defineFacet((_host, self) => {
	thingPage(self, DesignKind, {
		title: messages.message("kindTitle"),
		icon: BuildIcon,
		make: { component: DesignMake },
		views: [
			{
				id: DesignView,
				title: messages.message("view"),
				area: "main",
				component: DesignScreen,
				read: DESIGN_READ,
				// A frame drawn again loads the design anew and loses the camera: another tab shown keeps it.
				keepMounted: true,
			},
		],
	});
	designCards(self);
	thingMention(self, DesignKind, { title: messages.message("kindTitle"), icon: BuildIcon });
	entryRenderer(self, Pinned, PinnedBody);
	self.contribute(Recommended, [{ place: SessionWorkspace, kinds: [DesignKind] }]);
	self.contribute(Translations, messages.translations);
});
