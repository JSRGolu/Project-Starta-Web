import { mix } from "../core/seedRouter.js";
const gradients = [
  [1, 1, 0],
  [-1, 1, 0],
  [1, -1, 0],
  [-1, -1, 0],
  [1, 0, 1],
  [-1, 0, 1],
  [1, 0, -1],
  [-1, 0, -1],
  [0, 1, 1],
  [0, -1, 1],
  [0, 1, -1],
  [0, -1, -1],
];
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
export const lerp = (a, b, t) => a + (b - a) * t;

/** Gradient Perlin noise on a globally addressed integer lattice. */
export function noise(seed, x, y, z) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z);
  const u = x - ix,
    v = y - iy,
    w = z - iz;
  function dot(a, b, c) {
    const h = mix(
      seed ^
        Math.imul(ix + a, 73856093) ^
        Math.imul(iy + b, 19349663) ^
        Math.imul(iz + c, 83492791),
    );
    const g = gradients[h % 12];
    return g[0] * (u - a) + g[1] * (v - b) + g[2] * (w - c);
  }
  function plane(c) {
    return lerp(
      lerp(dot(0, 0, c), dot(1, 0, c), fade(u)),
      lerp(dot(0, 1, c), dot(1, 1, c), fade(u)),
      fade(v),
    );
  }
  return lerp(plane(0), plane(1), fade(w));
}

/** Four octaves of progressively finer terrain detail. */
export function fractal(seed, x, z) {
  let total = 0,
    amplitude = 1;
  for (let i = 0; i < 4; i++) {
    total += amplitude * noise(seed + i, x, 0.37, z);
    x *= 2.03;
    z *= 2.03;
    amplitude *= 0.5;
  }
  return total;
}
