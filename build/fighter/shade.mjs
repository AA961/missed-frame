import { cross, dot, normalsOf, sub, unit } from "./geometry.mjs";

const DIRECTIONS = 160;
const SIZE = 420;

/** How much open sky each point sees, drawn from many directions. Points that nothing can see are reported too. */
export const bakeShade = (points, triangles) => {
  const normals = normalsOf(points, triangles);
  const open = new Float64Array(points.length);
  const total = new Float64Array(points.length);
  const seen = new Uint8Array(points.length);
  const low = [0, 1, 2].map((axis) =>
    Math.min(...points.map((point) => point[axis])),
  );
  const high = [0, 1, 2].map((axis) =>
    Math.max(...points.map((point) => point[axis])),
  );
  const middle = low.map((value, axis) => (value + high[axis]) / 2);
  const reach = Math.hypot(...high.map((value, axis) => value - low[axis])) / 2;
  for (let index = 0; index < DIRECTIONS; index++) {
    const lift = 1 - (2 * (index + 0.5)) / DIRECTIONS;
    const angle = index * 2.399963;
    const ring = Math.sqrt(1 - lift * lift);
    const toward = [Math.cos(angle) * ring, lift, Math.sin(angle) * ring];
    const right = unit(
      cross(Math.abs(lift) > 0.9 ? [1, 0, 0] : [0, 1, 0], toward),
    );
    const up = cross(toward, right);
    const screen = points.map((point) => {
      const p = sub(point, middle);
      return [
        ((dot(p, right) / reach + 1) / 2) * SIZE,
        ((dot(p, up) / reach + 1) / 2) * SIZE,
        dot(p, toward),
      ];
    });
    const depth = new Float32Array(SIZE * SIZE).fill(-1e9);
    for (const [i, j, k] of triangles) {
      const [a, b, c] = [screen[i], screen[j], screen[k]];
      const area =
        (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
      if (Math.abs(area) < 1e-9) continue;
      const x0 = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]) - 0.5));
      const x1 = Math.min(
        SIZE - 1,
        Math.floor(Math.max(a[0], b[0], c[0]) + 0.5),
      );
      const y0 = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) - 0.5));
      const y1 = Math.min(
        SIZE - 1,
        Math.floor(Math.max(a[1], b[1], c[1]) + 0.5),
      );
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const u = ((b[0] - x) * (c[1] - y) - (c[0] - x) * (b[1] - y)) / area;
          const v = ((c[0] - x) * (a[1] - y) - (a[0] - x) * (c[1] - y)) / area;
          const w = 1 - u - v;
          if (u < -0.02 || v < -0.02 || w < -0.02) continue;
          const z = a[2] * u + b[2] * v + c[2] * w;
          if (z > depth[y * SIZE + x]) depth[y * SIZE + x] = z;
        }
      }
    }
    // Light from above counts more, as under a stage lamp.
    const strength = 1 + 0.6 * lift;
    points.forEach((_, point) => {
      const facing = dot(normals[point], toward);
      if (facing <= 0.02) return;
      const [x, y, z] = screen[point];
      const isOpen =
        z >
        (depth[
          Math.min(SIZE - 1, Math.max(0, Math.round(y))) * SIZE +
            Math.min(SIZE - 1, Math.max(0, Math.round(x)))
        ] ?? -1e9) -
          0.012;
      total[point] += facing * strength;
      if (!isOpen) return;
      open[point] += facing * strength;
      seen[point] = 1;
    });
  }
  return {
    shade: Array.from(points, (_, point) =>
      total[point] ? open[point] / total[point] : 0,
    ),
    seen,
  };
};
