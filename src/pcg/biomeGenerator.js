import { CELLS, SPACING, SIZE } from "../core/worldState.js";
import { noise, lerp } from "./noise.js";

const width = CELLS + 3;
export const BIOMES = ["forest", "desert", "alpine", "badlands"];

/** Convert a climate value to a continuous transition around its midpoint. */
function transition(value) {
  const t = Math.max(0, Math.min(1, 0.5 + value * 3.4));
  return t * t * (3 - 2 * t);
}

/** Sample independent, global climate lattices through the terrain erosion halo. */
export function biomeGenerator(temperatureSeed, moistureSeed, cx, cz) {
  const weights = new Float32Array(width * width * 4);
  for (let j = -1; j <= CELLS + 1; j++)
    for (let i = -1; i <= CELLS + 1; i++) {
      const x = cx * SIZE + i * SPACING,
        z = cz * SIZE + j * SPACING;
      const hot = transition(noise(temperatureSeed, x * 0.016, 0.51, z * 0.016));
      const wet = transition(noise(moistureSeed, x * 0.021, 1.43, z * 0.021));
      weights.set(
        [(1 - hot) * wet, hot * (1 - wet), (1 - hot) * (1 - wet), hot * wet],
        ((j + 1) * width + i + 1) * 4,
      );
    }
  return weights;
}

/** Interpolate the same four biome weights for terrain, flora and surface materials. */
export function biomeAt(weights, localX, localZ) {
  const x = Math.max(0, Math.min(width - 1, localX / SPACING + 1));
  const z = Math.max(0, Math.min(width - 1, localZ / SPACING + 1));
  const i = Math.min(width - 2, Math.floor(x)),
    j = Math.min(width - 2, Math.floor(z));
  const base = (j * width + i) * 4,
    stride = width * 4;
  return BIOMES.map((_, k) =>
    lerp(
      lerp(weights[base + k], weights[base + 4 + k], x - i),
      lerp(weights[base + stride + k], weights[base + stride + 4 + k], x - i),
      z - j,
    ),
  );
}
