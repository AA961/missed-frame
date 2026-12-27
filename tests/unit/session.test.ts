import { describe, expect, it } from "vitest";
import { defaultProfiles } from "@/engine/input/bindings";
import { FRAME_MS } from "@/engine/timing/constants";
import {
  PracticeSession,
  type SessionConfig,
} from "@/engine/session/practiceSession";
import type { Recording } from "@/engine/replay/recording";
import { exportRecording, importRecording } from "@/engine/replay/recording";
import { buildReplay, ReplayPlayer } from "@/engine/replay/replay";
import type { RepResult } from "@/types/result";
import { techniqueById } from "@/techniques/library";

const bindings = defaultProfiles()[0].bindings;

const setup = (techniqueId: string, changes: Partial<SessionConfig> = {}) => {
  const technique = techniqueById(techniqueId);
  if (!technique) throw new Error(techniqueId);
  const reps: RepResult[] = [];
  const recordings: Recording[] = [];
  const walls: string[] = [];
  const config: SessionConfig = {
    technique,
    routeId: technique.routes[0].id,
    character: "kazuya",
    side: "p1",
    bindings,
    socd: "neutral",
    mode: "rhythm",
    isTimed: false,
    speed: 1,
    tolerance: 2,
    overlapMs: 0,
    cancelWindow: [11, 13],
    stage: { mode: "walls", metres: 12 },
    hasOpponent: true,
    metronome: {
      isOn: false,
      source: "technique",
      bpm: 120,
      accentEvery: 4,
      hasStereoCues: false,
      hasSound: true,
    },
    hasCountdown: false,
    scenario: { windupFrames: 24, minWaitFrames: 40, maxWaitFrames: 41 },
    reactionPool: [],
    random: () => 0,
    ...changes,
  };
  const session = new PracticeSession(
    config,
    {
      onChange: () => undefined,
      onRep: (result) => reps.push(result),
      onRecording: (item) => recordings.push(item),
      onSound: () => undefined,
      onWall: (wall) => walls.push(wall),
    },
    0,
  );
  let now = 0;
  /** Runs the clock at a chosen display rate. */
  const run = (frames: number, hz = 60): void => {
    const end = now + frames * FRAME_MS;
    while (now + 1000 / hz < end) session.update((now += 1000 / hz));
    session.update((now = end));
  };
  const press = (code: string, isDown: boolean, at = now): void =>
    isDown ? session.keyDown(code, at) : session.keyUp(code, at);
  return { session, reps, recordings, walls, run, press, time: () => now };
};

type Rig = ReturnType<typeof setup>;

/** Keys as "KeyA+ 4 KeyA- 3": plus is down, minus is up, numbers are frames to wait. */
const keys = (rig: Rig, text: string, hz = 60): void => {
  for (const token of text.trim().split(/\s+/)) {
    if (/^\d+$/.test(token)) rig.run(Number(token), hz);
    else rig.press(token.slice(0, -1), token.endsWith("+"));
  }
};

const OPEN = "KeyA+ 4 KeyA- 3 KeyA+ 11 ";
const LOOP = "KeyS+ 2 KeyS- 2 KeyD+ 2 KeyD- 11 ";

