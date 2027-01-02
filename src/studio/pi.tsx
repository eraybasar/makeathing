// Stands in for what the Studio's screens take from Pi, so that the same files (plugins/pi-roam-studio/src) also make a page of its own.
// scripts/bundle.js puts it in place of Pi's packages. Only what those screens use is here; a name they newly need fails the build.
import { cloneElement, createContext, type ReactElement, type ReactNode, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";

type Any = any;
// The shapes of Pi's contracts are checked by Pi's server. Here they only have to exist.
const shape = (..._: Any[]): Any => ({});
export { shape as arr, shape as bool, shape as int, shape as map, shape as method, shape as nullable, shape as num, shape as obj, shape as oneOf, shape as opt, shape as Server, shape as str };
export const [ThingId, WorkspaceId, ModelChoice, DefaultApp] = [{}, {}, {}, {}] as Any[];
export const plugin = (name: string): Any => ({ app: (id: string) => `${name}/${id}`, id: (id: string) => id, remote: () => ({ name }), messages: (texts: Any) => texts });

/** Asks the Studio's own server. */
export async function ask(what: string, args: object = {}): Promise<Any> {
	const r = await fetch(`/api/${what}`, { method: "POST", headers: { "content-type": "application/json", "x-makeathing": "1" }, body: JSON.stringify(args) });
	const said = await r.json();
	if (!r.ok) throw new Error(said.error);
	return said;
}
/** Opening is a matter of the page: the project's screen asks for its 3D view itself. */
const shop = new Proxy({}, { get: (_, what: string) => (what === "open" ? async (args: object) => args : (args: object) => ask(what, args)) });
const held = { kind: "ready", held: { plain: shop, data: { viewer: true } } };
export const useHeld = (what: Any): Any => (what === DefaultApp ? { kind: "none" } : held);
export const useMe = (): Any => ({ kind: "person", owner: true });

export function useAction(_own?: Any) {
	const [pending, setPending] = useState(false);
	const overlap = useCallback(async (call: (ctx: Any) => Promise<Any>): Promise<Any> => {
		try {
			return { kind: "done", value: await call(undefined) };
		} catch (error) {
			return { kind: "failed", error: error instanceof TypeError ? "Makeathing stopped. Open it again." : (error as Error).message };
		}
	}, []);
	const run = useCallback(async (call: (ctx: Any) => Promise<Any>) => {
		setPending(true);
		const answer = await overlap(call);
		setPending(false);
		return answer;
	}, [overlap]);
	return { run, overlap, pending };
}

// The address: nothing for the projects, #printers, or #open=<folder>.
const listen = (heard: () => void) => {
	addEventListener("hashchange", heard);
	return () => removeEventListener("hashchange", heard);
};
export const usePlace = () => useSyncExternalStore(listen, () => location.hash.slice(1));
export const go = (place: string) => { location.hash = place; };
export const useLinks = () => ({ open: ({ folder }: Any) => go(`open=${encodeURIComponent(folder)}`) });
export const homePath = () => "";

const German = navigator.language.startsWith("de");
export function useMessages(texts: Any): Any {
	const words = German ? texts.de : texts.en;
	const t = useCallback((key: string, ...args: Any[]) => (typeof words[key] === "function" ? words[key](...args) : words[key]), [words]);
	return { t, locale: undefined };
}

type ButtonProps = Any;
export function Button({ hierarchy = "secondary", iconStart, pending = false, disabled, children, className = "", density: _, ...rest }: ButtonProps) {
	return (
		<button className={`button ${className}`} data-hierarchy={hierarchy} data-semantic="neutral" data-disabled={disabled ? "" : undefined} disabled={disabled || pending} type="button" {...rest}>
			{iconStart ? <span>{iconStart}</span> : null}
			{children}
		</button>
	);
}
export const IconButton = (props: ButtonProps) => <Button hierarchy="tertiary" {...props} />;
export const Input = ({ onValueChange, ...rest }: Any) => <input className="field" onChange={(e) => onValueChange(e.target.value)} {...rest} />;
export const ErrorLine = ({ text }: { text: string }) => <p className="error" role="alert">{text}</p>;
export const AppCannotShow = () => null;

const Tabs = createContext<Any>(null);
export const SegmentedControl = {
	Root: ({ value, onValueChange, className = "", children, ...rest }: Any) => <Tabs value={{ value: value[0], pick: (v: string) => onValueChange([v]) }}><div className={`tabs ${className}`} role="group" {...rest}>{children}</div></Tabs>,
	Item: ({ value, children }: Any) => {
		const tabs = useContext(Tabs), on = tabs.value === value;
		return <button aria-pressed={on} className="button" data-pressed={on ? "" : undefined} onClick={() => tabs.pick(value)} type="button">{children}</button>;
	},
};

/** Something small over the page, gone with Escape or a click elsewhere. */
function useOver(told?: (open: boolean) => void) {
	const [open, setOpen] = useState(false), box = useRef<HTMLSpanElement>(null);
	const set = (to: boolean) => { setOpen(to); told?.(to); };
	useEffect(() => {
		if (!open) return;
		const press = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
		const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); setOpen(false); box.current?.querySelector("button")?.focus(); } };
		addEventListener("pointerdown", press, true); addEventListener("keydown", key, true);
		return () => { removeEventListener("pointerdown", press, true); removeEventListener("keydown", key, true); };
	}, [open]);
	return { open, set, box };
}
const MenuOpen = createContext<Any>(null);
export const Menu = {
	Root: ({ onOpenChange, children }: Any) => { const over = useOver(onOpenChange); return <MenuOpen value={over}><span className="holds" ref={over.box}>{children}</span></MenuOpen>; },
	Trigger: ({ render, children }: Any) => { const over = useContext(MenuOpen); return cloneElement(render, { "aria-expanded": over.open, "aria-haspopup": "menu", onClick: () => over.set(!over.open), children }); },
	Portal: ({ children }: Any) => (useContext(MenuOpen).open ? children : null),
	Positioner: ({ children }: Any) => <div className="under">{children}</div>,
	Popup: ({ className = "", ...rest }: Any) => {
		const box = useRef<HTMLDivElement>(null);
		useEffect(() => box.current?.querySelector("button")?.focus(), []);
		const key = (e: Any) => {
			const by = ({ ArrowDown: 1, ArrowUp: -1 } as Any)[e.key]; if (!by) return;
			e.preventDefault(); e.stopPropagation(); const all = [...box.current!.querySelectorAll("button")]; all[(all.indexOf(document.activeElement as Any) + by + all.length) % all.length]?.focus();
		};
		return <div className={`popup ${className}`} onKeyDown={key} ref={box} role="menu" {...rest} />;
	},
	Item: ({ icon, closeOnClick = true, onClick, children }: Any) => { const over = useContext(MenuOpen); return <button onClick={() => { onClick(); if (closeOnClick) over.set(false); }} role="menuitem" type="button">{icon}{children}</button>; },
};
type Confirm = { trigger: ReactElement; title: string; text: string; act: string; onConfirm: (ctx: Any) => Promise<void> };
export function ConfirmPopover({ trigger, title, text, act, onConfirm }: Confirm) {
	const over = useOver(), doing = useAction(), [error, setError] = useState<string>();
	const confirm = async () => { const answer = await doing.run(onConfirm); if (answer.kind === "failed") setError(answer.error); else over.set(false); };
	return (
		<span className="holds" ref={over.box}>
			{cloneElement(trigger as Any, { onClick: () => { setError(undefined); over.set(!over.open); } })}
			{over.open ? <div className="popup asks above" role="dialog"><strong>{title}</strong><p>{text}</p>{error ? <ErrorLine text={error} /> : null}<Button hierarchy="primary" onClick={confirm} pending={doing.pending}>{act}</Button></div> : null}
		</span>
	);
}

const line = (d: ReactNode) => () => <svg aria-hidden="true" className="line" height="18" viewBox="0 0 20 20" width="18">{d}</svg>;
export const AddIcon = line(<path d="M10 4v12M4 10h12" />);
export const HomeIcon = line(<path d="M3.5 9.5 10 4l6.5 5.5V16h-13z" />);
export const BackIcon = line(<path d="M12 4.5 6.5 10l5.5 5.5" />);
export const ChatIcon = line(<path d="M3.5 4.5h13v9H9l-3.5 3v-3h-2z" />);
