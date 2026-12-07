import {
  WorldState,
  randomizeSeeds,
  CELLS,
  LEVELS,
  SIZE,
  SPACING,
  FLOOR,
} from "../src/core/worldState.js";
import { Camera } from "../src/webgl/camera.js";
import { FirstPersonController } from "../src/player/firstPersonController.js";
import { biomeAt } from "../src/pcg/biomeGenerator.js";
import { SeedRouter } from "../src/core/seedRouter.js";
import { Compositor } from "../src/pcg/compositor.js";
import { TemporalEngine } from "../src/pcg/temporalEngine.js";
import { gridIndex } from "../src/pcg/caveGenerator.js";
import { meshTerrain, meshObjects } from "../src/mesh/chunkMesher.js";
import { CollisionWorld } from "../src/physics/collisionWorld.js";
import { RigidBody } from "../src/physics/rigidBody.js";
import { PhysicsEngine, DT } from "../src/physics/physicsEngine.js";
import { contact } from "../src/physics/contacts.js";
const messages = [];
function assert(condition, message) {
  if (!condition) throw Error(message);
}
function test(name, fn) {
  fn();
  messages.push("PASS  " + name);
  console.log(messages.at(-1));
}
function equalBytes(a, b) {
  const aa = new Uint8Array(a.buffer, a.byteOffset, a.byteLength),
    bb = new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
  return aa.length === bb.length && aa.every((v, i) => v === bb[i]);
}
function lab(time = 0) {
  const w = new WorldState(),
    t = new TemporalEngine(),
    c = new Compositor(w, t);
  t.jump(time);
  return { w, t, c };
}
function chunk(l, x, z) {
  l.c.update(x, z);
  return l.w.at(x * SIZE + 0.1, z * SIZE + 0.1);
}
const first = lab(47),
  second = lab(47);
