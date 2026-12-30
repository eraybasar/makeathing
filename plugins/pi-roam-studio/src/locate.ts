// Where Makeathing is on this computer: MAKEATHING_BIN, the checkout this plugin came with, or an installed command.

import { existsSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";

/** Folders a desktop app's short PATH leaves out. */
const USUAL = [
	"/opt/homebrew/bin",
	"/usr/local/bin",
	join(homedir(), ".local/bin"),
	join(homedir(), ".npm-global/bin"),
];

/** Makeathing's entry script, or `undefined` when it is not here; `own` is the plugin's folder. */
export function locate(own: string, env: NodeJS.ProcessEnv = process.env): string | undefined {
	const named = env.MAKEATHING_BIN;
	if (named !== undefined && named !== "") return existsSync(named) ? realpathSync(named) : undefined;
	// A checkout keeps this plugin in plugins/pi-roam.
	const beside = existsSync(own) ? [join(realpathSync(own), "../../bin/makeathing.js")] : [];
	const installed = [...(env.PATH ?? "").split(delimiter), ...USUAL]
		.filter((folder) => folder !== "")
		.map((folder) => join(folder, "makeathing"));
	// The real file: a link's own folder has none of its modules.
	const found = [...beside, ...installed].find((file) => existsSync(file));
	return found === undefined ? undefined : realpathSync(found);
}
