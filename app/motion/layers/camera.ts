import type { Lens } from "@/render/fighter/lens";
import type { Rect } from "../engine/scene";

/** A look at the stage from the side, as in the app. In metres. */
export interface StageCamera {
  /** The place on the stage in the middle of the picture. */
  x: number;
  /** Metres from the top to the bottom of the picture. */
  height: number;
  /** Height above the floor that stands in the middle of the picture. */
  middle: number;
}

export const sideOn = (
  x: number,
  height = 2.5,
  { middle = 1 }: { middle?: number } = {},
): StageCamera => ({ x, height, middle });

/** The camera as the app describes it, in the pixels of the picture alone. */
export const lensOf = (
  { x, height, middle }: StageCamera,
  { w, h }: Rect,
): Lens => {
  const scale = h / height;
  return {
    width: w,
    height: h,
    ratio: 1,
    scale,
    originX: w / 2 - x * scale,
    groundY: h / 2 + middle * scale,
  };
};
