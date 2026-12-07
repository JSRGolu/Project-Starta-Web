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
