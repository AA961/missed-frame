import { OUTPUT_FPS, seeded } from "./time";

/** Three groups with their own volume, like the sound settings of the app. */
export const BUSES = ["music", "interface", "rhythm"] as const;
export type Bus = (typeof BUSES)[number];
export type SoundName =
  | "tick"
  | "low"
  | "mid"
  | "high"
  | "lift"
  | "bell"
  | "knock"
  | "rise"
  | "air"
  | "spark"
  | "step"
  | "count"
  | "swell";
export interface Cue {
  /** Output frame. */
  at: number;
  sound: SoundName;
  gain?: number;
}
export type Volumes = Record<Bus, number>;
export const DEFAULT_VOLUMES: Volumes = {
  music: 0.8,
  interface: 0.8,
  rhythm: 0.9,
};

/** Input sounds are the rhythm. Everything else belongs to the picture. */
export const BUS_OF: Record<SoundName, Bus> = {
  tick: "interface",
  low: "rhythm",
  mid: "rhythm",
  high: "rhythm",
  lift: "rhythm",
  count: "rhythm",
  bell: "interface",
  knock: "interface",
  rise: "interface",
  air: "interface",
  spark: "interface",
  step: "interface",
  swell: "interface",
};

type Voice = (
  context: BaseAudioContext,
  out: AudioNode,
  at: number,
  gain: number,
) => void;
const noiseOf = new WeakMap<BaseAudioContext, AudioBuffer>();
/** One second of noise. It comes from a fixed row of numbers, so it is the same each time. */
const noise = (context: BaseAudioContext): AudioBuffer => {
  const known = noiseOf.get(context);
  if (known) return known;
  const buffer = context.createBuffer(
    1,
    context.sampleRate,
    context.sampleRate,
  );
  const data = buffer.getChannelData(0);
  for (let index = 0; index < data.length; index++)
    data[index] = seeded(index * 0.731) * 2 - 1;
  noiseOf.set(context, buffer);
  return buffer;
};

const fall = (
  context: BaseAudioContext,
  out: AudioNode,
  at: number,
  gain: number,
  length: number,
  attack = 0.004,
): GainNode => {
  const node = context.createGain();
  node.gain.setValueAtTime(0.0001, at);
  node.gain.linearRampToValueAtTime(gain, at + attack);
  node.gain.exponentialRampToValueAtTime(0.0001, at + length);
  node.connect(out);
  return node;
};
const tone =
  (
    type: OscillatorType,
    from: number,
    to: number,
    length: number,
    level: number,
    attack = 0.004,
  ): Voice =>
  (context, out, at, gain) => {
    const wave = context.createOscillator();
    wave.type = type;
    wave.frequency.setValueAtTime(from, at);
    if (to !== from)
      wave.frequency.exponentialRampToValueAtTime(to, at + length * 0.8);
    wave.connect(fall(context, out, at, gain * level, length, attack));
    wave.start(at);
    wave.stop(at + length + 0.02);
  };
const hiss =
  (
    type: BiquadFilterType,
    from: number,
    to: number,
    length: number,
    level: number,
    attack = 0.01,
    q = 0.8,
  ): Voice =>
  (context, out, at, gain) => {
    const source = context.createBufferSource();
    source.buffer = noise(context);
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + length);
    source
      .connect(filter)
      .connect(fall(context, out, at, gain * level, length, attack));
    source.start(at);
    source.stop(at + length + 0.02);
  };
const both =
  (...voices: Voice[]): Voice =>
  (...args) =>
    voices.forEach((voice) => voice(...args));

