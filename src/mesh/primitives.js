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