describe("movement follows input", () => {
  it("a Korean backdash travels back and stops when the keys stop", () => {
    const rig = setup("kbd");
    rig.session.start(0);
    keys(rig, OPEN + LOOP.repeat(3) + "KeyA- 60");
    const stopped = rig.session.me.sim.x;
    expect(stopped).toBeLessThan(-1.4);
    rig.run(200);
    expect(rig.session.me.sim.x).toBe(stopped);
    expect(rig.session.me.sim.action).toBe("stand");
    expect(rig.reps.filter((rep) => rep.isOk)).toHaveLength(3);
  });
  it("gives the same result at 60, 90, 120, 144 and 240 Hz", () => {
    const results = [60, 90, 120, 144, 240].map((hz) => {
      const rig = setup("kbd", { isTimed: true });
      rig.session.start(0);
      keys(rig, OPEN + LOOP.repeat(4), hz);
      return JSON.stringify([
        rig.session.me.sim.x.toFixed(6),
        rig.reps.map((rep) => [rep.verdict, rep.cancelFrame]),
      ]);
    });
    expect(new Set(results).size).toBe(1);
  });
  it.each([
    ["backs off", OPEN + LOOP.repeat(12) + "KeyA- 90"],
    ["comes closer", "KeyD+ 4 KeyD- 3 KeyD+ 14 KeyD- 5 ".repeat(8) + "60"],
    ["waits", "120"],
  ])("the opponent only walks when the player %s", (_, text) => {
    const rig = setup("kbd", { stage: { mode: "endless", metres: 12 } });
    rig.session.start(0);
    const { opponent, me } = rig.session;
    let last = rig.session.opponentX;
    let fastest = 0;
    const actions = new Set<string>();
    for (const token of text.trim().split(/\s+/)) {
      if (!/^\d+$/.test(token)) {
        rig.press(token.slice(0, -1), token.endsWith("+"));
        continue;
      }
      for (let frame = 0; frame < Number(token); frame++) {
        rig.run(1);
        fastest = Math.max(fastest, Math.abs(rig.session.opponentX - last));
        last = rig.session.opponentX;
        actions.add(opponent.sim.action);
        expect(rig.session.opponentX - me.sim.x).toBeGreaterThan(1.24);
        expect(rig.session.opponentX - me.sim.x).toBeLessThan(3.2);
      }
    }
    expect(
      [...actions].every((action) =>
        ["stand", "walkF", "walkB"].includes(action),
      ),
      [...actions].join(),
    ).toBe(true);
    expect(fastest).toBeLessThan(0.07);
    // In the end it stands still, at the distance it likes.
    expect(opponent.sim.action).toBe("stand");
    expect(rig.session.opponentX - me.sim.x).toBeLessThan(2.2);
  });
  it("stops at the wall and needs a new opening after it", () => {
    const rig = setup("kbd", { stage: { mode: "walls", metres: 4 } });
    rig.session.start(0);
    keys(rig, OPEN + LOOP.repeat(8));
    expect(rig.walls).toEqual(["back"]);
    expect(rig.session.me.sim.x).toBe(-2);
    const before = rig.reps.length;
    keys(rig, LOOP + LOOP);
    expect(rig.reps.length).toBe(before);
    keys(rig, "KeyA- 5");
    rig.session.resetPosition();
    keys(rig, OPEN + LOOP);
    expect(rig.reps.length).toBe(before + 1);
  });
  it("auto reset brings the fighter back after a wall", () => {
    const rig = setup("kbd", { stage: { mode: "reset", metres: 4 } });
    rig.session.start(0);
    keys(rig, OPEN + LOOP.repeat(8) + "KeyA- 90");
    expect(rig.walls).toEqual(["back"]);
    expect(rig.session.me.sim.x).toBeGreaterThan(-1.6);
  });
  it("endless mode has no wall", () => {
    const rig = setup("kbd", { stage: { mode: "endless", metres: 4 } });
    rig.session.start(0);
    keys(rig, OPEN + LOOP.repeat(14));
    expect(rig.session.me.sim.x).toBeLessThan(-5);
  });
  it("mirrors every direction on P2", () => {
    const rig = setup("kbd", { side: "p2" });
    rig.session.start(0);
    keys(
      rig,
      (OPEN + LOOP.repeat(2))
        .replace(/KeyA/g, "X")
        .replace(/KeyD/g, "KeyA")
        .replace(/X/g, "KeyD"),
    );
    expect(rig.reps.map((rep) => rep.isOk)).toEqual([true, true]);
    expect(rig.session.me.sim.x).toBeLessThan(-1);
  });
  it("a wavedash goes forward", () => {
    const rig = setup("wavedash");
    rig.session.start(0);
    keys(rig, "KeyD+ 3 KeyD- 2 KeyS+ 2 KeyD+ 5 KeyS- 3 KeyD- 3 ".repeat(4));
    expect(rig.reps.filter((rep) => rep.isOk).length).toBeGreaterThanOrEqual(3);
    expect(rig.session.me.sim.x).toBeGreaterThan(1.5);
  });
});