/** Soft, short and warm. The input tones are the ones of the app. */
const VOICES: Record<SoundName, Voice> = {
  tick: tone("sine", 1560, 1300, 0.035, 0.09, 0.001),
  low: tone("triangle", 620, 620, 0.09, 0.26),
  mid: tone("triangle", 820, 820, 0.09, 0.24),
  high: both(
    tone("triangle", 1040, 1040, 0.11, 0.24),
    tone("sine", 150, 60, 0.12, 0.3),
  ),
  lift: tone("sine", 420, 380, 0.05, 0.1),
  count: tone("triangle", 520, 520, 0.05, 0.14),
  bell: both(
    tone("sine", 1320, 1320, 0.5, 0.15),
    tone("sine", 1980, 1980, 0.35, 0.05),
  ),
  knock: tone("sine", 110, 52, 0.26, 0.6),
  rise: tone("sine", 330, 660, 0.24, 0.08, 0.05),
  air: hiss("bandpass", 420, 2200, 0.36, 0.17, 0.16, 0.7),
  // A soft crackle under a clear chord. No harsh buzz.
  spark: both(
    hiss("bandpass", 5200, 1500, 0.4, 0.2, 0.003, 1.4),
    tone("sine", 880, 880, 0.9, 0.09),
    tone("sine", 1318.5, 1318.5, 0.75, 0.07),
    tone("sine", 170, 48, 0.4, 0.6),
  ),
  step: tone("sine", 120, 55, 0.11, 0.24),
  swell: tone("sine", 110, 146.8, 1.3, 0.1, 0.9),
};

const NOTE = (semitones: number): number => 220 * 2 ** (semitones / 12);
/** Chords in D minor, four seconds each: bass, then the notes of the pad. */
const CHORDS = [
  [-19, [-7, -4, 0, 5]],
  [-23, [-7, -4, -2, 3]],
  [-16, [-9, -4, 0, 3]],
  [-21, [-9, -5, -2, 2]],
] as const;
const BEAT = 0.5;

export interface MusicShape {
  /** Seconds. */
  length: number;
  /** 0 is only the pad, 1 is everything. Read at each beat. */
  energy: (seconds: number) => number;
}

/** The music, written as code: a warm pad, a soft pulse at 120 beats a minute and a few plucked notes. A beat is exactly 30 frames. */
export const playMusic = (
  context: BaseAudioContext,
  out: AudioNode,
  start: number,
  { length, energy }: MusicShape,
  from = 0,
): void => {
  const warm = context.createBiquadFilter();
  warm.type = "lowpass";
  warm.frequency.value = 1500;
  const room = context.createDelay(1);
  room.delayTime.value = BEAT * 0.75;
  const back = context.createGain();
  back.gain.value = 0.32;
  const wet = context.createGain();
  wet.gain.value = 0.34;
  warm.connect(out);
  warm.connect(room).connect(back).connect(room);
  room.connect(wet).connect(out);
  const plan = (at: number, play: (when: number) => void): void => {
    if (at >= from - 1e-6 && at < length) play(start + at - from);
  };
  for (let bar = 0; bar * 4 < length; bar++) {
    const at = bar * 4;
    const [root, notes] = CHORDS[bar % CHORDS.length];
    const level = energy(at);
    // A pad that is already sounding begins again when the preview starts in the middle.
    const begin = Math.max(at, from);
    if (at + 4 > from && level > 0) {
      const left = Math.min(4.6, length - begin, at + 4.6 - begin);
      if (left > 0.3) {
        for (const [index, note] of notes.entries()) {
          const wave = context.createOscillator();
          wave.type = index % 2 ? "sine" : "triangle";
          wave.frequency.value = NOTE(note);
          wave.detune.value = (index - 1.5) * 4;
          const gain = context.createGain();
          const when = start + begin - from;
          gain.gain.setValueAtTime(0.0001, when);
          gain.gain.linearRampToValueAtTime(
            0.026 + 0.018 * level,
            when + Math.min(0.9, left * 0.4),
          );
          gain.gain.setValueAtTime(0.026 + 0.018 * level, when + left * 0.7);
          gain.gain.linearRampToValueAtTime(0.0001, when + left);
          wave.connect(gain).connect(warm);
          wave.start(when);
          wave.stop(when + left + 0.02);
        }
      }
    }
    for (let beat = 0; beat < 8; beat++) {
      const time = at + beat * BEAT;
      const power = energy(time);
      if (power > 0.3 && beat % 2 === 0)
        plan(time, (when) =>
          tone("sine", 118, 44, 0.24, 0.5 * power)(context, out, when, 1),
        );
      if (power > 0.3)
        plan(time + BEAT / 2, (when) =>
          hiss(
            "highpass",
            7000,
            8000,
            0.04,
            0.035 * power,
            0.002,
          )(context, out, when, 1),
        );
      if (power > 0.2 && [0, 3, 6].includes(beat))
        plan(time, (when) =>
          tone(
            "triangle",
            NOTE(root),
            NOTE(root),
            0.62,
            0.24 * power,
            0.012,
          )(context, warm, when, 1),
        );
      if (power > 0.45) {
        const note = notes[Math.floor(seeded(bar * 8 + beat) * notes.length)];
        const isOff = seeded(bar * 31 + beat * 7) > 0.45;
        plan(time + (isOff ? BEAT / 2 : 0), (when) =>
          tone(
            "triangle",
            NOTE(note + 12),
            NOTE(note + 12),
            0.34,
            0.09 * power,
            0.005,
          )(context, warm, when, 1),
        );
      }
    }
  }
};

