# Strata world engine

## File tree

```text
├── index.html
├── package.json
├── styles/
│   └── ui.css
├── src/
│   ├── core/
│   │   ├── seedRouter.js
│   │   └── worldState.js
│   ├── main.js
│   ├── mesh/
│   │   ├── chunkMesher.js
│   │   ├── marchingCubes.js
│   │   └── primitives.js
│   ├── pcg/
│   │   ├── biomeGenerator.js
│   │   ├── caveGenerator.js
│   │   ├── compositor.js
│   │   ├── floraScatter.js
│   │   ├── noise.js
│   │   ├── structureGenerator.js
│   │   ├── temporalEngine.js
│   │   ├── terrainGenerator.js
│   │   └── thermalErosion.js
│   ├── physics/
│   │   ├── collisionWorld.js
│   │   ├── contacts.js
│   │   ├── physicsEngine.js
│   │   ├── rigidBody.js
│   │   ├── solver.js
│   │   └── spatialHash.js
│   ├── player/
│   │   └── firstPersonController.js
│   ├── ui/
│   │   └── controls.js
│   └── webgl/
│       ├── camera.js
│       ├── glContext.js
│       ├── renderer.js
│       ├── shaderProgram.js
│       ├── shaders.js
│       └── surfaceAtlas.js
└── tests/
    ├── determinism.test.js
    └── index.html
```

## Architecture

SeedRouter derives reproducible streams for temperature, moisture, global geology, thermal erosion, cave carving, structures, roads and flora. TemporalEngine computes each tile’s layer clocks directly from absolute epoch time. Compositor reuses unchanged layer products and publishes a complete chunk through WorldState.

WorldState feeds two consumers. ChunkMesher extracts Marching Cubes surface triangles and builds scenery meshes for the WebGL2 renderer. CollisionWorld reads the same density samples and maintains chunk-local static collider lists. PhysicsEngine resolves static and dynamic contacts at 60 Hz. FirstPersonController applies movement to an upright capsule and synchronizes Camera to its eye position after simulation.

## Engineering defaults

- The bounded 192 × 192 metre basin contains 36 horizontal tiles. Each tile has 16 × 52 × 16 cells at 2 metre spacing, from −32 to +72 metres vertically. Distant background mountains are part of the sky shader.
- Temperature and moisture blend forest hills, desert dunes, alpine peaks and banded badlands. All three consumers sample the same climate weights for elevation, material colour and flora recruitment. Geology uses four octaves of warped gradient noise. A halo supplies the neighbours for one thermal transport pass. Tile borders use a common erosion rate. Roads and ruins preserve their foundations, with a weighted transition at the shoulder. The final field uses positive values for air.
- Layer clocks are discrete. Erosion, caves, structures and flora advance every 53, 37, 23 and 9 ticks, with deterministic offsets per tile. Scrubbing revisits the generated environment. Dynamic bodies continue in simulation time.
- A seed edit preserves unrelated streams. A layout edit can legitimately change flora placement because flora consumes the occupancy mask. Regeneration deliberately rebuilds the world with fresh world and algorithm seeds, clears spawned objects and returns the player body to the origin.
- Bodies use translational dynamics, fixed box orientations and upright capsules. Gravity is 9.81 m/s². Collision against rock estimates signed distance from trilinear density and its gradient. Boxes sample corners, edges and face centres. Four contact passes resolve penetration and impulses per fixed step. The solver uses discrete contacts and has no continuous high-speed impact detection.
- The player capsule has a 0.38 metre radius, a 0.52 metre half-segment and eyes 1.57 metres above its feet. The startup camera surveys the basin. Clicking the initial survey canvas or **Enter first-person** places the camera on the player and captures the mouse. **F** switches between exploration and free flight. **Esc** releases the pointer.
- WebGL2 draws flat-shaded terrain, rock tunnels, masonry, pines, cacti, alpine spruce and scrub with directional light and fog. A filtered two-channel material texture adds the spline road and vegetation shadows. Wireframes expose the surface mesh, structure colliders, trunk colliders and dynamic body shapes.

## Complete source

### `index.html`

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="theme-color" content="#141715" />
    <title>Strata — World workspace</title>
    <link rel="stylesheet" href="./styles/ui.css" />
  </head>
  <body>
    <header>
      <div class="brand">
        <svg viewBox="0 0 42 40" aria-hidden="true">
          <path
            d="m2 24 12-17 8 10 5-7 13 18-15-8-9 1zM3 29l13-4 9-1 14 8M5 34l12-4 9-1 11 7"
          /></svg
        >Strata<span class="brandline"></span><small>ENGINE</small>
      </div>
      <nav>
        <button class="active" id="workspace">Workspace</button
        ><button id="guide">Field guide <span>↗</span></button>
      </nav>
      <div class="online"><i></i> Engine online</div>
    </header>
    <main>
      <div class="pagehead">
        <div>
          <div class="eyebrow"><b></b> SIMULATION WORKSPACE</div>
          <h1>World explorer<span>.</span></h1>
        </div>
        <button id="regenerate" class="primary">
          <span aria-hidden="true">⟳</span> Regenerate world
        </button>
      </div>
      <div class="dashboard">
        <section class="scene card">
          <div class="cardhead">
            <h2><span class="frameicon">⌗</span> Scene viewport</h2>
            <span class="micro"><i></i> LIVE RENDER</span>
          </div>
          <div class="viewport">
            <canvas
              id="view"
              tabindex="0"
              aria-label="Generated 3D landscape. Click to explore."
            ></canvas>
            <div class="scenehead">
              <span class="sceneindex">FIELD SITE &nbsp;/&nbsp; 001</span>
              <h3>Caldera Highlands</h3>
            </div>
            <div class="compass"><span>▲</span><strong id="heading">NW</strong></div>
            <div id="crosshair" aria-hidden="true">+</div>
            <div id="lookHint" role="status">Click canvas to look around (ESC to unlock)</div>
            <div class="viewportfoot">
              <button id="explore">◎ &nbsp; Enter first-person</button
              ><span id="position">X 0 &nbsp; Y 0 &nbsp; Z 0</span>
            </div>
            <div id="loading" role="status">Generating landscape…</div>
          </div>
          <div class="scenefooter">
            <div>
              <span class="tinykey">W</span><span class="tinykey">A</span
              ><span class="tinykey">S</span><span class="tinykey">D</span> Move
            </div>
            <div><span class="tinykey">⇧</span> Sprint</div>
            <div><span class="tinykey">Space</span> Jump</div>
            <div><span class="tinykey">Esc</span> Release</div>
          </div>
        </section>
        <aside class="card inspector">
          <div class="cardhead">
            <h2><span class="sliders">☷</span> Inspector</h2>
            <span class="micro">CONFIG</span>
          </div>
          <div class="tabs" role="group" aria-label="Inspector section">
            <button id="generationTab" aria-pressed="true">Generation</button
            ><button id="physicsTab" aria-pressed="false">Physics</button>
          </div>
          <div id="generationPane" class="pane">
            <div class="sectiontitle">
              <h4>Algorithm layers</h4>
              <span>05</span>
            </div>
            <div id="layers"></div>
            <label class="world-seed">World seed <input id="worldSeed" spellcheck="false" /></label>
          </div>
          <div id="physicsPane" class="pane" hidden>
            <div class="sectiontitle">
              <h4>Dynamic objects</h4>
              <span id="bodyCount">00</span>
            </div>
            <div class="pair">
              <button id="sphere">Spawn sphere</button><button id="box">Spawn box</button>
            </div>
            <label class="rowlabel">Collider wireframes <input id="wire" type="checkbox" /></label
            ><label class="rowlabel"
              >Look sensitivity
              <input type="range" id="sensitivity" min="1" max="6" step=".25" value="2" /></label
            ><button id="mode" class="wide">Switch to first-person</button>
          </div>
          <div class="epoch">
            <div class="sectiontitle">
              <h4>Epoch timeline</h4>
              <output id="epochValue">T + 000</output>
            </div>
            <input type="range" aria-label="Epoch time" id="timeline" min="0" max="999" value="0" />
            <div class="rangelabel"><span>000</span><span>999</span></div>
            <div class="pair">
              <button id="back">‹ &nbsp; Previous</button><button id="next">Next &nbsp; ›</button>
            </div>
          </div>
        </aside>
      </div>
      <section class="metrics card" aria-label="Live statistics">
        <div>
          <small>RENDERER</small><strong><i></i> WebGL <em>2.0</em></strong>
        </div>
        <div>
          <small>FRAME RATE</small><strong><span id="fps">—</span> <em>FPS</em></strong>
        </div>
        <div><small>ACTIVE CHUNKS</small><strong id="chunks">—</strong></div>
        <div>
          <small>PHYSICS STEP</small><strong>60 <em>Hz</em></strong>
        </div>
        <div><small>CAMERA MODE</small><strong id="cameraMode">Free-fly</strong></div>
      </section>
      <footer>
        <span>STRATA &nbsp;/&nbsp; PROCEDURAL SYSTEMS</span
        ><span id="notice" role="status">Local simulation</span>
      </footer>
    </main>
    <dialog id="help">
      <div class="sectiontitle">
        <h2>Field guide</h2>
        <button id="closeGuide" aria-label="Close guide">×</button>
      </div>
      <p>
        Explore the alpine basin in first-person or survey it from above. Click the landscape to
        capture your mouse.
      </p>
      <dl>
        <dt>WASD / Arrows</dt>
        <dd>Move</dd>
        <dt>Mouse</dt>
        <dd>Look around</dd>
        <dt>Shift / Space</dt>
        <dd>Sprint / jump</dd>
        <dt>Space / C</dt>
        <dd>Ascend / descend in fly mode</dd>
        <dt>F / Esc</dt>
        <dd>Switch camera / release mouse</dd>
      </dl>
      <p>
        Edit a seed and press Enter to rebuild that layer. Use the timeline to revisit a world
        epoch. Spawn objects and inspect collisions in the Physics tab.
      </p>
    </dialog>
    <script type="module" src="./src/main.js"></script>
  </body>
