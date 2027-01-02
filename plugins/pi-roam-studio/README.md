# Makeathing Studio

A Pi Roam app for the things you make: all your 3D projects in one gallery, and the printers you make them on.

- **Browse.** Your projects stand in one room as the 3D objects they are. Swipe, drag beside them, use the
  arrow keys or click; drag the one in front to turn it. The panel says how large it is, how many pieces there are to
  print, what they weigh, and for which printer. Copies in the computer's temporary folders are left out.
- **Open.** Enter, or a click on the one in front, opens the project in Makeathing's live 3D view. Its chat opens beside it.
- **See it move.** What comes to the front shows itself: a project moves its joints a little, a printer opens its door
  and moves bed and head. Then it turns round once. Someone who asked for less motion sees none of it.
- **Start a new one.** The empty cube at the start of the row, or **New** at the top right, asks what you want to make. Your message starts the project and a
  conversation about it, and opens both in the 3D view.
- **Pick a printer.** Keep the printers you use, each with its nozzle, filament and extras, and pick one the same way.
  Agents design for the one in use.
- **Watch it print.** Connect a Bambu Lab printer on your network and see what it is doing, how warm it is and what is
  loaded. On an A1 or P1 you see its camera too. Makeathing only looks: it never starts, stops or changes a print.

## Install

This is one of two plugins. **Makeathing** (`plugins/pi-roam`) adds a live 3D view beside any chat, and works alone. **Makeathing Studio** is an app of its own for all your projects and printers, and needs the first one: it holds the 3D view. Without it the gallery still shows your
projects, and says that it can't open them. Both use the Makeathing of this checkout, so first, in the checkout:

```bash
npm install && npm run build
```

Then add the plugin to your Pi. Pi asks before it installs:

```bash
pi-roam plugin install /path/to/makeathing/plugins/pi-roam-studio
```

Open **Makeathing Studio** from Switch app, or from its tile on Pi's home. The house at the top right makes it the page Pi starts
with. To go back, choose another Start app in Preferences.

If you keep the plugin away from the checkout, put `makeathing` on your PATH or set `MAKEATHING_BIN` to the full path of
`bin/makeathing.js` before Pi starts.

## Where things are kept

The plugin keeps no copy of your projects or settings. It reads what every harness reads:

| What | Where |
| --- | --- |
| Projects | `~/Makeathing`, and the folder of every 3D design in your Pi |
| The printer in use | `~/.makeathing/setup.json`, and `.makeathing/setup.json` in a project with one of its own |
| The printers you keep | `~/.makeathing/printers.json` |
| Connected printers, with their access codes | `~/.makeathing/links.json`, which only you can read. Disconnect removes the code |
| What was loaded last, so slicing can pick the right settings | `~/.makeathing/loaded.json` |
| 3D models for the gallery | `~/.makeathing/gallery`, made once for each state of a project. You can delete them |

While a project's model is made, the edges of an empty cube stand in its place. If its design doesn't build, the panel says so and
offers to try again. Very fine models are simplified for the gallery; the 3D view shows them in full.

Opening a project that is not in Pi yet makes a session for it that works in the project's folder, so that an agent there
can read the comments you pin. It starts no agent.

## Limits

- **Only the owner of the Pi** can use it: it lists folders on the computer, and making a model runs the design.
- **It can't take over Pi by itself.** A plugin may add an app, and an owner may make that the start page. Coding, its
  sidebar and Pi's settings stay where they are.
- **The nozzle's size is kept, not yet used.** Makeathing sizes its snap fits and screws for a 0.4 mm nozzle.
- **New offers a dozen printers first.** They are current models of the makers that sell most; the others Makeathing
  knows are under **Other printers…**. The drawings are our own simple ones, not the makers' models.
- **Watching a printer is new and not tried on real machines yet.** It works against a stand-in we wrote. It needs the
  printer's access code from its network settings, and may need its LAN mode. X1, P2 and H2 printers show no camera, since theirs
  is a video stream. If yours doesn't connect, [please tell us](https://github.com/eraybasar/makeathing/issues/new?template=printer.yml), or
  mend `src/link.js`.
- **Printers come from Makeathing's list.** One of your own that an agent set up shows here and can be used, not edited.

## Work on it

```bash
npm install --ignore-scripts
```

```bash
npm run check && npm test
```

The tests need the Node that Pi Roam uses (26.15 or newer) and a built Makeathing in this checkout.
