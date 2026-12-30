// Makeathing Studio: the gallery and the printers at home, an opened project where the address names one.

import { Button, IconButton, Menu, SegmentedControl } from "@earendil-works/elanor-react";
import { DefaultApp } from "@earendil-works/pi-roam/v1";
import {
	AddIcon,
	AppCannotShow,
	type AppProps,
	HomeIcon,
	homePath,
	useAction,
	useHeld,
	useMe,
	type ViewRoute,
} from "@earendil-works/pi-roam/v1/web";
import type { HomeTileProps, PixelGlyph } from "@earendil-works/pi-roam/v1/web/home";
import { type ReactNode, useLayoutEffect, useState } from "react";
import { type Catalog, type Project, Shop, ShopApp } from "./contract.ts";
import { Icon, printerIcon } from "./icons.tsx";
import { NewProject } from "./new.tsx";
import { type Draft, drafted, Printers, STEEL } from "./printers.tsx";
import { ProjectScreen } from "./project-screen.tsx";
import { PLAIN, Projects } from "./projects.tsx";
import type { ShopRoute } from "./route.ts";
import styles from "./shop.module.css";
import { lastFront, type ShopAccess, useCatalog, useProjects, useSetups } from "./shop-data.ts";
import { useWords } from "./words.ts";

export function ShopAppView({ path, focus, route }: AppProps<ShopRoute>) {
	if (focus?.kind === "thing") return <ProjectScreen path={path} route={route} target={focus} />;
	if (focus !== null) return <AppCannotShow app={ShopApp} target={focus} />;
	return <Home route={route} />;
}

function Home({ route }: { readonly route: ViewRoute<ShopRoute> }) {
	const { t } = useWords();
	const me = useMe();
	const owner = me?.kind === "person" && me.owner;
	const hold = useHeld(Shop, owner ? {} : undefined, VIEWER);
	if (me !== undefined && !owner) return <Room tint={STEEL}>{<Notice title={t("ownerOnly")} />}</Room>;
	if (hold.kind === "failed") return <Room tint={STEEL}>{<Notice title={hold.error} />}</Room>;
	if (hold.kind !== "ready") return <Room tint={STEEL}>{null}</Room>;
	return <Open route={route} shop={hold.held.plain} viewer={hold.held.data.viewer} />;
}
const VIEWER = ["viewer"] as const;

type OpenProps = { readonly shop: ShopAccess; readonly viewer: boolean; readonly route: ViewRoute<ShopRoute> };
function Open({ shop, viewer, route }: OpenProps) {
	const { t } = useWords();
	const projects = useProjects(shop);
	const setups = useSetups(shop);
	const [front, setFront] = useState(lastFront.get);
	const catalog = useCatalog(shop).value;
	/** The panel for a new project is open. */
	const [fresh, setFresh] = useState(false);
	const [draft, setDraft] = useState<Draft>();
	const [picking, setPicking] = useState<Project>();
	const printers = route.value === "printers";
	const [tint, setTint] = useState(PLAIN);
	const show = (value: ShopRoute) => {
		setPicking(undefined);
		setFresh(false);
		setDraft(undefined);
		route.go(value);
	};
	let body: ReactNode;
	const list = printers ? setups : projects;
	if (list.value === undefined)
		body =
			list.error === undefined ? (
				<Notice title={t("loading")} />
			) : (
				<Notice title={list.error}>
					<Button hierarchy="secondary" onClick={list.again}>
						{t("tryAgain")}
					</Button>
				</Notice>
			);
	else if (printers)
		body = (
			<Printers
				catalog={catalog}
				draft={draft}
				onDraft={setDraft}
				onChanged={() => {
					setups.again();
					projects.again();
				}}
				onPicked={() => {
					if (picking !== undefined) show("start");
				}}
				project={picking}
				setups={setups.value!}
				shop={shop}
			/>
		);
	else
		body = (
			<Projects
				front={front}
				onFront={(folder) => {
					lastFront.set(folder);
					setFront(folder);
				}}
				onNew={() => setFresh(true)}
				onTint={setTint}
				onPrinter={(project) => {
					route.go("printers");
					setPicking(project);
				}}
				projects={projects.value!}
				shop={shop}
				usual={setups.value?.list.find(({ id }) => id === setups.value?.chosen)}
				viewer={viewer}
			/>
		);
	return (
		<Room behind={fresh && !printers} tint={printers ? STEEL : tint}>
			<nav className={styles.top}>
				<SegmentedControl.Root
					aria-label={t("app")}
					className={styles.tabs}
					onValueChange={([value]) => {
						if (value !== undefined) show(value as ShopRoute);
					}}
					value={[printers ? "printers" : "start"]}
				>
					<SegmentedControl.Item value="start">
						<Icon name="project" />
						{t("projects")}
					</SegmentedControl.Item>
					<SegmentedControl.Item value="printers">
						<Icon name="printer" />
						{t("printers")}
					</SegmentedControl.Item>
				</SegmentedControl.Root>
				<span className={styles.right}>
					{printers ? (
						<AddPrinter
							catalog={catalog}
							onPick={(name) => {
								const printer = catalog?.printers.find((each) => each.name === name);
								if (printer !== undefined) setDraft(drafted(printer));
							}}
						/>
					) : (
						<Button
							aria-expanded={fresh}
							aria-label={t("newOne")}
							className={styles.glass}
							hierarchy="tertiary"
							iconStart={<AddIcon />}
							onClick={() => setFresh(!fresh)}
						>
							{t("new")}
						</Button>
					)}
					<StartPage />
				</span>
			</nav>
			{body}
			{fresh && !printers ? <NewProject onClose={() => setFresh(false)} shop={shop} viewer={viewer} /> : null}
		</Room>
	);
}

