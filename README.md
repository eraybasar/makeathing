# Makeathing

Design, test and make physical objects with any coding agent.

Your agent writes one small file. Makeathing turns it into exact solids, shows them live in your browser, tests them, and works out how to make them. It runs on your machine and works from any harness that speaks MCP or can run a shell command.

- **Start with your printer.** The agent asks which printer and filament you have before it designs. Only filaments that printer can use are offered. Switch any printed part to another one later; each material gets its own print bed. Not sure? It suggests a setup and keeps the parts inside a size that several printers share.
- **Design.** A rough see-through sketch appears while the agent is still thinking, then the real parts replace it. Parametric CAD with live sliders, joints you move by dragging a handle on the part, measuring, solid section cuts that keep the removed half as a ghost, and exploded views that follow how the parts really come apart. Select one or more parts to zoom, hide, isolate, or give them another material or colour; weights, stress tests and exports follow. Or have a part made another way: ordered from a print service, machined, or laser cut if it is flat. The materials follow from that, Makeathing says what about the shape no longer suits, and your agent can reshape it. Click or circle a spot and say what to change: your agent gets the part, the exact point and a marked picture.
- **Try it.** Play with the object under real physics in a real place: on a desk, a floor or a wall, next to things of known size. Press the labels on its parts, or drag anything. Right-drag, Shift-drag or the arrows button slides the camera. Stress test a part. Find clashes, thin walls and overhangs.
- **Electronics.** Servos, boards, sockets and switches with real ports, and every cable between them: drawn, long enough for each moving joint, and checked for missing connections, power, voltage, ground and walls in the way. Make shows each wire going in, which pin goes where, and the tool in your hand. See `examples/robot-arm`.
- **Make.** Stages with what each one needs: tools, what to buy, files to print, then putting it together. 3MF laid out for your printer, STEP, STL, DXF and SVG, cut lists and shopping lists. The build plays as a film you can pause, scrub and step through: beds print layer by layer, with the walls and infill of each layer cut from the real part, glue goes where parts touch, then each part is pressed, screwed or slid home. Or one HTML file to send to a friend.

## Set up

Needs Node 22.13 or later. Not on npm yet, so from a clone:

```bash
npm install && npm run build && npm link
```

Then pick what your harness takes.

**MCP**, for Claude Code, Claude Desktop, Codex, Cursor, VS Code, Gemini CLI, OpenCode, Zed and others. The usual form:

```json
{ "mcpServers": { "makeathing": { "command": "makeathing", "args": ["mcp"] } } }
```

`claude mcp add makeathing -- makeathing mcp` and `codex mcp add makeathing -- makeathing mcp` do the same.

**Skill and CLI**, for any agent with a shell:

```bash
makeathing skill --to ~/.claude/skills   # or .agents/skills, or wherever yours looks
```

**Pi Roam plugin**: designs open live beside the chat, and a comment you pin on a part goes straight to the agent. See [plugins/pi-roam](plugins/pi-roam/README.md).

```bash
pi-roam plugin install ./plugins/pi-roam
```

An agent with none of these can be told: "Run `makeathing guide` and follow it."

Now ask for something: *"Use Makeathing to design a headphone hook for a 25 mm desk edge, printed in PETG."*

## Try the examples

```bash
makeathing serve examples/windmill
```

`coat-hook` is printed and stress tested, `windmill` is a geared crank toy, `robot` is a toy that poses, `retro-robot` has LEDs, a battery and a switch that light up in Try it, `side-table` is sawn timber with a cut list, and `orrery` is a hand-turned model of the inner planets with 12 gears.

## How it fits together

```
agent ── MCP or CLI ──┐                      ┌── viewer in the browser
                      ├── project folder ────┤   sliders, notes, physics
your editor ──────────┘   design.mjs         └── one-file page to share
                          .makeathing/  (printer, sizes, versions, notes)
```

Everything meets in a plain folder, so any mix of agents, editors and people can work on one design. `src/runner.js` builds each design in its own process, `sim.js` holds the physics used by both the page and `simulate`, and `stress.js` is the solver.

## What to trust

Shapes, volumes and clashes are computed exactly, or close to it. The rest is an estimate.

- **Printers and filaments** in `src/printers.js` are gathered from makers' pages and general knowledge, on the careful side. Check your printer's manual and the label on the spool.
- **The build film** shows order and direction. Printing time, glue amounts and curing are not to scale.

- **Stress tests** cover one part under a steady load, using finite elements on a grid. They match beam theory within a few percent on the cases in `test/stress.test.js`. They leave out joints, screws, impact, fatigue, heat and creep. Material figures are typical, not yours.
- **Physics** treats everything as rigid, and pieces of one object pass through each other. Joints that follow another, such as gears, are kept in step by a motor, so they do not show real gear forces.
- **Nothing is proven until it is built.** Have someone qualified check anything that carries people or could hurt someone.

## Security

Design files are code. Each build runs under Node's permission model: it can read the project and Makeathing's own folders, and cannot write files or start programs. Imports are limited to the project, and network globals are removed. Node 22 has no hard network barrier, so treat a design from a stranger as you would any script. The viewer listens on 127.0.0.1 only and turns away other sites.

## Contributing

`npm test` runs everything. `docs/ANALYSIS.md` has the feature comparison and the roadmap. MIT licensed; see `THIRD_PARTY.md` for the parts that are not ours.
