// Part labels, drawn over the model like on a drawing.
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, more = {}) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(more)) e.setAttribute(k, v); return e; };

export class Notes {
  constructor(stage, host) { this.stage = stage; this.svg = el('svg', { class: 'notes', 'aria-hidden': 'true' }); this.leads = el('g', { class: 'leaders' }); this.svg.append(this.leads); host.append(this.svg); }
  /** list: [{ at: [x, y], from: [x, y] }] for a line to a card, or [{ at, title, sub, left }] for a label of its own. */
  label(list) {
    if (!list.length && !this.leads.firstChild) return;
    this.leads.replaceChildren(...list.flatMap(({ at, from, title, sub, left }) => {
      const dot = el('circle', { cx: at[0], cy: at[1], r: 3.5 }); if (from) return [el('path', { d: `M${from}h34L${at}` }), dot];
      const s = left ? -1 : 1, x = at[0] + s * 74, y = Math.max(118, at[1] - 104), wide = Math.max(title.length * 7.6, sub.length * 7.2, 90), t = (words, dy, cls) => { const e = el('text', { x: left ? x - wide : x + 4, y: y + dy, class: cls }); e.textContent = words; return e; };
      return [el('path', { d: `M${at}L${x} ${y}h${s * wide}` }), dot, t(title, -8, 'title'), t(sub, 17, 'sub')];
    }));
  }
}
