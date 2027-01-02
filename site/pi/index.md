# Makeathing for Pi Roam

There are two plugins. One puts a live 3D model beside any chat. The other is an app where everything you've made stands in one room. Free and open source.

## Which one do you need?

Start with Makeathing. Add the Studio when you want all your projects and printers in one place.

| | Makeathing | Makeathing Studio |
|---|---|---|
| Where it is | Beside the chat | An app of its own, with a tile on Pi's home |
| What it's for | Working on one design | All your projects and printers |
| You start by | Asking in a chat | Picking a project, or New |
| Needs | Nothing else, it works alone | Makeathing, to open a design |
| Folder | `plugins/pi-roam` | `plugins/pi-roam-studio` |

- **Makeathing.** Change sizes, take a design apart, try it, follow the build. A comment pinned on a part arrives in the chat, and the agent knows which part is meant.
- **Makeathing Studio.** Projects and printers are 3D objects, and what comes to the front shows how it moves. Start a project with a sentence, and pick the printer agents design for. An opened project has the same 3D view, with its chat. It can also connect to a Bambu Lab printer on your network and show progress, temperatures and loaded filaments. It only looks, and is not yet tried on a real printer.

## Install

Needs Pi Roam 1.10 or later, Git, and Node 22.13 or later. Pi asks before it installs a plugin. Keep the folder: the plugins run from it.

```bash
git clone https://github.com/eraybasar/makeathing.git
cd makeathing
npm install && npm run build
pi-roam plugin install ./plugins/pi-roam
```

If you want the app too:

```bash
pi-roam plugin install ./plugins/pi-roam-studio
```

Then open **Makeathing Studio** from its tile on Pi's home.

## Good to know

- Designs stay in `~/Makeathing` and open in any other agent too. Only the owner of a Pi can use the Studio there.
- A design is a small program, and opening it runs it on the computer. Treat designs from others like any script.
- Strength, balance and motion are estimates. Have someone qualified check anything that carries people or could hurt someone.
- Makeathing is an independent project. It isn't made or endorsed by the makers of Pi Roam or of the printers shown.
