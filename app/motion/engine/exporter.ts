import {
  CUTS,
  SCENE_STARTS,
  cutById,
  lengthOf,
  locate,
  sceneById,
  scoreOf,
  type Cut,
} from "../data/storyboard";
import { DEFAULT_VOLUMES, renderScore, type Volumes } from "./sound";
import { Film, type FilmOptions } from "./film";

/** Samples as a WAV file with 16 bits. */
export const wavOf = (buffer: AudioBuffer): ArrayBuffer => {
  const { numberOfChannels: channels, length, sampleRate } = buffer;
  const bytes = length * channels * 2;
  const view = new DataView(new ArrayBuffer(44 + bytes));
  const word = (at: number, value: string): void =>
    [...value].forEach((letter, index) =>
      view.setUint8(at + index, letter.charCodeAt(0)),
    );
  word(0, "RIFF");
  view.setUint32(4, 36 + bytes, true);
  word(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  word(36, "data");
  view.setUint32(40, bytes, true);
  const data = Array.from({ length: channels }, (_, index) =>
    buffer.getChannelData(index),
  );
  let at = 44;
  for (let index = 0; index < length; index++)
    for (const channel of data) {
      view.setInt16(
        at,
        Math.max(-1, Math.min(1, channel[index])) * 32767,
        true,
      );
      at += 2;
    }
  return view.buffer as ArrayBuffer;
};

const textOf = (data: ArrayBuffer): string => {
  const bytes = new Uint8Array(data);
  let out = "";
  for (let at = 0; at < bytes.length; at += 32768)
    out += String.fromCharCode(...bytes.subarray(at, at + 32768));
  return btoa(out);
};

/** A film as a list of frames of the master. */
export interface CutPlan extends Omit<Cut, "clips"> {
  name: string;
  length: number;
  frames: number[];
  poster: number;
}
const FILES: Record<string, string> = {
  master: "execution-lab-master-60fps",
  "introduction-60s": "execution-lab-introduction",
  "trailer-30s": "execution-lab-trailer-30s",
  "ad-15s": "execution-lab-ad-15s",
};
const planOf = ({ clips, ...cut }: Cut): CutPlan => {
  const frames = clips.flatMap(({ scene, from, to }) =>
    Array.from(
      { length: to - from },
      (_, index) => SCENE_STARTS.get(scene)! + from + index,
    ),
  );
  return {
    ...cut,
    name: FILES[cut.id] ?? cut.id.replace(/^loop-/, ""),
    length: frames.length - (cut.loopFade ?? 0),
    frames,
    poster: cut.loopFade ? Math.floor(frames.length * 0.4) : frames.length - 60,
  };
};

/** What the export script calls in the page: one picture for one frame number, with nothing in between. */
export interface ExportPage {
  plans: () => CutPlan[];
  open: (
    cut: string,
    options: FilmOptions,
  ) => Promise<{ frames: number; width: number; height: number }>;
  frame: (index: number, quality: number) => string;
  sound: (cut: string, volumes?: Partial<Volumes>) => Promise<string>;
}
export const makeExportPage = (canvas: HTMLCanvasElement): ExportPage => {
  let film: Film | null = null;
  let cut = cutById("master");
  return {
    plans: () => CUTS.map(planOf),
    open: async (id, options) => {
      cut = cutById(id);
      if (film) film.setOptions(options);
      else film = new Film(canvas, options);
      for (const id of new Set(cut.clips.map((clip) => clip.scene)))
        await film.prepare(sceneById(id));
      return {
        frames: lengthOf(cut),
        width: canvas.width,
        height: canvas.height,
      };
    },
    frame: (index, quality) => {
      const { scene, frame } = locate(cut, index);
      film!.draw(scene, frame);
      return canvas.toDataURL("image/jpeg", quality).slice(23);
    },
    sound: async (id, volumes = {}) =>
      textOf(
        wavOf(
          await renderScore(scoreOf(cutById(id)), {
            ...DEFAULT_VOLUMES,
            ...volumes,
          }),
        ),
      ),
  };
};
