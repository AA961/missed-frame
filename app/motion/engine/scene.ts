import type { Cue } from "./sound";
import type { Film } from "./film";

export type Format = "wide" | "tall" | "square";
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** What a scene draws with. Every number is in design pixels, whatever the size of the export. */
export interface Stage {
  c: CanvasRenderingContext2D;
  W: number;
  H: number;
  format: Format;
  film: Film;
}

/**
 * One part of the film. `draw` depends on nothing but the frame, so any frame can be shown at once,
 * forwards or backwards, and always looks the same.
 */
export interface MotionScene {
  id: string;
  title: string;
  /** Output frames. */
  length: number;
  prepare?: (film: Film) => Promise<void> | void;
  draw: (frame: number, stage: Stage) => void;
  /** Sounds of this scene, on its own frames. */
  cues?: () => Cue[];
}

export const FORMATS: Record<Format, { W: number; H: number }> = {
  wide: { W: 1920, H: 1080 },
  tall: { W: 1080, H: 1920 },
  square: { W: 1080, H: 1080 },
};
