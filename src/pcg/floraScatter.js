import { mix } from "../core/seedRouter.js";
import { SIZE } from "../core/worldState.js";
import { heightAt } from "./terrainGenerator.js";
import { maskIndex } from "./structureGenerator.js";
import { biomeAt } from "./biomeGenerator.js";

/** Priority-thinned Poisson disk candidates. A half-radius border reserves inter-tile clearance. */
export function floraScatter(seed, heights, mask, cx, cz, climate) {
  const points = [],
    trees = [];
  for (let i = 0; i < 165; i++) {
    const rank = mix(seed + i * 3);
    points.push({
      x: 1.6 + (mix(seed + i * 3 + 1) / 2 ** 32) * (SIZE - 3.2),
      z: 1.6 + (mix(seed + i * 3 + 2) / 2 ** 32) * (SIZE - 3.2),
      rank,
    });
  }
  points.sort((a, b) => a.rank - b.rank);
  for (const { x, z, rank } of points) {
    const y = heightAt(heights, x, z),
      wx = cx * SIZE + x,
      wz = cz * SIZE + z;
    const slope = Math.hypot(
      heightAt(heights, x + 0.5, z) - heightAt(heights, x - 0.5, z),
      heightAt(heights, x, z + 0.5) - heightAt(heights, x, z - 0.5),
    );
    const weights = biomeAt(climate, x, z);
    // Weight species by both climate coverage and local recruitment density.
    const probabilities = weights.map((weight, i) => weight * [0.93, 0.09, 0.19, 0.055][i]);
    let roll = mix(rank ^ 0xa6926bc1) / 2 ** 32;
    const species = probabilities.findIndex((probability) => (roll -= probability) < 0);
    if (species < 0 || slope > 0.86 || y > 30 || Math.hypot(wx, wz) < 4) continue;
    const kind = ["pine", "cactus", "spruce", "scrub"][species];
    if (
      [
        [-1, -1],
        [-1, 1],
        [1, -1],
        [1, 1],
        [0, 0],
      ].some(([dx, dz]) => mask[maskIndex(x + dx, z + dz)])
    )
      continue;
    if (trees.some((t) => Math.hypot(wx - t.p[0], wz - t.p[2]) < 3.2)) continue;
    trees.push({
      p: [wx, y, wz],
      kind,
      height: [1, 0.49, 0.64, 0.22][species] * (2.4 + (mix(rank) / 2 ** 32) * 4.6),
      tone: (rank % 100) / 100,
    });
  }
  return trees;
}
