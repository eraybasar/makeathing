// The flow: the objects themselves in one room, one in front, the others at its sides. Arrow keys, a swipe, a drag on the
// room and a click move it; a drag on the front object turns it. Once there, it shows what moves on it, then turns round; Enter or a click on it opens. The scene is moved by
// hand, frame by frame, so that a swipe never waits for React, and drawn only while something moves.

import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { cameraOf, type Frame, fitOf, keyed, onScreen, restOf, standOf } from "./flow-math.ts";
import { type Placed, Scene } from "./scene.ts";
import styles from "./shop.module.css";
import type { Solid } from "./solid.ts";
import { useWords } from "./words.ts";

/** Objects drawn on each side of the front one. */
const SIDE = 5;
/** A swipe with no event for this long has ended. */
const REST_MS = 90;
/** How long an object that has just come to the front takes to turn round once and show itself. */
const ROUND_MS = 9_000;
/** This near to its place, in places, it begins to show what moves; the one before it has come to rest by then. */
const NEAR = 0.3;
const goneOf = (since: number, now: number) => (since === 0 ? 1 : Math.max(0, Math.min(1, (now - since) / ROUND_MS)));
const roundOf = (gone: number) => gone * gone * (3 - 2 * gone) * Math.PI * 2;

export type FlowItem = {
	readonly key: string;
	readonly label: string;
	readonly solid: Solid;
	/** Drawn faintly and never turning: it stands for something that is not here. */
	readonly faint?: boolean;
};

type FlowProps = {
	readonly label: string;
	readonly items: readonly FlowItem[];
	readonly at: number;
	readonly onAt: (at: number) => void;
	readonly onOpen: () => void;
};

type Hit = { readonly n: number; readonly x: number; readonly y: number; readonly X: number; readonly Y: number };

