# Putting Makeathing in the ChatGPT directory

This folder is what OpenAI asks for: the listing, the server's address and the tests for their reviewers. `npm run chatgpt` checks it and packs it into `cloud/makeathing-chatgpt.zip`.

## In this order

1. **Verify who you are** at platform.openai.com, in the organization's settings. The directory shows that name. Put the same name in `developerName`, and on the website's pages.
2. **Fill in `site/publisher.json`**: name, postal address and an email for questions. Publish the website: the listing links to its privacy, terms and help pages.
3. **Put the server live:** `npx wrangler login`, then `npm run cloud:deploy`. It goes to mcp.makeathing.ai. Do not change that address later: the app derives the viewer's own address from it.
4. **Try it for real:** connect `https://mcp.makeathing.ai/mcp` in ChatGPT on the web, on the desktop and on a phone. Run all eight tests from `plugin.json`.
5. **Film a walkthrough** in ChatGPT, put it on the web, and set `demo_recording_url`. Run `npm run chatgpt`.
6. **Upload** the zip in OpenAI's portal and connect the server. For the domain check, put the token they give you in `OPENAI_APPS_CHALLENGE` in `wrangler.jsonc` and deploy again. It is then at `/.well-known/openai-apps-challenge`.
7. Let them scan the tools, read their policy statements, and submit.

## If they ask why

| Tool | Only reads | Can destroy | Reaches the open web | Why |
|---|---|---|---|---|
| `guide` | yes | no | no | Returns a fixed text |
| `setup` | yes | no | no | Looks the printer and filament up in our own table. Stores nothing |
| `build` | yes | no | no | Hands the design to the viewer. Changes nothing the person has. Our server notes only which results to wait for, for 30 minutes |
| `result` | yes | no | no | Returns what the viewer found |
| `report` | no | no | no | The viewer's own, hidden from the assistant. Stores its findings for 30 minutes |

**`build` takes code.** It is a description of a shape in JavaScript, like OpenSCAD's language. Our server never runs it. It runs in the person's browser, in a worker inside the app's own sandboxed frame. In that worker the usual ways to the network and to storage are switched off, on top of the frame's own rules.

**No other frames.** The viewer embeds no pages, and loads only from mcp.makeathing.ai.

**OpenCascade** (LGPL-2.1) is served as its makers publish it. See `/THIRD_PARTY.md` and `/LICENSES.txt` on the server.