</html>
```

### `package.json`

```json
{
  "name": "strata-field-engine",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "node tests/determinism.test.js"
  }
}
```

### `styles/ui.css`

```css
:root {
  color-scheme: dark;
  --bg: #131614;
  --panel: #1d211e;
  --line: #363c36;
  --ink: #f1f0e8;
  --muted: #a0a69b;
  --amber: #efad62;
  --mono: "IBM Plex Mono", ui-monospace, Menlo, monospace;
  font:
    14px "Inter",
    -apple-system,
    BlinkMacSystemFont,
    "Segoe UI",
    sans-serif;
  color: var(--ink);
  background: var(--bg);
}
* {
  box-sizing: border-box;
}
body {
  margin: 0;
}
button,
input {
  font: inherit;
}
button {
  cursor: pointer;
  color: inherit;
  background: transparent;
  border: 0;
  border-radius: 5px;
}
button:focus-visible,
input:focus-visible {
  outline: 2px solid var(--amber);
  outline-offset: 3px;
}
button:hover {
  filter: brightness(1.17);
}
button:disabled {
  opacity: 0.45;
  cursor: default;
}
header {
  height: 68px;
  padding: 0 3.3vw;
  display: flex;
  align-items: center;
  border-bottom: 1px solid var(--line);
  gap: 5vw;
  background: #181b18;
}
.brand {
  display: flex;
  align-items: center;
  font-size: 25px;
  font-weight: 700;
  letter-spacing: -1.5px;
  gap: 9px;
}
.brand svg {
  width: 34px;
  fill: none;
  stroke: var(--amber);
  stroke-width: 2.5;
  stroke-linejoin: round;
}
.brandline {
  width: 1px;
  height: 19px;
  background: var(--line);
  margin: 0 3px;
}
.brand small,
.micro,
.online,
.eyebrow,
.sceneindex,
.metrics small,
footer,
.rangelabel,
.sectiontitle > span,
.sectiontitle output {
  font: 10px var(--mono);
  letter-spacing: 1.2px;
}
.brand small {
  font-size: 10px;
  color: var(--muted);
  letter-spacing: 2px;
}
nav {
  display: flex;
  height: 100%;
  gap: 25px;
}
nav button {
  border-radius: 0;
  font-size: 13px;
  color: var(--muted);
  padding: 3px 1px 0;
}
nav .active {
  color: var(--ink);
  border-bottom: 2px solid var(--amber);
}
nav span {
  margin-left: 4px;
}
.online {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-left: auto;
  letter-spacing: 0.3px;
  color: #bcc9b8;
}
.online i,
.micro i,
.metrics i {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #97ba89;
}
.online i {
  box-shadow: 0 0 0 4px #829b7020;
}
main {
  max-width: 1820px;
  margin: auto;
  padding: clamp(22px, 3vw, 45px) 3.3vw 0;
}
.pagehead,
.cardhead,
.sectiontitle,
.viewportfoot,
.rangelabel,
footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.pagehead {
  margin-bottom: 23px;
}
.eyebrow {
  color: var(--amber);
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 9px;
  letter-spacing: 1.9px;
}
.eyebrow b {
  width: 16px;
  height: 2px;
  background: var(--amber);
}
h1 {
  font-size: clamp(32px, 3.1vw, 49px);
  letter-spacing: -2px;
  font-weight: 550;
  margin: 7px 0 0;
  line-height: 1.03;
}
h1 span {
  color: var(--amber);
}
.primary {
  background: var(--amber);
  color: #231c14;
  padding: 11px 16px;
  font-weight: 650;
  font-size: 12px;
  display: flex;
  align-items: center;
  gap: 7px;
}
.primary span {
  font-size: 19px;
  line-height: 15px;
}
.dashboard {
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(285px, 24vw, 365px);
  gap: 15px;
  align-items: stretch;
}
.card {
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 9px;
  overflow: hidden;
}
.scene {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.cardhead {
  height: 49px;
  padding: 0 17px;
  border-bottom: 1px solid var(--line);
  flex: none;
}
h2 {
  font-size: 14px;
  letter-spacing: -0.25px;
  margin: 0;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 8px;
}
.frameicon,
.sliders {
  color: var(--muted);
  font-size: 21px;
  font-weight: 400;
}
.micro {
  display: flex;
  align-items: center;
  gap: 7px;
  color: var(--muted);
  font-size: 9px;
}
.micro i {
  width: 5px;
  height: 5px;
}
.viewport {
  position: relative;
  flex: 1;
  min-height: 405px;
  background: #6c8278;
  isolation: isolate;
}
.viewport:after {
  content: "";
  pointer-events: none;
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, #13231d50, transparent 25%, transparent 77%, #0e191868);
}
canvas {
  position: absolute;
  width: 100%;
  height: 100%;
  display: block;
  outline: none;
}
.scenehead,
.viewportfoot,
.compass,
#crosshair,
#loading {
  position: absolute;
  z-index: 1;
}
.scenehead {
  top: 22px;
  left: 22px;
  text-shadow: 0 1px 8px #263b35;
}
.sceneindex {
  font-size: 9px;
  letter-spacing: 1.9px;
  color: #fff;
}
.scenehead h3 {
  font-size: clamp(22px, 2vw, 33px);
  font-weight: 520;
  margin: 5px 0;
  letter-spacing: -1px;
}
.compass {
  right: 19px;
  top: 21px;
  width: 43px;
  height: 43px;
  border: 1px solid #ebf1e780;
  border-radius: 50%;
  display: grid;
  place-content: center;
  text-align: center;
  color: white;
  background: #1c332d33;
}
.compass span {
  font-size: 12px;
  line-height: 13px;
  color: #ffe1ae;
}
.compass strong {
  font: 9px var(--mono);
}
.viewportfoot {
  bottom: 18px;
  left: 20px;
  right: 20px;
  gap: 10px;
}
.viewportfoot button,
.viewportfoot > span {
  background: #18231fe8;
  border: 1px solid #8d9a8566;
  box-shadow: 0 2px 8px #15221d30;
  color: #f4f4e9;
}
.viewportfoot button {
  font-size: 12px;
  padding: 8px 12px;
}
.viewportfoot > span {
  border-radius: 4px;
  padding: 6px 8px;
  font: 9px var(--mono);
}
.scenefooter {
  display: flex;
  align-items: center;
  gap: 20px;
  height: 43px;
  padding: 0 16px;
  color: var(--muted);
  font-size: 10px;
}
.scenefooter > div {
  display: flex;
  align-items: center;
  gap: 3px;
}
.tinykey {
  display: inline-block;
  padding: 2px 4px;
  font: 9px var(--mono);
  border: 1px solid #4d554c;
  border-radius: 3px;
  color: #c3c9bc;
}
.tinykey:last-of-type {
  margin-right: 3px;
}
#crosshair {
  display: none;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  color: white;
  text-shadow: 0 1px 2px black;
  font: 20px var(--mono);
}
.locked #crosshair {
  display: block;
}
.locked .viewportfoot button {
  visibility: hidden;
}
#loading {
  inset: 0;
  display: grid;
  place-content: center;
  background: #27372f;
  color: #eee;
  font: 13px var(--mono);
  padding: 20px;
}
#loading[hidden],
[hidden] {
  display: none !important;
}
.inspector {
  display: flex;
  flex-direction: column;
}
.tabs {
  display: flex;
  padding: 4px;
  background: #141815;
  border: 1px solid #303630;
  border-radius: 6px;
  gap: 3px;
  margin: 15px 16px 0;
}
.tabs button {
  flex: 1;
  padding: 7px;
  font-size: 12px;
  color: var(--muted);
}
.tabs button[aria-pressed="true"] {
  background: #363d34;
  color: var(--ink);
  box-shadow: 0 1px 3px #10130f;
}
.pane,
.epoch {
  padding: 17px 17px 15px;
}
.pane {
  flex: 1;
}
.sectiontitle {
  margin-bottom: 13px;
}
h4 {
  font-size: 13px;
  margin: 0;
  font-weight: 600;
}
.sectiontitle > span {
  color: var(--muted);
  background: #2d332d;
  border: 1px solid var(--line);
  border-radius: 4px;
  padding: 2px 5px;
  font-size: 9px;
}
.layer {
  display: grid;
  grid-template-columns: 32px 1fr auto;
  gap: 10px;
  align-items: center;
  padding: 10px 0;
  border-bottom: 1px solid #343a32;
}
.layer:last-child {
  border: 0;
  padding-bottom: 3px;
}
.layer:first-child {
  padding-top: 2px;
}
.layericon {
  width: 32px;
  height: 32px;
  display: grid;
  place-items: center;
  border-radius: 6px;
  background: var(--wash);
  color: var(--tone);
}
.layericon svg {
  width: 20px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.5;
}
.layer strong {
  display: block;
  font-size: 12px;
  font-weight: 560;
}
.layer small {
  display: block;
  font: 9px var(--mono);
  color: var(--muted);
  margin-top: 4px;
}
.layer input {
  background: #171b17;
  border: 1px solid #40473d;
  color: #d0d3c7;
  border-radius: 5px;
  width: 64px;
  text-align: center;
  padding: 6px;
  font: 11px var(--mono);
}
.epoch {
  border-top: 1px solid var(--line);
}
.sectiontitle output {
  color: var(--amber);
  letter-spacing: 0.7px;
  background: #393026;
  padding: 4px 6px;
  border-radius: 3px;
}
.epoch input {
  width: 100%;
  margin: 5px 0;
  height: 4px;
  accent-color: var(--amber);
}
.rangelabel {
  color: var(--muted);
  font-size: 8px;
  margin: 5px 0 13px;
}
.pair {
  display: flex;
  gap: 7px;
}
.pair button,
.wide,
.rowlabel {
  font-size: 11px;
}
.pair button,
.wide {
  background: #292e28;
  border: 1px solid #42493f;
  padding: 7px 6px;
  flex: 1;
}
.rowlabel {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 15px 0;
  border-bottom: 1px solid var(--line);
}
input {
  accent-color: var(--amber);
}
.rowlabel input[type="range"] {
  width: 80px;
}
.wide {
  width: 100%;
  margin-top: 12px;
}
.metrics {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  margin-top: 15px;
  padding: 17px 1px;
}
.metrics > div {
  border-left: 1px solid var(--line);
  padding: 0 1.7vw;
}
.metrics > div:first-child {
  border: 0;
}
.metrics small {
  font-size: 9px;
  color: var(--muted);
}
.metrics strong {
  display: flex;
  align-items: center;
  gap: 6px;
  font: 500 18px var(--mono);
  margin-top: 6px;
  letter-spacing: -0.8px;
}
.metrics em {
  font: 11px var(--mono);
  color: var(--muted);
  letter-spacing: 0;
}
footer {
  padding: 17px 0;
  color: #878f83;
  font-size: 8px;
}
dialog {
  max-width: 440px;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: var(--panel);
  color: var(--ink);
  padding: 22px;
}
dialog::backdrop {
  background: #0008;
}
dialog p,
dl {
  font-size: 13px;
  line-height: 1.65;
  color: #c4cbbc;
}
dl {
  display: grid;
  grid-template-columns: 1fr 1fr;
}
dd {
  margin: 0;
}
dialog button {
  font-size: 22px;
}
@media (min-height: 850px) and (min-width: 850px) {
  .viewport {
    min-height: 52vh;
  }
}
@media (max-width: 850px) {
  .dashboard {
    grid-template-columns: minmax(0, 1fr) 260px;
  }
  .scenefooter {
    gap: 8px;
    padding: 0 8px;
  }
  .viewportfoot > span {
    display: none;
  }
  .layer {
    gap: 6px;
  }
  .metrics strong {
    font-size: 15px;
  }
}
@media (max-width: 680px) {
  header {
    height: 55px;
    gap: 20px;
  }
  .brandline,
  .brand small,
  .online {
    display: none;
  }
  nav {
    margin-left: auto;
    gap: 13px;
  }
  .dashboard {
    grid-template-columns: 1fr;
  }
  .viewport {
    min-height: 330px;
  }
  .primary {
    padding: 9px;
    font-size: 11px;
  }
  .pagehead {
    margin-bottom: 16px;
  }
  .metrics {
    grid-template-columns: repeat(3, 1fr);
    gap: 14px;
  }
  .metrics > div {
    border: 0;
  }
  .inspector .cardhead {
    height: 42px;
  }
  footer {
    gap: 10px;
  }
  .metrics small {
    font-size: 8px;
  }
}

