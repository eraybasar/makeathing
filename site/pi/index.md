# Makeathing for Pi Roam

Everything you've made stands in one room, in real 3D. Pick one up again, or say what you want next and watch it take shape beside the chat. Free and open source.

## Two plugins

- **The 3D view** (`plugins/pi-roam`). Designs open live beside the chat: change sizes, take them apart, try them, follow the build. A comment pinned on a part arrives in the chat, and the agent knows which part is meant.
- **Print shop** (`plugins/pi-roam-print-shop`). An app with all projects and printers as 3D objects. What comes to the front shows how it moves. Start a project with a sentence, and pick the printer agents design for. It needs the 3D view to open a project.

## Install

Needs Pi Roam 1.10 or later, Git, and Node 22.13 or later. Pi asks before it installs a plugin. Keep the folder: the plugins run from it.

```bash
git clone https://github.com/eraybasar/makeathing.git
cd makeathing
npm install && npm run build
pi-roam plugin install ./plugins/pi-roam
pi-roam plugin install ./plugins/pi-roam-print-shop
```

Then open **Print shop** from its tile on Pi's home.

## Good to know

- Designs stay in `~/Makeathing` and open in any other agent too. Only the owner of a Pi sees its Print shop.
- A design is a small program, and opening it runs it on the computer. Treat designs from others like any script.
- Strength, balance and motion are estimates. Have someone qualified check anything that carries people or could hurt someone.
- Makeathing is an independent project. It isn't made or endorsed by the makers of Pi Roam or of the printers shown.
