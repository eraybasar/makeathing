// A design's view: Makeathing's live viewer in a sandboxed frame of Pi's own. The frame reaches nothing itself: its
// requests go through the design's `ask`, what happens to the design comes back through `news`, a comment pinned there
// goes to the session's agent, and a file it made is saved by this page.

import { Button, Stack, Text } from "@earendil-works/elanor-react";
import {
	PageConnection,
	type ThingViewProps,
	useAction,
	useMessages,
	useRegistry,
} from "@earendil-works/pi-roam/v1/web";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { DesignKind } from "./contract.ts";
import styles from "./design.module.css";
import { messages } from "./messages.ts";
import { saidBy, whole } from "./own.ts";

export const DESIGN_READ = ["folder"] as const;

/** How long to leave it before asking for news again after a failure. */
const AGAIN_MS = 2_000;

export function DesignScreen({ held }: ThingViewProps<typeof DesignKind, typeof DESIGN_READ>) {
	const { t } = useMessages(messages);
	const use = held.can.use;
	const action = useAction(use);
	const run = useEffectEvent(action.overlap);
	const frame = useRef<HTMLIFrameElement>(null);
	const [url, setUrl] = useState<string>();
	const [failed, setFailed] = useState<string>();
	const [tries, setTries] = useState(0);
	const [listening, setListening] = useState(false);
	// Asked again when the page's connection comes back: Pi restarted, and Makeathing with it.
	const connected = useRegistry(PageConnection) === "connected";
	// biome-ignore lint/correctness/useExhaustiveDependencies: `tries` asks again.
	useEffect(() => {
		if (!connected || use === undefined) return;
		let current = true;
		void run((ctx) => use.frame({}, ctx)).then((answer) => {
			if (!current) return;
			setListening(false);
			if (answer.kind === "done") {
				setUrl(answer.value.url);
				setFailed(undefined);
			} else if (answer.kind === "failed") setFailed(answer.error);
		});
		return () => {
			current = false;
		};
	}, [connected, use, tries]);
	/** To the frame that is loaded now; its origin is opaque, so it has no name to address. */
	const tell = useEffectEvent((message: object) => frame.current?.contentWindow?.postMessage(message, "*"));
	const hear = useEffectEvent((event: MessageEvent) => {
		const from = frame.current?.contentWindow;
		if (use === undefined || !from || event.source !== from) return;
		const said = saidBy(event.data);
		if (said === undefined) return;
		if (said.kind === "listen") setListening(true);
		else if (said.kind === "file") save(said.name, said.blob);
		else if (said.kind === "comment") {
			void run((ctx) => use.comment({ id: said.id }, ctx)).then((answer) => {
				const why = answer.kind === "failed" ? answer.error : undefined;
				from.postMessage({ makeathing: "comment", id: said.id, sent: answer.kind === "done", said: why }, "*");
			});
		} else {
			void run((ctx) => whole(said.asked, (one) => use.ask(one, ctx))).then((answer) => {
				const to = { makeathing: "answer", n: said.n };
				from.postMessage(
					answer.kind === "done"
						? { ...to, ...answer.value }
						: { ...to, failed: answer.kind === "failed" ? answer.error : t("stopped") },
					"*",
				);
			});
		}
	});
	useEffect(() => {
		const heard = (event: MessageEvent) => hear(event);
		window.addEventListener("message", heard);
		return () => window.removeEventListener("message", heard);
	}, []);
	useEffect(() => {
		if (!listening || !connected || use === undefined) return;
		let current = true;
		void (async () => {
			let at: number | undefined;
			while (current) {
				const after = at;
				const answer = await run((ctx) => use.news(after === undefined ? {} : { after }, ctx));
				if (!current) return;
				if (answer.kind !== "done") {
					await new Promise((ok) => setTimeout(ok, AGAIN_MS));
					continue;
				}
				at = answer.value.at;
				// Too much was missed to tell one by one: the viewer draws the design anew.
				if (answer.value.lost) tell({ makeathing: "news", event: "state", data: {} });
				for (const { event, data } of answer.value.told) tell({ makeathing: "news", event, data });
			}
		})();
		return () => {
			current = false;
		};
	}, [listening, connected, use]);
	if (failed !== undefined) {
		return (
			<Stack gap="small" data-makeathing-failed="">
				<Text>{failed}</Text>
				<Button onClick={() => setTries((n) => n + 1)}>{t("retry")}</Button>
			</Stack>
		);
	}
	if (url === undefined) return <Text data-makeathing-starting="">{t("starting")}</Text>;
	return (
		<iframe
			allow="clipboard-write; fullscreen"
			className={styles.frame}
			data-makeathing-viewer=""
			// An address is good for one load: a frame that moved loads again, and needs a new one.
			onLoad={(event) => {
				if (event.currentTarget.dataset.loaded === url) setTries((n) => n + 1);
				event.currentTarget.dataset.loaded = url;
			}}
			ref={frame}
			src={url}
			title={t("view")}
		/>
	);
}

/** Saves a file the viewer made: its own frame may not. */
function save(name: string, blob: Blob): void {
	const link = document.createElement("a");
	link.href = URL.createObjectURL(blob);
	link.download = name;
	link.click();
	setTimeout(() => URL.revokeObjectURL(link.href), 5_000);
}
