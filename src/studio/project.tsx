// A project opened: Makeathing's own viewer, filling the page, under a slim row that leads back. Its agent has a pane of its own beside this one.
import { useEffect, useState } from "react";
import { Flow } from "../../plugins/pi-roam-studio/src/flow.tsx";
import styles from "../../plugins/pi-roam-studio/src/shop.module.css";
import { lastFront } from "../../plugins/pi-roam-studio/src/shop-data.ts";
import { useWords } from "../../plugins/pi-roam-studio/src/words.ts";
import { ask, BackIcon, Button, ChatIcon, ErrorLine, go, useAction, useMessages } from "./pi.tsx";
import { texts } from "./texts.ts";

type Props = { readonly folder: string; readonly copied: boolean };
const NONE = () => {};

export function ProjectScreen({ folder, copied }: Props) {
	const { t } = useWords(), { t: own } = useMessages(texts), chat = useAction();
	const [view, setView] = useState<{ url: string; name: string; agents: boolean }>(), [error, setError] = useState<string>();
	const [solid] = useState(lastFront.solid), [ready, setReady] = useState(false), [turn, setTurn] = useState(0);
	// biome-ignore lint/correctness/useExhaustiveDependencies: `turn` asks again.
	useEffect(() => {
		let here = true;
		setError(undefined);
		ask("view", { folder }).then((v) => here && setView(v), (e) => here && setError(e.message));
		return () => { here = false; };
	}, [folder, turn]);
	const talk = async () => {
		setError(undefined);
		const answer = await chat.run(() => ask("chat", { folder }));
		if (answer.kind === "failed") setError(answer.error);
	};
	return (
		<div className={styles.project}>
			<header className={styles.row}>
				<Button hierarchy="tertiary" iconStart={<BackIcon />} onClick={() => go("")}>{t("back")}</Button>
				<strong>{error && view ? <ErrorLine text={error} /> : copied ? own("copied") : null}</strong>
				<span className={styles.end}>
					{view?.agents ? <Button hierarchy="tertiary" iconStart={<ChatIcon />} onClick={() => void talk()} pending={chat.pending}>{t("chat")}</Button> : null}
				</span>
			</header>
			<div className={styles.view}>
				{error && !view ? <div className={styles.notice}><h2>{error}</h2><Button onClick={() => setTurn(turn + 1)}>{t("tryAgain")}</Button></div> : null}
				{!ready && !error ? (
					<div className={styles.starting}>
						{solid ? <Flow at={0} items={[{ key: "it", label: "", solid }]} label={t("starting")} onAt={NONE} onOpen={NONE} /> : <i />}
						<span>{t("starting")}</span>
					</div>
				) : null}
				{view ? <iframe className="viewer" onLoad={() => setReady(true)} src={view.url} title={view.name} /> : null}
			</div>
		</div>
	);
}
