import { broadphasePairs } from "./spatialHash.js";
import { solve } from "./solver.js";
import { contact } from "./contacts.js";
export const DT = 1 / 60;
/** Fixed-step dynamics with bounded catch-up and iterative contact projection. */
export class PhysicsEngine {
  constructor(collision) {
    this.collision = collision;
    this.bodies = [];
    this.accumulator = 0;
  }
  advance(seconds, beforeStep = () => {}) {
    this.accumulator += Math.min(seconds, 0.2);
    while (this.accumulator >= DT) {
      beforeStep(DT);
      this.step();
      this.accumulator -= DT;
    }
  }
  step() {
    for (const body of this.bodies) {
      if (!body.inverseMass) continue;
      body.grounded = false;
      for (let i = 0; i < 3; i++) {
        body.v[i] += (body.acceleration[i] - (i === 1 ? 9.81 : 0)) * DT;
        body.v[i] *= Math.exp(-body.damping * DT);
        body.p[i] += body.v[i] * DT;
      }
    }
    for (let pass = 0; pass < 4; pass++) {
      for (const body of this.bodies) {
        if (!body.inverseMass) continue;
        const hit = this.collision.contacts(body)[0];
        if (hit) solve(body, null, hit);
      }
      for (const [a, b] of broadphasePairs(this.bodies)) {
        const hit = contact(a, b);
        if (hit) solve(a, b, hit);
      }
    }
  }
}
