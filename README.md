<h1><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/eraybasar/makeathing/main/site/media/logo-dark.svg"><img src="https://raw.githubusercontent.com/eraybasar/makeathing/main/site/media/logo-light.svg" alt="Makeathing" width="480"></picture></h1>

**[makeathing.ai](https://makeathing.ai)** · [play with a finished design](https://makeathing.ai/play/) · [for agents](https://makeathing.ai/llms.txt)

**Design, test and make physical objects with any coding agent.**

![A see-through bobblehead in Makeathing, going through Design, Try it and Make](https://raw.githubusercontent.com/eraybasar/makeathing/main/site/media/patch-stages.gif)

[Claude 3D Builds](https://claude.com/blog/claude-3d-builds) showed how good this can be: say what you want, watch it take shape, try it, then make it for real. It lives inside Claude. Makeathing is an open source take on that idea, built to bring it to every other harness, so any agent can do it, whichever platform it runs on.

Your agent writes one small file. Makeathing turns it into exact solids, shows them live in your browser, tests them, and works out how to make them. It runs on your machine and works from any harness that speaks MCP or can run a shell command.

<sub>An independent project. Not made by, endorsed by or affiliated with Anthropic, and it uses none of their code.</sub>

## Design, Try it, Make

| Design | Try it | Make |
|---|---|---|
| ![The bobblehead in Design, with its wires showing through](https://raw.githubusercontent.com/eraybasar/makeathing/main/site/media/patch-pi-design.webp) | ![The bobblehead glowing in a playroom at dusk](https://raw.githubusercontent.com/eraybasar/makeathing/main/site/media/patch-pi-try.webp) | ![The bobblehead's ears being glued on](https://raw.githubusercontent.com/eraybasar/makeathing/main/site/media/patch-pi-make.webp) |
| Exact parts, live sliders, joints you can drag | Real physics, in a real place | Printing, wiring and assembly, step by step |

### Start with your printer

The agent asks which printer and filament you have before it designs. Only filaments that printer can use are offered. Switch any printed part to another one later; each material gets its own print bed. Not sure? It suggests a setup and keeps the parts inside a size that several printers share.

### Take it apart

![The bobblehead coming apart and going back together](https://raw.githubusercontent.com/eraybasar/makeathing/main/site/media/patch-explode.gif)

Exploded views follow how the parts really come apart. Select one or more parts to zoom, hide, isolate, or give them another material or colour; weights, stress tests and exports follow. Or have a part made another way: ordered from a print service, machined, or laser cut if it is flat.

### Look inside

![A section cut moving through the bobblehead, showing its spring, lights and wires](https://raw.githubusercontent.com/eraybasar/makeathing/main/site/media/patch-section.gif)

Section cuts are solid, and the removed half stays as a ghost. Measure between any two points. Click or circle a spot and say what to change: your agent gets the part, the exact point and a marked picture.

### Try it before you print it

![The bobblehead nodding while the room goes dark and it glows from inside](https://raw.githubusercontent.com/eraybasar/makeathing/main/site/media/patch-try.gif)

Play with the object under real physics in a place that suits it: a toy in the playroom, a machine on the workbench, a pen holder on a desk. Press the labels on its parts, or drag anything. Lights light up, joints hold or swing. Stress test a part. Find clashes, broken geometry and walls too thin to print.

### Follow the build

![The top of the head going on, then the last screw going in](https://raw.githubusercontent.com/eraybasar/makeathing/main/site/media/patch-build.gif)

The build plays as a film you can pause, scrub and step through: beds print layer by layer, glue goes where parts touch, then each part is pressed, screwed or slid home. Each part is turned the way it prints best, and gets break-away supports only where it needs them. With it come 3MF files laid out for your printer, each with a preview picture, STEP, STL, DXF and SVG, cut lists and shopping lists. Or one HTML file to send to a friend.

With [Bambu Studio](https://bambulab.com/download/studio) on the same computer you also get the real printing time, layers and grams for each plate, and one project file with every plate, filament and setting in it.

### Wire it up

![The bobblehead's head lights being connected, one wire at a time](https://raw.githubusercontent.com/eraybasar/makeathing/main/site/media/patch-wires.gif)

Servos, boards, sockets, LEDs and switches with real ports, and every cable between them: long enough for each moving joint, and checked for missing connections, power, voltage, ground and walls in the way. Make shows which pin goes where, and the tool in your hand. For one with motors and a controller, try the `robot-arm` example.

## In your agent

![Pi Roam: a chat asking for a cable clip on the left, the finished clip on the right](https://raw.githubusercontent.com/eraybasar/makeathing/main/site/media/pi-roam.webp)

This is the [Pi Roam plugin](https://github.com/eraybasar/makeathing/tree/main/plugins/pi-roam): the design opens live beside the chat. In other harnesses it opens in your browser, and the agent works on the same files.

## Set up

Needs Node 22.13 or later. One line adds it to Claude Code:

```bash
claude mcp add makeathing -- npx -y makeathing@latest mcp
```

For Codex, add the plugin:

```bash
codex plugin marketplace add eraybasar/makeathing
codex plugin add makeathing@makeathing
```

To have the `makeathing` command yourself as well:

```bash
npm install -g makeathing
```

Then pick what your harness takes.

**MCP**, for Claude Code, Claude Desktop, Codex, Cursor, VS Code, Gemini CLI, OpenCode, Zed and others. The usual form:

```json
{ "mcpServers": { "makeathing": { "command": "npx", "args": ["-y", "makeathing@latest", "mcp"] } } }
```

**Skill and CLI**, for any agent with a shell:

```bash
npm install -g makeathing
makeathing skill --to ~/.claude/skills   # or .agents/skills, or wherever yours looks
```

**Pi Roam**, two plugins. [What each one does](https://makeathing.ai/pi/).

- [Makeathing](https://github.com/eraybasar/makeathing/tree/main/plugins/pi-roam) adds a live 3D view beside any chat. A comment you pin on a part goes straight to the agent. It works alone.
- [Makeathing Studio](https://github.com/eraybasar/makeathing/tree/main/plugins/pi-roam-studio) is an app of its own, with all your projects and printers. It needs the first plugin to open a design.

Both come from a clone of this repository, built as under "Contributing":

```bash
pi-roam plugin install ./plugins/pi-roam
pi-roam plugin install ./plugins/pi-roam-studio   # if you want the app too
```

**[Herdr](https://herdr.dev)**, 0.9.0 or newer. One key opens the design of the agent you are with, and your comments go to that agent. A second one opens the Studio, with all your projects and printers. [How to use it, and the keys](https://github.com/eraybasar/makeathing/tree/main/plugins/herdr).

```bash
herdr plugin install eraybasar/makeathing/plugins/herdr
```

There is [one for the Herdr app on the Mac](https://github.com/eraybasar/makeathing/tree/main/plugins/herdr-app) too.

**ChatGPT, Codex and other apps that show MCP Apps** (experimental): the viewer opens inside the chat, and the design is built in your own browser, so the server runs no design code. See [docs/HOSTED.md](docs/HOSTED.md).

```bash
makeathing host --port 8787 --origin https://your.address   # then give the app https://your.address/mcp
```

An agent with none of these can be told: "Run `makeathing guide` and follow it."

Now ask for something: *"Use Makeathing to design a headphone hook for a 25 mm desk edge, printed in PETG."*

## Try the examples

```bash
makeathing new my-windmill --from windmill
makeathing serve my-windmill
```

`coat-hook` is printed and stress tested, `windmill` is a geared crank toy, `robot` is a toy that poses, `retro-robot` has LEDs, a battery and a switch that light up in Try it, `side-table` is sawn timber with a cut list, and `orrery` is a hand-turned model of the inner planets with 12 gears.

## How it fits together

```
agent ── MCP or CLI ──┐                      ┌── viewer in the browser
                      ├── project folder ────┤   sliders, notes, physics
your editor ──────────┘   design.mjs         └── one-file page to share
                          .makeathing/  (printer, sizes, versions, notes)
```

Everything meets in a plain folder, so any mix of agents, editors and people can work on one design. `src/runner.js` builds each design in its own process, `sim.js` holds the physics used by both the page and `simulate`, and `stress.js` is the solver. For apps on the web, `src/host.js` serves the viewer with its own backend inside it (`src/web/`), which runs the same `build.js` in a browser worker.

## What to trust

Shapes, volumes and clashes are computed exactly, or close to it. The rest is an estimate.

- **Printers and filaments** in `src/printers.js` are gathered from makers' pages and general knowledge, on the careful side. Check your printer's manual and the label on the spool.
- **Most printer setups have not been tried on the real machine.** We don't own them. Slicing has been run in Bambu Studio for the 16 of our printers it has settings for, but a file that slices is not yet a good print. Watching a Bambu Lab printer from Makeathing Studio has only been tried against a stand-in we wrote ourselves. [Tell us how yours does](#your-printer-please).
- **The build film** shows order and direction. Printing time, glue amounts and curing are not to scale.
- **Stress tests** cover one part under a steady load, using finite elements on a grid. They match beam theory within a few percent on the cases in `test/stress.test.js`. They leave out joints, screws, impact, fatigue, heat and creep. Material figures are typical, not yours.
- **Physics** treats everything as rigid, and pieces of one object pass through each other. Joints that follow another, such as gears, are kept in step by a motor, so they do not show real gear forces.
- **Nothing is proven until it is built.** Have someone qualified check anything that carries people or could hurt someone.

## Security

Design files are code. Each build runs under Node's permission model: it can read the project and Makeathing's own folders, and cannot write files or start programs. Imports are limited to the project, and network globals are removed. Node 22 has no hard network barrier, so treat a design from a stranger as you would any script. The viewer listens on 127.0.0.1 only and turns away other sites.

`makeathing host` is the one part meant for the open web, and it runs no design code at all: each design is built in the browser of the person looking at it, inside the frame their app gives the viewer. See [docs/HOSTED.md](docs/HOSTED.md).

## Your printer, please

There are many more printers, nozzles, filaments and changers than we can test, so expect rough edges. Any feedback helps, also "it just worked": [open an issue](https://github.com/eraybasar/makeathing/issues/new?template=printer.yml) with your printer, what you tried and what happened. Leave out your access code and serial number.

Or make it work yourself and send a pull request. These are the places to look:

| What | Where |
|---|---|
| Printers, their sizes and what they can use | `src/printers.js` |
| Slicing, and which profile goes with which printer and filament | `src/studio.js` |
| The Bambu Studio project file | `src/bambu.js` |
| Watching a printer: state, loaded filaments, camera | `src/link.js` |

Other slicers and other makers' printers are very welcome.

## Contributing

```bash
git clone https://github.com/eraybasar/makeathing && cd makeathing
npm install && npm run build && npm link
```

`npm test` runs everything. `docs/ANALYSIS.md` has the feature comparison and the roadmap. MIT licensed; see `THIRD_PARTY.md` for the parts that are not ours.

## Thanks

To [mitsuhiko](https://github.com/mitsuhiko), whose [pi-3d-printing](https://github.com/mitsuhiko/pi-3d-printing) gave us the ideas for the Bambu Studio project file, the numbers from the slicer and the live view of the printer. The code here is our own.
