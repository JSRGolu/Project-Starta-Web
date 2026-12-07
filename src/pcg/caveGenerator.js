import { CELLS, LEVELS, FLOOR, SPACING, SIZE } from "../core/worldState.js";
import { randomStream } from "../core/seedRouter.js";
import { noise } from "./noise.js";
const width = CELLS + 1;
export const gridIndex = (i, j, k) => (j * width + k) * width + i;

/** Subtract a sinuous rock tunnel from each eligible hillside, positive density in air. */
export function caveGenerator(seed, heights, cx, cz) {
  const grid = new Float32Array(width * width * (LEVELS + 1));
  const random = randomStream(seed),
    phase = random() * 6.28;
  const tunnelHeight = heights[8 * width + 8] - 3.4;
  for (let k = 0; k < width; k++)
    for (let i = 0; i < width; i++) {
      const h = heights[k * width + i],
        x = i * SPACING,
        z = k * SPACING;
      const edge = Math.min(x, z, SIZE - x, SIZE - z);
      const radius = Math.min(3.8, edge * 0.65);
      const centerZ = 16 + 5 * Math.sin(x * 0.16 + phase);
      for (let j = 0; j <= LEVELS; j++) {
        const y = FLOOR + j * SPACING;
        let density = y - h;
        if (h > 10 && edge > 0 && y > tunnelHeight - 6 && y < tunnelHeight + 7) {
          const rough = 0.55 * noise(seed, x * 0.24, y * 0.25, z * 0.24);
          const carve = radius - Math.hypot(z - centerZ, (y - tunnelHeight) * 0.86) + rough;
          // Cap the subtraction at the tile boundary to preserve the original boundary field.
          density = Math.max(density, Math.min(carve, edge - 1));
        }
        grid[gridIndex(i, j, k)] = density;
      }
    }
  return grid;
}
