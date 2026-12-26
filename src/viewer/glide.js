const still = matchMedia('(prefers-reduced-motion: reduce)');
/** A number that eases toward its goal and can be redirected at any time without a jump. */
export class Glide {
  constructor(v = 0, time = 0.14) { this.v = this.to = v; this.speed = 0; this.time = time; }
  jump(v) { this.v = this.to = v; this.speed = 0; }
  get moving() { return this.v !== this.to; }
  step(dt) {
    if (!this.moving) return false; if (still.matches) { this.jump(this.to); return true; }
    const w = 2 / this.time, x = w * dt, k = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), off = this.v - this.to, t = (this.speed + w * off) * dt;
    this.speed = (this.speed - w * t) * k; this.v = this.to + (off + t) * k;
    if (Math.abs(this.v - this.to) < 1e-4 * Math.max(1, Math.abs(this.to)) && Math.abs(this.speed) < 1e-3 * Math.max(1, Math.abs(this.to))) this.jump(this.to);
    return true;
  }
}
