# Third-party software

| Package | Licence | How it is used |
|---|---|---|
| replicad, with opentype.js (MIT) and flatbush (ISC) inside it | MIT | CAD library, npm dependency, and bundled in `dist/worker.js` |
| replicad-opencascadejs (OpenCascade) | LGPL-2.1 | Geometry kernel, an unmodified, replaceable npm dependency. Not bundled. `makeathing host` serves its two files to browsers as they are, straight from the package |
| @dimforge/rapier3d-compat | Apache-2.0 | Physics, npm dependency and bundled in `dist/app.js`, `dist/widget.js` and `dist/worker.js` |
| three | MIT | 3D viewer, bundled in `dist/app.js` and `dist/widget.js` |
| fflate | MIT | Zip for 3MF, npm dependency and bundled in `dist/app.js`, `dist/widget.js` and `dist/worker.js` |
| @modelcontextprotocol/sdk, zod | MIT | MCP server, npm dependencies |
| @modelcontextprotocol/ext-apps, with @modelcontextprotocol/client and core (Apache-2.0) inside it | MIT | The viewer's side of the MCP Apps protocol, bundled in `dist/widget.js` |

`dist/LICENSES.txt` holds their licence texts. `dist/app.js`, `dist/widget.js`, `dist/worker.js`, and any page made with "Page to share", contain the bundled packages above. OpenCascade is never part of a shared page, nor of any file in `dist`.

## Ideas

The Bambu Studio project file, slicing from the command line and the live view of a printer follow ideas from [pi-3d-printing](https://github.com/mitsuhiko/pi-3d-printing) by mitsuhiko. None of its code is used. Bambu Studio is a program of its own that Makeathing starts if it is installed; nothing of it is included. Makeathing is not affiliated with Bambu Lab.
