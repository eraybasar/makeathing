# Makeathing

Design real things in a Pi session. Ask for a lamp, a bracket or a robot arm, and the agent designs it as exact solids
while you watch it take shape beside the chat.

- **See it live.** Turn it round, cut it open, pull it apart, change its sizes and materials.
- **Try it.** Push it, tilt the table, drive its joints, test a load.
- **Make it.** Printer settings, files, a shopping list and animated build steps.
- **Say what to change where it is.** Pin a comment on a part. It arrives in the chat as your message, and the agent
  reads which part you meant, with a picture.

## Install

The plugin uses the Makeathing on your computer, so you need a checkout of it. In that checkout:

```bash
npm install && npm run build
```

Then add the plugin to your Pi. Pi asks before it installs:

```bash
pi-roam plugin install /path/to/makeathing/plugins/pi-roam
```

The plugin finds Makeathing in the checkout it lives in. If you keep the plugin elsewhere, put `makeathing` on your PATH
or set `MAKEATHING_BIN` to the full path of `bin/makeathing.js` before Pi starts.

Needs Pi Roam 1.10 or newer.

## Use

Ask for something in any session: "Design a stand for my phone. I have a Bambu A1 and PLA." Or add a 3D design yourself
from the session's + menu, and give it the folder of a design you already have.

Each design is a folder with one `design.mjs`, in `~/Makeathing` unless you pick another. The same folder opens in Claude
Code, Codex or any other harness Makeathing works with.

## Who may do what

| Tick | Lets someone |
| --- | --- |
| See | See the design in the place, and its folder |
| Adjust and comment | Open the live view, change sizes, pin comments, go back to a saved version. Adding a file also needs Work on This device |
| Design | Write and build it (agents) |

A design is a program: building one runs its `design.mjs` on the computer Pi runs on, as you. So starting a design or
running its steps also needs Work on This device. Open designs from others with the same care as any script.

The live view is one page that Pi serves into a sandboxed frame. The frame cannot reach Pi, the network or your sign-in: what
it needs goes through the plugin, which passes on Makeathing's own requests and nothing else. So it also works in the desktop
apps, which show only Pi's own pages, and for anyone who may use the design in your Pi.

Load tests and physics are estimates. They do not prove that a part is safe.

## Work on it

```bash
npm install --ignore-scripts
```

```bash
npm run check && npm test
```

The tests need the Node that Pi Roam uses (26.15 or newer) and a built Makeathing in this checkout.
