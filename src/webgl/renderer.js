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
