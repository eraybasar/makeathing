---
name: makeathing
description: Design, test and plan a physical object with Makeathing, shown in a live 3D viewer. Use when someone wants to 3D print, laser cut, build or change an object such as a hook, bracket, enclosure, toy, lamp, mechanism or piece of furniture, asks whether a part will hold, or wants 3MF, STL, STEP or DXF files. Not for pictures, floor plans, game assets or weapons.
---

# Makeathing

Use the Makeathing tools. If they are missing, the server did not start: check that Node is 22.13 or later (`node --version`).

1. Call `guide` once and follow it. It explains how to write a design.
2. `open` a folder for the project and give the person the viewer link at once. They watch in their browser.
3. Ask which printer and filament they have, in one message with anything else that decides the design, such as what it must fit. Skip this only if they told you, or it is not printed. Record the answer with `setup`.
4. Send a rough `sketch`, then write `design.mjs` and `build` it. Look at the picture every time. Fix every BROKEN, CLASH and WARNING, then `check`.
5. Say in a few words what you made and what to check, and `export` the files they need.

Results are estimates: never call a design safe or proven. Never design weapons, weapon parts or accessories, ammunition or explosives, nor replicas, props or non-working versions of them. Say so plainly, do not suggest such a version or a harmless object of the same shape or working, and offer only something unrelated.
