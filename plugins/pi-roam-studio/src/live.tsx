// A printer on the network: connecting it, and what it says it is doing. Only ever looked at.

import { Button, Input } from "@earendil-works/elanor-react";
import { ConfirmPopover, ErrorLine, useAction } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useEffectEvent, useState } from "react";
import type { Heard, Link } from "./contract.ts";
import { Emblem } from "./icons.tsx";
import styles from "./shop.module.css";
import type { ShopAccess } from "./shop-data.ts";
import { useWords } from "./words.ts";

/** Whether Makeathing knows how to talk to this printer. */
export const connects = (printer: string): boolean => printer.startsWith("Bambu Lab ");

type ConnectProps = { readonly shop: ShopAccess; readonly printer: string; readonly onDone: () => void };

export function Connect({ shop, printer, onDone }: ConnectProps) {
	const { t } = useWords();
	const act = useAction(shop);
	const ears = useAction(shop);
	const [heard, setHeard] = useState<readonly Heard[]>();
	const [host, setHost] = useState("");
	const [serial, setSerial] = useState("");
	const [code, setCode] = useState("");
	const [name, setName] = useState("");
	const [error, setError] = useState<string>();
	const take = (one: Heard) => {
		setHost(one.host);
		setSerial(one.serial);
		setName(one.name);
	};
	const listen = useEffectEvent(async () => {
		const answer = await ears.overlap((ctx) => shop.nearby({}, ctx));
		const found =
			answer.kind === "done" ? answer.value.filter((one) => one.printer === null || one.printer === printer) : [];
		setHeard(found);
		if (found.length === 1 && host === "" && serial === "") take(found[0]!);
	});
	useEffect(() => void listen(), []);
	const connect = async () => {
		setError(undefined);
		const answer = await act.run((ctx) => shop.link({ host, serial, code, name, printer }, ctx));
		if (answer.kind === "failed") setError(answer.error);
		if (answer.kind === "done") onDone();
	};
	const ready = host.trim() !== "" && serial.trim() !== "" && code.trim() !== "";
	return (
		<section className={`${styles.panel} ${styles.editor}`} data-connect="">
			<header>
				<Emblem name="printer" />
				<div className={styles.about}>
					<h2>{t("connectAsk", printer)}</h2>
					<p>{t("connectLine")}</p>
				</div>
			</header>
			<fieldset aria-live="polite" className={styles.choices}>
				<legend>{t("heard")}</legend>
				<div>
					{heard === undefined ? <span className={styles.when}>{t("listening")}</span> : null}
					{heard?.length === 0 ? <span className={styles.when}>{t("heardNone")}</span> : null}
					{heard?.map((one) => (
						<button
							aria-pressed={one.serial === serial}
							className={styles.choice}
							key={one.serial}
							onClick={() => take(one)}
							type="button"
						>
							{one.name || one.serial}
						</button>
					))}
				</div>
			</fieldset>
			<div className={styles.fields}>
				<Input
					aria-label={t("address")}
					maxLength={60}
					onValueChange={setHost}
					placeholder={t("address")}
					value={host}
				/>
				<Input
					aria-label={t("serial")}
					maxLength={60}
					onValueChange={setSerial}
					placeholder={t("serial")}
					value={serial}
				/>
				<Input
					aria-label={t("code")}
					autoComplete="off"
					maxLength={40}
					onValueChange={setCode}
					placeholder={t("code")}
					type="password"
					value={code}
				/>
			</div>
			<p className={styles.when}>{t("codeLine")}</p>
			<p className={styles.when}>{t("connectUntested")}</p>
			{error === undefined ? null : <ErrorLine text={error} />}
			<div className={`${styles.acts} ${styles.ends}`}>
				<Button className={styles.glass} hierarchy="tertiary" onClick={onDone}>
					{t("cancel")}
				</Button>
				<Button disabled={!ready} hierarchy="primary" onClick={() => void connect()} pending={act.pending}>
					{t("connect")}
				</Button>
			</div>
		</section>
	);
}

type LiveProps = { readonly shop: ShopAccess; readonly link: Link; readonly onGone: () => void };