#lookHint {
  position: absolute;
  z-index: 2;
  bottom: 65px;
  left: 50%;
  transform: translateX(-50%);
  width: max-content;
  max-width: 90%;
  text-align: center;
  background: #18231fe8;
  padding: 7px 12px;
  border-radius: 5px;
  font-size: 12px;
  pointer-events: none;
}
#crosshair,
.scenehead,
.compass {
  pointer-events: none;
}
.world-seed {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 14px;
  font-size: 12px;
}
.world-seed input,
.layer input {
  width: 85px;
}
.world-seed input {
  border: 1px solid var(--line);
  border-radius: 5px;
  padding: 6px;
  background: #171b17;
  color: var(--ink);
  font: 11px var(--mono);
  text-align: center;
}
```

### `src/core/seedRouter.js`

```javascript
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
```

### `src/core/worldState.js`

```javascript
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
```

### `src/main.js`

```javascript
import { SeedRouter } from "./core/seedRouter.js";
import { WorldState, randomizeSeeds } from "./core/worldState.js";
import { Compositor } from "./pcg/compositor.js";
import { TemporalEngine } from "./pcg/temporalEngine.js";
import { Renderer } from "./webgl/renderer.js";
import { Camera } from "./webgl/camera.js";
import { CollisionWorld } from "./physics/collisionWorld.js";
import { PhysicsEngine } from "./physics/physicsEngine.js";
import { RigidBody } from "./physics/rigidBody.js";
import { FirstPersonController } from "./player/firstPersonController.js";
import { bindControls, byId } from "./ui/controls.js";

/** Assemble the simulation and drive its independent render and physics clocks. */
function start() {
  const world = new WorldState(),
    clock = new TemporalEngine(),
    compositor = new Compositor(world, clock);
  const canvas = byId("view"),
    renderer = new Renderer(canvas, world),
    camera = new Camera();
  const collision = new CollisionWorld(world),
    physics = new PhysicsEngine(collision);
  compositor.refresh();
  let hintTimer;
  const mode = (message) => {
    clearTimeout(hintTimer);
    const hint = byId("lookHint");
    hint.hidden = controller.locked;
    hintTimer = setTimeout(() => {
      hint.hidden = true;
    }, 5000);
    byId("cameraMode").textContent = controller.fly ? "Free-fly" : "First-person";
    byId("mode").textContent = controller.fly ? "Switch to first-person" : "Switch to free-fly";
    byId("explore").textContent = controller.fly
      ? "◎   Enter first-person"
      : "◎   Resume exploration";
    if (message) byId("notice").textContent = message;
  };
  const controller = new FirstPersonController(canvas, camera, physics, world, mode);
  mode();
  function regenerate() {
    const next = randomizeSeeds(compositor.router.worldSeed, compositor.seeds);
    compositor.router = new SeedRouter(next.worldSeed);
    compositor.seeds = next.layers;
    refresh(true);
    physics.accumulator = 0;
    controller.home();
    mode();
  }
  function refresh(force = false) {
    const count = compositor.refresh(force);
    byId("notice").textContent = count + " chunks updated";
    if (force) physics.bodies.splice(1);
    if (!force && collision.field(...controller.body.p) < 0) controller.home();
  }
  function spawn(shape) {
    const forward = camera.forward,
      p = camera.p.map((v, i) => v + forward[i] * 2);
    const b = new RigidBody(shape, p);
    b.v = forward.map((v) => v * 6);
    physics.bodies.push(b);
    byId("notice").textContent = (shape === "box" ? "Box" : "Sphere") + " spawned";
  }
  const telemetry = bindControls({
    compositor,
    clock,
    controller,
    renderer,
    physics,
    spawn,
    regenerate,
    refresh,
  });
  byId("loading").hidden = true;
  let last = performance.now(),
    elapsed = 0,
    frames = 0;
  function frame(now) {
    const dt = (now - last) / 1000;
    last = now;
    controller.update(Math.min(dt, 0.2));
    physics.advance(dt, (fixedDt) => controller.fixedUpdate(fixedDt));
    if (!controller.fly) camera.sync(controller.body);
    renderer.render(camera, physics.bodies.slice(1), controller.body);
    elapsed += dt;
    frames++;
    if (elapsed > 0.35) {
      telemetry(frames / elapsed);
      elapsed = 0;
      frames = 0;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(() => {
  try {
    start();
  } catch (error) {
    byId("loading").textContent = error.message;
    console.error(error);
  }
});
```

### `src/mesh/chunkMesher.js`

```javascript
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
```

### `src/mesh/marchingCubes.js`

```javascript
// Corner numbering follows two horizontal rings. Each face lists its boundary cyclically.
const corners = [
  [0, 0, 0],
  [1, 0, 0],
  [1, 0, 1],
  [0, 0, 1],
  [0, 1, 0],
  [1, 1, 0],
  [1, 1, 1],
  [0, 1, 1],
];
const edges = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 0],
  [4, 5],
  [5, 6],
  [6, 7],
  [7, 4],
  [0, 4],
  [1, 5],
  [2, 6],
  [3, 7],
];
const faces = [
  [0, 1, 2, 3],
  [4, 5, 6, 7],
  [0, 9, 4, 8],
  [1, 10, 5, 9],
  [2, 11, 6, 10],
  [3, 8, 7, 11],
];
/** Face-contour Marching Cubes. Resolve alternating face signs using the face centre. */
export function marchCube(values, origin, scale, emit) {
  const points = [],
    links = [];
  for (let e = 0; e < 12; e++) {
    const [a, b] = edges[e];
    if (values[a] < 0 === values[b] < 0) continue;
    const t = values[a] / (values[a] - values[b]);
    points[e] = corners[a].map((v, i) => origin[i] + scale * (v + (corners[b][i] - v) * t));
    links[e] = [];
  }
  function connect(a, b) {
    links[a].push(b);
    links[b].push(a);
  }
  for (const face of faces) {
    const active = face.filter((e) => points[e]);
    if (active.length === 2) connect(...active);
    if (active.length === 4) {
      const verts = face.map((e, i) => edges[e].find((c) => edges[face[(i + 3) % 4]].includes(c)));
      const center = verts.reduce((s, c) => s + values[c], 0) / 4;
      const shift = values[verts[0]] < 0 === center < 0 ? 0 : 1;
      connect(face[shift], face[shift + 1]);
      connect(face[(shift + 2) % 4], face[(shift + 3) % 4]);
    }
  }
  const seen = new Set();
  for (let start = 0; start < 12; start++) {
    if (!points[start] || seen.has(start)) continue;
    const loop = [];
    let current = start,
      previous = -1;
    do {
      seen.add(current);
      loop.push(points[current]);
      const next = links[current].find((e) => e !== previous);
      previous = current;
      current = next;
    } while (current !== start);
    // The crossed edge points towards air, fixing the winding of the entire polygon.
    const [a, b] = edges[start],
      sign = Math.sign(values[b] - values[a]);
    const outward = corners[b].map((v, i) => (v - corners[a][i]) * sign);
    const center = [0, 1, 2].map((i) => loop.reduce((s, p) => s + p[i], 0) / loop.length);
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i],
        b = loop[(i + 1) % loop.length];
      const uvw = center.map((c, k) => ((a[k] + b[k] + c) / 3 - origin[k]) / scale);
      // Orient against the local trilinear gradient, including concave cave ceilings.
      const gradient = [0, 0, 0];
      for (let v = 0; v < 8; v++) {
        const factors = corners[v].map((bit, k) => (bit ? uvw[k] : 1 - uvw[k]));
        for (let axis = 0; axis < 3; axis++)
          gradient[axis] +=
            values[v] *
            (2 * corners[v][axis] - 1) *
            factors[(axis + 1) % 3] *
            factors[(axis + 2) % 3];
      }
      emit(a, b, center, Math.hypot(...gradient) > 1e-8 ? gradient : outward);
    }
  }
}
```

### `src/mesh/primitives.js`

```javascript
/** Append a flat-shaded triangle as interleaved position, normal, linear display colour. */
export function triangle(out, a, b, c, color, outward) {
  const x = b.map((v, i) => v - a[i]),
    y = c.map((v, i) => v - a[i]);
  let n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
  const length = Math.hypot(...n);
  if (length < 1e-8) return;
  const sign = outward && n.reduce((s, v, i) => s + v * outward[i], 0) < 0 ? -1 : 1;
  n = n.map((v) => (sign * v) / length);
  for (const p of [a, b, c]) {
    const tint = typeof color === "function" ? color(n, p) : color;
    out.push(...p, ...n, ...tint);
  }
}

/** Axis-aligned solid with independent face normals. */
export function box(out, p, half, color) {
  const vertices = Array.from({ length: 8 }, (_, i) =>
    p.map((v, j) => v + ((i >> j) & 1 ? 1 : -1) * half[j]),
  );
  for (const face of [
    [0, 4, 6, 2],
    [1, 3, 7, 5],
    [0, 1, 5, 4],
    [2, 6, 7, 3],
    [0, 2, 3, 1],
    [4, 5, 7, 6],
  ]) {
    const [a, b, c, d] = face.map((i) => vertices[i]);
    const normal = a.map((v, i) => (v + c[i]) * 0.5 - p[i]);
    triangle(out, a, b, c, color, normal);
    triangle(out, a, c, d, color, normal);
  }
}

/** Polygonal conifer crown or lathed sphere band. */
export function ringBand(out, p, y0, r0, y1, r1, sides, color, angle = 0) {
  const point = (i, r, y) => [
    p[0] + r * Math.cos(angle + (i * 2 * Math.PI) / sides),
    p[1] + y,
    p[2] + r * Math.sin(angle + (i * 2 * Math.PI) / sides),
  ];
  for (let i = 0; i < sides; i++) {
    const a = point(i, r0, y0),
      b = point(i + 1, r0, y0),
      c = point(i + 1, r1, y1),
      d = point(i, r1, y1);
    triangle(out, a, c, b, color);
    triangle(out, a, d, c, color);
  }
}
```

### `src/pcg/biomeGenerator.js`

```javascript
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
```

### `src/pcg/caveGenerator.js`

```javascript
import { CELLS, LEVELS, FLOOR, SPACING, SIZE } from "../core/worldState.js";
import { randomStream } from "../core/seedRouter.js";
import { noise } from "./noise.js";
const width = CELLS + 1;
export const gridIndex = (i, j, k) => (j * width + k) * width + i;

