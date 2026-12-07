import { SeedRouter } from "../core/seedRouter.js";
import {
  CELLS,
  SPACING,
  FLOOR,
  LEVELS,
  RADIUS,
  SIZE,
  DEFAULT_SEEDS,
  keyOf,
} from "../core/worldState.js";
import { biomeGenerator } from "./biomeGenerator.js";
import { terrainGenerator } from "./terrainGenerator.js";
import { erode } from "./thermalErosion.js";
import { caveGenerator, gridIndex } from "./caveGenerator.js";
import { structureGenerator, maskIndex } from "./structureGenerator.js";
import { floraScatter } from "./floraScatter.js";

/** Compose cached layer products and atomically publish each completed tile. */
export class Compositor {
  constructor(world, clock, worldSeed = "CALDERA") {
    this.world = world;
    this.clock = clock;
    this.router = new SeedRouter(worldSeed);
    this.seeds = { ...DEFAULT_SEEDS };
  }
  update(cx, cz, force = false) {
    const old = this.world.chunks.get(keyOf(cx, cz));
    const keys = {};
    for (const layer of Object.keys(this.seeds)) {
      // Landscape gradients use one world-space lattice. Local features use chunk streams.
      if (layer === "biome") continue;
      const coords = layer === "terrain" ? [] : [cx, cz];
      keys[layer] = this.router.derive(
        layer,
        "base",
        coords,
        this.clock.epoch(layer, cx, cz),
        this.seeds[layer],
      );
    }
    keys.temperature = this.router.derive("biome", "temperature", [], 0, this.seeds.biome);
    keys.moisture = this.router.derive("biome", "moisture", [], 0, this.seeds.biome);
    keys.erosion = this.router.derive(
      "terrain",
      "thermal",
      [cx, cz],
      this.clock.epoch("erosion", cx, cz),
      this.seeds.terrain,
    );
    const changed = (layer) => force || old?.keys[layer] !== keys[layer];
    const climateChanged = changed("temperature") || changed("moisture");
    const geologyChanged = climateChanged || changed("terrain");
    const terrain = geologyChanged || changed("erosion"),
      structures = terrain || changed("structures");
    const caves = terrain || changed("caves"),
      flora = structures || changed("flora");
    if (!caves && !flora) return false;
    const climate = climateChanged
      ? biomeGenerator(keys.temperature, keys.moisture, cx, cz)
      : old.climate;
    const geology = geologyChanged ? terrainGenerator(keys.terrain, cx, cz, climate) : old.geology;
    const heights = terrain ? erode(geology, keys.erosion) : old.heights;
    const roads = this.router.derive("structures", "road", [], 0, this.seeds.structures);
    const placement = structures
      ? structureGenerator(keys.structures, roads, heights, cx, cz)
      : old.placement;
    const rock = caves ? caveGenerator(keys.caves, heights, cx, cz) : old.rock;
    let grid = old?.grid;
    if (caves || structures) {
      grid = rock.slice();
      for (let z = 1; z < CELLS; z++)
        for (let x = 1; x < CELLS; x++) {
          // Give roads and foundations an intact column of rock.
          const occupied = placement.mask[maskIndex(x * SPACING, z * SPACING)];
          const shoulder =
            !occupied &&
            [
              [1, 0],
              [-1, 0],
              [0, 1],
              [0, -1],
            ].some(([dx, dz]) => placement.mask[maskIndex((x + dx) * SPACING, (z + dz) * SPACING)]);
          const weight = occupied ? 1 : shoulder ? 0.35 : 0;
          if (!weight) continue;
          for (let j = 0; j <= LEVELS; j++) {
            const index = gridIndex(x, j, z),
              solid = FLOOR + j * SPACING - heights[z * (CELLS + 1) + x];
            grid[index] += weight * (solid - grid[index]);
          }
        }
    }
    const candidates = flora
      ? floraScatter(keys.flora, heights, placement.mask, cx, cz, climate)
      : old.candidates;
    const trees = candidates.filter((tree) => {
      const x = Math.round((tree.p[0] - cx * SIZE) / SPACING),
        z = Math.round((tree.p[2] - cz * SIZE) / SPACING);
      const j = Math.floor((tree.p[1] - 1 - FLOOR) / SPACING);
      return grid[gridIndex(x, j, z)] <= 0;
    });
    this.world.publish(
      { cx, cz, keys, climate, geology, heights, placement, rock, grid, candidates, trees },
      caves || structures,
      true,
    );
    return true;
  }
  refresh(force = false) {
    let changed = 0;
    for (let z = -RADIUS; z < RADIUS; z++)
      for (let x = -RADIUS; x < RADIUS; x++) changed += Number(this.update(x, z, force));
    return changed;
  }
}
