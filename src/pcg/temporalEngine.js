import { mix } from "../core/seedRouter.js";
/** Absolute-time layer clocks. Staggered cohorts localize each epoch transition. */
export class TemporalEngine {
  constructor() {
    this.time = 0;
  }
  jump(time) {
    this.time = Math.max(0, Math.min(999, Math.floor(time)));
  }
  step(dt) {
    this.jump(this.time + dt);
  }
  epoch(layer, cx, cz) {
    const period = { terrain: 0, erosion: 53, caves: 37, structures: 23, flora: 9 }[layer];
    if (!period) return 0;
    const cohort = mix(Math.imul(cx, 1973) ^ Math.imul(cz, 9277)) % period;
    return Math.floor((this.time + cohort) / period);
  }
}