/** Subtract a sinuous rock tunnel from each eligible hillside, positive density in air. */
export function caveGenerator(seed, heights, cx, cz) {
  const grid = new Float32Array(width * width * (LEVELS + 1));
  const random = randomStream(seed),
    phase = random() * 6.28;
  const tunnelHeight = heights[8 * width + 8] - 3.4;
  for (let k = 0; k < width; k++)
    for (let i = 0; i < width; i++) {
      const h = heights[k * width + i],
        x = i * SPACING,
        z = k * SPACING;
      const edge = Math.min(x, z, SIZE - x, SIZE - z);
      const radius = Math.min(3.8, edge * 0.65);
      const centerZ = 16 + 5 * Math.sin(x * 0.16 + phase);
      for (let j = 0; j <= LEVELS; j++) {
        const y = FLOOR + j * SPACING;
        let density = y - h;
        if (h > 10 && edge > 0 && y > tunnelHeight - 6 && y < tunnelHeight + 7) {
          const rough = 0.55 * noise(seed, x * 0.24, y * 0.25, z * 0.24);
          const carve = radius - Math.hypot(z - centerZ, (y - tunnelHeight) * 0.86) + rough;
          // Cap the subtraction at the tile boundary to preserve the original boundary field.
          density = Math.max(density, Math.min(carve, edge - 1));
        }
        grid[gridIndex(i, j, k)] = density;
      }
    }
  return grid;
}
```

### `src/pcg/compositor.js`

```javascript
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
```

### `src/pcg/floraScatter.js`

```javascript
import { mix } from "../core/seedRouter.js";
import { SIZE } from "../core/worldState.js";
import { heightAt } from "./terrainGenerator.js";
import { maskIndex } from "./structureGenerator.js";
import { biomeAt } from "./biomeGenerator.js";

/** Priority-thinned Poisson disk candidates. A half-radius border reserves inter-tile clearance. */
export function floraScatter(seed, heights, mask, cx, cz, climate) {
  const points = [],
    trees = [];
  for (let i = 0; i < 165; i++) {
    const rank = mix(seed + i * 3);
    points.push({
      x: 1.6 + (mix(seed + i * 3 + 1) / 2 ** 32) * (SIZE - 3.2),
      z: 1.6 + (mix(seed + i * 3 + 2) / 2 ** 32) * (SIZE - 3.2),
      rank,
    });
  }
  points.sort((a, b) => a.rank - b.rank);
  for (const { x, z, rank } of points) {
    const y = heightAt(heights, x, z),
      wx = cx * SIZE + x,
      wz = cz * SIZE + z;
    const slope = Math.hypot(
      heightAt(heights, x + 0.5, z) - heightAt(heights, x - 0.5, z),
      heightAt(heights, x, z + 0.5) - heightAt(heights, x, z - 0.5),
    );
    const weights = biomeAt(climate, x, z);
    // Weight species by both climate coverage and local recruitment density.
    const probabilities = weights.map((weight, i) => weight * [0.93, 0.09, 0.19, 0.055][i]);
    let roll = mix(rank ^ 0xa6926bc1) / 2 ** 32;
    const species = probabilities.findIndex((probability) => (roll -= probability) < 0);
    if (species < 0 || slope > 0.86 || y > 30 || Math.hypot(wx, wz) < 4) continue;
    const kind = ["pine", "cactus", "spruce", "scrub"][species];
    if (
      [
        [-1, -1],
        [-1, 1],
        [1, -1],
        [1, 1],
        [0, 0],
      ].some(([dx, dz]) => mask[maskIndex(x + dx, z + dz)])
    )
      continue;
    if (trees.some((t) => Math.hypot(wx - t.p[0], wz - t.p[2]) < 3.2)) continue;
    trees.push({
      p: [wx, y, wz],
      kind,
      height: [1, 0.49, 0.64, 0.22][species] * (2.4 + (mix(rank) / 2 ** 32) * 4.6),
      tone: (rank % 100) / 100,
    });
  }
  return trees;
}
```

### `src/pcg/noise.js`

```javascript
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
```

### `src/pcg/structureGenerator.js`

```javascript
import { SIZE, CELLS, SPACING } from "../core/worldState.js";
import { randomStream } from "../core/seedRouter.js";
import { heightAt } from "./terrainGenerator.js";
export const ROAD = 1,
  RUIN = 2;
export const maskIndex = (x, z) =>
  Math.min(CELLS - 1, Math.max(0, Math.floor(z / SPACING))) * CELLS +
  Math.min(CELLS - 1, Math.max(0, Math.floor(x / SPACING)));

/** Rasterize a continuous winding road and recursively partition a ruin footprint. */
export function structureGenerator(seed, roadSeed, heights, cx, cz) {
  const random = randomStream(seed),
    mask = new Uint8Array(CELLS * CELLS),
    boxes = [],
    path = [];
  const roadZ = (x) =>
    9 * Math.sin(x * 0.045 + (roadSeed % 61) * 0.1) + 5 * Math.sin(x * 0.074) + 4;
  function markRoad(x, z) {
    path.push([x, z]);
    for (let k = 0; k < CELLS; k++)
      for (let i = 0; i < CELLS; i++) {
        if (Math.hypot(i * 2 + 1 - x, k * 2 + 1 - z) < 2) mask[k * CELLS + i] |= ROAD;
      }
  }
  // Cubic Hermite segments share endpoint positions and finite-difference tangents.
  function spline(t) {
    const a = Math.floor(t / 16) * 16,
      u = (t - a) / 16,
      b = a + 16;
    const tangent = (x) => (roadZ(x + 0.5) - roadZ(x - 0.5)) * 16;
    return (
      (2 * u ** 3 - 3 * u * u + 1) * roadZ(a) +
      (u ** 3 - 2 * u * u + u) * tangent(a) +
      (-2 * u ** 3 + 3 * u * u) * roadZ(b) +
      (u ** 3 - u * u) * tangent(b)
    );
  }
  for (let x = -2; x <= SIZE + 2; x += 0.75) markRoad(x, spline(cx * SIZE + x) - cz * SIZE);
  const px = 11 + random() * 9,
    pz = 11 + random() * 9;
  const altitude = heightAt(heights, px, pz);
  const target = spline(cx * SIZE + px) - cz * SIZE;
  if (altitude < 19 && Math.abs(target - pz) < 28 && random() < 0.78) {
    for (let t = 0; t <= 1; t += 0.03)
      markRoad(px + 2 * Math.sin(Math.PI * t), pz + (target - pz) * t);
    function wall(x, z, w, d) {
      const y = heightAt(heights, x, z),
        h = 1.7 + random() * 2;
      boxes.push({
        p: [cx * SIZE + x, y + h / 2 - 0.45, cz * SIZE + z],
        half: [w / 2, h / 2 + 0.45, d / 2],
      });
      for (let i = Math.floor((x - w / 2 - 1) / 2); i <= Math.floor((x + w / 2 + 1) / 2); i++)
        for (let k = Math.floor((z - d / 2 - 1) / 2); k <= Math.floor((z + d / 2 + 1) / 2); k++)
          mask[maskIndex(i * 2, k * 2)] |= RUIN;
    }
    function partition(x, z, w, d, depth) {
      if (depth === 0) {
        wall(x, z - d / 2, w - 0.3, 1);
        wall(x - w / 2, z, 1, d - 0.3);
        return;
      }
      const left = w * (0.42 + 0.16 * random());
      partition(x - (w - left) / 2, z, left, d, depth - 1);
      partition(x + left / 2, z, w - left, d * 0.8, depth - 1);
    }
    partition(px, pz, 10, 6, 1);
  }
  return { mask, boxes, path };
}
```

### `src/pcg/temporalEngine.js`

```javascript
import { mix } from "../core/seedRouter.js";
/** Absolute-time layer clocks. Staggered cohorts localize each epoch transition. */
export class TemporalEngine {
  constructor() {
    this.time = 0;
  }
  jump(time) {
    this.time = Math.max(0, Math.min(999, Math.floor(time)));
  }
  step(dt) {
    this.jump(this.time + dt);
  }
  epoch(layer, cx, cz) {
    const period = { terrain: 0, erosion: 53, caves: 37, structures: 23, flora: 9 }[layer];
    if (!period) return 0;
    const cohort = mix(Math.imul(cx, 1973) ^ Math.imul(cz, 9277)) % period;
    return Math.floor((this.time + cohort) / period);
  }
}
```

### `src/pcg/terrainGenerator.js`

```javascript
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
```

### `src/pcg/thermalErosion.js`

```javascript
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
```

### `src/physics/collisionWorld.js`

```javascript
import { CELLS, LEVELS, SPACING, SIZE, FLOOR, LIMIT, keyOf } from "../core/worldState.js";
import { gridIndex } from "../pcg/caveGenerator.js";
import { lerp } from "../pcg/noise.js";
import { contact } from "./contacts.js";

