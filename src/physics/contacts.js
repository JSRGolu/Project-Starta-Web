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