export function Flow({ label, items, at, onAt, onOpen }: FlowProps) {
	const { t } = useWords();
	const id = useId();
	const stage = useRef<HTMLDivElement>(null);
	const canvas = useRef<HTMLCanvasElement>(null);
	const scene = useRef<Scene>(undefined);
	const [flat, setFlat] = useState(false);
	/** `pos`: where the flow stands now; `to`: where it is going; `from`: where the swipe under way began. */
	const move = useRef({ pos: at, to: at, from: at, swiping: false });
	/** The front object's turn: by the hand (`own`), its one round since `since`, and its show of what moves since `shown` (0: none). */
	const spin = useRef({ key: "", faint: false, own: 0, since: 0, shown: 0 });
	const frame = useRef<Frame>(undefined);
	const clock = useRef({ frame: 0, last: 0, rest: undefined as ReturnType<typeof setTimeout> | undefined });
	const hits = useRef<Hit[]>([]);

	/** The room as it is laid out now: the scene fills all of it, its objects stand in the flow's own part. */
	const measured = (): Frame | undefined => {
		const [area, room] = [stage.current, stage.current?.parentElement];
		if (!area || !room || area.offsetHeight === 0) return undefined;
		return {
			wide: room.clientWidth,
			tall: room.clientHeight,
			middle: area.offsetTop + area.offsetHeight * 0.47,
			unit: Math.min(area.offsetHeight * 0.76, area.offsetWidth * 0.62),
		};
	};
	const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

	/** Draws the room as it is at `now`; answers whether it goes on moving. */
	const draw = useEffectEvent((now: number, passed: number): boolean => {
		const [m, s, target] = [move.current, spin.current, measured()];
		if (target === undefined || scene.current === undefined || canvas.current === null) return false;
		const toward = (from: number, to: number, ms: number, close: number) => {
			const next = from + (to - from) * (1 - Math.exp(-passed / ms));
			return Math.abs(to - next) < close || still() ? to : next;
		};
		m.pos = toward(m.pos, m.to, 95, 0.001);
		const was = frame.current ?? target;
		frame.current = {
			...target,
			middle: toward(was.middle, target.middle, 90, 0.5),
			unit: toward(was.unit, target.unit, 90, 0.5),
		};
		const front = items[Math.round(m.pos)];
		// Its model may come only after it: then it begins anew.
		const other = front !== undefined && (front.key !== s.key || (s.faint && front.faint !== true));
		// Not only once it stands still: that takes most of a second, and it should answer at once.
		const near = Math.round(m.to) === Math.round(m.pos) && Math.abs(m.pos - Math.round(m.pos)) < NEAR;
		if (other && near) {
			const [faint, quiet] = [front.faint === true, front.faint === true || still()];
			const show = quiet || front.solid.moves === undefined ? 0 : now;
			const since = show === 0 ? now : show + front.solid.moves!.ms;
			spin.current = { key: front.key, faint, own: 0, since: quiet ? 0 : since, shown: show };
		}
		const { own, since, key, shown } = spin.current;
		const gone = goneOf(since, now);
		const round = roundOf(gone);
		let showing = false;
		const camera = cameraOf(frame.current);
		const placed: Placed[] = [];
		hits.current = [];
		for (const [n, item] of items.entries()) {
			const off = n - m.pos;
			if (Math.abs(off) > SIDE) continue;
			const { turn, ...stand } = standOf(off);
			// Leaving the front, it turns back to its best side.
			const much = Math.max(0, 1 - Math.abs(off) / (1 - NEAR));
			const mine = item.key === key ? (own + round) * much : 0;
			const fit = item.solid.fit ?? fitOf(item.solid.size);
			const { moves } = item.solid;
			const t = moves === undefined || item.key !== key || shown === 0 ? 1 : (now - shown) / moves.ms;
			showing ||= t < 1;
			// Leaving the front, what moved goes back to where it was.
			const pose = t > 0 && t < 1 ? { pose: moves!.at(t, much) } : {};
			placed.push({ ...stand, ...pose, solid: item.solid, turn: item.solid.face + turn + mine, fit });
			const [w = 0, d = 0, h = 0] = item.solid.size.map((side) => side * fit);
			const half = Math.max(w, d) / 2;
			const low = onScreen(camera, frame.current, [stand.x - half, 0, stand.z]);
			const high = onScreen(camera, frame.current, [stand.x + half, h, stand.z]);
			hits.current.push({ n, x: low.x, y: high.y, X: high.x, Y: low.y });
		}
		hits.current.sort((a, b) => Math.abs(a.n - m.pos) - Math.abs(b.n - m.pos));
		const dense = Math.min(devicePixelRatio, 2);
		const [w, h] = [Math.round(target.wide * dense), Math.round(target.tall * dense)];
		if (canvas.current.width !== w || canvas.current.height !== h) {
			canvas.current.width = w;
			canvas.current.height = h;
		}
		scene.current.draw(placed, camera);
		const framed = frame.current.middle === target.middle && frame.current.unit === target.unit;
		return m.pos !== m.to || gone < 1 || showing || !framed;
	});
	/** Has the room drawn from now on, until nothing moves. */
	const wake = () => {
		const c = clock.current;
		if (c.frame !== 0) return;
		c.last = performance.now();
		const step = (now: number) => {
			const on = draw(now, Math.max(0, Math.min(now - c.last, 50)));
			c.last = now;
			c.frame = on ? requestAnimationFrame(step) : 0;
		};
		c.frame = requestAnimationFrame(step);
	};
	/** Moves by `by` places with the hand; past an end it gives a little and no more. */
	const push = useEffectEvent((by: number) => {
		const m = move.current;
		m.to = Math.max(-0.3, Math.min(items.length - 0.7, m.to + by));
		wake();
		const front = Math.max(0, Math.min(items.length - 1, Math.round(m.to)));
		if (front !== at) onAt(front);
	});
	const settle = useEffectEvent(() => {
		const m = move.current;
		m.swiping = false;
		m.to = restOf(m.from, m.to, items.length);
		wake();
		if (m.to !== at) onAt(m.to);
	});
	const key = useEffectEvent((event: KeyboardEvent) => {
		if (event.metaKey || event.ctrlKey || event.altKey) return;
		if (event.key === "Enter" || event.key === " ") {
			event.preventDefault();
			onOpen();
			return;
		}
		const to = keyed(event.key, at, items.length);
		if (to === undefined) return;
		event.preventDefault();
		onAt(to);
	});
	/** What is under a spot of the page: the one nearest the front. */
	const under = (event: PointerEvent): number | undefined => {
		const box = canvas.current?.getBoundingClientRect();
		if (box === undefined || box.width === 0) return undefined;
		const scale = canvas.current!.offsetWidth / box.width;
		const [x, y] = [(event.clientX - box.left) * scale, (event.clientY - box.top) * scale];
		return hits.current.find((hit) => x >= hit.x && x <= hit.X && y >= hit.y && y <= hit.Y)?.n;
	};
	const pressed = useEffectEvent((n: number | undefined) => {
		if (n === undefined) return;
		if (n === at) onOpen();
		else onAt(n);
	});
	const turned = useEffectEvent((by: number) => {
		// Taken in hand before it has quite arrived: it is the front one from now on.
		const front = items[at]?.key ?? "";
		if (spin.current.key !== front) spin.current = { key: front, faint: false, own: 0, since: 0, shown: 0 };
		const s = spin.current;
		if (s.since !== 0) {
			// Taken in hand during its round: it goes on from where it is.
			s.own += roundOf(goneOf(s.since, performance.now()));
			s.since = 0;
		}
		s.own += by;
		wake();
	});
	const isFront = useEffectEvent((n: number | undefined) => n === at && items[at]?.faint !== true);

	// Another one in front by other means than a hand on the room, or another model: a key, a click, a changed list.
	// biome-ignore lint/correctness/useExhaustiveDependencies: new items are drawn.
	useEffect(() => {
		if (!move.current.swiping) move.current.to = at;
		wake();
	}, [at, items]);
	// A flow just shown takes the keys from the tab or button that showed it.
	useEffect(() => stage.current?.focus({ preventScroll: true }), []);
	// Pi keeps the focus on the page around the flow until someone moves it: the keys work from there too.
	useEffect(() => {
		const down = (event: KeyboardEvent) => {
			if (event.target instanceof Node && event.target.contains(stage.current)) key(event);
		};
		window.addEventListener("keydown", down);
		return () => window.removeEventListener("keydown", down);
	}, []);
	// biome-ignore lint/correctness/useExhaustiveDependencies: the scene and its listeners live as long as the flow.
	useEffect(() => {
		const [area, sheet] = [stage.current, canvas.current];
		if (area === null || sheet === null) return;
		const start = () => {
			try {
				scene.current = new Scene(sheet);
				wake();
			} catch {
				setFlat(true);
			}
		};
		const lost = (event: Event) => {
			event.preventDefault();
			scene.current = undefined;
		};
		sheet.addEventListener("webglcontextlost", lost);
		sheet.addEventListener("webglcontextrestored", start);
		start();
		const unit = () => frame.current?.unit ?? 400;
		const wheel = (event: WheelEvent) => {
			if (event.ctrlKey) return;
			// Also keeps a sideways swipe from going back a page.
			event.preventDefault();
			const m = move.current;
			const by = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
			if (!m.swiping) m.from = Math.round(m.to);
			m.swiping = true;
			clearTimeout(clock.current.rest);
			push((event.deltaMode === 0 ? by : by * 30) / unit());
			clock.current.rest = setTimeout(settle, REST_MS);
		};
		let hand: { x: number; readonly turns: boolean; dragged: boolean } | undefined;
		const down = (event: PointerEvent) => {
			if (event.button !== 0) return;
			hand = { x: event.clientX, turns: isFront(under(event)), dragged: false };
			move.current.from = Math.round(move.current.to);
		};
		const drag = (event: PointerEvent) => {
			if (hand === undefined) {
				if (event.target === area || event.target === sheet)
					area.style.cursor = under(event) === undefined ? "" : "pointer";
				return;
			}
			const by = event.clientX - hand.x;
			if (!hand.dragged && Math.abs(by) < 6) return;
			hand.dragged = true;
			hand.x = event.clientX;
			area.style.cursor = "grabbing";
			if (hand.turns) turned((by / unit()) * 3);
			else {
				move.current.swiping = true;
				push((-by / unit()) * 1.3);
			}
		};
		const up = (event: PointerEvent) => {
			const last = hand;
			hand = undefined;
			area.style.cursor = "";
			if (last === undefined) return;
			if (!last.dragged) {
				if (event.type === "pointerup") pressed(under(event));
			} else if (!last.turns) settle();
		};
		area.addEventListener("wheel", wheel, { passive: false });
		area.addEventListener("pointerdown", down);
		window.addEventListener("pointermove", drag);
		window.addEventListener("pointerup", up);
		window.addEventListener("pointercancel", up);
		const sized = new ResizeObserver(wake);
		sized.observe(area);
		sized.observe(area.parentElement!);
		return () => {
			sheet.removeEventListener("webglcontextlost", lost);
			sheet.removeEventListener("webglcontextrestored", start);
			area.removeEventListener("wheel", wheel);
			area.removeEventListener("pointerdown", down);
			window.removeEventListener("pointermove", drag);
			window.removeEventListener("pointerup", up);
			window.removeEventListener("pointercancel", up);
			sized.disconnect();
			clearTimeout(clock.current.rest);
			cancelAnimationFrame(clock.current.frame);
			clock.current.frame = 0;
			scene.current?.close();
			scene.current = undefined;
		};
	}, []);

	return (
		<>
			{/* biome-ignore lint/a11y/noAriaHiddenOnFocusable: a canvas takes no focus; the list below says what it shows. */}
			<canvas aria-hidden="true" className={styles.scene} ref={canvas} />
			<div
				aria-activedescendant={items[at] === undefined ? undefined : `${id}-${at}`}
				aria-label={label}
				className={styles.stage}
				data-flow=""
				ref={stage}
				role="listbox"
				tabIndex={0}
			>
				{flat ? <p className={styles.flat}>{t("no3d")}</p> : null}
				{items.map((item, n) => (
					<span
						aria-selected={n === at}
						className={styles.option}
						id={`${id}-${n}`}
						key={item.key}
						role="option"
						tabIndex={-1}
					>
						{item.label}
					</span>
				))}
			</div>
		</>
	);
}