test("Identical inputs reproduce field, placement, trees and mesh bytes", () => {
  const a = chunk(first, 0, 0);
  chunk(second, 1, 1);
  const b = chunk(second, 0, 0);
  for (const key of ["heights", "grid", "rock"]) assert(equalBytes(a[key], b[key]), key);
  assert(equalBytes(a.placement.mask, b.placement.mask), "occupancy");
  assert(
    equalBytes(meshTerrain(a), meshTerrain(b)) && equalBytes(meshObjects(a), meshObjects(b)),
    "meshes",
  );
});
test("Seed hierarchy and independent caches isolate layer changes", () => {
  const router = new SeedRouter("test"),
    base = router.derive("a", "b", [0, 0], 1);
  assert(
    [
      router.derive("x", "b", [0, 0], 1),
      router.derive("a", "c", [0, 0], 1),
      router.derive("a", "b", [1, 0], 1),
      router.derive("a", "b", [0, 0], 2),
    ].every((v) => v !== base),
    "router",
  );
  const a = chunk(first, 0, 0),
    neighbor = chunk(first, 1, 0);
  first.c.seeds.flora = "elsewhere";
  const b = chunk(first, 0, 0);
  assert(
    a.rock === b.rock &&
      a.grid === b.grid &&
      a.placement === b.placement &&
      a.heights === b.heights,
    "upstream data invalidated",
  );
  assert(!equalBytes(meshObjects(a), meshObjects(b)), "flora unchanged");
  assert(first.w.at(33, 1) === neighbor, "unrequested tile modified");
  first.c.seeds.caves = "new";
  const c = chunk(first, 0, 0);
  assert(
    c.placement === b.placement && c.candidates === b.candidates,
    "unrelated local streams changed",
  );
});
test("Every shared height and density sample matches on both axes after time jumps", () => {
  const l = lab(112);
  for (let z = -1; z < 2; z++) for (let x = -1; x < 2; x++) chunk(l, x, z);
  for (const a of l.w.chunks.values())
    for (const axis of [0, 1]) {
      const b = l.w.at((a.cx + (axis === 0 ? 1 : 0)) * SIZE + 0.1, (a.cz + axis) * SIZE + 0.1);
      if (!b) continue;
      for (let i = 0; i <= CELLS; i++) {
        const [ax, az, bx, bz] = axis === 0 ? [CELLS, i, 0, i] : [i, CELLS, i, 0];
        assert(
          a.heights[az * (CELLS + 1) + ax] === b.heights[bz * (CELLS + 1) + bx],
          "height seam",
        );
        for (let j = 0; j <= LEVELS; j++)
          assert(a.grid[gridIndex(ax, j, az)] === b.grid[gridIndex(bx, j, bz)], "density seam");
      }
    }
});
test("Time stepping and reverse jumps match absolute-time generation", () => {
  const l = lab(),
    a = chunk(l, 1, -1);
  for (let i = 0; i < 47; i++) {
    l.t.step(1);
    chunk(l, 1, -1);
  }
  const b = chunk(l, 1, -1),
    direct = chunk(lab(47), 1, -1);
  assert(
    equalBytes(b.grid, direct.grid) && equalBytes(meshObjects(b), meshObjects(direct)),
    "time path dependence",
  );
  l.t.jump(0);
  const back = chunk(l, 1, -1);
  assert(
    equalBytes(a.grid, back.grid) && equalBytes(meshObjects(a), meshObjects(back)),
    "reverse jump",
  );
  assert(!l.c.update(1, -1), "unchanged tile rebuilt");
});
test("Grounded player capsule remains stable on the generated surface", () => {
  const l = lab();
  for (let z = -1; z <= 0; z++) for (let x = -1; x <= 0; x++) chunk(l, x, z);
  const collision = new CollisionWorld(l.w),
    engine = new PhysicsEngine(collision);
  const b = new RigidBody("capsule", [0, 20, 0], { radius: 0.38, segment: 0.52, mass: 75 });
  b.restitution = 0;
  engine.bodies.push(b);
  for (let i = 0; i < 360; i++) engine.advance(DT);
  const resting = [...b.p];
  for (let i = 0; i < 180; i++) {
    engine.advance(DT);
    assert(b.grounded, "ground flicker");
  }
  assert(Math.hypot(...b.p.map((v, i) => v - resting[i])) < 0.08, "ground drift");
  assert(
    Math.abs(collision.field(b.p[0], b.p[1] - b.half[1], b.p[2])) < 0.18,
    "ground contact height",
  );
});
test("All dynamic shape pairs report separation and penetration symmetrically", () => {
  for (const a of ["sphere", "capsule", "box"])
    for (const b of ["sphere", "capsule", "box"]) {
      const one = new RigidBody(a, [0, 0, 0]),
        two = new RigidBody(b, [0.9, 0, 0]);
      assert(contact(one, two)?.depth > 0 && contact(two, one)?.depth > 0, a + " vs " + b);
      two.p[0] = 5;
      assert(!contact(one, two), "false collision");
    }
});
test("A cave ceiling below the heightfield stops an ascending sphere", () => {
  const l = lab(),
    collision = new CollisionWorld(l.w);
  l.c.refresh();
  for (const c of l.w.chunks.values())
    for (let z = 1; z < CELLS; z++)
      for (let x = 1; x < CELLS; x++) {
        for (let j = 2; j < LEVELS; j++) {
          const lower = c.grid[gridIndex(x, j - 1, z)],
            upper = c.grid[gridIndex(x, j, z)];
          if (lower < 0.8 || upper >= 0) continue;
          const ceiling = FLOOR + (j - 1 + lower / (lower - upper)) * SPACING;
          if (ceiling > c.heights[z * (CELLS + 1) + x] - 2) continue;
          const b = new RigidBody(
            "sphere",
            [c.cx * SIZE + x * SPACING, ceiling - 0.2, c.cz * SIZE + z * SPACING],
            { radius: 0.35 },
          );
          if (!collision.contacts(b).some((hit) => hit.n[1] < -0.6)) continue;
          const engine = new PhysicsEngine(collision);
          engine.bodies.push(b);
          b.v[1] = 2;
          engine.step();
          assert(b.v[1] < 2 && b.p[1] < ceiling, "ceiling impulse");
          return;
        }
      }
  throw Error("No collidable subterranean ceiling");
});

test("Incremental publication replaces affected collision chunks and preserves untouched chunks", () => {
  const l = lab(),
    collision = new CollisionWorld(l.w);
  l.c.refresh();
  const earlier = new Map(l.w.chunks),
    staticIndex = new Map(collision.statics);
  l.t.step(1);
  const count = l.c.refresh();
  assert(count > 0 && count < earlier.size, "full map rebuilt on a single tick");
  for (const [key, old] of earlier) {
    const current = l.w.chunks.get(key);
    assert(
      (old === current) === (staticIndex.get(key) === collision.statics.get(key)),
      "stale collision chunk",
    );
    assert(old.geology === current.geology, "geological base regenerated");
    for (const wall of current.placement.boxes) {
      const probe = new RigidBody("sphere", wall.p);
      assert(
        collision.contacts(probe).some((hit) => hit.depth > probe.radius),
        "missing ruin collider",
      );
    }
  }
});

