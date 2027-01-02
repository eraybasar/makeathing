// Makeathing Studio without Pi: the same gallery and printers, on a page that `makeathing studio` serves.
import { createRoot } from "react-dom/client";
import { ShopAppView } from "../../plugins/pi-roam-studio/src/shop-app.tsx";
import { go, usePlace } from "./pi.tsx";
import { ProjectScreen } from "./project.tsx";
import "./studio.css";

function Page() {
	const place = usePlace(), open = place.startsWith("open=") ? new URLSearchParams(place) : undefined;
	if (open) return <ProjectScreen copied={open.has("copied")} folder={open.get("open")!} key={open.get("open")} />;
	const route = { value: place === "printers" ? "printers" : "start", inner: [], go: (to: string) => go(to === "printers" ? to : ""), replace: () => {} };
	return <ShopAppView focus={null} path={[]} route={route as never} />;
}
createRoot(document.getElementById("app")!).render(<Page />);
