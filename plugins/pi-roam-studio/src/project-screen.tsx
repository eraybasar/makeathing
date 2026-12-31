// A project opened: the Makeathing plugin's own 3D view, filling the app, under a slim row that leads back to the
// gallery, and the project's session beside it when asked for.

import { Button } from "@earendil-works/elanor-react";
import { type PathRow, sessionOf } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ChatBubbleIcon,
	ChevronLeftIcon,
	HostedView,
	homePath,
	navigate,
	type Target,
	useHeld,
	useLinks,
	useMe,
	type ViewRoute,
} from "@earendil-works/pi-roam/v1/web";
import { SessionFrame } from "@earendil-works/pi-roam/v1/web/coding";
import { useEffect, useState } from "react";
import { Shop, ShopApp } from "./contract.ts";
import { DesignKind } from "./design.ts";
import { Flow } from "./flow.tsx";
import type { ShopRoute } from "./route.ts";
import styles from "./shop.module.css";
import { lastFront, type ShopAccess, titleOf, useCalled } from "./shop-data.ts";
import { useWords } from "./words.ts";

type Props = {
	readonly target: Extract<Target, { kind: "thing" }>;
	readonly path: readonly PathRow[];
	readonly route: ViewRoute<ShopRoute>;
};

export function ProjectScreen({ target, path, route }: Props) {
	const { t } = useWords();
	const links = useLinks();
	const place = path.at(-1);
	const session = place?.kind === SessionWorkspace.name ? sessionOf(place.workspace) : undefined;
	const [solid] = useState(lastFront.solid);
	// The object stands there until the 3D view reports to its own plugin. That is before it has drawn, which it tells
	// no one: staying longer would leave two of them in the room.
	const [starting, setStarting] = useState(true);
	useEffect(() => {
		const heard = ({ data }: MessageEvent) => {
			if (typeof data === "object" && data?.makeathing === "listen") setStarting(false);
		};
		window.addEventListener("message", heard);
		return () => {
			window.removeEventListener("message", heard);
		};
	}, []);
	const chat = route.value === "chat" && session !== undefined;
	return (
		<div className={styles.project} data-chat={chat}>
			<header className={styles.row}>
				<Button
					hierarchy="tertiary"
					iconStart={<ChevronLeftIcon />}
					onClick={() => navigate(homePath([], ShopApp))}
				>
					{t("back")}
				</Button>
				<strong>
					<Title place={place?.name ?? ""} target={target} />
				</strong>
				<span className={styles.end}>
					{session === undefined ? null : (
						<Button
							aria-pressed={chat}
							hierarchy={chat ? "secondary" : "tertiary"}
							iconStart={<ChatBubbleIcon />}
							onClick={() => route.replace(chat ? "start" : "chat", route.inner)}
						>
							{t("chat")}
						</Button>
					)}
					<Button hierarchy="tertiary" onClick={() => links.open(target, { kind: "app", app: CodingApp })}>
						{t("inCoding")}
					</Button>
				</span>
			</header>
			<div className={styles.view}>
				{starting && solid !== undefined ? (
					<div className={styles.starting}>
						<Flow
							at={0}
							items={[{ key: "it", label: "", solid }]}
							label={t("starting")}
							onAt={() => {}}
							onOpen={() => {}}
						/>
						<span>{t("starting")}</span>
					</div>
				) : null}
				<HostedView
					onPiece={(piece, how) =>
						how === "push" ? route.go(route.value, piece) : route.replace(route.value, piece)
					}
					piece={route.inner}
					target={target}
				/>
			</div>
			{chat ? (
				<aside className={styles.chat}>
					<SessionFrame session={session} />
				</aside>
			) : null}
		</div>
	);
}

type TitleProps = { readonly target: Props["target"]; readonly place: string };
/** The project's own name. `place`, the session its design is in, may be about something else: it stands in only where the shop is not for the reader. */
function Title({ target, place }: TitleProps) {
	const me = useMe();
	const owner = me?.kind === "person" && me.owner;
	const shop = useHeld(Shop, owner ? {} : undefined, NOTHING);
	const design = useHeld(DesignKind.contract, { workspace: target.workspace, thing: target.thing as never }, FOLDER);
	if (me === undefined) return null;
	if (!owner || [shop, design].some(({ kind }) => kind === "failed" || kind === "unavailable")) return place;
	if (shop.kind !== "ready" || design.kind !== "ready") return null;
	const { folder } = design.held.data;
	return <Called folder={folder} key={folder} place={place} shop={shop.held.plain} />;
}
const NOTHING = [] as const;
const FOLDER = ["folder"] as const;

type CalledProps = { readonly shop: ShopAccess; readonly folder: string; readonly place: string };
function Called({ shop, folder, place }: CalledProps) {
	const { value, error } = useCalled(shop, folder);
	return value ?? titleOf(folder) ?? (value === null || error !== undefined ? place : null);
}