test("Dynamic spheres exchange a normal impulse at contact", () => {
  const engine = new PhysicsEngine({ contacts: () => [] });
  const left = new RigidBody("sphere", [-0.51, 4, 0]),
    right = new RigidBody("sphere", [0.51, 4, 0]);
  left.v[0] = 3;
  right.v[0] = -3;
  engine.bodies.push(left, right);
  engine.step();
  assert(left.v[0] < 0 && right.v[0] > 0, "missing restitution impulse");
  assert(Math.abs(left.v[0] + right.v[0]) < 1e-10, "linear momentum changed");
});
test("Climate blends are normalized, continuous across tiles and support all four species", () => {
  const l = lab();
  l.c.refresh();
  const regions = new Set(),
    species = new Set();
  for (const c of l.w.chunks.values()) {
    for (const tree of c.trees) species.add(tree.kind);
    const right = l.w.at((c.cx + 1) * SIZE + 0.1, c.cz * SIZE + 0.1);
    const next = l.w.at(c.cx * SIZE + 0.1, (c.cz + 1) * SIZE + 0.1);
    for (let t = 0; t <= SIZE; t += 0.5) {
      const w = biomeAt(c.climate, t, t);
      assert(
        w.every((v) => v >= 0 && v <= 1) && Math.abs(w.reduce((a, b) => a + b, 0) - 1) < 1e-6,
        "invalid weights",
      );
      if (Math.max(...w) > 0.65) regions.add(w.indexOf(Math.max(...w)));
      if (right)
        assert(
          biomeAt(c.climate, SIZE, t).every((v, i) => v === biomeAt(right.climate, 0, t)[i]),
          "east climate seam",
        );
      if (next)
        assert(
          biomeAt(c.climate, t, SIZE).every((v, i) => v === biomeAt(next.climate, t, 0)[i]),
          "south climate seam",
        );
    }
  }
  assert(regions.size === 4 && species.size === 4, "missing biome or species");
  const before = l.w.at(0, 0);
  l.c.seeds.biome = "different climate";
  const after = chunk(l, 0, 0);
  assert(
    after.keys.terrain === before.keys.terrain && after.keys.flora === before.keys.flora,
    "unrelated seed changed",
  );
  assert(!equalBytes(after.heights, before.heights), "climate did not modify terrain");
});
test("Regeneration replaces every seed and refreshes every physics tile", () => {
  const l = lab(),
    collision = new CollisionWorld(l.w);
  l.c.refresh();
  const previous = new Map(collision.statics),
    oldSeeds = l.c.seeds;
  const next = randomizeSeeds(l.c.router.worldSeed, oldSeeds);
  assert(
    next.worldSeed !== l.c.router.worldSeed &&
      Object.keys(oldSeeds).every((k) => next.layers[k] !== oldSeeds[k]),
    "seed retained",
  );
  l.c.router = new SeedRouter(next.worldSeed);
  l.c.seeds = next.layers;
  assert(l.c.refresh(true) === previous.size, "incomplete rebuild");
  for (const [key, old] of previous) assert(collision.statics.get(key) !== old, "stale collider");
});
test("First-person movement climbs a generated slope independently of camera pitch", () => {
  const l = lab();
  l.c.refresh();
  const engine = new PhysicsEngine(new CollisionWorld(l.w));
  const b = new RigidBody("capsule", [0, 6, 0], { radius: 0.38, segment: 0.52, mass: 75 });
  b.restitution = 0;
  engine.bodies.push(b);
  const controller = Object.create(FirstPersonController.prototype);
  Object.assign(controller, {
    body: b,
    engine,
    world: l.w,
    camera: new Camera(),
    fly: false,
    keys: new Set(["KeyW"]),
    jumpBuffer: 0,
  });
  controller.camera.look(0, -1e5, 0.002);
  // Select a clear uphill track on the actual field, away from structure and tree colliders.
  for (let z = -80; z < 80; z += 2)
    for (let x = -80; x < 80; x += 2) {
      const c = l.w.at(x, z);
      const i = (x - c.cx * SIZE) / SPACING,
        j = (z - c.cz * SIZE) / SPACING;
      if (i > CELLS - 4) continue;
      const heights = c.heights.slice(j * (CELLS + 1) + i, j * (CELLS + 1) + i + 4);
      if (!heights.slice(1).every((h, n) => h - heights[n] > 0.3 && h - heights[n] < 1)) continue;
      if (collisionNearTrack(c, x, z)) continue;
      b.p = [x, heights[0] + 1.15, z];
      b.v = [0, 0, 0];
      if (engine.collision.field(x, heights[0] - 0.6, z) > 0) continue;
      for (let tick = 0; tick < 60; tick++) engine.step();
      if (!b.grounded) continue;
      const start = [...b.p];
      controller.camera.yaw = Math.PI / 2;
      for (let tick = 0; tick < 50; tick++) {
        controller.update(DT);
        controller.fixedUpdate(DT);
        engine.step();
      }
      assert(b.p[0] > start[0] + 1.5 && b.p[1] > start[1] + 0.16, "uphill movement failed");
      return;
    }
  throw Error("No suitable generated slope");
  function collisionNearTrack(c, x, z) {
    return [...c.placement.boxes, ...c.trees].some(
      ({ p, half }) =>
        Math.abs(p[2] - z) < (half?.[2] ?? 0.3) + 1 &&
        Math.abs(p[0] - x - 2) < (half?.[0] ?? 0.3) + 3,
    );
  }
});
if (typeof document !== "undefined")
  document.querySelector("pre").textContent = messages.join("\n");
