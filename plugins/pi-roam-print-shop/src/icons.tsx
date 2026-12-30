// The shop's own icons, drawn with one thin line: Pi's set has no 3D printer. What is written beside each says the same.

import type { ReactNode } from "react";
import styles from "./shop.module.css";

const DRAWN = {
	project: <path d="M10 2.6 16.4 6.2v7.6L10 17.4 3.6 13.8V6.2zM3.6 6.2 10 9.8l6.4-3.6M10 9.8v7.6" />,
	/** One with a frame and an open bed. */
	printer: <path d="M4.4 14V3h11.2v11M2.4 14h15.2v3H2.4zM4.4 6.4h3.4M12.2 6.4h3.4M7.8 4.8h4.4v3.2L10 10.2 7.8 8z" />,
	/** One in a box, with a door. */
	enclosed: (
		<path d="M4.2 2.4h11.6a1 1 0 0 1 1 1v13.2a1 1 0 0 1-1 1H4.2a1 1 0 0 1-1-1V3.4a1 1 0 0 1 1-1zM6 5.8h8M8.8 5.8v1.6L10 8.8l1.2-1.4V5.8M6.4 12h7.2M3.2 14.6h13.6" />
	),
	size: <path d="M2.8 6.6h14.4v6.8H2.8zM6 6.6v2.8M8.7 6.6v3.8M11.3 6.6v2.8M14 6.6v3.8" />,
	pieces: <path d="M3 3h5.6v5.6H3zM11.4 3H17v5.6h-5.6zM3 11.4h5.6V17H3zM11.4 11.4H17V17h-5.6z" />,
	weight: <path d="M5.4 7h9.2l2 9.8H3.4zM10 7a2.1 2.1 0 1 0 0-4.2A2.1 2.1 0 0 0 10 7z" />,
	time: <path d="M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM10 6v4.2l2.8 1.7" />,
	nozzle: <path d="M6 3h8v5.4l-2.6 3.4v2H8.6v-2L6 8.4zM6 6h8M10 15.6v1.8" />,
	filament: (
		<path d="M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM10 7.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4zM17 10v7h-7" />
	),
	extra: <path d="M10 2.8 16 5v5c0 3.6-2.5 6-6 7.2C6.5 16 4 13.6 4 10V5zM7.4 9.8l2 2 3.4-3.6" />,
} satisfies Record<string, ReactNode>;
export type IconName = keyof typeof DRAWN;

export function Icon({ name, size = 18 }: { readonly name: IconName; readonly size?: number }) {
	return (
		<svg aria-hidden="true" className={styles.icon} height={size} viewBox="0 0 20 20" width={size}>
			{DRAWN[name]}
		</svg>
	);
}

/** The icon for a printer: in a box, or open. */
export const printerIcon = (chamber: string, extras: readonly string[] = []): IconName =>
	chamber === "open" && !extras.includes("enclosure") ? "printer" : "enclosed";

/** A key figure and what it is of; with onClick, one that can be changed. */
export type Fact = { readonly icon: IconName; readonly text: string; readonly onClick?: () => void };

/** The key figures under a name, side by side. */
export function FactStrip({ facts }: { readonly facts: readonly Fact[] }) {
	return (
		<ul className={styles.strip}>
			{facts.map(({ icon, text, onClick }) => (
				<li key={icon}>
					<Icon name={icon} size={16} />
					{onClick ? (
						<button className={styles.change} onClick={onClick} type="button">
							{text}
						</button>
					) : (
						text
					)}
				</li>
			))}
		</ul>
	);
}

/** What a panel begins with: the icon of its kind, in the light of what is in front. */
export function Emblem({ name }: { readonly name: IconName }) {
	return (
		<span className={styles.emblem}>
			<Icon name={name} size={22} />
		</span>
	);
}
