# Project Starta Web

**Strata** is a browser-based 3D world explorer. Walk through a landscape of ridges, caves, ruins, and vegetation, then change a seed or rewind the timeline to see how the same site evolves. The generator, WebGL2 renderer, and physics simulation are written in JavaScript ES modules. The browser runs them directly, with no build step or external 3D or physics libraries.

![The Strata world explorer with its 3D landscape, generation inspector, and epoch timeline](Screenshot%202026-12-04%20at%205.41.06%E2%80%AFPM.png)

## Run locally

From the repository root, start a local HTTP server with Python 3.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open the [world explorer](http://localhost:8000/) in a desktop browser with WebGL2 enabled. Click **Enter first-person** to explore and **Esc** to release the mouse. Serving the directory over HTTP lets the browser load the ES modules.

## Try it

1. **Change one layer.** In **Generation**, edit the **Flora scatter** seed and press Enter. The trees move to new sites while the underlying terrain stays fixed. Five seed fields control biomes, terrain, caves, structures, and flora.
2. **Revisit an epoch.** Move the timeline between 000 and 999. Erosion, caves, structures, and flora change on different schedules. Return to the same epoch with the same seeds to reproduce its generated layout.
3. **Test a slope.** In **Physics**, spawn a sphere or box in front of the camera. Turn on **Collider wireframes** to inspect contacts with the landscape. Physics advances at 60 Hz independently of rendering.
4. **Explore another site.** **Regenerate world** replaces the world seed and all five layer seeds, clears spawned bodies, and returns the player to the new terrain.

| Input | Action |
| --- | --- |
| Click the viewport / Esc | Capture / release the mouse |
| Mouse | Look around while captured |
| WASD or arrow keys | Move relative to the view |
| Shift | Sprint |
| Space | Jump while grounded, or ascend in free-fly |
| C | Descend in free-fly |
| F | Switch between first-person and free-fly |

Adjust **Look sensitivity** in the Physics inspector.

## How the world is built

The explorer generates a bounded **6 × 6 grid of chunks**. The biome layer samples temperature and moisture. Terrain combines warped noise with erosion, and a three-dimensional density field carves caves. The structure layer places ruins and roads. Flora uses spaced samples and respects occupied ground. The compositor publishes changed chunks to the renderer and collision system.

| Source | Responsibility |
| --- | --- |
| [Core](src/core/) and [generation](src/pcg/) | Seed routing, world state, procedural layers, epoch clocks, and chunk composition |
| [Meshing](src/mesh/) and [WebGL2](src/webgl/) | Surface extraction, geometry, shaders, camera, and rendering |
| [Physics](src/physics/) and [player](src/player/) | Collision detection and response, fixed-step dynamics, and first-person movement |
| [Entry point](src/main.js) and [controls](src/ui/controls.js) | Simulation loop, inspector, and viewport interaction |

## Tests

With the local server running, open the [browser test page](http://localhost:8000/tests/). To run the same suite from the repository root with Node.js, use:

```sh
node tests/determinism.test.js
```

The tests check byte-for-byte generation replay, seed isolation, matching chunk borders, reversible epoch changes, biome coverage, and collisions on slopes and inside caves.

## License

Copyright © 2026 Lokesh Vashisht. [MIT License](LICENSE)
