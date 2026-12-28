# 3D Builds: what it does, and where Makeathing stands

As of 24 December 2026. Claude 3D Builds launched in beta on 21 December 2026.

This comes from Anthropic's [help article](https://support.claude.com/en/articles/19151300) and [launch post](https://claude.com/blog/claude-3d-builds), early coverage by [DataCamp](https://www.datacamp.com/blog/claude-3d-builds) and [Stacktree](https://stacktr.ee/blog/what-is-claude-3d-builds), and the usage instructions the artifact type publishes. Makeathing is an independent implementation. It uses none of Anthropic's code, CAD language or instruction text, and is not affiliated with Anthropic.

## The idea underneath

3D Builds is less a CAD program than a loop:

1. The person says what they want. The agent writes the design as text.
2. A kernel turns it into solids and hands the agent figures and a picture, so it can see its own mistakes.
3. The person watches, and points at things instead of describing them.
4. The object gets tested, then planned as something to make.

Three product choices carry it. The design is text, so an agent can edit it. The person can point. And it does not stop at a model: it goes on to "does it work" and "how do I make it".

## What ties it to Claude

The page lives in Claude's artifact host, comments arrive through Claude's chat, versions and sharing belong to artifacts, and the design language is its own. Makeathing replaces those with a local page, a notes file any agent can read, versions in the project folder, a one-file shared page, and plain JavaScript on an open CAD library.

## Feature by feature

| 3D Builds | Makeathing 0.1 |
|---|---|
| **Design** | |
| Text design with parameters | Yes. JavaScript on replicad and OpenCascade |
| Exact sizes per part | Partly. Sliders and numbers for the design's main sizes, not every feature |
| Multi-part designs, materials, colours | Yes |
| Moving joints | Yes. Hinges, slides, chains of joints, gear ratios |
| Section, explode, measure, hide | Yes |
| Click or circle to request a change | Yes, with the point, facing and a marked picture |
| Versions and restore | Yes. Restoring saves the current state first |
| Draw shapes by hand | No |
| Early sketch while the agent thinks | Yes. See-through shapes with a live label, replaced by the first real build |
| Several people, comments by teammates | No. One machine; the shared page is view only |
| Phone app | The page adapts to phones, but the server is local |
| **Files** | |
| STEP and STL in | Yes. Scans and sculpted meshes are slow, see below |
| 3MF, OBJ, DXF, SVG in | No |
| STEP, STL, 3MF out | Yes |
| DXF and SVG for laser cutting | Yes |
| **Test** | |
| Playable physics scene | Yes. Drag, drive joints, drop props |
| Same scene run by the agent, with pass criteria | Yes |
| Stress test, one part | Yes, with layer weakness for prints |
| Clashes, thin walls, broken geometry | Yes, clashes also through each joint's travel |
| Bending parts, magnets, liquids, air | No. Rigid bodies only |
| Electronics | Partly. Ports, cables, power and ground are checked, and lamps light up when their circuit is closed. No circuit simulation |
| **Make** | |
| Print beds, supports, printer choice, 3MF | Yes. Parts are turned to need the least support, and what is left gets break-away supports. Asked first, and filaments are limited to what the printer can use |
| Shopping list, cut list, steps | Yes. One film to scrub, from printing through glue, screws and press fits |
| Wiring | Yes. Each wire as a step, with pins and tools |
| Sewing and paper templates | No |
| Send straight to a printer | No |
| **Care** | |
| Says estimates are estimates | Yes, everywhere a result appears |
| Declines weapons | Written into the agent guide. Nothing local can enforce it |
| **Reach** | |
| Runs outside Claude | Yes: MCP, CLI, skill |
| Works offline, no account | Yes, apart from the agent itself |

## Mesh engines, such as Sculta

[Sculta](https://github.com/wrong-nebula/sculta), formerly Forma, is a small engine for polygon modelling that is often described as a lightweight Blender. It suits organic shapes, which OpenCascade is poor at. It is not a base for Makeathing: we need exact solids for STEP and true sizes, and its GPL-3.0 licence would extend to anything that bundles it. It fits as an optional tool a person installs, which writes an STL that a design imports. That needs a proper mesh part first (item 1 below), since imported meshes are now converted to solids.

## Roadmap, in order of value

1. **Mesh parts**, kept as meshes, for scans, sculpts and tools like Sculta. Then 3MF and OBJ import.
2. **Edit any feature**: click a hole, type a size.
3. **Bending** in the physics, and stress tests that take loads from a scene.
4. **Laser and paper**: nested sheets, kerf, tab-and-slot helpers.
5. **A shared server** so several people can comment on one design.
