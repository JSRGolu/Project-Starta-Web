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
