// Makeathing in the Herdr app: a small window that opens the Studio in a tab, or the design of the folder you are in beside your terminal.
// The pages are drawn by programs in a terminal, which the app shows as pictures. A mod cannot show a web page itself.
import { View, div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { closeOverlay, exec, focused, checking, notify, panes, props, run, spaces, terminals, theme } from "herdr";
import { programs } from "./where.js";

/** The terminal our program marked as its own, if it is still in a pane. It takes the mark off when it ends. */
const marked = (value) => { const t = terminals().find((t) => t.state === "live" && t.labels?.makeathing === value); return t && panes().find((p) => p.terminal === t.address); };

export default class Makeathing extends View {
  init(_props, cx) {
    // Asked at once: with this window open, what had the keyboard may change.
    this.folder = focused()?.cwd ?? spaces().find((s) => s.active)?.folder ?? null; this.away = spaces().find((s) => s.active)?.machine ?? null;
    this.design = null; this.looking = !this.away; this.at = 0; this.handle = cx.focus_handle(); this.handle.focus();
    if (checking() || this.away) return;
    cx.spawn(async (cx) => {
      try { const r = await exec("node", [`${programs}/design.mjs`, this.folder ?? "."], { timeout: 10000 }); this.design = r.code === 0 ? JSON.parse(r.stdout) : null; if (r.code) this.trouble = r.stderr.trim().split("\n").at(-1); }
      catch { this.trouble = "Makeathing needs Node.js 22.13 or newer."; }
      this.looking = false; cx.notify();
    });
  }

  rows() {
    const d = this.design, name = d && d.folder.split("/").at(-1);
    return [
      { id: "studio", title: marked("studio") ? "Go to the Studio" : "Open the Studio", about: "All your 3D projects and printers", ready: !this.away && !this.trouble, go: () => this.show("studio", "tab.new", { name: "Studio", argv: ["node", `${programs}/studio.mjs`], ...(this.folder && { folder: this.folder }) }) },
      { id: "here", title: d ? `Show ${name}` : "Show the design here", about: this.looking ? "Looking for a design…" : d ? "The live 3D view, beside this terminal" : "There is no design.mjs in this folder", ready: Boolean(d), go: () => this.show(d.mark, "terminal.open", { argv: ["node", `${programs}/screen3d.mjs`, d.folder], folder: d.folder, place: "right" }) },
    ];
  }

  /** Goes to the one already open, or opens it. */
  show(mark, command, args) {
    const on = marked(mark); closeOverlay(props().overlay);
    try { if (on) run("pane.focus", { pane: on.pane }); else run(command, args); } catch (e) { notify({ title: "Makeathing", body: String(e.message ?? e), level: "error" }); }
  }

  render() {
    const t = theme(), rows = this.rows();
    return v_flex().id("makeathing").track_focus(this.handle).w_full().p(8).gap(2).bg(t.popover).rounded(8)
      .on_key_down((e, cx) => {
        const n = { 1: 0, 2: 1 }[e.key];
        if (e.key === "escape") closeOverlay(props().overlay);
        else if (e.key === "down" || e.key === "up") { this.at = 1 - this.at; cx.notify(); }
        else if (e.key === "enter" || n !== undefined) { const r = rows[n ?? this.at]; if (r.ready) r.go(); }
        else return;
        cx.stop_propagation();
      })
      .child(h_flex().px(10).pt(6).pb(8).gap(8).items_center()
        .child(svg("mods/makeathing/cube.svg").size(16).text_color(t.muted))
        .child(div().flex_1().text_size(13).font_semibold().text_color(t.foreground).child("Makeathing"))
        .child(div().text_size(11).text_color(t.dim).child("Esc")))
      .children(rows.map((r, i) => h_flex().id(r.id).px(10).py(8).gap(10).rounded(7).items_center()
        .when(i === this.at && r.ready, (el) => el.bg(t.selected)).when(r.ready, (el) => el.cursor_pointer().hover((s) => s.bg(t.hover)))
        .on_click(() => { if (r.ready) r.go(); })
        .child(v_flex().flex_1().gap(2)
          .child(div().text_size(13).text_color(r.ready ? t.foreground : t.dim).truncate().child(r.title))
          .child(div().text_size(11.5).text_color(t.dim).truncate().child(r.about)))
        .child(div().text_size(11).text_color(t.dim).child(String(i + 1)))))
      .when(Boolean(this.trouble || this.away), (el) => el.child(div().px(10).py(6).text_size(11.5).text_color(t.dim).child(this.trouble ?? "This works in spaces on this computer.")));
  }
}
