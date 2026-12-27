// Small mesh helpers for the fighter bake.
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const along = (a, b, s) => [
  a[0] + b[0] * s,
  a[1] + b[1] * s,
  a[2] + b[2] * s,
];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len = (a) => Math.hypot(...a);
export const unit = (a) => scale(a, 1 / (len(a) || 1));
export const mix = (a, b, t) => add(scale(a, 1 - t), scale(b, t));
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (value, low = 0, high = 1) =>
  Math.min(high, Math.max(low, value));
export const smooth = (from, to, value) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};
export const centre = (points) =>
  scale(points.reduce(add, [0, 0, 0]), 1 / points.length);
export const spinAround = (v, axis, angle) => {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return add(
    add(scale(v, c), scale(cross(axis, v), s)),
    scale(axis, dot(axis, v) * (1 - c)),
  );
};

export const normalsOf = (points, faces) => {
  const normals = points.map(() => [0, 0, 0]);
  for (const face of faces) {
    for (let part = 2; part < face.length; part++) {
      const [a, b, c] = [face[0], face[part - 1], face[part]];
      const normal = cross(
        sub(points[b], points[a]),
        sub(points[c], points[a]),
      );
      for (const index of [a, b, c])
        normals[index] = add(normals[index], normal);
    }
  }
  return normals.map(unit);
};

export const mixWeights = (list) => {
  const sum = {};
  for (const [weights, share] of list)
    for (const [bone, weight] of Object.entries(weights))
      sum[bone] = (sum[bone] ?? 0) + weight * share;
  return sum;
};

/** One round of Catmull-Clark. Open borders stay sharp. */
export const subdivide = ({ at, weights, faces }) => {
  const points = at.map((point) => point);
  const newWeights = [...weights];
  const facePoints = faces.map((face) => {
    points.push(centre(face.map((index) => at[index])));
    newWeights.push(
      mixWeights(face.map((index) => [weights[index], 1 / face.length])),
    );
    return points.length - 1;
  });
  const edges = new Map();
  faces.forEach((face, faceIndex) =>
    face.forEach((a, corner) => {
      const b = face[(corner + 1) % face.length];
      const key = a < b ? `${a}/${b}` : `${b}/${a}`;
      if (!edges.has(key)) edges.set(key, { a, b, faces: [] });
      edges.get(key).faces.push(faceIndex);
    }),
  );
  for (const edge of edges.values()) {
    const ends = [at[edge.a], at[edge.b]];
    points.push(
      edge.faces.length === 2
        ? centre([
            ...ends,
            ...edge.faces.map((face) => points[facePoints[face]]),
          ])
        : centre(ends),
    );
    newWeights.push(
      mixWeights([
        [weights[edge.a], 0.5],
        [weights[edge.b], 0.5],
      ]),
    );
    edge.index = points.length - 1;
  }
  const around = at.map(() => ({ faces: [], edges: [], borders: [] }));
  faces.forEach((face, faceIndex) =>
    face.forEach((index) => around[index].faces.push(faceIndex)),
  );
  for (const edge of edges.values()) {
    for (const index of [edge.a, edge.b]) {
      around[index].edges.push(edge);
      if (edge.faces.length === 1) around[index].borders.push(edge);
    }
  }
  at.forEach((point, index) => {
    const own = around[index];
    if (own.borders.length) {
      points[index] = centre([
        point,
        point,
        ...own.borders
          .slice(0, 2)
          .map((edge) => mix(at[edge.a], at[edge.b], 0.5)),
      ]);
      return;
    }
    const n = own.faces.length;
    if (!n) return;
    const f = centre(own.faces.map((face) => points[facePoints[face]]));
    const r = centre(own.edges.map((edge) => mix(at[edge.a], at[edge.b], 0.5)));
    points[index] = scale(add(add(f, scale(r, 2)), scale(point, n - 3)), 1 / n);
  });
  const edgeAt = (a, b) => edges.get(a < b ? `${a}/${b}` : `${b}/${a}`).index;
  return {
    at: points,
    weights: newWeights,
    faces: faces.flatMap((face, faceIndex) =>
      face.map((index, corner) => [
        index,
        edgeAt(index, face[(corner + 1) % face.length]),
        facePoints[faceIndex],
        edgeAt(face[(corner + face.length - 1) % face.length], index),
      ]),
    ),
  };
};

/** Weights of the nearest points, for parts that have none of their own. */
export const inverseDistance = (point, points, weights, amount = 4) => {
  const near = points
    .map((other, index) => [len(sub(other, point)), index])
    .sort((a, b) => a[0] - b[0])
    .slice(0, amount);
  const total = near.reduce(
    (sum, [distance]) => sum + 1 / (distance + 1e-4),
    0,
  );
  return mixWeights(
    near.map(([distance, index]) => [
      weights[index],
      1 / (distance + 1e-4) / total,
    ]),
  );
};

/** A closed tube through rings of points. */
export const tubeFaces = (rings, segments, isClosed = true, from = 0) => {
  const faces = [];
  for (let ring = 1; ring < rings; ring++) {
    for (
      let segment = 0;
      segment < (isClosed ? segments : segments - 1);
      segment++
    ) {
      const next = (segment + 1) % segments;
      faces.push([
        from + (ring - 1) * segments + segment,
        from + (ring - 1) * segments + next,
        from + ring * segments + next,
        from + ring * segments + segment,
      ]);
    }
  }
  return faces;
};
