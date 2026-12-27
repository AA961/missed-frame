import type { MotionScene } from "../engine/scene";
import { missingFrame } from "./s01MissingFrame";
import { introduction } from "./s02Introduction";
import { backdashWhy } from "./s03BackdashWhy";
import { hands } from "./s04Hands";
import { backdashSteps } from "./s05BackdashSteps";
import { backdashMistakes } from "./s06BackdashMistakes";
import { electric } from "./s07Electric";
import { wavedash } from "./s08Wavedash";
import { rhythmTraining } from "./s09Rhythm";
import { replay } from "./s10Replay";
import { notation } from "./s11Notation";
import { controllers } from "./s12Controllers";
import { personal } from "./s13Personal";
import { finale } from "./s14Finale";

/** The film, in order. Their lengths add up to 7,200 frames. More than a third of them teach the Korean backdash. */
export const SCENES: readonly MotionScene[] = [
  missingFrame,
  introduction,
  backdashWhy,
  hands,
  backdashSteps,
  backdashMistakes,
  electric,
  wavedash,
  rhythmTraining,
  replay,
  notation,
  controllers,
  personal,
  finale,
];
