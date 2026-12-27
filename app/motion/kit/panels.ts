import { controlOfInput } from "@/engine/execution/execution";
import type { RelInput } from "@/types/input";
import type { ControlTag } from "@/render/lab/overlay";
import type { Orbit } from "@/render/lab/orbit";
import { C } from "../data/colours";
import type { Performance } from "../data/performance";
import type { Format, Rect, Stage } from "../engine/scene";
import { easeInOut, lerp, span } from "../engine/time";
import { drawBackdrop, type BackdropLook } from "../layers/backdrop";
import { sideOn, type StageCamera } from "../layers/camera";
import type { Person } from "../layers/fighters";
import type { HandCamera } from "../layers/hands";
import { fadeEdge, headline, type TextStyle } from "./draw";

export const full = ({ W, H }: Stage): Rect => ({ x: 0, y: 0, w: W, h: H });
export interface FighterPicture {
  camera: StageCamera;
  people: readonly Person[];
  look?: BackdropLook;
  /** Burgundy at the top, so a headline can be read. */
  shade?: number;
}
export const fighterPicture = (
  stage: Stage,
  rect: Rect,
  { camera, people, look, shade = 0 }: FighterPicture,
): void => {
  drawBackdrop(stage, rect, camera, look);
  if (shade) {
    const { c } = stage;
    c.save();
    c.globalAlpha *= shade;
    fadeEdge(c, rect, "top", rect.h * 0.5, C.page);
    c.restore();
  }
  stage.film.fighters.draw(stage, rect, camera, people);
};

/** The start page of the website: burgundy for the words, and the dojo comes out of it. */
export const heroPicture = (
  stage: Stage,
  rect: Rect,
  picture: Omit<FighterPicture, "shade">,
  { cover = 1, reach = 0.5 }: { cover?: number; reach?: number } = {},
): void => {
  const { c, format } = stage;
  drawBackdrop(stage, rect, picture.camera, picture.look);
  c.save();
  c.globalAlpha *= cover;
  if (format === "wide") {
    c.fillStyle = C.page;
    c.fillRect(rect.x, rect.y, rect.w * reach * 0.4, rect.h);
    fadeEdge(
      c,
      { ...rect, x: rect.x + rect.w * reach * 0.4 - 1 },
      "left",
      rect.w * reach * 0.7,
      C.page,
    );
  } else {
    c.fillStyle = C.page;
    c.fillRect(rect.x, rect.y, rect.w, rect.h * 0.2);
    fadeEdge(
      c,
      { ...rect, y: rect.y + rect.h * 0.2 - 1 },
      "top",
      rect.h * 0.36,
      C.page,
    );
  }
  c.restore();
  stage.film.fighters.draw(stage, rect, picture.camera, picture.people);
};

export interface HandPicture {
  t: number;
  cameraId?: HandCamera;
  camera?: Orbit;
  hasNames?: boolean;
  tags?: readonly ControlTag[];
  wrong?: readonly string[];
  zoom?: number;
  opacity?: number;
  unit?: number;
}
export const handPicture = (
  stage: Stage,
  rect: Rect,
  take: Performance,
  {
    t,
    cameraId = "player",
    camera,
    hasNames = true,
    tags,
    wrong,
    zoom = 1,
    opacity,
    unit,
  }: HandPicture,
): void => {
  stage.film.hands.draw(stage, rect, take, t, {
    camera:
      camera ??
      stage.film.hands.orbit(take, cameraId, t, {
        aspect: rect.w / rect.h,
        zoom,
      }),
    hasNames,
    tags,
    wrong,
    handOpacity: opacity,
    unit,
  });
};
export { sideOn };

/** Words that point at a finger while it does something. */
export const controlTag = (
  take: Performance,
  input: RelInput,
  label: string,
  color: string,
): ControlTag[] => {
  const control = controlOfInput(take.setup, input);
  return control ? [{ control, text: label, color } as ControlTag] : [];
};

/** A title at the top left, where the format has room for it. */
const TITLES: Record<
  Format,
  { x: number; y: number; size: number; width: number }
> = {
  wide: { x: 80, y: 140, size: 92, width: 940 },
  tall: { x: 60, y: 250, size: 104, width: 960 },
  square: { x: 44, y: 96, size: 66, width: 800 },
};
/** Title over a picture, sized for the format. */
export const title = (
  stage: Stage,
  lines: Parameters<typeof headline>[1],
  frame: number,
  from: number,
  to: number,
  {
    size,
    x,
    y,
    align = "left",
    color,
    step,
    width,
  }: Partial<TextStyle> & {
    x?: number;
    y?: number;
    step?: number;
    width?: number;
  } = {},
): void => {
  const area = TITLES[stage.format];
  headline(
    stage.c,
    lines,
    x ?? area.x,
    y ?? area.y,
    { size: size ?? area.size, align, color },
    frame,
    from,
    to,
    step,
    width ?? (align === "center" ? stage.W - 100 : area.width),
  );
};
/** One big statement in the middle of the frame. */
export const statement = (
  stage: Stage,
  lines: Parameters<typeof headline>[1],
  frame: number,
  from: number,
  to: number,
  y = stage.H * 0.46,
  size = stage.format === "wide" ? 150 : 124,
): void =>
  headline(
    stage.c,
    lines,
    stage.W / 2,
    y,
    { size, align: "center" },
    frame,
    from,
    to,
    12,
    stage.W - 120,
  );

/** The line of the film: a bright frame border that travels across and leaves the next picture behind it. */
export const wipe = (
  { c, W, H }: Stage,
  frame: number,
  from: number,
  length = 16,
  color: string = C.turquoise,
): void => {
  if (frame < from || frame >= from + length) return;
  const place = easeInOut(span(frame, from, from + length));
  const x = lerp(-30, W + 30, place);
  c.save();
  c.fillStyle = color;
  c.globalAlpha = 0.95;
  c.fillRect(x - 5, 0, 10, H);
  c.globalAlpha = 0.16;
  c.fillRect(x - 120, 0, 116, H);
  c.restore();
};
export const person = (
  id: Person["id"],
  take: Performance,
  t: number,
  more: Partial<Person> = {},
): Person => ({ id, at: take.view, t, ...more });
