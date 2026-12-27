import type { InputMask } from "@/types/input";
import { dirOfMask } from "@/engine/input/direction";

export const SOUND_CHANNELS = [
  "master",
  "environment",
  "movement",
  "input",
  "metronome",
  "effects",
] as const;
export type SoundChannel = (typeof SOUND_CHANNELS)[number];
export type SoundLevels = Record<SoundChannel, number>;

export type SoundName =
  | "keyDown"
  | "keyUp"
  | "correct"
  | "wrong"
  | "step"
  | "dash"
  | "backdash"
  | "wave"
  | "uppercut"
  | "electric"
  | "perfectElectric"
  | "block"
  | "hit"
  | "tick"
  | "accent"
  | "soft"
  | "countdown"
  | "go"
  | "win"
  | "record"
  | NoteName;
/** The four notes of a movement: the beat it lands on, down, back or forward, and neutral. */
export type NoteName = "thump" | "low" | "middle" | "high";

interface ToneSpec {
  type: OscillatorType;
  from: number;
  to?: number;
  length: number;
  gain: number;
}
interface SoundSpec {
  channel: Exclude<SoundChannel, "master">;
  tone: ToneSpec;
}

const tone = (
  from: number,
  length: number,
  gain: number,
  type: OscillatorType = "triangle",
  to?: number,
): ToneSpec => ({ type, from, length, gain, to });
const THUMP = tone(150, 0.13, 0.7, "sine", 50);
const LOW = tone(620, 0.06, 0.22);
const MIDDLE = tone(820, 0.06, 0.22);
const HIGH = tone(1040, 0.06, 0.22);
const BELL = tone(1320, 0.12, 0.16);
const KNOCK = tone(90, 0.2, 0.6, "sine", 50);
const CALL = tone(240, 0.05, 0.18);

/** The sounds of the first trainer: short soft notes and one low thump. What is missing here is silent on purpose, such as mistakes and key clicks. */
const SOUNDS: Partial<Record<SoundName, SoundSpec>> = {
  thump: { channel: "input", tone: THUMP },
  low: { channel: "input", tone: LOW },
  middle: { channel: "input", tone: MIDDLE },
  high: { channel: "input", tone: HIGH },
  dash: { channel: "movement", tone: THUMP },
  backdash: { channel: "movement", tone: THUMP },
  wave: { channel: "movement", tone: THUMP },
  tick: { channel: "metronome", tone: MIDDLE },
  soft: { channel: "metronome", tone: HIGH },
  accent: { channel: "metronome", tone: THUMP },
  countdown: { channel: "metronome", tone: MIDDLE },
  go: { channel: "metronome", tone: HIGH },
  correct: { channel: "effects", tone: BELL },
  electric: { channel: "effects", tone: BELL },
  perfectElectric: { channel: "effects", tone: BELL },
  win: { channel: "effects", tone: BELL },
  record: { channel: "effects", tone: BELL },
  block: { channel: "effects", tone: CALL },
  hit: { channel: "effects", tone: KNOCK },
};

/** The note of one input. `isAccent` marks the input a whole round lands on, such as the dash itself. */
export const noteOf = (mask: InputMask, isAccent: boolean): NoteName => {
  if (isAccent) return "thump";
  const dir = dirOfMask(mask);
  return dir === "n"
    ? "high"
    : dir.startsWith("d") && dir !== "df"
      ? "low"
      : "middle";
};

export class SoundEngine {
  private context: AudioContext | null = null;
  private channels = new Map<SoundChannel, GainNode>();
  private noiseBuffer: AudioBuffer | null = null;
  private wind: AudioBufferSourceNode | null = null;
  private levels: SoundLevels;

  constructor(levels: SoundLevels) {
    this.levels = levels;
  }

  /** Browsers only allow sound after a key press or click, so call this from one. */
  unlock(): void {
    if (!this.context) {
      if (typeof AudioContext === "undefined") return;
      this.context = new AudioContext({ latencyHint: "interactive" });
      this.build(this.context);
    }
    if (this.context.state === "suspended") void this.context.resume();
  }

  setLevels(levels: SoundLevels): void {
    this.levels = levels;
    for (const [name, node] of this.channels) node.gain.value = levels[name];
    this.updateWind();
  }

  /** Plays now, or at a moment given in `performance.now()` time. `channel` moves a note to another volume control. */
  play(
    name: SoundName,
    atMs?: number,
    pan = 0,
    channel?: SoundSpec["channel"],
  ): void {
    const { context } = this;
    const found = SOUNDS[name];
    if (!context || context.state !== "running" || !found) return;
    const spec = { ...found, channel: channel ?? found.channel };
    if (this.levels.master === 0 || this.levels[spec.channel] === 0) return;
    const wait = atMs === undefined ? 0 : (atMs - performance.now()) / 1000;
    const at = context.currentTime + Math.max(0, wait);
    const output = this.outputFor(context, spec.channel, pan);
    this.playTone(context, spec.tone, at, output);
  }

  dispose(): void {
    void this.context?.close();
    this.context = null;
    this.wind = null;
    this.channels.clear();
  }

  private build(context: AudioContext): void {
    const master = context.createGain();
    const limiter = context.createDynamicsCompressor();
    master.connect(limiter).connect(context.destination);
    this.channels.set("master", master);
    for (const name of SOUND_CHANNELS) {
      if (name === "master") continue;
      const gain = context.createGain();
      gain.connect(master);
      this.channels.set(name, gain);
    }
    const buffer = context.createBuffer(
      1,
      context.sampleRate,
      context.sampleRate,
    );
    const data = buffer.getChannelData(0);
    for (let index = 0; index < data.length; index++)
      data[index] = Math.random() * 2 - 1;
    this.noiseBuffer = buffer;
    this.setLevels(this.levels);
  }

  private outputFor(
    context: AudioContext,
    channel: SoundChannel,
    pan: number,
  ): AudioNode {
    const gain = this.channels.get(channel) as GainNode;
    if (pan === 0) return gain;
    const panner = context.createStereoPanner();
    panner.pan.value = pan;
    panner.connect(gain);
    return panner;
  }

  private playTone(
    context: AudioContext,
    spec: ToneSpec,
    at: number,
    output: AudioNode,
  ): void {
    const oscillator = context.createOscillator();
    oscillator.type = spec.type;
    oscillator.frequency.setValueAtTime(spec.from, at);
    if (spec.to)
      oscillator.frequency.exponentialRampToValueAtTime(
        spec.to,
        at + spec.length,
      );
    const gain = context.createGain();
    gain.gain.setValueAtTime(spec.gain, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + spec.length);
    oscillator.connect(gain).connect(output);
    oscillator.start(at);
    oscillator.stop(at + spec.length + 0.02);
  }

  /** A quiet wind loop for the stage. */
  private updateWind(): void {
    const { context } = this;
    if (!context) return;
    const isWanted = this.levels.environment > 0 && this.levels.master > 0;
    if (isWanted && !this.wind) {
      const source = context.createBufferSource();
      source.buffer = this.noiseBuffer;
      source.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 260;
      const gain = context.createGain();
      gain.gain.value = 0.12;
      source
        .connect(filter)
        .connect(gain)
        .connect(this.channels.get("environment") as GainNode);
      source.start();
      this.wind = source;
    } else if (!isWanted && this.wind) {
      this.wind.stop();
      this.wind = null;
    }
  }
}
