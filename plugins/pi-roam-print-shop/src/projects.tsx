// The gallery: a place for a new thing, then every project's object in the room, and a panel with the front one's name,
// facts and printer, and Open. The place for a new thing has one button instead.

import { Button } from "@earendil-works/elanor-react";
import { ErrorLine, useAction, useLinks } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";
import type { Project, Setup } from "./contract.ts";
import { Flow, type FlowItem } from "./flow.tsx";
import { Emblem, FactStrip } from "./icons.tsx";
import { shopRoute } from "./route.ts";
import styles from "./shop.module.css";
import { type ShopAccess, useModels } from "./shop-data.ts";
import { GHOST } from "./solid.ts";
import { ago, factsOf, setupLine, useWords } from "./words.ts";

/** The room's light before its project says one. */
export const PLAIN = "#7d8794";

/** What stands in front while no project does: the empty place, first in the row. No folder is called this. */
const NEW = "";

type Props = {
	readonly shop: ShopAccess;
	readonly viewer: boolean;
	readonly projects: readonly Project[];
	readonly usual: Setup | undefined;
	/** The folder of the project in front. */
	readonly front: string | undefined;
	readonly onFront: (folder: string) => void;
	/** The empty place was opened: something new is to be made. */
	readonly onNew: () => void;
	readonly onPrinter: (project: Project) => void;
	/** The front project's colour, for the light in the room. */
	readonly onTint: (tint: string) => void;
};

export function Projects({ shop, viewer, projects, usual, front, onFront, onNew, onPrinter, onTint }: Props) {
	const { t, language } = useWords();
	const links = useLinks();
	const opening = useAction(shop);
	const [error, setError] = useState<string>();
	const found = Math.max(
		0,
		projects.findIndex(({ folder }) => folder === front),
	);
	const models = useModels(shop, projects, found);
	// Undefined: the empty place is in front, as it is where there is no project yet.
	const project = front === NEW ? undefined : projects[found];
	const model = project && models.of(project);
	const facts = model?.facts ?? project?.facts;
	const tint = facts?.tint ?? PLAIN;
	useEffect(() => onTint(tint), [onTint, tint]);
	const open = async () => {
		if (project === undefined) return onNew();
		if (!viewer) return;
		setError(undefined);
		const answer = await opening.run((ctx) => shop.open({ folder: project.folder }, ctx));
		// One with nothing to see yet is being talked about: its chat opens too.
		const to = project.begun ? undefined : ({ kind: "piece", piece: shopRoute.format("chat") } as const);
		if (answer.kind === "done") links.open({ kind: "thing", ...answer.value }, to);
		else if (answer.kind === "failed") setError(answer.error);
	};
	const items: FlowItem[] = [
		{ key: NEW, label: t("makeNew"), solid: GHOST, faint: true },
		...projects.map((each) => {
			const solid = models.of(each)?.solid;
			return { key: each.folder, label: each.name, solid: solid ?? GHOST, faint: solid === undefined };
		}),
	];
	const flow = (
		<Flow
			at={project === undefined ? 0 : found + 1}
			items={items}
			label={t("projects")}
			onAt={(n) => onFront(projects[n - 1]?.folder ?? NEW)}
			onOpen={() => void open()}
		/>
	);
	if (project === undefined)
		return (
			<>
				{flow}
				<div className={styles.only}>
					<Button hierarchy="primary" onClick={onNew}>
						{t("makeNew")}
					</Button>
				</div>
			</>
		);
	const failed = model !== undefined && model.why !== "" && !models.making(project);
	const saved = project.versions > 0 ? ` · ${t("versions", project.versions)}` : "";
	return (
		<>
			{flow}
			<section aria-live="polite" className={styles.panel} data-project={project.name}>
				<Emblem name="project" />
				<div className={styles.about}>
					<h2>{facts?.title ?? project.name}</h2>
					{facts?.about ? <p>{facts.about}</p> : null}
					{failed ? (
						<p className={styles.trouble} title={model.why}>
							{t("cantBuild")}{" "}
							<button className={styles.plain} onClick={() => models.again(project)} type="button">
								{t("tryAgain")}
							</button>
						</p>
					) : null}
					{project.begun ? null : <p>{t("notBegun")}</p>}
					{project.begun && model?.solid === undefined && !failed ? (
						<p className={styles.waiting}>{t("building")}</p>
					) : null}
					{viewer ? null : <p className={styles.trouble}>{t("noViewer")}</p>}
					{error === undefined ? null : <ErrorLine text={error} />}
				</div>
				<div className={styles.acts}>
					<Button
						className={styles.main}
						disabled={!viewer}
						hierarchy="primary"
						onClick={() => void open()}
						pending={opening.pending}
					>
						{opening.pending ? t("opening") : t("open")}
					</Button>
				</div>
				{project.begun ? (
					<FactStrip
						facts={[
							...(facts ? factsOf(facts, t, language) : []),
							{ icon: "printer", text: setupLine(project.setup, usual, t), onClick: () => onPrinter(project) },
							{ icon: "time", text: `${t("changed", ago(project.changed, Date.now(), language))}${saved}` },
						]}
					/>
				) : null}
			</section>
		</>
	);
}
