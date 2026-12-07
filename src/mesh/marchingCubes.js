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
