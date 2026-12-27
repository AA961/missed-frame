import { BufferAttribute, BufferGeometry } from "three";
import type { PadStyle } from "@/types/device";
import { PAD_HEIGHT, PAD_SHAPES } from "./padShape";

const cache = new Map<string, BufferGeometry>();

/** Turns the distance field into a closed, smooth surface (naive surface nets). */
export const padBody = (style: PadStyle, detail: number): BufferGeometry => {
  const key = `${style}/${detail}`;
  const known = cache.get(key);
  if (known) return known.clone();
  const { shell, size } = PAD_SHAPES[style];
  const step = detail > 1 ? 0.2 : detail > 0 ? 0.26 : 0.42;
  const [nx, ny, nz] = size.map((half) => Math.ceil((half * 2) / step) + 1);
  const [ox, oy, oz] = size.map((half) => -half);
  const value = new Float32Array(nx * ny * nz);
  const at = (i: number, j: number, k: number): number => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++)
        value[at(i, j, k)] = shell(ox + i * step, oy + j * step, oz + k * step);
  const vertexOf = new Int32Array(nx * ny * nz).fill(-1);
  const position: number[] = [];
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let [sx, sy, sz, count] = [0, 0, 0, 0];
        const cross = (
          a: [number, number, number],
          b: [number, number, number],
        ): void => {
          const [va, vb] = [
            value[at(i + a[0], j + a[1], k + a[2])],
            value[at(i + b[0], j + b[1], k + b[2])],
          ];
          if (va < 0 === vb < 0) return;
          const t = va / (va - vb);
          sx += a[0] + (b[0] - a[0]) * t;
          sy += a[1] + (b[1] - a[1]) * t;
          sz += a[2] + (b[2] - a[2]) * t;
          count++;
        };
        for (const [a, b] of CUBE_EDGES) cross(a, b);
        if (!count) continue;
        vertexOf[at(i, j, k)] = position.length / 3;
        position.push(
          ox + (i + sx / count) * step,
          oy + (j + sy / count) * step + PAD_HEIGHT,
          oz + (k + sz / count) * step,
        );
      }
  const indices: number[] = [];
  const quad = (
    a: number,
    b: number,
    c: number,
    d: number,
    isFlipped: boolean,
  ): void => {
    if (isFlipped) indices.push(a, c, b, b, c, d);
    else indices.push(a, b, c, b, d, c);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const inside = value[at(i, j, k)] < 0;
        if (inside !== value[at(i + 1, j, k)] < 0)
          quad(
            vertexOf[at(i, j - 1, k - 1)],
            vertexOf[at(i, j, k - 1)],
            vertexOf[at(i, j - 1, k)],
            vertexOf[at(i, j, k)],
            !inside,
          );
        if (inside !== value[at(i, j + 1, k)] < 0)
          quad(
            vertexOf[at(i - 1, j, k - 1)],
            vertexOf[at(i - 1, j, k)],
            vertexOf[at(i, j, k - 1)],
            vertexOf[at(i, j, k)],
            !inside,
          );
        if (inside !== value[at(i, j, k + 1)] < 0)
          quad(
            vertexOf[at(i - 1, j - 1, k)],
            vertexOf[at(i, j - 1, k)],
            vertexOf[at(i - 1, j, k)],
            vertexOf[at(i, j, k)],
            !inside,
          );
      }
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(position), 3),
  );
  // Normals straight from the field are smoother than normals from the triangles.
  const normal = new Float32Array(position.length);
  const e = 0.05;
  for (let i = 0; i < position.length; i += 3) {
    const [x, y, z] = [
      position[i],
      position[i + 1] - PAD_HEIGHT,
      position[i + 2],
    ];
    const [gx, gy, gz] = [
      shell(x + e, y, z) - shell(x - e, y, z),
      shell(x, y + e, z) - shell(x, y - e, z),
      shell(x, y, z + e) - shell(x, y, z - e),
    ];
    const length = Math.hypot(gx, gy, gz) || 1;
    normal[i] = gx / length;
    normal[i + 1] = gy / length;
    normal[i + 2] = gz / length;
  }
  geometry.setAttribute("normal", new BufferAttribute(normal, 3));
  geometry.setIndex(indices);
  cache.set(key, geometry);
  return geometry.clone();
};

type Corner = [number, number, number];
const CUBE_EDGES: [Corner, Corner][] = (() => {
  const corners: Corner[] = Array.from({ length: 8 }, (_, i) => [
    i & 1,
    (i >> 1) & 1,
    (i >> 2) & 1,
  ]);
  const edges: [Corner, Corner][] = [];
  corners.forEach((a, i) =>
    corners.forEach((b, j) => {
      if (
        j > i &&
        Math.abs(a[0] - b[0]) +
          Math.abs(a[1] - b[1]) +
          Math.abs(a[2] - b[2]) ===
          1
      )
        edges.push([a, b]);
    }),
  );
  return edges;
})();
