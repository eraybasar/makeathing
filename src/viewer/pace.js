// Keeps Try it moving smoothly on slower computers. It watches how often frames come and lightens the picture only while there are too few.
/** What each step gives up. sharp: share of the screen's pixels each way. shadows, haze: redraw on every nth frame. plain: panels without blur. */
export const STEPS = [
  { sharp: 1, shadows: 1, haze: 1, plain: false },
  { sharp: 0.75, shadows: 2, haze: 2, plain: false },
  { sharp: 0.6, shadows: 3, haze: 2, plain: true },
  { sharp: 0.5, shadows: 4, haze: 3, plain: true },
];
/** Fewer frames a second than this is too few. */
export const LOW = 45;
const LOOK = 1000, START = 1500, REST = 500, GAP = 1000;
export class Pace {
  constructor(apply) { this.apply = apply; this.reset(); }
  reset() { this.level = 0; this.on = this.done = false; this.first = 0; this.wait(0); }
  wait(until) { this.until = until; this.from = null; this.count = this.poor = 0; }
  set(level) { this.level = level; this.apply(STEPS[level]); }
  /** Call once for every frame the browser offers. on: whether Try it is showing. */
  see(now, on) {
    const last = this.last ?? now; this.last = now;
    if (!on) { if (this.on) { const was = this.level; this.reset(); if (was) this.set(0); } return; }
    if (!this.on) { this.on = true; this.wait(now + START); return; }
    if (this.done) return; if (now - last > GAP) { this.wait(Math.max(this.until, now + REST)); return; } // a hidden tab or a single hitch says nothing about speed
    if (now < this.until) return; if (this.from === null) { this.from = now; return; } this.count++; if (now - this.from < LOOK) return;
    const fps = (this.count * 1000) / (now - this.from); this.from = now; this.count = 0;
    if (fps >= LOW) { this.poor = 0; return; } if (++this.poor < 3) return; // three times in a row, so one busy moment changes nothing
    this.first ||= fps;
    if (this.level < STEPS.length - 1) { this.set(this.level + 1); this.wait(now + REST); return; }
    this.done = true; if (fps < this.first * 1.1) this.set(0); // nothing gained, as when a battery saver holds the browser back: keep the full picture
  }
}
