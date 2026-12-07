import { CELLS, LEVELS, SPACING, SIZE, FLOOR, LIMIT, keyOf } from "../core/worldState.js";
import { gridIndex } from "../pcg/caveGenerator.js";
import { lerp } from "../pcg/noise.js";
import { contact } from "./contacts.js";

/** World-space trilinear field lookup and projected contact generation. */
export class CollisionWorld {
  constructor(world) {
    this.world = world;
    this.statics = new Map();
    const rebuild = (chunk, geometry, objects) => {
      if (!objects) return;
      const boxes = chunk.placement.boxes.map((b) => ({ ...b, shape: "box" }));
      for (const tree of chunk.trees)
        boxes.push({
          shape: "box",
          p: [tree.p[0], tree.p[1] + tree.height * 0.3, tree.p[2]],
          half: [0.13, tree.height * 0.3, 0.13],
        });
      this.statics.set(keyOf(chunk.cx, chunk.cz), boxes);
    };
    world.listeners.add(rebuild);
    for (const chunk of world.chunks.values()) rebuild(chunk, true, true);
  }
  field(x, y, z) {
    const c = this.world.at(x, z);
    if (!c) return 100;
    const u = (x - c.cx * SIZE) / SPACING,
      w = (z - c.cz * SIZE) / SPACING,
      v = (y - FLOOR) / SPACING;
    const i = Math.min(CELLS - 1, Math.floor(u)),
      k = Math.min(CELLS - 1, Math.floor(w));
    const j = Math.max(0, Math.min(LEVELS - 1, Math.floor(v)));
    const plane = (h) =>
      lerp(
        lerp(c.grid[gridIndex(i, h, k)], c.grid[gridIndex(i + 1, h, k)], u - i),
        lerp(c.grid[gridIndex(i, h, k + 1)], c.grid[gridIndex(i + 1, h, k + 1)], u - i),
        w - k,
      );
    return lerp(plane(j), plane(j + 1), v - j);
  }
  contacts(body) {
    const result = [],
      [x, y, z] = body.p,
      h = body.half;
    const probe = (px, py, pz, r) => {
      const f = this.field(px, py, pz);
      if (f > r * 5 + 0.1) return;
      const e = 0.035;
      const grad = [
        this.field(px + e, py, pz) - this.field(px - e, py, pz),
        this.field(px, py + e, pz) - this.field(px, py - e, pz),
        this.field(px, py, pz + e) - this.field(px, py, pz - e),
      ].map((v) => v / (2 * e));
      const length = Math.hypot(...grad),
        depth = r - f / Math.max(0.25, length);
      if (depth > 0)
        result.push({ depth, n: length > 0.01 ? grad.map((v) => v / length) : [0, 1, 0] });
    };
    if (body.shape === "box") {
      for (const dx of [-h[0], 0, h[0]])
        for (const dz of [-h[2], 0, h[2]]) {
          probe(x + dx, y - h[1], z + dz, 0);
          probe(x + dx, y + h[1], z + dz, 0);
          if (dx || dz) probe(x + dx, y, z + dz, 0);
        }
    } else {
      probe(x, y - body.segment, z, body.radius);
      if (body.segment) {
        probe(x, y, z, body.radius);
        probe(x, y + body.segment, z, body.radius);
      }
    }
    for (let cx = Math.floor((x - h[0]) / SIZE); cx <= Math.floor((x + h[0]) / SIZE); cx++)
      for (let cz = Math.floor((z - h[2]) / SIZE); cz <= Math.floor((z + h[2]) / SIZE); cz++)
        for (const box of this.statics.get(keyOf(cx, cz)) || []) {
          if (
            Math.abs(box.p[0] - x) > box.half[0] + h[0] ||
            Math.abs(box.p[2] - z) > box.half[2] + h[2]
          )
            continue;
          const hit = contact(body, box);
          if (hit) result.push(hit);
        }
    for (const axis of [0, 2]) {
      const depth = Math.abs(body.p[axis]) + h[axis] - LIMIT + 0.15;
      if (depth > 0) {
        const n = [0, 0, 0];
        n[axis] = -Math.sign(body.p[axis]);
        result.push({ n, depth });
      }
    }
    return result.sort((a, b) => b.depth - a.depth);
  }
}
