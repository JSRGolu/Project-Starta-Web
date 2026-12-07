import { biomeAt } from "./biomeGenerator.js";
import { fractal, noise, lerp } from "./noise.js";
import { CELLS, SPACING, SIZE } from "../core/worldState.js";
const width = CELLS + 1;

/** Build a domain-warped alpine basin and include a one-sample erosion halo. */
export function terrainGenerator(seed, cx, cz, climate) {
  const halo = width + 2,
    raw = new Float32Array(halo * halo);
  for (let j = -1; j <= width; j++)
    for (let i = -1; i <= width; i++) {
      const x = cx * SIZE + i * SPACING,
        z = cz * SIZE + j * SPACING;
      const warp = 10 * noise(seed, x * 0.016, 1.7, z * 0.016);
      const range = Math.hypot(x * 0.94, z * 1.06);
      const ridge = Math.exp(-((range - 77) ** 2) / 520);
      const relief = fractal(seed, (x + warp) * 0.03, (z - warp) * 0.03);
      const [forest, desert, alpine, badlands] = biomeAt(climate, i * SPACING, j * SPACING);
      const hills = 5 + ridge * 13 + relief * 6;
      const dunes = 6 + 3.5 * Math.sin(x * 0.18 + z * 0.065 + warp * 0.7) + relief * 2;
      const peaks = 12 + ridge * 23 + relief * 16;
      const mesa = 10 + ridge * 13 + Math.tanh(relief * 3) * 7 + relief * 2;
      const elevation = forest * hills + desert * dunes + alpine * peaks + badlands * mesa;
      // A smooth clearing gives every seed a walkable landing at the origin.
      const edge = Math.min(1, Math.max(0, (range - 4) / 9));
      raw[(j + 1) * halo + i + 1] = lerp(5, elevation, edge * edge * (3 - 2 * edge));
    }
  return raw;
}

/** Bilinear altitude from the shared heightfield. Coordinates are chunk-local metres. */
export function heightAt(heights, x, z) {
  const u = Math.max(0, Math.min(CELLS, x / SPACING)),
    v = Math.max(0, Math.min(CELLS, z / SPACING));
  const i = Math.min(CELLS - 1, Math.floor(u)),
    j = Math.min(CELLS - 1, Math.floor(v)),
    p = j * width + i;
  return lerp(
    lerp(heights[p], heights[p + 1], u - i),
    lerp(heights[p + width], heights[p + width + 1], u - i),
    v - j,
  );
}