/** World-space trilinear field lookup and projected contact generation. */
export class CollisionWorld {
  constructor(world) {
    this.world = world;
    this.statics = new Map();
    const rebuild = (chunk, geometry, objects) => {
      if (!objects) return;
      const boxes = chunk.placement.boxes.map((b) => ({ ...b, shape: "box" }));
      for (const tree of chunk.trees)
        boxes.push({
          shape: "box",
          p: [tree.p[0], tree.p[1] + tree.height * 0.3, tree.p[2]],
          half: [0.13, tree.height * 0.3, 0.13],
        });
      this.statics.set(keyOf(chunk.cx, chunk.cz), boxes);
    };
    world.listeners.add(rebuild);
    for (const chunk of world.chunks.values()) rebuild(chunk, true, true);
  }
  field(x, y, z) {
    const c = this.world.at(x, z);
    if (!c) return 100;
    const u = (x - c.cx * SIZE) / SPACING,
      w = (z - c.cz * SIZE) / SPACING,
      v = (y - FLOOR) / SPACING;
    const i = Math.min(CELLS - 1, Math.floor(u)),
      k = Math.min(CELLS - 1, Math.floor(w));
    const j = Math.max(0, Math.min(LEVELS - 1, Math.floor(v)));
    const plane = (h) =>
      lerp(
        lerp(c.grid[gridIndex(i, h, k)], c.grid[gridIndex(i + 1, h, k)], u - i),
        lerp(c.grid[gridIndex(i, h, k + 1)], c.grid[gridIndex(i + 1, h, k + 1)], u - i),
        w - k,
      );
    return lerp(plane(j), plane(j + 1), v - j);
  }
  contacts(body) {
    const result = [],
      [x, y, z] = body.p,
      h = body.half;
    const probe = (px, py, pz, r) => {
      const f = this.field(px, py, pz);
      if (f > r * 5 + 0.1) return;
      const e = 0.035;
      const grad = [
        this.field(px + e, py, pz) - this.field(px - e, py, pz),
        this.field(px, py + e, pz) - this.field(px, py - e, pz),
        this.field(px, py, pz + e) - this.field(px, py, pz - e),
      ].map((v) => v / (2 * e));
      const length = Math.hypot(...grad),
        depth = r - f / Math.max(0.25, length);
      if (depth > 0)
        result.push({ depth, n: length > 0.01 ? grad.map((v) => v / length) : [0, 1, 0] });
    };
    if (body.shape === "box") {
      for (const dx of [-h[0], 0, h[0]])
        for (const dz of [-h[2], 0, h[2]]) {
          probe(x + dx, y - h[1], z + dz, 0);
          probe(x + dx, y + h[1], z + dz, 0);
          if (dx || dz) probe(x + dx, y, z + dz, 0);
        }
    } else {
      probe(x, y - body.segment, z, body.radius);
      if (body.segment) {
        probe(x, y, z, body.radius);
        probe(x, y + body.segment, z, body.radius);
      }
    }
    for (let cx = Math.floor((x - h[0]) / SIZE); cx <= Math.floor((x + h[0]) / SIZE); cx++)
      for (let cz = Math.floor((z - h[2]) / SIZE); cz <= Math.floor((z + h[2]) / SIZE); cz++)
        for (const box of this.statics.get(keyOf(cx, cz)) || []) {
          if (
            Math.abs(box.p[0] - x) > box.half[0] + h[0] ||
            Math.abs(box.p[2] - z) > box.half[2] + h[2]
          )
            continue;
          const hit = contact(body, box);
          if (hit) result.push(hit);
        }
    for (const axis of [0, 2]) {
      const depth = Math.abs(body.p[axis]) + h[axis] - LIMIT + 0.15;
      if (depth > 0) {
        const n = [0, 0, 0];
        n[axis] = -Math.sign(body.p[axis]);
        result.push({ n, depth });
      }
    }
    return result.sort((a, b) => b.depth - a.depth);
  }
}
```

### `src/physics/contacts.js`

```javascript
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** Narrowphase contact normal points from B into A. Capsules use their closest axial point. */
export function contact(a, b) {
  if (a.shape === "box" && b.shape !== "box") {
    const result = contact(b, a);
    if (result) result.n = result.n.map((v) => -v);
    return result;
  }
  const delta = a.p.map((v, i) => v - b.p[i]);
  if (a.shape === "box" && b.shape === "box") {
    const depth = delta.map((d, i) => a.half[i] + b.half[i] - Math.abs(d));
    const minimum = Math.min(...depth),
      axis = depth.indexOf(minimum),
      n = [0, 0, 0];
    n[axis] = Math.sign(delta[axis]) || 1;
    return minimum > 0 ? { n, depth: minimum } : null;
  }
  if (b.shape === "box") {
    const ext = [b.half[0], b.half[1] + a.segment, b.half[2]];
    const closest = delta.map((v, i) => clamp(v, -ext[i], ext[i]));
    const offset = delta.map((v, i) => v - closest[i]),
      length = Math.hypot(...offset);
    if (length > 0)
      return length < a.radius
        ? { n: offset.map((v) => v / length), depth: a.radius - length }
        : null;
    const gaps = ext.map((v, i) => v - Math.abs(delta[i]));
    const axis = gaps.indexOf(Math.min(...gaps)),
      n = [0, 0, 0];
    n[axis] = Math.sign(delta[axis]) || 1;
    return { n, depth: a.radius + gaps[axis] };
  }
  const span = a.segment + b.segment;
  delta[1] -= clamp(delta[1], -span, span);
  const length = Math.hypot(...delta),
    depth = a.radius + b.radius - length;
  return depth > 0 ? { n: length ? delta.map((v) => v / length) : [1, 0, 0], depth } : null;
}
```

### `src/physics/physicsEngine.js`

```javascript
import { broadphasePairs } from "./spatialHash.js";
import { solve } from "./solver.js";
import { contact } from "./contacts.js";
export const DT = 1 / 60;
/** Fixed-step dynamics with bounded catch-up and iterative contact projection. */
export class PhysicsEngine {
  constructor(collision) {
    this.collision = collision;
    this.bodies = [];
    this.accumulator = 0;
  }
  advance(seconds, beforeStep = () => {}) {
    this.accumulator += Math.min(seconds, 0.2);
    while (this.accumulator >= DT) {
      beforeStep(DT);
      this.step();
      this.accumulator -= DT;
    }
  }
  step() {
    for (const body of this.bodies) {
      if (!body.inverseMass) continue;
      body.grounded = false;
      for (let i = 0; i < 3; i++) {
        body.v[i] += (body.acceleration[i] - (i === 1 ? 9.81 : 0)) * DT;
        body.v[i] *= Math.exp(-body.damping * DT);
        body.p[i] += body.v[i] * DT;
      }
    }
    for (let pass = 0; pass < 4; pass++) {
      for (const body of this.bodies) {
        if (!body.inverseMass) continue;
        const hit = this.collision.contacts(body)[0];
        if (hit) solve(body, null, hit);
      }
      for (const [a, b] of broadphasePairs(this.bodies)) {
        const hit = contact(a, b);
        if (hit) solve(a, b, hit);
      }
    }
  }
}
```

### `src/physics/rigidBody.js`

```javascript
/** Translational rigid body. Capsules are upright and boxes remain axis aligned. */
export class RigidBody {
  constructor(shape, p, { radius = 0.55, segment = 0.48, half = [0.6, 0.6, 0.6], mass = 1 } = {}) {
    this.shape = shape;
    this.p = [...p];
    this.v = [0, 0, 0];
    this.acceleration = [0, 0, 0];
    this.radius = radius;
    this.segment = shape === "capsule" ? segment : 0;
    this.half = shape === "box" ? [...half] : [radius, radius + this.segment, radius];
    this.mass = mass;
    this.inverseMass = mass > 0 ? 1 / mass : 0;
    this.damping = 0.12;
    this.friction = 0.6;
    this.restitution = 0.17;
    this.grounded = false;
  }
}
```

### `src/physics/solver.js`

```javascript
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
/** Mass-weighted positional correction, normal impulse and Coulomb friction. */
export function solve(a, b, { n, depth }) {
  const wa = a.inverseMass,
    wb = b?.inverseMass ?? 0,
    total = wa + wb;
  if (!total) return;
  const relative = a.v.map((v, i) => v - (b?.v[i] ?? 0)),
    speed = dot(relative, n);
  const bounce = speed < -1.6 ? Math.min(a.restitution, b?.restitution ?? a.restitution) : 0;
  const impulse = Math.max(0, (-(1 + bounce) * speed) / total);
  const tangent = relative.map((v, i) => v - speed * n[i]),
    length = Math.hypot(...tangent);
  const friction = Math.min(
    length / total,
    impulse * Math.sqrt(a.friction * (b?.friction ?? a.friction)),
  );
  for (let i = 0; i < 3; i++) {
    const push = (n[i] * Math.max(0, depth - 0.0005) * 0.85) / total;
    const kick = n[i] * impulse - (length ? (tangent[i] / length) * friction : 0);
    a.p[i] += push * wa;
    a.v[i] += kick * wa;
    if (b) {
      b.p[i] -= push * wb;
      b.v[i] -= kick * wb;
    }
  }
  if (n[1] > 0.62 && speed < 0.5) a.grounded = true;
  if (b && n[1] < -0.62 && speed < 0.5) b.grounded = true;
}
```

### `src/physics/spatialHash.js`

```javascript
/** Enumerate broadphase pairs from all overlapping spatial buckets. */
export function broadphasePairs(bodies) {
  const buckets = new Map(),
    pairs = [];
  bodies.forEach((body, index) => {
    const low = body.p.map((v, i) => Math.floor((v - body.half[i]) / 4));
    const high = body.p.map((v, i) => Math.floor((v + body.half[i]) / 4)),
      seen = new Set();
    for (let x = low[0]; x <= high[0]; x++)
      for (let y = low[1]; y <= high[1]; y++)
        for (let z = low[2]; z <= high[2]; z++) {
          const key = [x, y, z].join(",");
          if (!buckets.has(key)) buckets.set(key, []);
          const bucket = buckets.get(key);
          for (const other of bucket)
            if (!seen.has(other)) {
              pairs.push([bodies[other], body]);
              seen.add(other);
            }
          bucket.push(index);
        }
  });
  return pairs;
}
```

### `src/player/firstPersonController.js`

```javascript
import { RigidBody } from "../physics/rigidBody.js";
import { heightAt } from "../pcg/terrainGenerator.js";
import { LIMIT, FLOOR } from "../core/worldState.js";

const movementKeys = new Set([
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "ShiftLeft",
  "ShiftRight",
  "Space",
  "KeyC",
]);

