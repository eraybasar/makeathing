// The short lines under a project's and a printer's name.

import { useMessages } from "@earendil-works/pi-roam/v1/web";
import type { Facts, Project, Setup } from "./contract.ts";
import type { Fact } from "./icons.tsx";
import { messages } from "./messages.ts";

/** The page's texts of this plugin, and the language it is read in. */
export function useWords() {
	const { t, locale } = useMessages(messages);
	return { t, language: locale ?? navigator.language };
}
export type Words = ReturnType<typeof useWords>["t"];

/** How long ago `then` was, in the page's language. */
export function ago(then: number, now: number, language: string): string {
	const minutes = (then - now) / 60_000;
	const say = new Intl.RelativeTimeFormat(language, { numeric: "auto" });
	for (const [unit, size] of [
		["year", 525_600],
		["month", 43_800],
		["day", 1_440],
		["hour", 60],
	] as const) {
		if (Math.abs(minutes) >= size) return say.format(Math.round(minutes / size), unit);
	}
	return say.format(Math.round(minutes), "minute");
}

export function factsOf(facts: Facts, t: Words, language: string): Fact[] {
	const [x = 0, y = 0, z = 0] = facts.size;
	const kilos = (facts.grams / 1_000).toLocaleString(language, { maximumFractionDigits: 1 });
	return [
		{ icon: "size", text: t("size", x, y, z) },
		{ icon: "pieces", text: facts.printed > 0 ? t("toPrint", facts.printed) : t("pieces", facts.pieces) },
		...(facts.printed === 0
			? []
			: [{ icon: "weight", text: facts.grams >= 1_000 ? t("kilos", kilos) : t("grams", facts.grams) } as const]),
	];
}

/** The printer a project is set up for, in one line; `usual`: the one used where it names none. */
export function setupLine(setup: Project["setup"], usual: Setup | undefined, t: Words): string {
	if (setup !== null && !setup.printing) return t("notPrinted");
	const printer = setup?.printer ?? (setup?.any === true ? t("anyPrinter") : usual?.printer.name);
	if (printer === undefined) return t("pickPrinter");
	const filament = setup === null ? usual?.filament : setup.filament;
	return filament == null ? printer : `${printer} · ${filament}`;
}

export function printerFacts(setup: Pick<Setup, "printer" | "tip" | "filament" | "extras">, t: Words): Fact[] {
	const [x = 0, y = 0, z = 0] = setup.printer.size;
	const extras = setup.extras.flatMap((id) => (id === "enclosure" || id === "hardened" ? [t(id)] : []));
	return [
		{ icon: "size", text: t("volume", x, y, z) },
		{ icon: "nozzle", text: t("tip", setup.tip) },
		...(setup.filament === null ? [] : [{ icon: "filament", text: setup.filament } as const]),
		...(extras.length === 0 ? [] : [{ icon: "extra", text: extras.join(", ") } as const]),
	];
}

/** What `said` calls the project until it has a title of its own: the start of its first line. */
export function nameOf(said: string): string {
	const line = said.trim().split("\n", 1)[0]!.trim();
	if (line.length <= 60) return line;
	const cut = line.slice(0, 60);
	return `${cut.slice(0, cut.lastIndexOf(" ") > 20 ? cut.lastIndexOf(" ") : 60)}…`;
}
