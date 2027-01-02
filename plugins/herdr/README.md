# Makeathing for Herdr in the terminal

This is for the `herdr` you run in a terminal. For the Herdr app on the Mac, see [`plugins/herdr-app`](../herdr-app/README.md).

See the 3D design your agent is making, live in your browser, and send it the comments you pin on a part.

One key opens the viewer for the design in the pane you are in. A small pane below shows how it is doing: building,
failed and why, how many parts, whether any overlap.

[Makeathing](https://makeathing.ai) lets any coding agent design real objects as exact solids, from one `design.mjs`. This
plugin is part of that project. It is not made by Herdr.

## Install

You need Herdr 0.9.0 or newer and Node.js 22.13 or newer, on macOS or Linux.

```bash
herdr plugin install eraybasar/makeathing/plugins/herdr
```

Herdr plugins cannot set keys, so add one to `~/.config/herdr/config.toml`:

```toml
[[keys.command]]
key = "prefix+m"
type = "plugin_action"
command = "makeathing.open"
description = "open the 3D design here"
```

```bash
herdr server reload-config
```

There is nothing else to set up. If `makeathing` is not installed, the plugin runs it from npm with `npx`. The first time
takes about a minute.

## Use

Press the key in your agent's pane, or run `herdr plugin action invoke makeathing.open`.

- **There is a design.** The viewer opens in your browser. The plugin takes the `design.mjs` in this folder or one above
  it, else the one changed last up to two folders below.
- **There is none yet.** The pane waits for one. Press `n` and it types the start of a request into your agent's input,
  for you to finish: "In a new folder here, design …". The viewer opens when the file is there. It does not look below
  your home folder, so start in a project folder.
- **It is open already.** The same key opens the browser again. From another agent's pane, it also makes that agent the
  one that gets the comments.

| Key in the pane | Does |
| --- | --- |
| `o` | Opens the browser again |
| `s` | Sends waiting and older comments now |
| `n` | Starts a design with your agent, when there is none |
| `r` | Tries again, when the viewer did not start |
| `q` | Closes the pane |

## Studio

All your projects and printers on one page. Add a second key, for example `prefix+shift+m`, with
`command = "makeathing.studio"`, or run `herdr plugin action invoke makeathing.studio`. It opens in a tab of its own, and
the same key goes back to it. It needs a Makeathing with the `studio` command, 0.3.1 or newer.

- **Projects** are the ones in `~/Makeathing`, and the design in the folder you came from. Glide with the arrow keys or by
  dragging. **Open** shows the live viewer.
- **New** asks what you want to make, makes a folder for it in `~/Makeathing` and starts an agent there, in a pane beside
  the Studio. It offers Claude Code, Codex, Pi, Gemini and OpenCode, as far as they are installed.
- **Chat** goes to the agent of the open project, or starts one.
- **Printers** keeps the ones you have. You can connect a Bambu Lab printer on your network to see what it is doing. That
  is new and not tried on a real printer yet.

Comments you pin in a project opened here go to its agent once that is free. Those from before you opened it do not.

The Studio shows inside the pane when Herdr shows pictures and Chrome, Chromium, Brave or Edge is installed. Pictures are
off at first. Turn them on in `~/.config/herdr/config.toml` and restart Herdr, in a terminal that shows them, such as
Ghostty or Kitty:

```toml
[terminal]
kitty_graphics = true
```

Otherwise, and in Apple's Terminal, it opens in your browser, and works the same. `Ctrl+Q` in the pane closes the Studio,
or `q` when it is in the browser. Its agents keep running.

## Comments

Pin a comment on a part in the viewer, and it goes to your agent as your message, sent when the agent is free. If the agent
is working, the comment waits. If the agent reads it by itself in the meantime, it is not sent twice.

- A comment is sent at once, so finish or clear what you have half typed in the agent's input first.
- Comments from before the pane opened are not sent until you press `s`.
- With several agents in the tab, the one you pressed the key in gets them.

## In the Herdr app

The Herdr app for the Mac has its own kind of add-on, called a mod, and does not load the plugin above. The mod is in
[`plugins/herdr-app`](../herdr-app/README.md).

## Good to know

- A `design.mjs` is a program, and opening one runs it on your computer, as you. Open designs from others with the same
  care as any script.
- Closing the pane stops the viewer it started. A viewer your agent started keeps running.
- After Herdr itself restarts, the pane comes back as a plain shell. Close it and press the key again.
- Over SSH, the viewer runs on the other machine. Forward its port, such as `ssh -L 4870:127.0.0.1:4870 host`, and open
  the address the pane shows.
- Linked from a built copy of Makeathing, the plugin runs that copy. To use another one, set `MAKEATHING_BIN` to its `bin/makeathing.js` before Herdr starts.

## Work on it

```bash
herdr plugin link /path/to/makeathing/plugins/herdr
```

```bash
node --test test/herdr.test.js test/studio.test.js
```

`open.mjs` is the action, `pane.mjs` the status pane, `studio.mjs` the Studio's action and pane, `agents.mjs`
what starts agents for it, `screen3d.mjs` a page in a pane, and `lib.mjs` what they share. The mod for the Herdr app starts these programs too, and asks `design.mjs` which
design a folder has. The Studio's page and server are
Makeathing's own, in `src/studio/` and `src/studio-page.js`: `npm run build` makes the page.
