// The printers: the setups someone keeps, browsed as the projects are, and what is on one being added or changed. What is used here is the setup every agent designs for (`~/.makeathing/setup.json`).

import { Button, Input } from "@earendil-works/elanor-react";
import { ConfirmPopover, ErrorLine, useAction } from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import type { Catalog, Printer, Project, Setup, Setups } from "./contract.ts";
import { Flow, type FlowItem } from "./flow.tsx";
import { Emblem, FactStrip, printerIcon } from "./icons.tsx";
import { Connect, connects, Live } from "./live.tsx";
import { printerSolid } from "./printer-solid.ts";
import styles from "./shop.module.css";
import { type ShopAccess, usedBy, useLinks } from "./shop-data.ts";
import { printerFacts, useWords } from "./words.ts";

export const STEEL = "#5f7f9f";

/** A setup being made or changed. */
export type Draft = {
	readonly id?: string;
	readonly name: string;
	readonly printer: string;
	readonly tip: number;
	readonly extras: readonly string[];
	readonly filament: string | null;
};

/** A new setup on `printer`, with what most people print with on it. */
export const drafted = (printer: Printer): Draft =>
	fitting({ name: "", printer: printer.name, tip: 0.4, extras: [], filament: "PLA" }, printer);

/** The extras worth offering for `printer`: not what it has as sold. */
export function extrasFor(printer: Pick<Printer, "chamber" | "hard">): string[] {
	return [...(printer.chamber === "open" ? ["enclosure"] : []), ...(printer.hard ? [] : ["hardened"])];
}

/** The draft as `printer` can have it: no extra it has already, no filament it can't use. */
export function fitting(draft: Draft, printer: Printer): Draft {
	const offered = extrasFor(printer);
	const extras = draft.extras.filter((id) => offered.includes(id));
	const fits = printer.fits[[...extras].sort().join()];
	const filament = draft.filament !== null && fits?.[draft.filament]?.ok === true ? draft.filament : null;
	return { ...draft, printer: printer.name, extras, filament };
}

type Props = {
	readonly shop: ShopAccess;
	readonly setups: Setups;
	readonly catalog: Catalog | undefined;
	/** The setup being made or changed, if one is. */
	readonly draft: Draft | undefined;
	readonly onDraft: (draft: Draft | undefined) => void;
	readonly onChanged: () => void;
	/** The project a printer is picked for, if for one. */
	readonly project: Pick<Project, "folder" | "name" | "setup"> | undefined;
	readonly onPicked: () => void;
};

export function Printers({ shop, setups, catalog, draft, onDraft, onChanged, project, onPicked }: Props) {
	const { t } = useWords();
	const act = useAction(shop);
	const inUse = usedBy(project, setups);
	const [front, setFront] = useState<string | null>(inUse);
	const [error, setError] = useState<string>();
	const doing = async <T,>(call: Parameters<typeof act.run<T>>[0]): Promise<T | undefined> => {
		setError(undefined);
		const answer = await act.run(call);
		if (answer.kind === "failed") setError(answer.error);
		if (answer.kind !== "done") return undefined;
		onChanged();
		return answer.value;
	};
	const links = useLinks(shop);
	const [connecting, setConnecting] = useState<string>();
	const list = setups.list;
	const found = list.findIndex(({ id }) => id === front);
	const at = Math.max(0, found);
	const setup: Setup | undefined = list[at];

	if (draft !== undefined && catalog !== undefined)
		return (
			<Editor
				catalog={catalog}
				draft={draft}
				error={error}
				onCancel={() => onDraft(undefined)}
				onDraft={onDraft}
				onSave={async () => {
					const id = await doing((ctx) => shop.keep({ ...draft, extras: [...draft.extras] }, ctx));
					if (id === undefined) return;
					setFront(id);
					onDraft(undefined);
				}}
				pending={act.pending}
			/>
		);

	if (setup === undefined)
		return (
			<div className={styles.notice}>
				<h2>{t("noPrinters")}</h2>
				<p>{t("noPrintersLine")}</p>
			</div>
		);
	const known = catalog?.printers.find(({ name }) => name === setup.printer.name);
	const link = links.value?.find(({ printer }) => printer === setup.printer.name);
	const use = async () => {
		const done = await doing(async (ctx) => {
			await shop.choose({ id: setup.id, ...(project === undefined ? {} : { folder: project.folder }) }, ctx);
			return true;
		});
		if (done === true) onPicked();
	};
	const items: FlowItem[] = list.map((each) => ({
		key: each.id,
		label: each.name || each.printer.name,
		solid: printerSolid(each.printer, each.extras.includes("enclosure")),
	}));
	return (
		<>
			<Flow
				at={at}
				items={items}
				label={t("printers")}
				onAt={(n) => setFront(list[n]!.id)}
				onOpen={() => void use()}
			/>
			{connecting === setup.printer.name ? (
				<Connect
					onDone={() => {
						setConnecting(undefined);
						links.again();
					}}
					printer={setup.printer.name}
					shop={shop}
				/>
			) : (
				<section aria-live="polite" className={styles.panel} data-printer={setup.printer.name}>
					<Emblem name={printerIcon(setup.printer.chamber, setup.extras)} />
					<div className={styles.about}>
						<h2>
							{setup.name || setup.printer.name}
							{setup.id === inUse ? <span className={styles.badge}>{t("inUse")}</span> : null}
						</h2>
						{setup.name === "" ? null : <p>{setup.printer.name}</p>}
						{setup.kept ? null : <p className={styles.when}>{t("usedLast")}</p>}
						{error === undefined ? null : <ErrorLine text={error} />}
					</div>
					<div className={styles.acts}>
						{setup.id === inUse ? null : (
							<Button hierarchy="primary" onClick={() => void use()} pending={act.pending}>
								{project === undefined ? t("use") : t("useFor", project.name)}
							</Button>
						)}
						<div className={styles.pair}>
							{link !== undefined || links.value === undefined || !connects(setup.printer.name) ? null : (
								<Button
									className={styles.glass}
									hierarchy="tertiary"
									onClick={() => setConnecting(setup.printer.name)}
								>
									{t("connect")}
								</Button>
							)}
							{known === undefined ? null : (
								<Button
									className={styles.glass}
									hierarchy="tertiary"
									onClick={() => {
										const { id, name, tip, extras, filament } = setup;
										onDraft({
											...(setup.kept ? { id } : {}),
											name,
											printer: known.name,
											tip,
											extras,
											filament,
										});
									}}
								>
									{setup.kept ? t("edit") : t("keepIt")}
								</Button>
							)}
							{setup.kept ? (
								<ConfirmPopover
									act={t("remove")}
									onConfirm={async (ctx) => {
										await shop.drop({ id: setup.id }, ctx);
										onChanged();
									}}
									text={setup.id === setups.chosen ? t("removeUsed") : t("removeText")}
									title={t("removeAsk")}
									trigger={
										<Button className={styles.glass} hierarchy="tertiary">
											{t("remove")}
										</Button>
									}
								/>
							) : null}
						</div>
					</div>
					<FactStrip facts={printerFacts(setup, t)} />
					{link === undefined ? null : <Live key={link.serial} link={link} onGone={links.again} shop={shop} />}
				</section>
			)}
		</>
	);
}

