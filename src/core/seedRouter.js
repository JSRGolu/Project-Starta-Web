/** Route typed coordinates and layer names to independent unsigned 32-bit seeds. */
export class SeedRouter {
  constructor(worldSeed) {
    this.worldSeed = String(worldSeed);
  }
  derive(algorithm, layer, coords = [], epoch = 0, override = "") {
    const key = JSON.stringify([this.worldSeed, algorithm, layer, coords, epoch, String(override)]);
    let hash = 2166136261;
    for (let i = 0; i < key.length; i++) {
      hash = Math.imul(hash ^ key.charCodeAt(i), 16777619);
    }
    return mix(hash);
  }
}

/** Avalanche adjacent integer keys using unsigned multiplication modulo 2^32. */
export function mix(value) {
  value = Math.imul(value ^ (value >>> 16), 0x7feb352d);
  value = Math.imul(value ^ (value >>> 15), 0x846ca68b);
  return (value ^ (value >>> 16)) >>> 0;
}

/** Local random stream, never shared across chunks or layers. */
export function randomStream(seed) {
  return () => mix((seed = (seed + 0x9e3779b9) >>> 0)) / 4294967296;
}