export function Live({ shop, link, onGone }: LiveProps) {
	const { t } = useWords();
	const [watching, setWatching] = useState(false);
	const { now } = link;
	const word = now === null ? undefined : now.state === "failed" ? "stoppedShort" : now.state;
	const busy = now !== null && ["preparing", "printing", "paused"].includes(now.state);
	return (
		<div aria-live="polite" className={styles.live} data-live={now?.state ?? "away"}>
			{now === null || word === undefined ? (
				link.why === "" ? (
					<p>{t("reaching")}</p>
				) : (
					<ErrorLine text={link.why} />
				)
			) : (
				<>
					<p>
						<strong>{t(word)}</strong>
						{busy && now.job !== "" ? <span>{now.job}</span> : null}
						{busy && now.percent !== null ? <span>{`${now.percent} %`}</span> : null}
						{busy && now.layer !== null && now.layers ? <span>{t("layer", now.layer, now.layers)}</span> : null}
						{busy && now.minutes ? (
							<span>{t("left", Math.floor(now.minutes / 60), now.minutes % 60)}</span>
						) : null}
					</p>
					{busy && now.percent !== null ? <progress aria-label={t(word)} max={100} value={now.percent} /> : null}
					<p>
						{now.nozzle === null ? null : (
							<span>{`${t("nozzle")} ${t("degrees", now.nozzle.now, now.nozzle.to)}`}</span>
						)}
						{now.bed === null ? null : <span>{`${t("bed")} ${t("degrees", now.bed.now, now.bed.to)}`}</span>}
						{now.chamber === null ? null : (
							<span>{`${t("chamber")} ${t("degrees", now.chamber.now, now.chamber.to)}`}</span>
						)}
					</p>
					{now.trouble === 0 ? null : <p>{t("trouble")}</p>}
					{now.spools.length === 0 ? null : (
						<ul aria-label={t("loaded")} className={styles.spools}>
							{now.spools.map((spool) => (
								<li key={spool.slot}>
									<i style={{ background: spool.color }} />
									{t("spool", spool.slot, spool.name, spool.left)}
								</li>
							))}
						</ul>
					)}
				</>
			)}
			{watching ? <Camera serial={link.serial} shop={shop} /> : null}
			<footer>
				{link.camera && now !== null ? (
					<Button
						aria-pressed={watching}
						className={styles.glass}
						hierarchy="tertiary"
						onClick={() => setWatching(!watching)}
					>
						{t("camera")}
					</Button>
				) : null}
				<ConfirmPopover
					act={t("disconnect")}
					onConfirm={async (ctx) => {
						await shop.unlink({ serial: link.serial }, ctx);
						onGone();
					}}
					text={t("disconnectText")}
					title={t("disconnectAsk")}
					trigger={
						<Button className={styles.glass} hierarchy="tertiary">
							{t("disconnect")}
						</Button>
					}
				/>
			</footer>
		</div>
	);
}

/** One picture after another, each asked for when the last has come. */
function Camera({ shop, serial }: { readonly shop: ShopAccess; readonly serial: string }) {
	const { t } = useWords();
	const action = useAction(shop);
	const [picture, setPicture] = useState<string>();
	const [error, setError] = useState<string>();
	const look = useEffectEvent(async () => {
		if (document.visibilityState !== "visible") return;
		const answer = await action.overlap((ctx) => shop.picture({ serial }, ctx));
		if (answer.kind === "failed") setError(answer.error);
		if (answer.kind !== "done") return;
		setError(undefined);
		setPicture(`data:image/jpeg;base64,${answer.value}`);
	});
	useEffect(() => {
		let over = false;
		let timer: ReturnType<typeof setTimeout>;
		const next = async () => {
			await look();
			if (!over) timer = setTimeout(next, 1_500);
		};
		void next();
		return () => {
			over = true;
			clearTimeout(timer);
		};
	}, []);
	if (error !== undefined && picture === undefined) return <ErrorLine text={error} />;
	return picture === undefined ? <p>{t("reaching")}</p> : <img alt={t("camera")} src={picture} />;
}
