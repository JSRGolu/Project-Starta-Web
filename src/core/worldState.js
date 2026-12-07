export const CELLS = 16,
  SPACING = 2,
  SIZE = CELLS * SPACING;
export const FLOOR = -32,
  LEVELS = 52,
  RADIUS = 3;
export const LIMIT = RADIUS * SIZE;
export const DEFAULT_SEEDS = {
  biome: "6124",
  terrain: "1408",
  caves: "7302",
  structures: "0917",
  flora: "4821",
};
export const keyOf = (x, z) => x + "," + z;

/** Generate independent hexadecimal seeds, guaranteeing each displayed value changes. */
export function randomizeSeeds(worldSeed, layers) {
  function fresh(previous) {
    let value;
    do {
      value = crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, "0");
    } while (value === previous);
    return value;
  }
  return {
    worldSeed: fresh(worldSeed),
    layers: Object.fromEntries(Object.entries(layers).map(([key, value]) => [key, fresh(value)])),
  };
}

/** Spatial registry shared by rendering, compositing and collision. */
export class WorldState {
  constructor() {
    this.chunks = new Map();
    this.listeners = new Set();
  }
  at(x, z) {
    return this.chunks.get(keyOf(Math.floor(x / SIZE), Math.floor(z / SIZE)));
  }
  publish(chunk, geometryChanged, objectsChanged) {
    this.chunks.set(keyOf(chunk.cx, chunk.cz), chunk);
    for (const listener of this.listeners) listener(chunk, geometryChanged, objectsChanged);
  }
}
