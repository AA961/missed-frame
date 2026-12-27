import type { Format, MotionScene } from "../engine/scene";
import type { Cue, Score } from "../engine/sound";
import { OUTPUT_FPS } from "../engine/time";
import { SCENES } from "../scenes";

/** A piece of one scene, on the frames of that scene. */
export interface Clip {
  scene: string;
  from: number;
  to: number;
}
export interface Cut {
  id: string;
  title: string;
  /** Formats this cut is exported in. The preview can show each cut in every format. */
  formats: readonly Format[];
  /** Frames at the end that melt into the beginning, so the clip repeats without a jump. */
  loopFade?: number;
  clips: readonly Clip[];
}

const whole = (id: string): Clip => ({
  scene: id,
  from: 0,
  to: sceneById(id).length,
});
export const sceneById = (id: string): MotionScene => {
  const scene = SCENES.find((item) => item.id === id);
  if (!scene) throw new Error(`There is no scene called ${id}`);
  return scene;
};
const clip = (scene: string, from: number, to: number): Clip => ({
  scene,
  from,
  to,
});

/** First frame of every scene in the master. */
export const SCENE_STARTS: ReadonlyMap<string, number> = (() => {
  let at = 0;
  return new Map(
    SCENES.map((scene): [string, number] => {
      const start = at;
      at += scene.length;
      return [scene.id, start];
    }),
  );
})();

export const MASTER: Cut = {
  id: "master",
  title: "Master, 120 seconds",
  formats: ["wide"],
  clips: SCENES.map(({ id }) => whole(id)),
};
const FILMS: readonly Cut[] = [
  {
    id: "introduction-60s",
    title: "Introduction, 60 seconds",
    formats: ["wide", "tall"],
    clips: [
      whole("missing-frame"),
      whole("introduction"),
      clip("backdash-why", 0, 420),
      clip("hands", 92, 392),
      clip("backdash-steps", 400, 756),
      clip("backdash-mistakes", 0, 480),
      clip("electric", 400, 764),
      clip("replay", 176, 392),
      clip("controllers", 120, 444),
      clip("personal", 120, 240),
      whole("finale"),
    ],
  },
  {
    id: "trailer-30s",
    title: "Trailer, 30 seconds",
    formats: ["wide", "square"],
    clips: [
      clip("missing-frame", 78, 360),
      clip("introduction", 78, 216),
      clip("backdash-why", 0, 176),
      clip("hands", 204, 324),
      clip("backdash-steps", 600, 756),
      clip("backdash-mistakes", 0, 220),
      clip("electric", 440, 594),
      clip("electric", 668, 764),
      clip("controllers", 174, 332),
      whole("finale"),
    ],
  },
  {
    id: "ad-15s",
    title: "Advert, 15 seconds",
    formats: ["wide"],
    clips: [
      clip("missing-frame", 148, 360),
      clip("backdash-why", 0, 100),
      clip("backdash-steps", 640, 700),
      clip("backdash-mistakes", 40, 200),
      clip("electric", 668, 736),
      whole("finale"),
    ],
  },
];
const LOOP_FADE = 24;
/** Short silent pictures for the website. */
const LOOPS: readonly Cut[] = (
  [
    [
      "execution-lab-hero-loop",
      "Hero loop",
      [
        clip("backdash-steps", 504, 660),
        clip("electric", 668, 764),
        clip("backdash-mistakes", 50, 200),
        clip("controllers", 174, 282),
        clip("replay", 56, 170),
      ],
    ],
    ["korean-backdash", "Korean backdash", [clip("backdash-steps", 0, 756)]],
    [
      "backdash-mistakes",
      "Korean backdash mistakes",
      [whole("backdash-mistakes")],
    ],
    ["finger-simulation", "Finger simulation", [clip("hands", 70, 540)]],
    [
      "electric-wind-god-fist",
      "Electric Wind God Fist",
      [clip("electric", 130, 764)],
    ],
    [
      "frame-analysis",
      "Frame analysis",
      [clip("electric", 400, 764), clip("replay", 246, 386)],
    ],
    ["wavedash", "Wavedash", [whole("wavedash")]],
    ["rhythm-training", "Rhythm training", [clip("rhythm", 0, 420)]],
    ["replay-comparison", "Replay comparison", [whole("replay")]],
    [
      "keyboard-input",
      "Keyboard and notation",
      [clip("controllers", 0, 120), whole("notation")],
    ],
    ["controller-showcase", "Controllers", [clip("controllers", 24, 540)]],
  ] as const
).map(([id, title, clips]): Cut => ({
  id: `loop-${id}`,
  title: `Loop: ${title}`,
  formats: ["wide"],
  clips,
  loopFade: LOOP_FADE,
}));
export const CUTS: readonly Cut[] = [MASTER, ...FILMS, ...LOOPS];
export const cutById = (id: string): Cut =>
  CUTS.find((cut) => cut.id === id) ?? {
    id,
    title: sceneById(id).title,
    formats: ["wide", "tall", "square"],
    clips: [whole(id)],
  };

export const lengthOf = ({ clips }: Pick<Cut, "clips">): number =>
  clips.reduce((sum, { from, to }) => sum + to - from, 0);

/** Which scene a frame of the cut belongs to, and which frame of that scene. */
export const locate = (
  { clips }: Pick<Cut, "clips">,
  frame: number,
): { scene: MotionScene; frame: number; clip: number; start: number } => {
  let start = 0;
  for (const [index, { scene, from, to }] of clips.entries()) {
    if (frame < start + to - from || index === clips.length - 1)
      return {
        scene: sceneById(scene),
        frame: Math.min(to - 1, from + frame - start),
        clip: index,
        start,
      };
    start += to - from;
  }
  throw new Error("This cut has no clips");
};

export const cuesOf = ({ clips }: Pick<Cut, "clips">): Cue[] => {
  let start = 0;
  return clips
    .flatMap(({ scene, from, to }) => {
      const at = start - from;
      start += to - from;
      return (sceneById(scene).cues?.() ?? [])
        .filter((cue) => cue.at >= from && cue.at < to)
        .map((cue) => ({ ...cue, at: cue.at + at }));
    })
    .sort((a, b) => a.at - b.at);
};

/** How full the music is in each scene. It steps back where the inputs have to be heard. */
const ENERGY: Record<string, number> = {
  "missing-frame": 0,
  introduction: 0.55,
  "backdash-why": 0.6,
  hands: 0.35,
  "backdash-steps": 0.35,
  "backdash-mistakes": 0.3,
  electric: 0.35,
  wavedash: 0.65,
  rhythm: 0.25,
  replay: 0.35,
  notation: 0.5,
  controllers: 0.7,
  personal: 0.85,
  finale: 0.9,
};
export const scoreOf = (cut: Pick<Cut, "clips">): Score => {
  const length = lengthOf(cut);
  return {
    length,
    cues: cuesOf(cut),
    energy: (seconds) => {
      const frame = Math.min(length - 1, Math.round(seconds * OUTPUT_FPS));
      const { scene } = locate(cut, frame);
      // The end thins out, so the film can begin again.
      const end = Math.min(1, (length - frame) / 200);
      return (ENERGY[scene.id] ?? 0.4) * end;
    },
  };
};
