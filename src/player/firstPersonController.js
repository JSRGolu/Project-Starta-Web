import { RigidBody } from "../physics/rigidBody.js";
import { heightAt } from "../pcg/terrainGenerator.js";
import { LIMIT, FLOOR } from "../core/worldState.js";

const movementKeys = new Set([
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "ShiftLeft",
  "ShiftRight",
  "Space",
  "KeyC",
]);

/** Sample captured input once per frame and apply locomotion before each physics tick. */
export class FirstPersonController {
  constructor(canvas, camera, engine, world, onMode) {
    Object.assign(this, { canvas, camera, engine, world, onMode });
    this.body = new RigidBody("capsule", [0, 0, 0], { radius: 0.38, segment: 0.52, mass: 75 });
    this.body.restitution = 0;
    this.keys = new Set();
    this.fly = true;
    this.initialSurvey = true;
    this.sensitivity = 0.002;
    this.home();
    engine.bodies.push(this.body);
    canvas.addEventListener("click", () => this.lock());
    document.addEventListener("pointerlockchange", () => {
      document.body.classList.toggle("locked", this.locked);
      this.clearInput();
      if (this.locked) canvas.focus({ preventScroll: true });
      this.onMode();
    });
    document.addEventListener("mousemove", (e) => {
      if (this.locked) camera.look(e.movementX, e.movementY, this.sensitivity);
    });
    window.addEventListener("keydown", (e) => {
      if (
        !this.locked &&
        (e.target.closest?.("input,select,textarea,[contenteditable=true]") ||
          document.querySelector("dialog[open]"))
      )
        return;
      if (e.code === "KeyF" && !e.repeat) {
        this.toggle();
        return;
      }
      if (!this.locked || !movementKeys.has(e.code)) return;
      e.preventDefault();
      this.keys.add(e.code);
      if (e.code === "Space" && !e.repeat && !this.fly) this.jumpBuffer = 0.12;
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));
    window.addEventListener("blur", () => this.clearInput());
  }
  get locked() {
    return document.pointerLockElement === this.canvas;
  }
  clearInput() {
    this.keys.clear();
    this.desired = [0, 0, 0];
    this.jumpBuffer = 0;
  }
  lock() {
    if (this.locked) return;
    if (this.initialSurvey) this.toggle();
    this.canvas.focus({ preventScroll: true });
    const failed = () => this.onMode("Click canvas to look around (ESC to unlock)");
    try {
      this.canvas.requestPointerLock()?.catch(failed);
    } catch {
      failed();
    }
  }
  /** Start at the origin and lift the capsule until its entire volume has clearance. */
  home() {
    const c = this.world.at(0, 0),
      b = this.body;
    this.clearInput();
    b.grounded = false;
    b.v = [0, 0, 0];
    b.p = [0, heightAt(c.heights, 0, 0) + b.half[1] + 0.15, 0];
    while (this.engine.collision.contacts(b).length) b.p[1] += 0.25;
    if (!this.fly) this.camera.sync(b);
  }
  toggle() {
    this.initialSurvey = false;
    this.fly = !this.fly;
    this.clearInput();
    if (!this.fly) this.camera.sync(this.body);
    this.onMode();
  }
  update(dt) {
    if (this.body.p[1] < FLOOR || !this.body.p.every(Number.isFinite)) this.home();
    const down = (...codes) => Number(codes.some((code) => this.keys.has(code)));
    const f = down("KeyW", "ArrowUp") - down("KeyS", "ArrowDown");
    const s = down("KeyD", "ArrowRight") - down("KeyA", "ArrowLeft");
    const forward = this.fly ? this.camera.forward : this.camera.groundForward,
      right = this.camera.right;
    const direction = forward.map((v, i) => v * f + right[i] * s);
    if (this.fly) direction[1] += down("Space") - down("KeyC");
    const speed = (this.fly ? 12 : 4.3) * (down("ShiftLeft", "ShiftRight") ? 1.85 : 1);
    const length = Math.max(1, Math.hypot(...direction));
    this.desired = direction.map((v) => (v * speed) / length);
    if (this.fly) {
      const p = this.camera.p;
      for (let i = 0; i < 3; i++) p[i] += this.desired[i] * dt;
      for (const i of [0, 2]) p[i] = Math.max(1 - LIMIT, Math.min(LIMIT - 1, p[i]));
      p[1] = Math.max(FLOOR + 2, Math.min(95, p[1]));
    }
  }
  /** Preserve jump edges across render frames that contain no fixed physics tick. */
  fixedUpdate(dt) {
    if (this.fly) return;
    const b = this.body,
      gain = 1 - Math.exp(-(b.grounded ? 24 : 5) * dt);
    for (const i of [0, 2]) b.v[i] += (this.desired[i] - b.v[i]) * gain;
    if (b.grounded && this.jumpBuffer > 0) {
      b.v[1] = 5.6;
      this.jumpBuffer = 0;
    } else if (b.grounded && Math.hypot(this.desired[0], this.desired[2]) > 0.01) this.stepUp(dt);
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
  }
  stepUp(dt) {
    const b = this.body,
      collision = this.engine.collision;
    const ahead = { ...b, p: [b.p[0] + b.v[0] * dt, b.p[1], b.p[2] + b.v[2] * dt] };
    if (!collision.contacts(ahead).some((hit) => Math.abs(hit.n[1]) < 0.55)) return;
    // Find the first clear height above a blocking face. Only step onto walkable support.
    for (let n = 1; n <= 7; n++) {
      const rise = n * 0.05;
      ahead.p[1] = b.p[1] + rise;
      if (collision.contacts(ahead).length) continue;
      ahead.p[1] -= 0.055;
      if (collision.contacts(ahead).some((hit) => hit.n[1] > 0.62)) b.p[1] += rise;
      break;
    }
  }
}
