/** Translational rigid body. Capsules are upright and boxes remain axis aligned. */
export class RigidBody {
  constructor(shape, p, { radius = 0.55, segment = 0.48, half = [0.6, 0.6, 0.6], mass = 1 } = {}) {
    this.shape = shape;
    this.p = [...p];
    this.v = [0, 0, 0];
    this.acceleration = [0, 0, 0];
    this.radius = radius;
    this.segment = shape === "capsule" ? segment : 0;
    this.half = shape === "box" ? [...half] : [radius, radius + this.segment, radius];
    this.mass = mass;
    this.inverseMass = mass > 0 ? 1 / mass : 0;
    this.damping = 0.12;
    this.friction = 0.6;
    this.restitution = 0.17;
    this.grounded = false;
  }
}