type AddProps = { readonly catalog: Catalog | undefined; readonly onPick: (name: string) => void };
/** New, for a printer: the dozen most people have, and the others Makeathing knows on request. */
function AddPrinter({ catalog, onPick }: AddProps) {
	const { t } = useWords();
	const [all, setAll] = useState(false);
	const popular = catalog?.popular ?? [];
	const chamberOf = (name: string) => catalog?.printers.find((each) => each.name === name)?.chamber ?? "";
	const others = catalog?.printers.map(({ name }) => name).filter((name) => !popular.includes(name)) ?? [];
	return (
		<Menu.Root onOpenChange={(open) => open && setAll(false)}>
			<Menu.Trigger
				render={
					<Button
						aria-label={t("add")}
						className={styles.glass}
						disabled={!catalog}
						hierarchy="tertiary"
						iconStart={<AddIcon />}
					/>
				}
			>
				{t("new")}
			</Menu.Trigger>
			<Menu.Portal>
				<Menu.Positioner align="end" sideOffset={6}>
					<Menu.Popup className={styles.menu} data-add-printer="">
						{(all ? [...popular, ...others] : popular).map((name) => (
							<Menu.Item
								icon={<Icon name={printerIcon(chamberOf(name))} />}
								key={name}
								onClick={() => onPick(name)}
							>
								{name}
							</Menu.Item>
						))}
						{all ? null : (
							<Menu.Item closeOnClick={false} onClick={() => setAll(true)}>
								{t("otherPrinters")}
							</Menu.Item>
						)}
					</Menu.Popup>
				</Menu.Positioner>
			</Menu.Portal>
		</Menu.Root>
	);
}

type RoomProps = { readonly tint: string; readonly behind?: boolean; readonly children: ReactNode };
/** The room everything stands in, lit in the colour of what is in front. `behind`: what is there steps back for a panel over it. */
function Room({ tint, behind = false, children }: RoomProps) {
	return (
		<div className={styles.room} data-behind={behind} data-print-shop="" style={{ "--shop-color": tint } as object}>
			<div aria-hidden="true" className={styles.light} />
			{children}
		</div>
	);
}

type NoticeProps = { readonly title: string; readonly line?: string; readonly children?: ReactNode };
function Notice({ title, line, children }: NoticeProps) {
	return (
		<div className={styles.notice}>
			<h2>{title}</h2>
			{line === undefined ? null : <p>{line}</p>}
			{children}
		</div>
	);
}

/** Pi's start page made this one, by its owner alone; gone once it is. */
function StartPage() {
	const { t } = useWords();
	const hold = useHeld(DefaultApp, {}, APP);
	const set = hold.kind === "ready" ? hold.held.can.set : undefined;
	const action = useAction(set);
	if (hold.kind !== "ready" || set === undefined || hold.held.data.app === ShopApp) return null;
	return (
		<IconButton
			aria-label={t("startPage")}
			density="default"
			disabled={action.pending}
			onClick={() => void action.run((ctx) => set.setApp({ app: ShopApp }, ctx))}
			title={t("startPage")}
		>
			<HomeIcon />
		</IconButton>
	);
}
const APP = ["app"] as const;

/** A cube on the brand's pixel grid. */
const CUBE: PixelGlyph = {
	columns: 5,
	cells: [
		[0, 1, "yellow"],
		[0, 2, "yellow"],
		[0, 3, "yellow"],
		[1, 0, "coral"],
		[1, 4, "blue"],
		[2, 0, "coral"],
		[2, 2, "cyan"],
		[2, 4, "blue"],
		[3, 0, "coral"],
		[3, 2, "cyan"],
		[3, 4, "blue"],
		[4, 1, "coral"],
		[4, 2, "cyan"],
		[4, 3, "blue"],
	],
};

/** The shop's tile on Pi's home, for its owner. */
export function ShopTile({ onTile }: HomeTileProps) {
	const { t } = useWords();
	const me = useMe();
	const owner = me?.kind === "person" && me.owner;
	const title = t("app");
	useLayoutEffect(() => {
		onTile(owner ? { title, glyph: CUBE, path: homePath([], ShopApp) } : null);
		return () => onTile(null);
	}, [onTile, owner, title]);
	return null;
}
