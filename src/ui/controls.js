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
