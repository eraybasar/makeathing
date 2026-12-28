# Makeathing in ChatGPT, Codex and other apps

Experimental. On a computer, Makeathing is a local MCP server with a folder under it. This is the other way in: a server on the web that an app such as ChatGPT connects to, with the viewer shown inside the chat.

```bash
npm run build
makeathing host --port 8787 --origin https://your.address
```

Give the app `https://your.address/mcp`.

## How it fits together

```
agent in the app ── build(code) ──▶ makeathing host ── answers at once with an id
        ▲                                 ▲
        │ result(id)                      │ report (what the build found)
        │                                 │
        └──── sizes, clashes, picture ────┤
                                          │
            the app shows the viewer ── a frame in the chat
                                          └─ a worker: the CAD kernel (WebAssembly) and the design
```

The server runs no design code and no kernel. A design is code, and here it comes from strangers' chats, so it is built where it is shown: in the person's own browser, in a worker inside the frame their app gives the viewer. The server hands out the viewer and keeps, for half an hour, what each viewer found.

That also keeps it cheap to run. The server answers small calls. The one heavy thing is the kernel, about 7 MB gzipped (23 MB as it runs), fetched once by each browser and kept by its cache. Put a CDN in front of `/assets` if many people come.

## The tools

| Tool | What it does |
|---|---|
| `guide` | The same guide as everywhere, with what is different here said first |
| `setup` | Checks a printer and filament and says what suits. Remembers nothing: the agent passes them to `build` |
| `build` | Shows a design. Takes the whole design as `code`, and `also: [check, plan, simulate, stress]`. Answers at once with an id |
| `result` | What the viewer found for that id: the build report and picture, then whatever `also` asked for. Waits up to 55 s |
| `report` | The viewer's own way back to the server. Marked for the app only |

The loop is the one from the guide: build, look at the picture, fix, build again. It takes two calls here because the build happens in the viewer. If the viewer has not answered in time, `result` says so and the agent can ask again.

The same report also goes to the app as context for the agent's next turn (`ui/update-model-context`), and again whenever the person changes a size or a material in the viewer. A comment pinned on a part is sent as the person's next message, with the marked picture.

## What is different from a computer

- A design is one file. No imports, and no `k.step`, `k.stl` or `k.text`, which read files.
- No folder, so no versions, no sketch and no dropping files in. The chat is the history.
- Files are exported by the person from the viewer's menu, through the app: 3MF, STL, STEP, DXF.
- Rebuilds after a dragged size redo the whole design. On a computer, unchanged solids are remembered (`src/memo.js`); that is not carried over yet.
- A design that runs for more than 100 s is stopped, and the kernel starts afresh.

## Try it with no app

```bash
node scripts/app.js examples/windmill          # then open http://127.0.0.1:8790
node scripts/app.js examples/robot-arm --also check,plan,simulate,stress
node scripts/app.js examples/coat-hook --direct
node scripts/app.js examples/coat-hook --strict
```

This is a stand-in for ChatGPT: a page that frames the viewer the way an app does, speaks the real MCP Apps protocol to it (with the protocol's own host library), and prints what the agent would be told. The viewer's files come through the app, as they do in ChatGPT; `--direct` lets the frame fetch them itself. `--strict` gives the frame the bare rules of the specification instead of ChatGPT's.

## In Codex and the ChatGPT desktop app

They share one list of MCP servers. With the server running on the same machine:

```bash
makeathing host                      # http://localhost:8787/mcp
codex mcp add makeathing --url http://localhost:8787/mcp
```

Or add it under Settings, MCP servers, as a Streamable HTTP server. Then ask for something: *"Use Makeathing to design a headphone hook for a 25 mm desk edge, printed in PETG."*

The viewer opens as a tab beside the chat (`preferredDisplayMode` in `src/host.js`; ChatGPT calls it "fullscreen"). Apps that do not know that setting show it in the chat.

## What the app does that shaped this

Seen in the ChatGPT desktop app 26.1218 on a Mac, December 2026:

- **Its frame may not reach this computer.** A script from `localhost` is refused: *"Permission was denied for this request to access the `loopback` address space."* So the viewer first tries its files directly, and otherwise reads them through the app, as MCP resources in gzipped pieces (`makeathing://files/…`).
- **It waits 5 seconds for a viewer to say hello**, then shows "timed out". So a small script in the page (`src/web/start.js`) answers at once and fetches the rest afterwards.
- **It keeps the page by its address**, and "Try again" does not read it again. So the address carries a mark of what is in it, and changes with every build of Makeathing. A chat that was already open can go on using the old one; a new chat gets the new one.
- **A viewer inside the chat starts only once it is scrolled into view.** Until then `result` has nothing to tell. Opening beside the chat avoids that.

## What the app has to allow

The viewer needs three things from the frame it is put in: WebAssembly, `eval` (OpenCascade's own glue code builds its calls with it), and scripts and workers made from blobs. ChatGPT's desktop app allows all three; OpenAI's documentation does not promise it. The MCP Apps specification by itself allows none of them, so another app may refuse. The viewer then says so in the frame, and tells the agent that nothing was built and not to keep trying.

## What is proven, and what is not

Proven here, by `test/host.test.js` and by the stand-in app in Chrome:

- The viewer's backend builds every example, as clean as on a computer. In Chrome, under ChatGPT's rules, the kernel starts in a worker and builds the two that were tried there: the coat hook, and the robot arm with its joints and cables.
- The viewer's three tabs work in the frame: sizes, materials, physics, the build film, export through the app.
- Reports reach the server and the agent's context, with pictures. Failures do too: a design that does not build, one that never ends, a frame that refuses the kernel.

Proven in the ChatGPT desktop app on a Mac, with the server on the same machine:

- The kernel starts, the design arrives, and the agent gets the report in the same turn, a few seconds after `build`.
- The viewer opens beside the chat by itself. A changed size rebuilds the part, a 3MF is exported through the app's own download question, and a pinned comment arrives as the person's message, with its place and picture.
- The Codex command line has no viewer. The agent gets no report there, says so and stops.

Not proven yet:

- ChatGPT on the web, and a server on a public address.
- Phones. The kernel is 23 MB of WebAssembly before it has built anything.
- The size the app gives the frame. In the chat the viewer asks for 640 px; ChatGPT gave it that.

## On Cloudflare

`npm run cloud` puts a version for Cloudflare in `cloud/`, `npm run cloud:try` runs it on this computer at localhost:8788, and `npm run cloud:deploy` puts it live at the address in `wrangler.jsonc`.

- `src/hosted.js` is the server itself: tools, guide and page. `src/host.js` runs it on Node, `src/cloud/worker.js` on Cloudflare.
- Cloudflare hands out the viewer's files by itself. The kernel is 21.9 MiB, and one file may be 25: `scripts/cloud.js` stops if it grows past that.
- Each design on show has its own small store, a Durable Object, which deletes itself after half an hour.
- 60 calls a minute for each person. Everyone in ChatGPT reaches us from OpenAI's addresses, so people are told apart by the nameless mark ChatGPT sends (`openai/subject`), not by address. The Node version has no limit of its own.
- Calls are not logged, as a log would hold people's addresses.
- A server that has slept needs over 100 ms of processor time for its first list of tools, measured on a Mac. Cloudflare's free plan allows 10 ms a call, so plan on the paid one.

## The directory

See [plugins/chatgpt/SUBMIT.md](../plugins/chatgpt/SUBMIT.md).
