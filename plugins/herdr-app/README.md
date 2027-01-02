# Makeathing for the Herdr app

Your 3D designs inside the Herdr app on the Mac: a page with all your projects and printers, and the live 3D view beside
your agent.

[Makeathing](https://makeathing.ai) lets any coding agent design real objects as exact solids, from one `design.mjs`. This
is a mod, the app's own kind of add-on, and part of that project. It is not made by Herdr.

## Install

You need the Herdr app, Node.js 22.13 or newer, and Chrome, Chromium, Brave or Edge, which draws the pages out of sight.

From a copy of this repository:

```bash
node plugins/herdr-app/install.mjs
```

The app picks it up at once. It adds one entry to the command palette and changes nothing in your layout, keys or
settings. Keep the copy where it is: the mod runs its programs from there. If you move it, install again.

To take it out:

```bash
node plugins/herdr-app/install.mjs --remove
```

## Use

Press `Cmd+Shift+P`, type `Makeathing` and press Enter. Then:

- **Open the Studio** (`1`) opens all your projects in a tab of their own. **New** makes a project and starts an agent beside
  it. **Chat** goes to the agent of the open project, or starts one.
- **Show the design** (`2`) opens the 3D view of the design in this folder, beside the terminal you are in.

If it is open already, you go back to it. `Ctrl+Q` closes the page. The agents keep running.

Comments you pin on a part go to the agent in the design's folder. If there is none, they go to the one in a folder above it,
when there is only one. Otherwise they are saved with the design.

For a key, add this to `~/.config/herdr-app/keys.json`:

```json
"cmd-shift-m": "mod.open:makeathing"
```

## Good to know

- It works in spaces on this computer, not on other machines.
- A `design.mjs` is a program, and opening one runs it on your computer, as you. Open designs from others with the same
  care as any script.

## Work on it

`makeathing/` is the mod: `main.js` draws its window. What it starts is in [`plugins/herdr`](../herdr/README.md).

```bash
herdr-app check ~/.config/herdr-app/mods/makeathing
```

```bash
node --test test/herdr.test.js
```