describe("input safety", () => {
  it("ignores key repeat", () => {
    const rig = setup("backdash");
    rig.session.start(0);
    keys(rig, "KeyA+ 4");
    for (let i = 0; i < 5; i++) keys(rig, "KeyA+ 1");
    keys(rig, "KeyA- 3 KeyA+ 5 KeyA- 5");
    expect(rig.reps).toHaveLength(1);
  });
  it("lets go of everything when focus is lost", () => {
    const rig = setup("kbd");
    rig.session.start(0);
    keys(rig, OPEN);
    rig.session.releaseAll(rig.time());
    expect(rig.session.mask).toBe(0);
    keys(rig, "KeyA- 5");
    expect(rig.session.mask).toBe(0);
  });
  it("does nothing after stopping", () => {
    const rig = setup("kbd");
    rig.session.start(0);
    keys(rig, OPEN + LOOP);
    rig.session.stop(rig.time());
    const count = rig.reps.length;
    keys(rig, OPEN + LOOP);
    rig.run(300);
    expect(rig.reps).toHaveLength(count);
  });
});

describe("what to hold after a mistake", () => {
  it("asks a Korean backdash player to keep back and drop the rest", () => {
    const rig = setup("kbd");
    rig.session.start(0);
    keys(rig, OPEN + LOOP + "KeyS+ 2 KeyD+ 4");
    expect(rig.reps.at(-1)?.mistake?.code).toBe("overlap");
    expect(rig.session.expectedMask).toBe(4);
    keys(rig, "KeyS- 1 KeyD- 12 KeyS+ 3 KeyS- 2 KeyD+ 3 KeyD- 4");
    expect(rig.reps.at(-1)?.isOk).toBe(true);
  });
  it("asks for open hands once back is gone", () => {
    const rig = setup("kbd");
    rig.session.start(0);
    keys(rig, OPEN + LOOP + "KeyS+ 2 KeyA- 12");
    expect(rig.reps.at(-1)?.isOk).toBe(false);
    expect(rig.session.expectedMask).toBe(0);
  });
});

describe("modes", () => {
  it("free practice names what came out", () => {
    const rig = setup("kbd", { mode: "free" });
    rig.session.start(0);
    keys(rig, OPEN + LOOP + "KeyA- 20 KeyD+ 3 KeyD- 2 KeyS+ 2 KeyD+ KeyI+ 5");
    const names = rig.session.detections.map((item) => item.name);
    expect(names).toEqual(
      expect.arrayContaining([
        "Backdash",
        "Korean backdash",
        "Crouch dash",
        "Electric",
      ]),
    );
  });
  it("reaction keeps reaction time apart from execution and rejects a false start", () => {
    const backdash = techniqueById("backdash");
    if (!backdash) throw new Error("missing");
    const rig = setup("kbd", { mode: "reaction", reactionPool: [backdash] });
    rig.session.start(0);
    keys(rig, "KeyA+ 2 KeyA-");
    expect(rig.session.outcome).toMatchObject({
      type: "note",
      title: "Too soon",
    });
    rig.run(90);
    expect(rig.session.status?.label).toBe("Go");
    keys(rig, "18 KeyA+ 4 KeyA- 3 KeyA+ 2");
    expect(rig.reps).toHaveLength(1);
    expect(rig.reps[0].reactionMs).toBeGreaterThan(250);
    expect(rig.reps[0].frames).toBe(7);
  });
  it("shadow hides the guides after the demo", () => {
    const rig = setup("backdash", { mode: "shadow" });
    rig.session.start(0);
    expect(rig.session.areGuidesHidden).toBe(false);
    rig.run(220);
    expect(rig.session.areGuidesHidden).toBe(true);
    keys(rig, "KeyA+ 4 KeyA- 3 KeyA+ 4 KeyA- 4");
    expect(rig.session.status?.value).toBe("1 of 1 right");
  });
  it("follow measures the distance from the demo", () => {
    const rig = setup("kbd", { mode: "follow" });
    rig.session.start(0);
    rig.run(2);
    keys(rig, OPEN + LOOP.repeat(3));
    expect(rig.session.offsets.length).toBeGreaterThan(5);
    rig.session.offsets.forEach((offset) => expect(offset).toBeCloseTo(2, 0));
  });
  it("dash in and block", () => {
    const rig = setup("dashBlockReact");
    rig.session.start(0);
    keys(rig, "KeyD+ 4 KeyD- 3 KeyD+ 6 KeyD- KeyA+ 60");
    expect(rig.reps[0]?.isOk).toBe(true);
    const late = setup("dashBlockReact");
    late.session.start(0);
    keys(late, "KeyD+ 4 KeyD- 3 KeyD+ 100 KeyD-");
    expect(late.reps[0]?.mistake?.code).toBe("guardLate");
  });
  it("throw breaks", () => {
    const rig = setup("throwBreak");
    rig.session.start(0);
    keys(rig, "45 KeyU+ 6 KeyU- 5");
    expect(rig.reps[0]?.isOk).toBe(true);
    const wrong = setup("throwBreak");
    wrong.session.start(0);
    keys(wrong, "45 KeyI+ 6 KeyI- 5");
    expect(wrong.reps[0]?.mistake?.code).toBe("wrongAnswer");
  });
  it("block, then electric", () => {
    const rig = setup("punishElectric", { isTimed: true });
    rig.session.start(0);
    keys(rig, "45 KeyA+ 25 KeyA- 4 KeyD+ 3 KeyD- 2 KeyS+ 2 KeyD+ KeyI+ 5");
    expect(rig.reps[0]).toMatchObject({ isOk: true, verdict: "electric" });
  });
});

