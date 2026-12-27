import { createHash } from "node:crypto";
import { defaultProfiles } from "@/engine/input/bindings";
import { ReferenceTimeline } from "@/engine/recognition/reference";
import type { Recording } from "@/engine/replay/recording";
import { buildReplay } from "@/engine/replay/replay";
import { PracticeSession } from "@/engine/session/practiceSession";
import { FRAME_MS } from "@/engine/timing/constants";
import { routesFor, TECHNIQUES } from "@/techniques/library";
import { CHARACTERS } from "@/types/technique";
import { BIT, inputsIn, type RelInput } from "@/types/input";

/**
 * The same timestamped key presses for every technique, route and character, once as written and twice with uneven timing.
 * This file only uses parts that the Vue + Vite version has under the same names, so it can run there unchanged.
 * That is how engine-runs.json was made: from the version before the Nuxt migration.
 */
export interface EngineRun {
  presses: number;
  reps: number;
  mistakes: number;
  recordings: number;
  digest: string;
}

const REPS = 4;
const bindings = defaultProfiles()[0].bindings;

/** A fixed row of numbers from 0 to 1. The same seed always gives the same row. */
const randomFrom = (seed: number) => (): number => {
  seed = (seed + 0x6d2b79f5) | 0;
  let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
  return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
};
/** Other processors may differ in the last digits of a sine, which no player can notice. */
const rounded = (_key: string, value: unknown): unknown =>
  typeof value === "number" && !Number.isInteger(value)
    ? Number(value.toFixed(5))
    : value;

const codeOf = (input: RelInput, side: "p1" | "p2"): string => {
  if (input === "back") return bindings[side === "p1" ? "left" : "right"][0];
  if (input === "fwd") return bindings[side === "p1" ? "right" : "left"][0];
  return bindings[input][0];
};

export const runEverything = (): Record<string, EngineRun> => {
  const runs: Record<string, EngineRun> = {};
  let seed = 1;
  for (const technique of TECHNIQUES) {
    for (const character of CHARACTERS) {
      for (const route of routesFor(technique, character)) {
        for (const [style, jitterFrames] of [
          ["exact", 0],
          ["uneven", 1.5],
          ["sloppy", 4],
        ] as const) {
          const random = randomFrom(seed++);
          const side = style === "uneven" ? "p2" : "p1";
          const results: unknown[] = [];
          const recordings: Recording[] = [];
          const sounds: string[] = [];
          const count = { reps: 0, mistakes: 0 };
          const session = new PracticeSession(
            {
              technique,
              routeId: route.id,
              character,
              side,
              bindings,
              socd: "neutral",
              mode: "rhythm",
              isTimed: style !== "exact",
              speed: 1,
              tolerance: 2,
              overlapMs: 0,
              cancelWindow: [11, 13],
              stage: {
                mode: style === "sloppy" ? "walls" : "endless",
                metres: 12,
              },
              hasOpponent: true,
              metronome: {
                isOn: true,
                source: "technique",
                bpm: 120,
                accentEvery: 4,
                hasStereoCues: false,
                hasSound: true,
              },
              hasCountdown: false,
              scenario: {
                windupFrames: 24,
                minWaitFrames: 40,
                maxWaitFrames: 41,
              },
              reactionPool: [],
              random,
            },
            {
              onChange: () => undefined,
              onRep: (result) => {
                results.push(result);
                count[result.isOk ? "reps" : "mistakes"]++;
              },
              onRecording: (recording) => {
                recordings.push(recording);
              },
              onSound: (name) => {
                sounds.push(name);
              },
              onWall: (wall) => {
                results.push(wall);
              },
            },
            0,
          );
          session.start(0);
          let now = 0;
          const path: unknown[] = [];
          const runTo = (end: number): void => {
            while (now + 1000 / 60 < end) session.update((now += 1000 / 60));
            session.update((now = Math.max(now, end)));
            path.push(session.me.sim.x, session.me.sim.action);
          };
          const { events } = new ReferenceTimeline(route, REPS);
          let held = 0;
          let at = 2 * FRAME_MS;
          let last = 0;
          for (const event of events) {
            at = Math.max(
              at +
                (event.frame - last) * FRAME_MS +
                (event.frame === last
                  ? 0
                  : (random() - 0.5) * jitterFrames * FRAME_MS),
              now,
            );
            last = event.frame;
            runTo(at);
            if (event.isDown) session.keyDown(codeOf(event.input, side), at);
            else session.keyUp(codeOf(event.input, side), at);
            held = event.isDown
              ? held | BIT[event.input]
              : held & ~BIT[event.input];
          }
          runTo(now + 20 * FRAME_MS);
          for (const input of inputsIn(held))
            session.keyUp(codeOf(input, side), now);
          runTo(now + 60 * FRAME_MS);
          session.stop(now);
          const kept = recordings.map((recording) => ({
            ...recording,
            id: "",
            at: 0,
          }));
          const replays = recordings
            .map(buildReplay)
            .map((replay) => [replay.rows, replay.inputs]);
          const text = JSON.stringify(
            [results, path, sounds, kept, replays],
            rounded,
          );
          runs[`${technique.id}/${route.id}/${character}/${style}`] = {
            presses: events.length,
            ...count,
            recordings: recordings.length,
            digest: createHash("sha256")
              .update(text)
              .digest("hex")
              .slice(0, 16),
          };
        }
      }
    }
  }
  return runs;
};
