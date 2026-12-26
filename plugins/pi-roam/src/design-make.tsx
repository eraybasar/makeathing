// The form of + New: where the design is kept, or nothing for a new folder.

import { Input, Stack, Text } from "@earendil-works/elanor-react";
import { isFullPath } from "@earendil-works/pi-roam/v1";
import { type MakeProps, useMakeState, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { messages } from "./messages.ts";

export function DesignMake({ onState, prefill }: MakeProps<{ folder?: string }>) {
	const { t } = useMessages(messages);
	const [folder, setFolder] = useState(prefill?.folder ?? "");
	useMakeState(onState, () => {
		const path = folder.trim();
		if (path === "") return { kind: "ready", input: {} };
		return isFullPath(path) ? { kind: "ready", input: { folder: path } } : { kind: "missing", line: t("folderBad") };
	}, [folder, t]);
	return (
		<Stack gap="small">
			<Input
				aria-label={t("folder")}
				onValueChange={(value: string) => setFolder(value)}
				placeholder={t("folder")}
				value={folder}
			/>
			<Text>{t("folderHint")}</Text>
		</Stack>
	);
}
