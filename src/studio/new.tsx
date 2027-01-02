// A new project: one box. Its words go to an agent, where the program that opened the Studio can start one; else they are copied for one.
import { useEffect, useRef, useState } from "react";
import styles from "../../plugins/pi-roam-studio/src/shop.module.css";
import { lastFront } from "../../plugins/pi-roam-studio/src/shop-data.ts";
import { useWords } from "../../plugins/pi-roam-studio/src/words.ts";
import { ask, Button, ErrorLine, go, useAction, useMessages } from "./pi.tsx";
import { texts } from "./texts.ts";

type Agent = { readonly id: string; readonly name: string };
const LAST = "makeathing agent", DRAFT = "makeathing new";

export function NewProject({ onClose }: { readonly onClose: () => void }) {
	const { t } = useWords(), { t: own } = useMessages(texts), act = useAction();
	const [said, setSaid] = useState(() => sessionStorage.getItem(DRAFT) ?? ""), [error, setError] = useState<string>();
	const [agents, setAgents] = useState<readonly Agent[]>(), [picked, setPicked] = useState(() => localStorage.getItem(LAST));
	const box = useRef<HTMLTextAreaElement>(null), agent = agents?.find(({ id }) => id === picked) ?? agents?.[0];
	useEffect(() => {
		box.current?.focus();
		ask("agents").then(setAgents, () => setAgents([]));
	}, []);
	useEffect(() => sessionStorage.setItem(DRAFT, said), [said]);
	const send = async () => {
		if (!said.trim() || agents === undefined || act.pending) return;
		setError(undefined);
		const answer = await act.run(() => ask("start", { said, agent: agent?.id }));
		if (answer.kind === "failed") return setError(answer.error);
		const { folder, task } = answer.value;
		if (task) {
			try { await navigator.clipboard.writeText(task); } catch { return setError(`${own("byHand")} ${task}`); }
		}
		setSaid(""); sessionStorage.removeItem(DRAFT); if (agent) localStorage.setItem(LAST, agent.id);
		lastFront.set(folder);
		go(`open=${encodeURIComponent(folder)}${task ? "&copied" : ""}`);
	};
	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: the button that opened it closes it too.
		<div className={styles.over} onClick={({ target, currentTarget }) => target === currentTarget && onClose()} onKeyDown={({ key }) => key === "Escape" && onClose()}>
			<section aria-label={t("newOne")} className={`${styles.panel} ${styles.fresh}`} data-new="">
				<h2>{t("newAsk")}</h2>
				<textarea
					aria-label={t("newAsk")}
					className="field"
					maxLength={8000}
					onChange={(e) => setSaid(e.target.value)}
					onKeyDown={(e) => {
						if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
						e.preventDefault();
						void send();
					}}
					placeholder={t("newHint")}
					ref={box}
					rows={3}
					value={said}
				/>
				{error === undefined ? null : <ErrorLine text={error} />}
				<div className="send">
					<div className="with">
						{agents?.length ? agents.map(({ id, name }) => (
							<button aria-pressed={id === agent?.id} className={styles.choice} key={id} onClick={() => setPicked(id)} type="button">{name}</button>
						)) : null}
					</div>
					<Button disabled={!said.trim() || agents === undefined} hierarchy="primary" onClick={() => void send()} pending={act.pending}>
						{act.pending ? own("making") : agents?.length === 0 ? own("copy") : own("make")}
					</Button>
				</div>
			</section>
		</div>
	);
}