/** Sample captured input once per frame and apply locomotion before each physics tick. */
export class FirstPersonController {
  constructor(canvas, camera, engine, world, onMode) {
    Object.assign(this, { canvas, camera, engine, world, onMode });
    this.body = new RigidBody("capsule", [0, 0, 0], { radius: 0.38, segment: 0.52, mass: 75 });
    this.body.restitution = 0;
    this.keys = new Set();
    this.fly = true;
    this.initialSurvey = true;
    this.sensitivity = 0.002;
    this.home();
    engine.bodies.push(this.body);
    canvas.addEventListener("click", () => this.lock());
    document.addEventListener("pointerlockchange", () => {
      document.body.classList.toggle("locked", this.locked);
      this.clearInput();
      if (this.locked) canvas.focus({ preventScroll: true });
      this.onMode();
    });
    document.addEventListener("mousemove", (e) => {
      if (this.locked) camera.look(e.movementX, e.movementY, this.sensitivity);
    });
    window.addEventListener("keydown", (e) => {
      if (
        !this.locked &&
        (e.target.closest?.("input,select,textarea,[contenteditable=true]") ||
          document.querySelector("dialog[open]"))
      )
        return;
      if (e.code === "KeyF" && !e.repeat) {
        this.toggle();
        return;
      }
      if (!this.locked || !movementKeys.has(e.code)) return;
      e.preventDefault();
      this.keys.add(e.code);
      if (e.code === "Space" && !e.repeat && !this.fly) this.jumpBuffer = 0.12;
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));
    window.addEventListener("blur", () => this.clearInput());
  }
  get locked() {
    return document.pointerLockElement === this.canvas;
  }
  clearInput() {
    this.keys.clear();
    this.desired = [0, 0, 0];
    this.jumpBuffer = 0;
  }
  lock() {
    if (this.locked) return;
    if (this.initialSurvey) this.toggle();
    this.canvas.focus({ preventScroll: true });
    const failed = () => this.onMode("Click canvas to look around (ESC to unlock)");
    try {
      this.canvas.requestPointerLock()?.catch(failed);
    } catch {
      failed();
    }
  }
  /** Start at the origin and lift the capsule until its entire volume has clearance. */
  home() {
    const c = this.world.at(0, 0),
      b = this.body;
    this.clearInput();
    b.grounded = false;
    b.v = [0, 0, 0];
    b.p = [0, heightAt(c.heights, 0, 0) + b.half[1] + 0.15, 0];
    while (this.engine.collision.contacts(b).length) b.p[1] += 0.25;
    if (!this.fly) this.camera.sync(b);
  }
  toggle() {
    this.initialSurvey = false;
    this.fly = !this.fly;
    this.clearInput();
    if (!this.fly) this.camera.sync(this.body);
    this.onMode();
  }
  update(dt) {
    if (this.body.p[1] < FLOOR || !this.body.p.every(Number.isFinite)) this.home();
    const down = (...codes) => Number(codes.some((code) => this.keys.has(code)));
    const f = down("KeyW", "ArrowUp") - down("KeyS", "ArrowDown");
    const s = down("KeyD", "ArrowRight") - down("KeyA", "ArrowLeft");
    const forward = this.fly ? this.camera.forward : this.camera.groundForward,
      right = this.camera.right;
    const direction = forward.map((v, i) => v * f + right[i] * s);
    if (this.fly) direction[1] += down("Space") - down("KeyC");
    const speed = (this.fly ? 12 : 4.3) * (down("ShiftLeft", "ShiftRight") ? 1.85 : 1);
    const length = Math.max(1, Math.hypot(...direction));
    this.desired = direction.map((v) => (v * speed) / length);
    if (this.fly) {
      const p = this.camera.p;
      for (let i = 0; i < 3; i++) p[i] += this.desired[i] * dt;
      for (const i of [0, 2]) p[i] = Math.max(1 - LIMIT, Math.min(LIMIT - 1, p[i]));
      p[1] = Math.max(FLOOR + 2, Math.min(95, p[1]));
    }
  }
  /** Preserve jump edges across render frames that contain no fixed physics tick. */
  fixedUpdate(dt) {
    if (this.fly) return;
    const b = this.body,
      gain = 1 - Math.exp(-(b.grounded ? 24 : 5) * dt);
    for (const i of [0, 2]) b.v[i] += (this.desired[i] - b.v[i]) * gain;
    if (b.grounded && this.jumpBuffer > 0) {
      b.v[1] = 5.6;
      this.jumpBuffer = 0;
    } else if (b.grounded && Math.hypot(this.desired[0], this.desired[2]) > 0.01) this.stepUp(dt);
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
  }
  stepUp(dt) {
    const b = this.body,
      collision = this.engine.collision;
    const ahead = { ...b, p: [b.p[0] + b.v[0] * dt, b.p[1], b.p[2] + b.v[2] * dt] };
    if (!collision.contacts(ahead).some((hit) => Math.abs(hit.n[1]) < 0.55)) return;
    // Find the first clear height above a blocking face. Only step onto walkable support.
    for (let n = 1; n <= 7; n++) {
      const rise = n * 0.05;
      ahead.p[1] = b.p[1] + rise;
      if (collision.contacts(ahead).length) continue;
      ahead.p[1] -= 0.055;
      if (collision.contacts(ahead).some((hit) => hit.n[1] > 0.62)) b.p[1] += rise;
      break;
    }
  }
}
```

### `src/ui/controls.js`

```javascript
const layers = [
  [
    "biome",
    "Biomes",
    "Temperature + moisture",
    "#82b9ac",
    "#293e37",
    "M2 15c5 0 5-6 10-6s5 6 10 6 M2 19c5 0 5-6 10-6s5 6 10 6",
  ],
  [
    "terrain",
    "Macro terrain",
    "Warped Perlin",
    "#dca966",
    "#423527",
    "M2 18 9 6l4 7 3-5 6 10z M6.5 10.5l2.5 2 2-2",
  ],
  [
    "caves",
    "Cave network",
    "Volumetric SDF",
    "#aa99c5",
    "#35303e",
    "m2 18 4-9 6-5 6 4 4 10h-6l-2-6-3-2-3 8z",
  ],
  [
    "structures",
    "Structures",
    "BSP + spline roads",
    "#93acbf",
    "#2d383e",
    "M3 19V7h6v4h5V5h6v14z M6 7V4 M17 5V2 M9 19v-4h5v4",
  ],
  [
    "flora",
    "Flora scatter",
    "Poisson disk",
    "#98b285",
    "#303c2e",
    "m9 3-5 7h3l-5 6h6v4h2v-4h5l-5-6h3z M15 10l3-5 4 7h-2l3 4h-6",
  ],
];
export const byId = (id) => document.getElementById(id);

/** Connect live configuration, debug controls, navigation and telemetry to engine state. */
export function bindControls({
  compositor,
  clock,
  controller,
  renderer,
  physics,
  spawn,
  regenerate,
  refresh,
}) {
  const listen = (id, event, fn) => byId(id).addEventListener(event, fn);
  const seedInputs = new Map();
  const worldInput = byId("worldSeed");
  worldInput.value = compositor.router.worldSeed;
  worldInput.addEventListener("change", () => {
    compositor.router.worldSeed = worldInput.value;
    refresh(true);
    controller.home();
  });
  worldInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") worldInput.blur();
  });
  for (const [key, name, method, tone, wash, path] of layers) {
    const row = document.createElement("label");
    row.className = "layer";
    row.style.setProperty("--tone", tone);
    row.style.setProperty("--wash", wash);
    row.innerHTML =
      '<span class="layericon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
      path +
      '"/></svg></span><span><strong>' +
      name +
      "</strong><small>" +
      method +
      '</small></span><input aria-label="' +
      name +
      ' seed" spellcheck="false">';
    const input = row.querySelector("input");
    seedInputs.set(key, input);
    input.value = compositor.seeds[key];
    input.addEventListener("change", () => {
      compositor.seeds[key] = input.value;
      refresh();
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") input.blur();
    });
    byId("layers").append(row);
  }
  const tab = (physicsTab) => {
    byId("generationPane").hidden = physicsTab;
    byId("physicsPane").hidden = !physicsTab;
    byId("generationTab").setAttribute("aria-pressed", !physicsTab);
    byId("physicsTab").setAttribute("aria-pressed", physicsTab);
  };
  listen("physicsTab", "click", () => tab(true));
  listen("generationTab", "click", () => tab(false));
  const timeline = (t) => {
    clock.jump(t);
    byId("timeline").value = clock.time;
    byId("epochValue").textContent = "T + " + String(clock.time).padStart(3, "0");
    byId("back").disabled = clock.time === 0;
    byId("next").disabled = clock.time === 999;
    refresh();
  };
  byId("back").disabled = true;
  listen("timeline", "input", (e) => timeline(+e.target.value));
  listen("back", "click", () => timeline(clock.time - 1));
  listen("next", "click", () => timeline(clock.time + 1));
  listen("regenerate", "click", () => {
    regenerate();
    worldInput.value = compositor.router.worldSeed;
    for (const [key, input] of seedInputs) input.value = compositor.seeds[key];
  });
  listen("wire", "change", (e) => (renderer.wire = e.target.checked));
  listen("sphere", "click", () => spawn("sphere"));
  listen("box", "click", () => spawn("box"));
  listen("mode", "click", () => controller.toggle());
  listen("explore", "click", () => {
    if (controller.fly) controller.toggle();
    controller.lock();
  });
  listen("sensitivity", "input", (e) => (controller.sensitivity = e.target.value * 0.001));
  listen("guide", "click", () => byId("help").showModal());
  listen("closeGuide", "click", () => byId("help").close());
  listen("workspace", "click", () => {
    tab(false);
    byId("view").focus();
  });
  return (fps) => {
    byId("fps").textContent = Math.round(fps);
    byId("chunks").textContent = compositor.world.chunks.size;
    byId("bodyCount").textContent = String(physics.bodies.length - 1).padStart(2, "0");
    byId("position").textContent = controller.camera.p
      .map((v, i) => "XYZ"[i] + " " + v.toFixed(1))
      .join("   ");
    const degrees = (controller.camera.yaw * 180) / Math.PI;
    byId("heading").textContent = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][
      ((Math.round(degrees / 45) % 8) + 8) % 8
    ];
  };
}
```

### `src/webgl/camera.js`

```javascript
const PITCH_LIMIT = (89 * Math.PI) / 180;
/** Camera orientation in radians, with a stable horizontal basis even at maximum pitch. */
export class Camera {
  constructor() {
    this.p = [36, 32, 44];
    this.yaw = -0.65;
    this.pitch = -0.27;
    this.eyeOffset = 0.67;
  }
  look(dx, dy, sensitivity) {
    this.yaw = (this.yaw + dx * sensitivity) % (2 * Math.PI);
    this.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, this.pitch - dy * sensitivity));
  }
  get groundForward() {
    return [Math.sin(this.yaw), 0, -Math.cos(this.yaw)];
  }
  get right() {
    return [Math.cos(this.yaw), 0, Math.sin(this.yaw)];
  }
  get forward() {
    const [x, , z] = this.groundForward,
      c = Math.cos(this.pitch);
    return [x * c, Math.sin(this.pitch), z * c];
  }
  sync(body) {
    this.p = [body.p[0], body.p[1] + this.eyeOffset, body.p[2]];
  }
}
```

### `src/webgl/glContext.js`

```javascript
/** Require a WebGL2 context and synchronize the backing store with CSS size. */
export function createContext(canvas) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false });
  if (!gl)
    throw new Error("WebGL2 is unavailable. Enable browser hardware acceleration and reload.");
  return gl;
}
export function resizeCanvas(canvas) {
  const scale = Math.min(devicePixelRatio, 1.7);
  const w = Math.round(canvas.clientWidth * scale),
    h = Math.round(canvas.clientHeight * scale);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}
```

### `src/webgl/renderer.js`

```javascript
import { createContext, resizeCanvas } from "./glContext.js";
import { program } from "./shaderProgram.js";
import { sceneVertex, sceneFragment, skyVertex, skyFragment } from "./shaders.js";
import { meshTerrain, meshObjects } from "../mesh/chunkMesher.js";
import { box, ringBand } from "../mesh/primitives.js";
import { surfaceAtlas } from "./surfaceAtlas.js";
import { keyOf, SIZE } from "../core/worldState.js";