type EditorProps = {
	readonly catalog: Catalog;
	readonly draft: Draft;
	readonly onDraft: (draft: Draft) => void;
	readonly onSave: () => void;
	readonly onCancel: () => void;
	readonly pending: boolean;
	readonly error: string | undefined;
};

/** The printer in the room, and under it what is on it. */
function Editor({ catalog, draft, onDraft, onSave, onCancel, pending, error }: EditorProps) {
	const { t } = useWords();
	const printer = catalog.printers.find(({ name }) => name === draft.printer) ?? catalog.printers[0]!;
	const fits = printer.fits[[...draft.extras].sort().join()] ?? {};
	const closed = draft.extras.includes("enclosure");
	const [x = 0, y = 0, z = 0] = printer.size;
	return (
		<>
			<Flow
				at={0}
				items={[{ key: printer.name, label: printer.name, solid: printerSolid(printer, closed) }]}
				label={printer.name}
				onAt={() => {}}
				onOpen={onSave}
			/>
			<section className={`${styles.panel} ${styles.editor}`} data-editor="">
				<header>
					<Emblem name={printerIcon(printer.chamber, draft.extras)} />
					<div className={styles.about}>
						<h2>{printer.name}</h2>
						<p className={styles.when}>{t("volume", x, y, z)}</p>
					</div>
				</header>
				<Choices label={t("nozzle")}>
					{catalog.tips.map((tip) => (
						<Choice key={tip} on={draft.tip === tip} onPick={() => onDraft({ ...draft, tip })}>
							{`${tip} mm`}
						</Choice>
					))}
				</Choices>
				{draft.tip === 0.4 ? null : <p className={styles.when}>{t("tipLine")}</p>}
				<Choices label={t("filament")}>
					<Choice on={draft.filament === null} onPick={() => onDraft({ ...draft, filament: null })}>
						{t("undecided")}
					</Choice>
					{catalog.filaments.map(({ id, label, about }) => (
						<Choice
							key={id}
							off={fits[id]?.ok !== true}
							on={draft.filament === id}
							onPick={() => onDraft({ ...draft, filament: id })}
							title={fits[id]?.why ?? fits[id]?.note ?? about}
						>
							{label}
						</Choice>
					))}
				</Choices>
				{extrasFor(printer).length === 0 ? null : (
					<Choices label={t("extras")}>
						{extrasFor(printer).map((id) => {
							const on = draft.extras.includes(id);
							const extras = on ? draft.extras.filter((each) => each !== id) : [...draft.extras, id];
							return (
								<Choice key={id} on={on} onPick={() => onDraft(fitting({ ...draft, extras }, printer))}>
									{id === "enclosure" ? t("enclosure") : t("hardened")}
								</Choice>
							);
						})}
					</Choices>
				)}
				{error === undefined ? null : <ErrorLine text={error} />}
				<div className={styles.acts}>
					<Input
						aria-label={t("name")}
						maxLength={60}
						onValueChange={(name: string) => onDraft({ ...draft, name })}
						placeholder={t("name")}
						value={draft.name}
					/>
					<Button className={styles.glass} hierarchy="tertiary" onClick={onCancel}>
						{t("cancel")}
					</Button>
					<Button hierarchy="primary" onClick={onSave} pending={pending}>
						{t("save")}
					</Button>
				</div>
			</section>
		</>
	);
}

function Choices({ label, children }: { readonly label: string; readonly children: React.ReactNode }) {
	return (
		<fieldset className={styles.choices}>
			<legend>{label}</legend>
			<div>{children}</div>
		</fieldset>
	);
}

type ChoiceProps = {
	readonly on: boolean;
	readonly off?: boolean;
	readonly onPick: () => void;
	readonly title?: string;
	readonly children: React.ReactNode;
};
function Choice({ on, off = false, onPick, title, children }: ChoiceProps) {
	return (
		<button aria-pressed={on} className={styles.choice} disabled={off} onClick={onPick} title={title} type="button">
			{children}
		</button>
	);
}
