import { describe, expect, it } from "vitest";
import { Corners, Raster, fillTriangle } from "@/render/lab/softRaster";

const SIZE = 16;

/** One big triangle that covers the whole picture, as far away as asked. */
const sheet = (
  depth: number,
  colour: [number, number, number],
  isTurned = false,
) => {
  const corners = new Corners();
  corners.resize(3);
  const places = [
    [-1, -1],
    [40, -1],
    [-1, 40],
  ];
  places.forEach(([x, y], index) => {
    corners.x[index] = x;
    corners.y[index] = y;
    corners.near[index] = 1 / depth;
    corners.color.set([...colour, 255], index * 4);
  });
  return {
    corners,
    order: (isTurned ? [0, 1, 2] : [0, 2, 1]) as [number, number, number],
  };
};

const colourAt = (raster: Raster, x: number, y: number) => [
  ...raster.pixels.slice((y * SIZE + x) * 4, (y * SIZE + x) * 4 + 3),
];

describe("hands without a graphics card", () => {
  const fresh = () => {
    const raster = new Raster();
    raster.resize(SIZE, SIZE);
    return raster;
  };

  it("shows the nearer triangle, whatever is drawn first", () => {
    const far = sheet(9, [200, 0, 0]);
    const close = sheet(3, [0, 200, 0]);
    for (const order of [
      [far, close],
      [close, far],
    ]) {
      const raster = fresh();
      for (const { corners, order: abc } of order)
        fillTriangle(raster, corners, ...abc);
      expect(colourAt(raster, 8, 8)).toEqual([0, 200, 0]);
      expect(raster.near[8 * SIZE + 8]).toBeCloseTo(1 / 3, 4);
    }
  });

  it("leaves out what looks away, unless both sides count", () => {
    const raster = fresh();
    const { corners, order } = sheet(3, [0, 0, 200], true);
    fillTriangle(raster, corners, ...order);
    expect(colourAt(raster, 8, 8)).toEqual([0, 0, 0]);
    fillTriangle(raster, corners, ...order, 1, true);
    expect(colourAt(raster, 8, 8)).toEqual([0, 0, 200]);
  });

  it("lets what is behind shine through and does not hide what comes later", () => {
    const raster = fresh();
    const back = sheet(9, [200, 0, 0]);
    const glass = sheet(3, [0, 200, 0]);
    fillTriangle(raster, back.corners, ...back.order);
    fillTriangle(raster, glass.corners, ...glass.order, 0.5);
    expect(colourAt(raster, 8, 8)).toEqual([100, 100, 0]);
    expect(raster.near[8 * SIZE + 8]).toBeCloseTo(1 / 9, 4);
  });

  it("never draws a point behind the camera", () => {
    const raster = fresh();
    const { corners, order } = sheet(3, [200, 200, 200]);
    corners.near[1] = -1;
    fillTriangle(raster, corners, ...order);
    expect(raster.words.every((word) => word === 0)).toBe(true);
  });
});