/** Own per-chunk GPU buffers and draw the terrain, props, debug edges, and sky. */
export class Renderer {
  constructor(canvas, world) {
    this.canvas = canvas;
    const gl = (this.gl = createContext(canvas));
    this.scene = program(gl, sceneVertex, sceneFragment);
    this.sky = program(gl, skyVertex, skyFragment);
    this.tiles = new Map();
    this.shapes = new Map();
    this.wire = false;
    world.listeners.add((chunk, geometry) => {
      const key = keyOf(chunk.cx, chunk.cz),
        tile = this.tiles.get(key) || {};
      if (geometry) tile.terrain = this.upload(meshTerrain(chunk), tile.terrain);
      tile.objects = this.upload(meshObjects(chunk), tile.objects);
      const colliders = [];
      for (const wall of chunk.placement.boxes) box(colliders, wall.p, wall.half, [1, 1, 1]);
      for (const tree of chunk.trees)
        box(
          colliders,
          [tree.p[0], tree.p[1] + tree.height * 0.3, tree.p[2]],
          [0.13, tree.height * 0.3, 0.13],
          [1, 1, 1],
        );
      tile.bounds = this.upload(new Float32Array(colliders), tile.bounds);
      tile.origin = [chunk.cx * SIZE, chunk.cz * SIZE];
      const atlas = surfaceAtlas(chunk);
      tile.texture ??= gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tile.texture);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RG8,
        atlas.pixels,
        atlas.pixels,
        0,
        gl.RG,
        gl.UNSIGNED_BYTE,
        atlas.data,
      );
      for (const field of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
        gl.texParameteri(gl.TEXTURE_2D, field, gl.LINEAR);
      for (const field of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D, field, gl.CLAMP_TO_EDGE);
      this.tiles.set(key, tile);
    });
  }
  upload(data, mesh = {}) {
    const gl = this.gl;
    if (!mesh.vao) {
      mesh.vao = gl.createVertexArray();
      mesh.buffer = gl.createBuffer();
      mesh.edges = gl.createBuffer();
    }
    gl.bindVertexArray(mesh.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12);
    }
    mesh.count = data.length / 9;
    const indices = new Uint32Array(mesh.count * 2);
    for (let i = 0; i < mesh.count; i += 3) indices.set([i, i + 1, i + 1, i + 2, i + 2, i], i * 2);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.edges);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    return mesh;
  }
  bodyMesh(body) {
    const key = [body.shape, ...body.half].join(",");
    if (!this.shapes.has(key)) {
      const out = [],
        p = [0, 0, 0],
        tint = [0.87, 0.46, 0.16];
      if (body.shape === "box") box(out, p, body.half, tint);
      else {
        if (body.segment)
          ringBand(out, p, -body.segment, body.radius, body.segment, body.radius, 18, tint);
        for (let i = 0; i < 12; i++) {
          const a = -Math.PI / 2 + (i * Math.PI) / 12,
            b = a + Math.PI / 12,
            r = body.radius;
          const offset = i < 6 ? -body.segment : body.segment;
          ringBand(
            out,
            p,
            offset + r * Math.sin(a),
            r * Math.cos(a),
            offset + r * Math.sin(b),
            r * Math.cos(b),
            18,
            tint,
          );
        }
      }
      this.shapes.set(key, this.upload(new Float32Array(out)));
    }
    return this.shapes.get(key);
  }
  render(camera, bodies, player) {
    const gl = this.gl,
      c = this.canvas;
    resizeCanvas(c);
    gl.viewport(0, 0, c.width, c.height);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    const setView = (p) => {
      gl.useProgram(p);
      gl.uniform3fv(gl.getUniformLocation(p, "forward"), camera.forward);
      gl.uniform1f(gl.getUniformLocation(p, "aspect"), c.width / c.height);
    };
    setView(this.sky);
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    setView(this.scene);
    gl.enable(gl.DEPTH_TEST);
    gl.uniform3fv(gl.getUniformLocation(this.scene, "eye"), camera.p);
    const shift = gl.getUniformLocation(this.scene, "translation"),
      wire = gl.getUniformLocation(this.scene, "wire");
    const draw = (mesh, lines = false) => {
      gl.bindVertexArray(mesh.vao);
      if (lines) gl.drawElements(gl.LINES, mesh.count * 2, gl.UNSIGNED_INT, 0);
      else gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    };
    gl.uniform1i(wire, 0);
    gl.uniform3f(shift, 0, 0, 0);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1, 1);
    const ground = gl.getUniformLocation(this.scene, "ground"),
      origin = gl.getUniformLocation(this.scene, "tileOrigin");
    for (const tile of this.tiles.values()) {
      gl.bindTexture(gl.TEXTURE_2D, tile.texture);
      gl.uniform2fv(origin, tile.origin);
      gl.uniform1i(ground, 1);
      draw(tile.terrain);
      gl.uniform1i(ground, 0);
      draw(tile.objects);
    }
    for (const b of bodies) {
      gl.uniform3fv(shift, b.p);
      draw(this.bodyMesh(b));
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);
    if (this.wire) {
      gl.uniform1i(wire, 1);
      gl.uniform3f(shift, 0, 0, 0);
      for (const tile of this.tiles.values()) {
        draw(tile.terrain, true);
        draw(tile.bounds, true);
      }
      for (const b of [...bodies, player]) {
        gl.uniform3fv(shift, b.p);
        draw(this.bodyMesh(b), true);
      }
    }
  }
}
```

### `src/webgl/shaderProgram.js`

```javascript
/** Compile and link GLSL, surfacing driver diagnostics on failure. */
export function program(gl, vertex, fragment) {
  const p = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(p, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}
```

### `src/webgl/shaders.js`

```javascript
export const sceneVertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 color;
uniform vec3 eye, forward, translation;
uniform float aspect;
out vec3 shade;
out vec3 world;
out float depth;
void main(){
  vec3 right=normalize(cross(forward,vec3(0,1,0))), up=cross(right,forward);
  world=position+translation;
  vec3 delta=world-eye;
  depth=dot(forward,delta);
  // Perspective projection with near/far planes of 0.08 and 520 metres.
  gl_Position=vec4(dot(right,delta)*1.57/aspect,dot(up,delta)*1.57,1.000308*depth-.160025,depth);
  float sun=max(0.,dot(normal,normalize(vec3(-.54,.76,.35))));
  shade=color*(vec3(.55,.62,.65)+vec3(.58,.52,.42)*sun);
}`;
export const sceneFragment = `#version 300 es
precision highp float;
in vec3 shade,world;
in float depth;
uniform bool wire,ground;
uniform vec2 tileOrigin;
uniform sampler2D surfaceMap;
out vec4 pixel;
void main(){
  float fog=1.-exp(-max(depth-9.,0.)*.0048);
  vec3 lit=shade;
  if(ground){
    vec2 cover=texture(surfaceMap,(world.xz-tileOrigin)/32.).rg;
    lit=mix(lit,vec3(.63,.52,.37)*(.65+.65*shade.g),cover.r*.9);
    lit*=1.-cover.g*.39;
  }
  vec3 colour=mix(lit,vec3(.67,.74,.72),fog);
  pixel=vec4(wire?vec3(.90,.67,.25):colour,1.);
}`;
export const skyVertex = `#version 300 es
out vec2 uv;
void main(){
  uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;
  gl_Position=vec4(uv,1.,1.);
}`;
export const skyFragment = `#version 300 es
precision highp float;
in vec2 uv;
uniform vec3 forward;
uniform float aspect;
out vec4 pixel;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float noise2(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
}
void main(){
  vec3 right=normalize(cross(forward,vec3(0,1,0))), up=cross(right,forward);
  vec3 ray=normalize(forward+right*uv.x*aspect/1.57+up*uv.y/1.57);
  vec3 col=mix(vec3(.82,.84,.77),vec3(.38,.58,.65),smoothstep(-.04,.65,ray.y));
  vec2 p=ray.xz/max(.065,ray.y+.13)*2.;
  float cloud=noise2(p)*.58+noise2(p*2.2)*.28+noise2(p*5.)*.14;
  col=mix(col,vec3(.93,.91,.82),smoothstep(.45,.76,cloud)*.68);
  for(int i=0;i<3;i++){
    float n=float(i);
    vec2 horizon=ray.xz/max(.001,length(ray.xz));
    float ridge=.02+.17*noise2(horizon*8.+n*24.)+.047*noise2(horizon*25.+n)+.023*noise2(horizon*68.)-n*.044;
    if(ray.y<ridge) col=mix(vec3(.67,.73,.72),vec3(.51,.62,.61),n*.30);
  }
  pixel=vec4(col,1.);
}`;
```

### `src/webgl/surfaceAtlas.js`

```javascript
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
```

### `tests/determinism.test.js`

```javascript
import {
  WorldState,
  randomizeSeeds,
  CELLS,
  LEVELS,
  SIZE,
  SPACING,
  FLOOR,
} from "../src/core/worldState.js";
import { Camera } from "../src/webgl/camera.js";
import { FirstPersonController } from "../src/player/firstPersonController.js";
import { biomeAt } from "../src/pcg/biomeGenerator.js";
import { SeedRouter } from "../src/core/seedRouter.js";
import { Compositor } from "../src/pcg/compositor.js";
import { TemporalEngine } from "../src/pcg/temporalEngine.js";
import { gridIndex } from "../src/pcg/caveGenerator.js";
import { meshTerrain, meshObjects } from "../src/mesh/chunkMesher.js";
import { CollisionWorld } from "../src/physics/collisionWorld.js";
import { RigidBody } from "../src/physics/rigidBody.js";
import { PhysicsEngine, DT } from "../src/physics/physicsEngine.js";
import { contact } from "../src/physics/contacts.js";
const messages = [];
function assert(condition, message) {
  if (!condition) throw Error(message);
}
function test(name, fn) {
  fn();
  messages.push("PASS  " + name);
  console.log(messages.at(-1));
}
function equalBytes(a, b) {
  const aa = new Uint8Array(a.buffer, a.byteOffset, a.byteLength),
    bb = new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
  return aa.length === bb.length && aa.every((v, i) => v === bb[i]);
}
function lab(time = 0) {
  const w = new WorldState(),
    t = new TemporalEngine(),
    c = new Compositor(w, t);
  t.jump(time);
  return { w, t, c };
}
function chunk(l, x, z) {
  l.c.update(x, z);
  return l.w.at(x * SIZE + 0.1, z * SIZE + 0.1);
}
const first = lab(47),
  second = lab(47);
test("Identical inputs reproduce field, placement, trees and mesh bytes", () => {
  const a = chunk(first, 0, 0);
  chunk(second, 1, 1);
  const b = chunk(second, 0, 0);
  for (const key of ["heights", "grid", "rock"]) assert(equalBytes(a[key], b[key]), key);
  assert(equalBytes(a.placement.mask, b.placement.mask), "occupancy");
  assert(
    equalBytes(meshTerrain(a), meshTerrain(b)) && equalBytes(meshObjects(a), meshObjects(b)),
    "meshes",
  );
});
test("Seed hierarchy and independent caches isolate layer changes", () => {
  const router = new SeedRouter("test"),
    base = router.derive("a", "b", [0, 0], 1);
  assert(
    [
      router.derive("x", "b", [0, 0], 1),
      router.derive("a", "c", [0, 0], 1),
      router.derive("a", "b", [1, 0], 1),
      router.derive("a", "b", [0, 0], 2),
    ].every((v) => v !== base),
    "router",
  );
  const a = chunk(first, 0, 0),
    neighbor = chunk(first, 1, 0);
  first.c.seeds.flora = "elsewhere";
  const b = chunk(first, 0, 0);
  assert(
    a.rock === b.rock &&
      a.grid === b.grid &&
      a.placement === b.placement &&
      a.heights === b.heights,
    "upstream data invalidated",
  );
  assert(!equalBytes(meshObjects(a), meshObjects(b)), "flora unchanged");
  assert(first.w.at(33, 1) === neighbor, "unrequested tile modified");
  first.c.seeds.caves = "new";
  const c = chunk(first, 0, 0);
  assert(
    c.placement === b.placement && c.candidates === b.candidates,
    "unrelated local streams changed",
  );
});
test("Every shared height and density sample matches on both axes after time jumps", () => {
  const l = lab(112);
  for (let z = -1; z < 2; z++) for (let x = -1; x < 2; x++) chunk(l, x, z);
  for (const a of l.w.chunks.values())
    for (const axis of [0, 1]) {
      const b = l.w.at((a.cx + (axis === 0 ? 1 : 0)) * SIZE + 0.1, (a.cz + axis) * SIZE + 0.1);
      if (!b) continue;
      for (let i = 0; i <= CELLS; i++) {
        const [ax, az, bx, bz] = axis === 0 ? [CELLS, i, 0, i] : [i, CELLS, i, 0];
        assert(
          a.heights[az * (CELLS + 1) + ax] === b.heights[bz * (CELLS + 1) + bx],
          "height seam",
        );
        for (let j = 0; j <= LEVELS; j++)
          assert(a.grid[gridIndex(ax, j, az)] === b.grid[gridIndex(bx, j, bz)], "density seam");
      }
    }
});
test("Time stepping and reverse jumps match absolute-time generation", () => {
  const l = lab(),
    a = chunk(l, 1, -1);
  for (let i = 0; i < 47; i++) {
    l.t.step(1);
    chunk(l, 1, -1);
  }
  const b = chunk(l, 1, -1),
    direct = chunk(lab(47), 1, -1);
  assert(
    equalBytes(b.grid, direct.grid) && equalBytes(meshObjects(b), meshObjects(direct)),
    "time path dependence",
  );
  l.t.jump(0);
  const back = chunk(l, 1, -1);
  assert(
    equalBytes(a.grid, back.grid) && equalBytes(meshObjects(a), meshObjects(back)),
    "reverse jump",
  );
  assert(!l.c.update(1, -1), "unchanged tile rebuilt");
});
test("Grounded player capsule remains stable on the generated surface", () => {
  const l = lab();
  for (let z = -1; z <= 0; z++) for (let x = -1; x <= 0; x++) chunk(l, x, z);
  const collision = new CollisionWorld(l.w),
    engine = new PhysicsEngine(collision);
  const b = new RigidBody("capsule", [0, 20, 0], { radius: 0.38, segment: 0.52, mass: 75 });
  b.restitution = 0;
  engine.bodies.push(b);
  for (let i = 0; i < 360; i++) engine.advance(DT);
  const resting = [...b.p];
  for (let i = 0; i < 180; i++) {
    engine.advance(DT);
    assert(b.grounded, "ground flicker");
  }
  assert(Math.hypot(...b.p.map((v, i) => v - resting[i])) < 0.08, "ground drift");
  assert(
    Math.abs(collision.field(b.p[0], b.p[1] - b.half[1], b.p[2])) < 0.18,
    "ground contact height",
  );
});
test("All dynamic shape pairs report separation and penetration symmetrically", () => {
  for (const a of ["sphere", "capsule", "box"])
    for (const b of ["sphere", "capsule", "box"]) {
      const one = new RigidBody(a, [0, 0, 0]),
        two = new RigidBody(b, [0.9, 0, 0]);
      assert(contact(one, two)?.depth > 0 && contact(two, one)?.depth > 0, a + " vs " + b);
      two.p[0] = 5;
      assert(!contact(one, two), "false collision");
    }
});
test("A cave ceiling below the heightfield stops an ascending sphere", () => {
  const l = lab(),
    collision = new CollisionWorld(l.w);
  l.c.refresh();
  for (const c of l.w.chunks.values())
    for (let z = 1; z < CELLS; z++)
      for (let x = 1; x < CELLS; x++) {
        for (let j = 2; j < LEVELS; j++) {
          const lower = c.grid[gridIndex(x, j - 1, z)],
            upper = c.grid[gridIndex(x, j, z)];
          if (lower < 0.8 || upper >= 0) continue;
          const ceiling = FLOOR + (j - 1 + lower / (lower - upper)) * SPACING;
          if (ceiling > c.heights[z * (CELLS + 1) + x] - 2) continue;
          const b = new RigidBody(
            "sphere",
            [c.cx * SIZE + x * SPACING, ceiling - 0.2, c.cz * SIZE + z * SPACING],
            { radius: 0.35 },
          );
          if (!collision.contacts(b).some((hit) => hit.n[1] < -0.6)) continue;
          const engine = new PhysicsEngine(collision);
          engine.bodies.push(b);
          b.v[1] = 2;
          engine.step();
          assert(b.v[1] < 2 && b.p[1] < ceiling, "ceiling impulse");
          return;
        }
      }
  throw Error("No collidable subterranean ceiling");
});

test("Incremental publication replaces affected collision chunks and preserves untouched chunks", () => {
  const l = lab(),
    collision = new CollisionWorld(l.w);
  l.c.refresh();
  const earlier = new Map(l.w.chunks),
    staticIndex = new Map(collision.statics);
  l.t.step(1);
  const count = l.c.refresh();
  assert(count > 0 && count < earlier.size, "full map rebuilt on a single tick");
  for (const [key, old] of earlier) {
    const current = l.w.chunks.get(key);
    assert(
      (old === current) === (staticIndex.get(key) === collision.statics.get(key)),
      "stale collision chunk",
    );
    assert(old.geology === current.geology, "geological base regenerated");
    for (const wall of current.placement.boxes) {
      const probe = new RigidBody("sphere", wall.p);
      assert(
        collision.contacts(probe).some((hit) => hit.depth > probe.radius),
        "missing ruin collider",
      );
    }
  }
});

test("Dynamic spheres exchange a normal impulse at contact", () => {
  const engine = new PhysicsEngine({ contacts: () => [] });
  const left = new RigidBody("sphere", [-0.51, 4, 0]),
    right = new RigidBody("sphere", [0.51, 4, 0]);
  left.v[0] = 3;
  right.v[0] = -3;
  engine.bodies.push(left, right);
  engine.step();
  assert(left.v[0] < 0 && right.v[0] > 0, "missing restitution impulse");
  assert(Math.abs(left.v[0] + right.v[0]) < 1e-10, "linear momentum changed");
});
test("Climate blends are normalized, continuous across tiles and support all four species", () => {
  const l = lab();
  l.c.refresh();
  const regions = new Set(),
    species = new Set();
  for (const c of l.w.chunks.values()) {
    for (const tree of c.trees) species.add(tree.kind);
    const right = l.w.at((c.cx + 1) * SIZE + 0.1, c.cz * SIZE + 0.1);
    const next = l.w.at(c.cx * SIZE + 0.1, (c.cz + 1) * SIZE + 0.1);
    for (let t = 0; t <= SIZE; t += 0.5) {
      const w = biomeAt(c.climate, t, t);
      assert(
        w.every((v) => v >= 0 && v <= 1) && Math.abs(w.reduce((a, b) => a + b, 0) - 1) < 1e-6,
        "invalid weights",
      );
      if (Math.max(...w) > 0.65) regions.add(w.indexOf(Math.max(...w)));
      if (right)
        assert(
          biomeAt(c.climate, SIZE, t).every((v, i) => v === biomeAt(right.climate, 0, t)[i]),
          "east climate seam",
        );
      if (next)
        assert(
          biomeAt(c.climate, t, SIZE).every((v, i) => v === biomeAt(next.climate, t, 0)[i]),
          "south climate seam",
        );
    }
  }
  assert(regions.size === 4 && species.size === 4, "missing biome or species");
  const before = l.w.at(0, 0);
  l.c.seeds.biome = "different climate";
  const after = chunk(l, 0, 0);
  assert(
    after.keys.terrain === before.keys.terrain && after.keys.flora === before.keys.flora,
    "unrelated seed changed",
  );
  assert(!equalBytes(after.heights, before.heights), "climate did not modify terrain");
});
test("Regeneration replaces every seed and refreshes every physics tile", () => {
  const l = lab(),
    collision = new CollisionWorld(l.w);
  l.c.refresh();
  const previous = new Map(collision.statics),
    oldSeeds = l.c.seeds;
  const next = randomizeSeeds(l.c.router.worldSeed, oldSeeds);
  assert(
    next.worldSeed !== l.c.router.worldSeed &&
      Object.keys(oldSeeds).every((k) => next.layers[k] !== oldSeeds[k]),
    "seed retained",
  );
  l.c.router = new SeedRouter(next.worldSeed);
  l.c.seeds = next.layers;
  assert(l.c.refresh(true) === previous.size, "incomplete rebuild");
  for (const [key, old] of previous) assert(collision.statics.get(key) !== old, "stale collider");
});
test("First-person movement climbs a generated slope independently of camera pitch", () => {
  const l = lab();
  l.c.refresh();
  const engine = new PhysicsEngine(new CollisionWorld(l.w));
  const b = new RigidBody("capsule", [0, 6, 0], { radius: 0.38, segment: 0.52, mass: 75 });
  b.restitution = 0;
  engine.bodies.push(b);
  const controller = Object.create(FirstPersonController.prototype);
  Object.assign(controller, {
    body: b,
    engine,
    world: l.w,
    camera: new Camera(),
    fly: false,
    keys: new Set(["KeyW"]),
    jumpBuffer: 0,
  });
  controller.camera.look(0, -1e5, 0.002);
  // Select a clear uphill track on the actual field, away from structure and tree colliders.
  for (let z = -80; z < 80; z += 2)
    for (let x = -80; x < 80; x += 2) {
      const c = l.w.at(x, z);
      const i = (x - c.cx * SIZE) / SPACING,
        j = (z - c.cz * SIZE) / SPACING;
      if (i > CELLS - 4) continue;
      const heights = c.heights.slice(j * (CELLS + 1) + i, j * (CELLS + 1) + i + 4);
      if (!heights.slice(1).every((h, n) => h - heights[n] > 0.3 && h - heights[n] < 1)) continue;
      if (collisionNearTrack(c, x, z)) continue;
      b.p = [x, heights[0] + 1.15, z];
      b.v = [0, 0, 0];
      if (engine.collision.field(x, heights[0] - 0.6, z) > 0) continue;
      for (let tick = 0; tick < 60; tick++) engine.step();
      if (!b.grounded) continue;
      const start = [...b.p];
      controller.camera.yaw = Math.PI / 2;
      for (let tick = 0; tick < 50; tick++) {
        controller.update(DT);
        controller.fixedUpdate(DT);
        engine.step();
      }
      assert(b.p[0] > start[0] + 1.5 && b.p[1] > start[1] + 0.16, "uphill movement failed");
      return;
    }
  throw Error("No suitable generated slope");
  function collisionNearTrack(c, x, z) {
    return [...c.placement.boxes, ...c.trees].some(
      ({ p, half }) =>
        Math.abs(p[2] - z) < (half?.[2] ?? 0.3) + 1 &&
        Math.abs(p[0] - x - 2) < (half?.[0] ?? 0.3) + 3,
    );
  }
});
if (typeof document !== "undefined")
  document.querySelector("pre").textContent = messages.join("\n");
```

### `tests/index.html`

```html
<!doctype html>
<html lang="en">
  <meta charset="utf-8" /><title>Strata engine tests</title>
  <h1>Engine verification</h1>
  <pre>Running…</pre>
  <script type="module">
    import("./determinism.test.js").catch((error) => {
      document.querySelector("pre").textContent = error.stack;
      throw error;
    });
  </script>
</html>
```

## Run locally

From the project directory, start a loopback HTTP server.

```sh
python3 -m http.server 8173 --bind 127.0.0.1
```

Open [Strata](http://localhost:8173/) in a WebGL2-capable desktop browser. Use the localhost URL for ES modules and pointer-locked mouse input. Click **Enter first-person**, move with **WASD** or the arrow keys, sprint with **Shift**, and jump with **Space**. In free flight, use **Space** and **C** to change altitude.

## Run verification

```sh
node tests/determinism.test.js
```

With the server running, open the [browser test runner](http://localhost:8173/tests/). Both entry points run the same twelve checks and report each result. The project requires no package installation or compilation.