describe("replay", () => {
  const record = (): { recording: Recording; rig: Rig } => {
    const rig = setup("kbd");
    rig.session.start(0);
    keys(rig, OPEN + LOOP + "KeyS+ 2 KeyD+ 3 KeyS- 2 KeyD- 40 KeyA- 60");
    expect(rig.recordings.length).toBeGreaterThan(0);
    return { recording: rig.recordings[0], rig };
  };
  it("keeps order, spacing and held keys", () => {
    const { recording } = record();
    const replay = buildReplay(recording);
    expect(
      recording.events
        .slice(0, 5)
        .map((event) => [
          event.input,
          event.isDown,
          Math.round(event.t / FRAME_MS),
        ]),
    ).toEqual([
      ["back", true, 0],
      ["back", false, 4],
      ["back", true, 7],
      ["down", true, 18],
      ["down", false, 20],
    ]);
    expect(replay.inputs[3].heldAfter).toBe(6);
  });
  it("finds the same mistake and shows what was expected instead", () => {
    const replay = buildReplay(record().recording);
    expect(replay.mistakes).toHaveLength(1);
    const [{ mistake, inputIndex }] = replay.mistakes;
    expect(mistake.code).toBe("overlap");
    expect(replay.inputs[inputIndex].input).toBe("fwd");
    expect(replay.inputs[inputIndex].expectedMask).toBe(4);
  });
  it("plays at a tenth of the speed, stops on the mistake, and steps", () => {
    const replay = buildReplay(record().recording);
    const player = new ReplayPlayer(replay);
    player.rate = 0.1;
    player.isPlaying = true;
    player.advance(1000);
    expect(player.t).toBeCloseTo(100);
    let didStop = false;
    for (let i = 0; i < 400 && !didStop; i++) didStop = player.advance(100);
    expect(didStop).toBe(true);
    expect(player.activeMistake?.mistake.code).toBe("overlap");
    const at = player.inputIndex;
    player.stepInput(-1);
    expect(player.inputIndex).toBe(at - 1);
    player.stepInput(1);
    expect(player.inputIndex).toBe(at);
    const frame = player.frameIndex;
    player.stepFrame(1);
    expect(player.frameIndex).toBe(frame + 1);
    player.stepFrame(-1);
    expect(player.frameIndex).toBe(frame);
    player.seek(0);
    expect(player.inputIndex).toBe(0);
  });
  it("does not touch the counters", () => {
    const { recording, rig } = record();
    const before = rig.reps.length;
    buildReplay(recording);
    expect(rig.reps).toHaveLength(before);
    expect(rig.session.attempts).toBe(before);
  });
  it("survives a round trip through a file and later key changes", () => {
    const { recording } = record();
    const copy = importRecording(exportRecording(recording));
    expect(copy.bindings.left).toEqual(["KeyA"]);
    expect(buildReplay(copy).mistakes).toHaveLength(1);
    expect(() => importRecording('{"format":"other"}')).toThrow();
  });
  it("lines up missing and extra inputs without losing the rest", () => {
    const { rows } = buildReplay(record().recording);
    expect(rows.filter((row) => row.type === "match").length).toBeGreaterThan(
      8,
    );
  });
});
