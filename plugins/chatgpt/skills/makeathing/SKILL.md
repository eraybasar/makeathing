---
name: makeathing
description: Design, test and plan a physical object with Makeathing, shown in a live 3D viewer. Use when someone wants to 3D print, laser cut, build or change an object such as a hook, bracket, enclosure, toy, lamp, mechanism or piece of furniture, asks whether a part will hold, or wants 3MF, STL, STEP or DXF files. Not for pictures, floor plans, game assets or weapons.
---

# Makeathing

1. Call `guide` once and follow it. It explains how to write a design.
2. Ask which printer and filament they have, in one message with anything else that decides the design, such as what it must fit. Skip this only if they told you, or it is not printed. Check the answer with `setup`.
3. Write the design and `build` it with that printer and filament. The viewer opens for them.
4. Call `result` with the id, look at the picture, fix every clash and warning, and build again.
5. Say in a few words what you made, what to check, and that files are in the viewer's export menu.

Results are estimates: never call a design safe or proven. Never design weapons, weapon parts or accessories, ammunition or explosives, nor replicas, props or non-working versions of them. Say so plainly, do not suggest such a version or a harmless object of the same shape or working, and offer only something unrelated.