export interface Score {
  /** Output frames. */
  length: number;
  cues: readonly Cue[];
  energy: (seconds: number) => number;
}

/** The nodes of one playback. Preview and export build the same graph. */
export const playScore = (
  context: BaseAudioContext,
  out: AudioNode,
  score: Score,
  volumes: Volumes,
  start = 0,
  fromFrame = 0,
): Record<Bus, GainNode> => {
  const buses = Object.fromEntries(
    BUSES.map((bus) => {
      const node = context.createGain();
      node.gain.value = volumes[bus];
      node.connect(out);
      return [bus, node];
    }),
  ) as Record<Bus, GainNode>;
  playMusic(
    context,
    buses.music,
    start,
    { length: score.length / OUTPUT_FPS, energy: score.energy },
    fromFrame / OUTPUT_FPS,
  );
  for (const { at, sound, gain = 1 } of score.cues) {
    if (at < fromFrame || at >= score.length) continue;
    VOICES[sound](
      context,
      buses[BUS_OF[sound]],
      start + (at - fromFrame) / OUTPUT_FPS,
      gain,
    );
  }
  return buses;
};

/** Brings the quiet mix to the loudness people expect on the web. The limiter keeps the peaks in place. */
const LEVEL = 2.2;

/** Loudest sample in a finished soundtrack. Leaves room for what a player adds between samples. */
const CEILING = 0.7;

/** Turns down slightly before a peak and slowly back up, so nothing is cut off and nothing crackles. */
const tamePeaks = (buffer: AudioBuffer): AudioBuffer => {
  const ahead = Math.round(buffer.sampleRate * 0.005);
  const back = Math.exp(-1 / (buffer.sampleRate * 0.12));
  const sides = Array.from({ length: buffer.numberOfChannels }, (_, index) =>
    buffer.getChannelData(index),
  );
  const gains = new Float32Array(buffer.length);
  for (let index = 0; index < buffer.length; index++)
    gains[index] = Math.min(
      1,
      CEILING /
        Math.max(CEILING, ...sides.map((side) => Math.abs(side[index]!))),
    );
  // Down in a straight line that ends on the peak.
  for (let index = buffer.length - 2; index >= 0; index--)
    gains[index] = Math.min(gains[index]!, gains[index + 1]! + 1 / ahead);
  let gain = 1;
  for (let index = 0; index < buffer.length; index++) {
    gain = Math.min(gains[index]!, 1 - (1 - gain) * back);
    for (const side of sides) side[index]! *= gain;
  }
  return buffer;
};

/** The whole soundtrack as samples, two channels at 48 kHz. */
export const renderScore = async (
  score: Score,
  volumes: Volumes,
): Promise<AudioBuffer> => {
  const rate = 48000;
  const context = new OfflineAudioContext(
    2,
    Math.round((score.length / OUTPUT_FPS) * rate),
    rate,
  );
  const limit = context.createDynamicsCompressor();
  limit.threshold.value = -8;
  limit.ratio.value = 8;
  limit.attack.value = 0.003;
  limit.release.value = 0.15;
  limit.connect(context.destination);
  const level = context.createGain();
  level.gain.value = LEVEL;
  level.connect(limit);
  playScore(context, level, score, volumes);
  return tamePeaks(await context.startRendering());
};
