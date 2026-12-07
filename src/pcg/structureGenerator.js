import { SIZE, CELLS, SPACING } from "../core/worldState.js";
import { randomStream } from "../core/seedRouter.js";
import { heightAt } from "./terrainGenerator.js";
export const ROAD = 1,
  RUIN = 2;
export const maskIndex = (x, z) =>
  Math.min(CELLS - 1, Math.max(0, Math.floor(z / SPACING))) * CELLS +
  Math.min(CELLS - 1, Math.max(0, Math.floor(x / SPACING)));

/** Rasterize a continuous winding road and recursively partition a ruin footprint. */
export function structureGenerator(seed, roadSeed, heights, cx, cz) {
  const random = randomStream(seed),
    mask = new Uint8Array(CELLS * CELLS),
    boxes = [],
    path = [];
  const roadZ = (x) =>
    9 * Math.sin(x * 0.045 + (roadSeed % 61) * 0.1) + 5 * Math.sin(x * 0.074) + 4;
  function markRoad(x, z) {
    path.push([x, z]);
    for (let k = 0; k < CELLS; k++)
      for (let i = 0; i < CELLS; i++) {
        if (Math.hypot(i * 2 + 1 - x, k * 2 + 1 - z) < 2) mask[k * CELLS + i] |= ROAD;
      }
  }
  // Cubic Hermite segments share endpoint positions and finite-difference tangents.
  function spline(t) {
    const a = Math.floor(t / 16) * 16,
      u = (t - a) / 16,
      b = a + 16;
    const tangent = (x) => (roadZ(x + 0.5) - roadZ(x - 0.5)) * 16;
    return (
      (2 * u ** 3 - 3 * u * u + 1) * roadZ(a) +
      (u ** 3 - 2 * u * u + u) * tangent(a) +
      (-2 * u ** 3 + 3 * u * u) * roadZ(b) +
      (u ** 3 - u * u) * tangent(b)
    );
  }
  for (let x = -2; x <= SIZE + 2; x += 0.75) markRoad(x, spline(cx * SIZE + x) - cz * SIZE);
  const px = 11 + random() * 9,
    pz = 11 + random() * 9;
  const altitude = heightAt(heights, px, pz);
  const target = spline(cx * SIZE + px) - cz * SIZE;
  if (altitude < 19 && Math.abs(target - pz) < 28 && random() < 0.78) {
    for (let t = 0; t <= 1; t += 0.03)
      markRoad(px + 2 * Math.sin(Math.PI * t), pz + (target - pz) * t);
    function wall(x, z, w, d) {
      const y = heightAt(heights, x, z),
        h = 1.7 + random() * 2;
      boxes.push({
        p: [cx * SIZE + x, y + h / 2 - 0.45, cz * SIZE + z],
        half: [w / 2, h / 2 + 0.45, d / 2],
      });
      for (let i = Math.floor((x - w / 2 - 1) / 2); i <= Math.floor((x + w / 2 + 1) / 2); i++)
        for (let k = Math.floor((z - d / 2 - 1) / 2); k <= Math.floor((z + d / 2 + 1) / 2); k++)
          mask[maskIndex(i * 2, k * 2)] |= RUIN;
    }
    function partition(x, z, w, d, depth) {
      if (depth === 0) {
        wall(x, z - d / 2, w - 0.3, 1);
        wall(x - w / 2, z, 1, d - 0.3);
        return;
      }
      const left = w * (0.42 + 0.16 * random());
      partition(x - (w - left) / 2, z, left, d, depth - 1);
      partition(x + left / 2, z, w - left, d * 0.8, depth - 1);
    }
    partition(px, pz, 10, 6, 1);
  }
  return { mask, boxes, path };
}
