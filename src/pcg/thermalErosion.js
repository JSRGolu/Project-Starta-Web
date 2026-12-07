import { CELLS } from "../core/worldState.js";
import { noise } from "./noise.js";

/** Transfer rock across links above the talus threshold, using equal opposing fluxes. */
export function erode(geology, seed) {
  const width = CELLS + 1,
    halo = width + 2,
    heights = new Float32Array(width * width);
  for (let z = 0; z < width; z++)
    for (let x = 0; x < width; x++) {
      const p = (z + 1) * halo + x + 1;
      let transfer = 0;
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const delta = geology[p + dz * halo + dx] - geology[p];
        const midpointX = x + dx / 2,
          midpointZ = z + dz / 2;
        // Symmetric link weights conserve sediment. Border links use common mobility.
        const margin = Math.min(midpointX, midpointZ, CELLS - midpointX, CELLS - midpointZ);
        const weight = Math.max(0, Math.min(1, (margin - 0.5) / 3));
        const mobility = 1 + weight * 0.8 * noise(seed, midpointX * 0.18, 0.7, midpointZ * 0.18);
        transfer += Math.sign(delta) * Math.max(0, Math.abs(delta) - 1.45) * 0.12 * mobility;
      }
      heights[z * width + x] = geology[p] + transfer;
    }
  return heights;
}
