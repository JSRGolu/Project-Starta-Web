import { SeedRouter } from "./core/seedRouter.js";
import { WorldState, randomizeSeeds } from "./core/worldState.js";
import { Compositor } from "./pcg/compositor.js";
import { TemporalEngine } from "./pcg/temporalEngine.js";
import { Renderer } from "./webgl/renderer.js";
import { Camera } from "./webgl/camera.js";
import { CollisionWorld } from "./physics/collisionWorld.js";
import { PhysicsEngine } from "./physics/physicsEngine.js";
import { RigidBody } from "./physics/rigidBody.js";
import { FirstPersonController } from "./player/firstPersonController.js";
import { bindControls, byId } from "./ui/controls.js";

/** Assemble the simulation and drive its independent render and physics clocks. */
function start() {
  const world = new WorldState(),
    clock = new TemporalEngine(),
    compositor = new Compositor(world, clock);
  const canvas = byId("view"),
    renderer = new Renderer(canvas, world),
    camera = new Camera();
  const collision = new CollisionWorld(world),
    physics = new PhysicsEngine(collision);
  compositor.refresh();
  let hintTimer;
  const mode = (message) => {
    clearTimeout(hintTimer);
    const hint = byId("lookHint");
    hint.hidden = controller.locked;
    hintTimer = setTimeout(() => {
      hint.hidden = true;
    }, 5000);
    byId("cameraMode").textContent = controller.fly ? "Free-fly" : "First-person";
    byId("mode").textContent = controller.fly ? "Switch to first-person" : "Switch to free-fly";
    byId("explore").textContent = controller.fly
      ? "◎   Enter first-person"
      : "◎   Resume exploration";
    if (message) byId("notice").textContent = message;
  };
  const controller = new FirstPersonController(canvas, camera, physics, world, mode);
  mode();
  function regenerate() {
    const next = randomizeSeeds(compositor.router.worldSeed, compositor.seeds);
    compositor.router = new SeedRouter(next.worldSeed);
    compositor.seeds = next.layers;
    refresh(true);
    physics.accumulator = 0;
    controller.home();
    mode();
  }
  function refresh(force = false) {
    const count = compositor.refresh(force);
    byId("notice").textContent = count + " chunks updated";
    if (force) physics.bodies.splice(1);
    if (!force && collision.field(...controller.body.p) < 0) controller.home();
  }
  function spawn(shape) {
    const forward = camera.forward,
      p = camera.p.map((v, i) => v + forward[i] * 2);
    const b = new RigidBody(shape, p);
    b.v = forward.map((v) => v * 6);
    physics.bodies.push(b);
    byId("notice").textContent = (shape === "box" ? "Box" : "Sphere") + " spawned";
  }
  const telemetry = bindControls({
    compositor,
    clock,
    controller,
    renderer,
    physics,
    spawn,
    regenerate,
    refresh,
  });
  byId("loading").hidden = true;
  let last = performance.now(),
    elapsed = 0,
    frames = 0;
  function frame(now) {
    const dt = (now - last) / 1000;
    last = now;
    controller.update(Math.min(dt, 0.2));
    physics.advance(dt, (fixedDt) => controller.fixedUpdate(fixedDt));
    if (!controller.fly) camera.sync(controller.body);
    renderer.render(camera, physics.bodies.slice(1), controller.body);
    elapsed += dt;
    frames++;
    if (elapsed > 0.35) {
      telemetry(frames / elapsed);
      elapsed = 0;
      frames = 0;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(() => {
  try {
    start();
  } catch (error) {
    byId("loading").textContent = error.message;
    console.error(error);
  }
});
