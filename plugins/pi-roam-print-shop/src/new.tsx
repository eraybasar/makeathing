// A new project: say what it should be, with a photo if that helps. Sending makes the project and a session for it, and
// opens its 3D view with the chat beside it, so that one watches it take shape.

import { PI_WORKSPACE, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { useLinks, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { firstOffered, ModelPicker, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { FirstLogin, useNearestDefaults } from "@earendil-works/pi-roam/v1/web/sessions";
import {
	AttachDrop,
	Composer,
	type ComposerHandle,
	type ComposerProps,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { useMemo, useRef, useState } from "react";
import { shopRoute } from "./route.ts";
import styles from "./shop.module.css";
import { lastFront, type ShopAccess } from "./shop-data.ts";
import { nameOf, useWords } from "./words.ts";

/** All but what stands below the field: Pi's tour of itself. */
const SLOTS: ComposerProps["slots"] = ["attach", "suggestions", "controls", "footer"];
const INFO = ["info"] as const;

type Props = {
	readonly shop: ShopAccess;
	readonly viewer: boolean;
	readonly onClose: () => void;
};

/** The panel in the middle of the room, over what stands there; Escape or a click beside it closes it. */
export function NewProject({ shop, viewer, onClose }: Props) {
	const { t } = useWords();
	const panel = useRef<HTMLElement>(null);
	const pi = useWorkspace(viewer ? PI_WORKSPACE : undefined, INFO);
	const failed = !viewer || pi.kind === "failed" || pi.kind === "unavailable";
	const inside = (target: EventTarget) => panel.current?.contains(target as Node) === true;
	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: the button that opened it closes it too.
		<div
			className={styles.over}
			onClick={({ target, currentTarget }) => {
				if (target === currentTarget) onClose();
			}}
			// A menu of the panel's hears its own Escape first, and stands elsewhere on the page.
			onKeyDown={(event) => {
				if (event.key === "Escape" && !event.defaultPrevented && inside(event.target)) onClose();
			}}
		>
			<section aria-label={t("newOne")} className={`${styles.panel} ${styles.fresh}`} data-new="" ref={panel}>
				<h2>{t("newAsk")}</h2>
				{failed ? <p className={styles.trouble}>{pi.kind === "failed" ? pi.error : t("noViewer")}</p> : null}
				{pi.kind === "ready" ? <Ask here={pi.held.data.info.workspace} shop={shop} /> : null}
			</section>
		</div>
	);
}

/** `here`: Pi itself, by its real id: the models and the composer don't know it by `PI_WORKSPACE`. */
function Ask({ shop, here }: Pick<Props, "shop"> & { readonly here: WorkspaceId }) {
	const { t } = useWords();
	const where = useMemo(() => ({ workspace: here }), [here]);
	const links = useLinks();
	const composer = useRef<ComposerHandle>(null);
	const field = useRef<HTMLDivElement>(null);
	const offered = useSessionModels(here, "new");
	const models = offered.kind === "ready" ? offered.rows : undefined;
	const nearest = useNearestDefaults(here);
	const usual = nearest.kind === "ready" ? nearest.defaults?.model : undefined;
	const [picked, setPicked] = useState<ModelChoice>();
	const model = picked ?? usual ?? firstOffered(models);
	const [login, setLogin] = useState(false);
	const send: ComposerProps["send"] = async (parts, _how, context, handOver) => {
		if (model === null) {
			// Still looking, or none to be had: without one nobody would answer.
			setLogin(offered.kind === "ready");
			throw new Error(t(offered.kind === "loading" ? "modelsLoading" : "noModel"));
		}
		const said = parts.map((part) => (typeof part === "string" ? part : "")).join(" ");
		const { workspace, thing, folder } = await shop.start({ name: nameOf(said) || t("newOne"), model }, context);
		handOver?.(sessionOf(workspace));
		lastFront.set(folder);
		// Left while it was made: it goes on, and stands in the gallery.
		if (field.current !== null)
			links.open({ kind: "thing", workspace, thing }, { kind: "piece", piece: shopRoute.format("chat") });
	};
	return (
		<div ref={field}>
			{login ? <FirstLogin workspace={here} /> : null}
			<AttachDrop to={composer}>
				<Composer
					draft="print-shop/new"
					footer={
						<ModelPicker
							addProvidersAt={here}
							models={models}
							onChange={setPicked}
							value={model}
							variant="ghost"
						/>
					}
					location={null}
					placeholder={t("newHint")}
					ref={composer}
					send={send}
					slots={SLOTS}
					where={where}
				/>
			</AttachDrop>
		</div>
	);
}
