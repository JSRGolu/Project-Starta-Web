import { SIZE } from "../core/worldState.js";
const pixels = 96;
/** Bake a filtered road coverage and vegetation shadow map for one tile. */
export function surfaceAtlas(chunk) {
  const data = new Uint8Array(pixels * pixels * 2),
    scale = pixels / SIZE;
  function stamp(x, z, rx, rz, channel, strength) {
    const left = Math.max(0, Math.floor((x - rx) * scale)),
      right = Math.min(pixels - 1, Math.ceil((x + rx) * scale));
    const top = Math.max(0, Math.floor((z - rz) * scale)),
      bottom = Math.min(pixels - 1, Math.ceil((z + rz) * scale));
    for (let j = top; j <= bottom; j++)
      for (let i = left; i <= right; i++) {
        const d = Math.hypot(((i + 0.5) / scale - x) / rx, ((j + 0.5) / scale - z) / rz);
        const weight = Math.max(0, Math.min(1, (1 - d) * (channel === 0 ? 7 : 1.8)));
        const index = 2 * (j * pixels + i) + channel;
        data[index] = Math.max(data[index], Math.round(weight * strength * 255));
      }
  }
  for (const [x, z] of chunk.placement.path) stamp(x, z, 1.38, 1.38, 0, 1);
  for (const { p, height: h } of chunk.trees) {
    const x = p[0] - chunk.cx * SIZE,
      z = p[2] - chunk.cz * SIZE;
    stamp(x + 0.2 * h, z - 0.08 * h, h * 0.36, h * 0.22, 1, 0.8);
  }
  return { pixels, data };
}
