import { BufferAttribute, BufferGeometry } from "three";

export interface Layer {
  y: number;
  w: number;
  d: number;
  /** Corner radius. Half the width makes a circle. */
  r: number;
  x?: number;
  z?: number;
}

const ring = (
  { w, d, r, x = 0, z = 0 }: Layer,
  steps: number,
): [number, number][] => {
  const radius = Math.min(r, w / 2, d / 2);
  const points: [number, number][] = [];
  for (let corner = 0; corner < 4; corner++) {
    const cx = (corner === 0 || corner === 3 ? 1 : -1) * (w / 2 - radius);
    const cz = (corner < 2 ? 1 : -1) * (d / 2 - radius);
    for (let step = 0; step <= steps; step++) {
      const angle = ((corner + step / steps) * Math.PI) / 2;
      points.push([
        x + cx + Math.cos(angle) * radius,
        z + cz + Math.sin(angle) * radius,
      ]);
    }
  }
  return points;
};

/** A solid from stacked rounded rectangles, lowest first, closed on top. Used for keys, buttons and cases. */
export const loft = (layers: Layer[], steps = 5): BufferGeometry => {
  const rings = layers.map((layer) => ring(layer, steps));
  const size = rings[0].length;
  const top = rings[rings.length - 1];
  const { y: topY, x = 0, z = 0 } = layers[layers.length - 1];
  const position: number[] = [];
  rings.forEach((points, index) =>
    points.forEach(([px, pz]) => position.push(px, layers[index].y, pz)),
  );
  const indices: number[] = [];
  for (let level = 0; level < rings.length - 1; level++) {
    for (let i = 0; i < size; i++) {
      const j = (i + 1) % size;
      const [a, b, c, d] = [
        level * size + i,
        level * size + j,
        (level + 1) * size + i,
        (level + 1) * size + j,
      ];
      indices.push(a, c, b, b, c, d);
    }
  }
  const cap = position.length / 3;
  position.push(x, topY, z);
  top.forEach(([px, pz]) => position.push(px, topY, pz));
  for (let i = 0; i < size; i++)
    indices.push(cap, cap + 1 + ((i + 1) % size), cap + 1 + i);
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(position), 3),
  );
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const normal = geometry.getAttribute("normal");
  for (let i = cap; i < position.length / 3; i++) normal.setXYZ(i, 0, 1, 0);
  return geometry;
};

/** A key cap: wide at the foot, narrower on top, with a soft edge. Its top is at y = 0. */
export const keyCap = (w: number, d: number, h: number): BufferGeometry => {
  const taper = Math.min(0.5, h * 0.5);
  const back = taper * 0.18;
  return loft(
    [
      { y: -h, w, d, r: 0.12 },
      { y: -h + 0.05, w, d, r: 0.14 },
      { y: -0.1, w: w - taper * 0.92, d: d - taper * 0.92, r: 0.24, z: -back },
      { y: -0.03, w: w - taper - 0.06, d: d - taper - 0.06, r: 0.24, z: -back },
      { y: 0, w: w - taper - 0.22, d: d - taper - 0.22, r: 0.2, z: -back },
    ],
    4,
  );
};

/** A round arcade or pad button with a domed edge. Its top is at y = 0. */
export const roundCap = (w: number, h: number, dome = 0.12): BufferGeometry =>
  loft(
    [
      { y: -h - 0.4, w, d: w, r: w / 2 },
      { y: -dome * 1.4, w, d: w, r: w / 2 },
      { y: -dome * 0.5, w: w - dome * 0.7, d: w - dome * 0.7, r: w / 2 },
      { y: -dome * 0.12, w: w - dome * 2, d: w - dome * 2, r: w / 2 },
      { y: 0, w: w - dome * 3.4, d: w - dome * 3.4, r: w / 2 },
    ],
    10,
  );

export const boxCap = (
  w: number,
  d: number,
  h: number,
  r: number,
): BufferGeometry => {
  const edge = Math.min(0.14, h * 0.4);
  return loft(
    [
      { y: -h, w, d, r },
      { y: -edge, w, d, r },
      { y: -edge * 0.3, w: w - edge * 0.6, d: d - edge * 0.6, r },
      { y: 0, w: w - edge * 2, d: d - edge * 2, r },
    ],
    5,
  );
};

export const slab = (
  w: number,
  d: number,
  from: number,
  to: number,
  r: number,
): BufferGeometry => {
  const edge = Math.min(0.28, (to - from) * 0.3);
  return loft(
    [
      { y: from, w: w - edge, d: d - edge, r },
      { y: from + edge * 0.5, w, d, r },
      { y: to - edge, w, d, r },
      { y: to - edge * 0.35, w: w - edge * 0.5, d: d - edge * 0.5, r },
      {
        y: to,
        w: w - edge * 1.7,
        d: d - edge * 1.7,
        r: Math.max(0.05, r - edge * 0.6),
      },
    ],
    8,
  );
};
