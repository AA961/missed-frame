import { C } from "../data/colours";
import type { Performance } from "../data/performance";
import type { Rect, Stage } from "../engine/scene";
import type { StageCamera } from "../layers/camera";
import type { Person } from "../layers/fighters";
import type { HandCamera } from "../layers/hands";
import type { ControlTag } from "@/render/lab/overlay";
import { fadeEdge, headline, line } from "./draw";
import { fighterPicture, handPicture, person, sideOn } from "./panels";

/** The Practice page in its simplest form: the stage and the hands, the lane below them, and a band for words. */
export interface PracticeAreas {
  fighter: Rect;
  hands: Rect;
  lane: Rect;
  band: Rect;
  /** Where the words of the band begin when the three keys stand beside them. */
  words: { x: number; y: number; w: number; size: number };
  keys: { x: number; y: number; size: number };
  tile: number;
}
export const practiceAreas = ({ format }: Stage): PracticeAreas => {
  if (format === "tall")
    return {
      fighter: { x: 0, y: 0, w: 1080, h: 720 },
      hands: { x: 0, y: 720, w: 1080, h: 520 },
      lane: { x: 0, y: 1240, w: 1080, h: 230 },
      band: { x: 0, y: 1470, w: 1080, h: 450 },
      words: { x: 50, y: 1580, w: 980, size: 88 },
      keys: { x: 670, y: 1040, size: 116 },
      tile: 88,
    };
  if (format === "square")
    return {
      fighter: { x: 0, y: 0, w: 610, h: 580 },
      hands: { x: 610, y: 0, w: 470, h: 580 },
      lane: { x: 0, y: 580, w: 1080, h: 190 },
      band: { x: 0, y: 770, w: 1080, h: 310 },
      words: { x: 40, y: 862, w: 1000, size: 68 },
      keys: { x: 770, y: 470, size: 90 },
      tile: 66,
    };
  return {
    fighter: { x: 0, y: 0, w: 1120, h: 640 },
    hands: { x: 1120, y: 0, w: 800, h: 640 },
    lane: { x: 0, y: 640, w: 1920, h: 210 },
    band: { x: 0, y: 850, w: 1920, h: 230 },
    words: { x: 620, y: 948, w: 1240, size: 80 },
    keys: { x: 50, y: 884, size: 158 },
    tile: 78,
  };
};

export interface PracticePicture {
  take: Performance;
  t: number;
  id?: Person["id"];
  more?: Partial<Person>;
  /** Others on the stage, drawn first. */
  others?: readonly Person[];
  camera?: StageCamera;
  dim?: number;
  tags?: readonly ControlTag[];
  wrong?: readonly string[];
  cameraId?: HandCamera;
  zoom?: number;
}
/** Metres from top to bottom that leave room for the steps under the feet. */
const TALL = 2.75;
export const practicePicture = (
  stage: Stage,
  {
    take,
    t,
    id = "zaid",
    more,
    others = [],
    camera,
    dim = 0,
    tags,
    wrong,
    cameraId = "move",
    zoom = 0.95,
  }: PracticePicture,
): PracticeAreas => {
  const { c } = stage;
  const areas = practiceAreas(stage);
  const { fighter, hands, lane, band } = areas;
  c.fillStyle = C.page;
  c.fillRect(0, 0, stage.W, stage.H);
  fighterPicture(stage, fighter, {
    camera: camera ?? sideOn(take.view(t).x + 0.12, TALL, { middle: 1 }),
    people: [...others, person(id, take, t, more)],
    look: { dim },
  });
  handPicture(stage, hands, take, { t, cameraId, tags, wrong, zoom });
  c.fillStyle = C.panel;
  c.fillRect(lane.x, lane.y, lane.w, lane.h);
  c.fillStyle = C.raised;
  c.fillRect(band.x, band.y, band.w, band.h);
  for (const y of [lane.y, band.y])
    line(
      c,
      [
        [0, y],
        [stage.W, y],
      ],
      C.line,
      2,
      0.7,
    );
  if (stage.format === "tall")
    fadeEdge(c, { x: 0, y: 0, w: stage.W, h: 150 }, "top", 150, C.page);
  else
    line(
      c,
      [
        [hands.x, 0],
        [hands.x, hands.h],
      ],
      C.line,
      3,
    );
  return areas;
};

/** Words in the band under the lane. */
export const bandTitle = (
  stage: Stage,
  lines: Parameters<typeof headline>[1],
  frame: number,
  from: number,
  to: number,
  {
    isAlone = false,
    size,
    y = 0,
  }: { isAlone?: boolean; size?: number; y?: number } = {},
): void => {
  const { words } = practiceAreas(stage);
  const x = isAlone && stage.format === "wide" ? 80 : words.x;
  headline(
    stage.c,
    lines,
    x,
    words.y + y,
    { size: size ?? words.size },
    frame,
    from,
    to,
    7,
    stage.W - x - 50,
  );
};
