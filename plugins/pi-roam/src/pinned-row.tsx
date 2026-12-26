// A pinned comment in the transcript: the person's words, then the design it is on (its chip opens it) and the part.

import { thingMentionType } from "@earendil-works/pi-roam/v1/mentions";
import { type EntryRendererProps, MessageMention } from "@earendil-works/pi-roam/v1/web/transcript";
import { useMemo } from "react";
import { DesignKind, type PinnedData } from "./contract.ts";
import styles from "./design.module.css";

const DESIGN_MENTION = thingMentionType(DesignKind).name;

export function PinnedBody({ entry, session }: EntryRendererProps<PinnedData>) {
	const { design, name, text, parts } = entry.data;
	const subject = useMemo(() => ({ workspace: session, thing: design }), [session, design]);
	return (
		<div className={styles.pinned} data-makeathing-pinned={design}>
			<div className={styles.words}>{text}</div>
			<div className={styles.where}>
				<MessageMention label={name} subject={subject} type={DESIGN_MENTION} />
				<span>{parts.join(", ")}</span>
			</div>
		</div>
	);
}
