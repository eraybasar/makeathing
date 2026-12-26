// The small decisions: which hosts reach the viewer, which messages are a pinned comment, where Makeathing is found.
import assert from "node:assert/strict";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { partsOf, wordsOf } from "../src/comments.ts";
import type { DesignId } from "../src/contract.ts";
import { locate } from "../src/locate.ts";
import { toldIn } from "../src/news.ts";
import { saidBy } from "../src/own.ts";
import { known } from "../src/relay.ts";

it("takes from a frame what a viewer says and nothing else", () => {
	assert.deepEqual(saidBy({ makeathing: "comment", id: "5cad76d7" }), { kind: "comment", id: "5cad76d7" });
	assert.deepEqual(saidBy({ makeathing: "listen" }), { kind: "listen" });
	assert.deepEqual(saidBy({ makeathing: "ask", n: 1, method: "GET", path: "/api/state" }), {
		kind: "ask",
		n: 1,
		asked: { method: "GET", path: "/api/state", packed: false },
	});
	const file = saidBy({ makeathing: "file", name: "../a/b.stl", blob: new Blob(["x"]) });
	assert.equal(file?.kind === "file" && file.name, ".._a_b.stl");
	for (const other of [
		undefined,
		"comment",
		{},
		{ makeathing: "comment", id: "a b<" },
		{ makeathing: "ask", n: 1, method: "DELETE", path: "/api/state" },
		{ makeathing: "file", name: "a", blob: "text" },
		{ id: "5cad76d7" },
	]) {
		assert.equal(saidBy(other), undefined);
	}
});

it("passes on Makeathing's own requests alone", () => {
	for (const path of ["/api/state", "/api/values?by=x1", "/api/export?format=stl&part=a%20b"])
		assert.ok(known(path), path);
	for (const path of [
		"/",
		"/events",
		"/page",
		"//evil.example/api/x",
		"/api/../page",
		"/api/a/b",
		"/api/x\\y",
		"@evil/api/x",
		"/api/x?a b",
	])
		assert.ok(!known(path), path);
});

it("reads a viewer's events whole, however they are cut", () => {
	const text = 'retry: 1000\n\nevent: state\ndata: {"turn":2}\n\nevent: ext';
	const { told, rest } = toldIn(text);
	assert.deepEqual(told, [{ event: "state", data: { turn: 2 } }]);
	assert.deepEqual(toldIn(`${rest}ras\ndata: {}\n\n`), { told: [{ event: "extras", data: {} }], rest: "" });
});

it("tells the agent the person's words first and where to read the rest", () => {
	const words = wordsOf("d1" as DesignId, "Lamp", { id: "5cad76d7", text: "Thicker here" });
	assert.ok(words.startsWith("Thicker here\n"));
	assert.match(words, /partwright__cad__design__feedback\(\{ design: "d1" \}\)/);
});

it("names the parts a comment is on as words", () => {
	assert.deepEqual(partsOf({ parts: ["baseLid", "fore-arm"] }), ["Base lid", "Fore arm"]);
	assert.deepEqual(partsOf({}), []);
});

it("finds Makeathing where it is named, beside the plugin, or on the PATH", () => {
	const folder = mkdtempSync(join(tmpdir(), "makeathing-pi-"));
	const file = join(folder, "makeathing");
	writeFileSync(file, "");
	const own = fileURLToPath(new URL("../", import.meta.url));
	try {
		assert.equal(locate(own, { MAKEATHING_BIN: file }), realpathSync(file));
		assert.equal(locate(own, { MAKEATHING_BIN: join(folder, "gone") }), undefined);
		assert.equal(locate(folder, { PATH: folder }), realpathSync(file));
		assert.match(locate(own, { PATH: folder }) ?? "", /bin\/makeathing\.js$/);
	} finally {
		rmSync(folder, { recursive: true, force: true });
	}
});
