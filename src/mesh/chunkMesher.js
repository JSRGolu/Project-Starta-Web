import { CELLS, SPACING, SIZE, FLOOR, LEVELS } from "../core/worldState.js";
import { gridIndex } from "../pcg/caveGenerator.js";
import { marchCube } from "./marchingCubes.js";
import { triangle, box, ringBand } from "./primitives.js";
import { biomeAt } from "../pcg/biomeGenerator.js";

/** Extract the composed zero isosurface once per changed chunk. */
export function meshTerrain(chunk) {
  const out = [],
    w = CELLS + 1,
    slab = w * w,
    offsets = [0, 1, w + 1, w, slab, slab + 1, slab + w + 1, slab + w];
  for (let k = 0; k < CELLS; k++)
    for (let i = 0; i < CELLS; i++) {
      const x = chunk.cx * SIZE + i * SPACING,
        z = chunk.cz * SIZE + k * SPACING;
      for (let j = 0; j < LEVELS; j++) {
        const index = gridIndex(i, j, k),
          solid = chunk.grid[index] < 0;
        if (offsets.every((offset) => chunk.grid[index + offset] < 0 === solid)) continue;
        const values = offsets.map((offset) => chunk.grid[index + offset]),
          y = FLOOR + j * SPACING;
        const color = (n, p) => {
          const weights = biomeAt(chunk.climate, p[0] - chunk.cx * SIZE, p[2] - chunk.cz * SIZE);
          const snow = Math.min(1, Math.max(0, (p[1] - 13) * 0.095 + (n[1] - 0.6) * 0.8));
          const cliff = Math.min(1, Math.max(0, (0.77 - n[1]) * 2.4));
          const alpine = [0.39 + 0.55 * snow, 0.44 + 0.51 * snow, 0.46 + 0.49 * snow];
          const band = 0.035 * Math.sin(p[1] * 1.5);
          const palette = [
            [0.32, 0.48, 0.26],
            [0.82, 0.67, 0.43],
            alpine,
            [0.55 + band, 0.32 + band, 0.23 + band],
          ];
          return [0, 1, 2].map((channel) => {
            const soil = weights.reduce((sum, w, i) => sum + w * palette[i][channel], 0);
            return soil * (1 - cliff * 0.4) + [0.34, 0.33, 0.32][channel] * cliff * 0.4;
          });
        };
        marchCube(values, [x, y, z], SPACING, (a, b, c, n) => triangle(out, a, b, c, color, n));
      }
    }
  return new Float32Array(out);
}

/** Build BSP masonry and tiered evergreen crowns. */
export function meshObjects(chunk) {
  const out = [];
  for (const wall of chunk.placement.boxes) box(out, wall.p, wall.half, [0.6, 0.57, 0.48]);
  for (const { p, height: h, tone: t, kind } of chunk.trees) {
    if (kind === "cactus") {
      const green = [0.24, 0.46, 0.27];
      box(out, [p[0], p[1] + h * 0.5, p[2]], [0.16, h * 0.5, 0.16], green);
      box(out, [p[0] + 0.21, p[1] + h * 0.45, p[2]], [0.22, 0.09, 0.09], green);
      box(out, [p[0] + 0.35, p[1] + h * 0.57, p[2]], [0.09, h * 0.12, 0.09], green);
      continue;
    }
    if (kind === "scrub") {
      ringBand(out, p, 0, h * 0.48, h * 0.7, 0.04, 5, [0.41, 0.36, 0.22], t);
      continue;
    }
    box(out, [p[0], p[1] + h * 0.16, p[2]], [0.12, h * 0.22, 0.12], [0.27, 0.22, 0.14]);
    for (let i = 0; i < 3; i++) {
      const light = i * 0.028 + t * 0.045;
      ringBand(
        out,
        p,
        h * (0.19 + i * 0.18),
        h * (0.23 - i * 0.044),
        h * (0.68 + i * 0.16),
        0,
        6,
        kind === "spruce"
          ? [0.18 + light, 0.33 + light, 0.29 + light]
          : [0.09 + light, 0.23 + light, 0.16 + light],
        t * 6 + i * 0.3,
      );
    }
  }
  return new Float32Array(out);
}
