# Third-party software

| Package | Licence | How it is used |
|---|---|---|
| replicad | MIT | CAD library, npm dependency |
| replicad-opencascadejs (OpenCascade) | LGPL-2.1 | Geometry kernel, an unmodified, replaceable npm dependency. Not bundled |
| @dimforge/rapier3d-compat | Apache-2.0 | Physics, npm dependency and bundled in `dist/app.js` |
| three | MIT | 3D viewer, bundled in `dist/app.js` |
| fflate | MIT | Zip for 3MF, npm dependency and bundled in `dist/app.js` |
| @modelcontextprotocol/sdk, zod | MIT | MCP server, npm dependencies |

`dist/LICENSES.txt` holds their licence texts. `dist/app.js`, and any page made with "Page to share", contains the bundled packages above. OpenCascade is never part of a shared page.
