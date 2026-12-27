import { describe, expect, it } from "vitest";
import { defaultProfiles } from "@/engine/input/bindings";
import type { Recording } from "@/engine/replay/recording";
import { buildReplay } from "@/engine/replay/replay";
import { FRAME_MS } from "@/engine/timing/constants";
import { AttemptSession, type AttemptVerdict } from "@/landing/attemptSession";
import {
  SAMPLE_PUNCH_FRAME,
  TARGET_FRAME,
  sampleExample,
  targetExample,
} from "@/landing/fixtures";
import { buildDemo, momentIn } from "@/landing/demo";
import { STRIP_IDS } from "@/landing/landing";
import { PageLoop, pickLeader, type Scene } from "@/landing/pageLoop";
import { Playhead } from "@/landing/playhead";
import { AUTO_STEPS, PicturePace, QualityGovernor } from "@/landing/quality";
import {
  cellsOf,
  changeOf,
  compareAt,
  diagonalFrame,
  makeTake,
  momentAt,
  punchFrame,
} from "@/landing/take";
import { methodsFor, techniqueById } from "@/techniques/library";
import type { Side } from "@/types/input";

const { bindings } = defaultProfiles()[0];
const SIDES: readonly Side[] = ["p1", "p2"];

describe("the examples on the start page", () => {
  it.each(SIDES)("are judged by the real recognition on %s", (side) => {
    const target = buildReplay(targetExample(bindings, side));
    expect(target.mistakes).toEqual([]);
    expect(target.successes.map((item) => item.result.verdict)).toEqual([
      "electric",
    ]);
    const sample = buildReplay(sampleExample(bindings, side));
    expect(sample.successes).toEqual([]);
    expect(sample.mistakes).toHaveLength(1);
    const [{ mistake }] = sample.mistakes;
    expect(mistake.code).toBe("attackLate");
    expect(mistake.deltaFrames).toBe(2);
    expect(mistake.deltaMs).toBeCloseTo(33.3, 1);
  });
  it.each(SIDES)(
    "have down-forward on frame 12 and the punch on 12 and 14 on %s",
    (side) => {
      const target = cellsOf(makeTake("target", targetExample(bindings, side)));
      const sample = cellsOf(makeTake("sample", sampleExample(bindings, side)));
      expect([diagonalFrame(target), punchFrame(target)]).toEqual([
        TARGET_FRAME,
        TARGET_FRAME,
      ]);
      expect([diagonalFrame(sample), punchFrame(sample)]).toEqual([
        TARGET_FRAME,
        SAMPLE_PUNCH_FRAME,
      ]);
      expect(
        target
          .map((cell, frame) => compareAt(cell, sample[frame]))
          .flatMap((state, frame) =>
            state === "same" ? [] : [[frame, state]],
          ),
      ).toEqual([
        [12, "missing"],
        [14, "extra"],
      ]);
    },
  );
  it("keep a press, a held key, a release and neutral apart", () => {
    const cells = cellsOf(makeTake("sample", sampleExample(bindings, "p1")));
    expect(changeOf(cells[8], "fwd")).toBe("press");
    expect(changeOf(cells[9], "fwd")).toBe("release");
    expect(cells[9].mask).toBe(0);
    expect(changeOf(cells[10], "down")).toBe("press");
    expect(changeOf(cells[11], "down")).toBe("held");
    expect(changeOf(cells[13], "2")).toBe("off");
    expect(changeOf(cells[14], "2")).toBe("press");
    expect(changeOf(cells[15], "2")).toBe("held");
  });
  it("use the keys the visitor has bound", () => {
    const own = { ...bindings, "2": ["KeyP"], right: ["ArrowRight"] };
    expect(
      sampleExample(own, "p1").events.find((event) => event.input === "2")
        ?.code,
    ).toBe("KeyP");
    expect(
      sampleExample(own, "p1").events.find((event) => event.input === "fwd")
        ?.code,
    ).toBe("ArrowRight");
    expect(
      sampleExample(own, "p2").events.find((event) => event.input === "fwd")
        ?.code,
    ).toBe(bindings.left[0]);
  });
  it("show the move of the engine on the frame of the punch", () => {
    const target = makeTake("target", targetExample(bindings, "p1"));
    const sample = makeTake("sample", sampleExample(bindings, "p1"));
    expect(momentAt(target, 13).mine.action).toBe("ewgf");
    expect(momentAt(sample, 13).mine.action).not.toBe("ewgf");
    expect(momentAt(sample, 16).mine.action).toBe("wgf");
  });
});

/** Clocks of screens, in milliseconds between two pictures. The last one stumbles all the time. */
const SCREENS: Record<string, () => () => number> = {
  "30 Hz": () => () => 1000 / 30,
  "60 Hz": () => () => 1000 / 60,
  "90 Hz": () => () => 1000 / 90,
  "120 Hz": () => () => 1000 / 120,
  "144 Hz": () => () => 1000 / 144,
  "an uneven screen with stalls": () => {
    let seed = 7;
    return () => {
      seed = (seed * 16807) % 2147483647;
      const roll = seed / 2147483647;
      return roll < 0.06 ? 90 + roll * 2000 : 4 + roll * 30;
    };
  },
};

interface Press {
  t: number;
  code: string;
  isDown: boolean;
}
const [F, D, P] = [bindings.right[0], bindings.down[0], bindings["2"][0]];
/** An electric, a late punch and an early punch, with real gaps between them. */
const PRESSES: Press[] = [
  [0, F, true],
  [1.4, F, false],
  [3.1, D, true],
  [5.2, F, true],
  [5.3, P, true],
  [11, P, false],
  [11.2, D, false],
  [11.4, F, false],
  [60, F, true],
  [61.6, F, false],
  [63, D, true],
  [65.2, F, true],
  [67.4, P, true],
  [73, P, false],
  [73.2, D, false],
  [73.4, F, false],
  [130, F, true],
  [131.5, F, false],
  [133.2, D, true],
  [134.4, P, true],
  [136.1, F, true],
  [142, P, false],
  [142.2, D, false],
  [142.4, F, false],
].map(([frame, code, isDown]) => ({
  t: 500 + (frame as number) * FRAME_MS,
  code: code as string,
  isDown: isDown as boolean,
}));

const playOn = (next: () => number) => {
  const verdicts: AttemptVerdict[] = [];
  const recordings: Recording[] = [];
  const session = new AttemptSession(
    {
      bindings,
      side: "p1",
      character: "kazuya",
      onChange: () => undefined,
      onVerdict: (verdict) => verdicts.push(verdict),
      onRecording: (item) => recordings.push(item),
    },
    0,
  );
  const queue = [...PRESSES];
  // Inputs carry the time they happened at. The picture that hands them on may come much later.
  for (let now = 0; now < 4000; now += next()) {
    while (queue.length && queue[0].t <= now) {
      const { t, code, isDown } = queue.shift()!;
      if (isDown) session.press(code, t);
      else session.letGo(code, t);
    }
    session.update(now);
  }
  session.end(4000);
  return {
    verdicts,
    inputs: recordings.map(({ events, gridOffsetMs }) => ({
      gridOffsetMs: gridOffsetMs.toFixed(6),
      events: events.map((event) => [
        event.t.toFixed(6),
        event.input,
        event.isDown,
      ]),
    })),
    replays: recordings.map((recording) => {
      const replay = buildReplay(recording);
      return {
        verdicts: replay.successes.map((item) => item.result.verdict),
        mistakes: replay.mistakes.map(({ mistake }) => [
          mistake.code,
          mistake.deltaFrames,
        ]),
        moves: replay.frames.map(
          (frame) =>
            `${frame.mine.action}:${frame.mine.actionFrame}:${frame.mask}`,
        ),
      };
    }),
  };
};

describe("a try on the start page", () => {
  it("says how many frames the punch was off", () => {
    const { verdicts, replays } = playOn(SCREENS["60 Hz"]());
    expect(verdicts.map((item) => [item.isOk, item.sync, item.title])).toEqual([
      [true, 0, "Same frame"],
      [false, 2, "2 frames late"],
      [false, -2, "2 frames early"],
    ]);
    expect(replays[0].verdicts).toEqual(["electric"]);
    expect(replays[1].mistakes).toEqual([["attackLate", 2]]);
  });
  it("is judged the same on every screen", () => {
    const [first, ...others] = Object.values(SCREENS).map((screen) =>
      playOn(screen()),
    );
    expect(first.verdicts).toHaveLength(3);
    for (const other of others) expect(other).toEqual(first);
  });
  it("forgets held keys when the window loses focus, and records nothing of it", () => {
    const recordings: Recording[] = [];
    const session = new AttemptSession(
      {
        bindings,
        side: "p1",
        character: "kazuya",
        onChange: () => undefined,
        onVerdict: () => undefined,
        onRecording: (item) => recordings.push(item),
      },
      0,
    );
    session.press(F, 10);
    expect(session.mask).not.toBe(0);
    session.releaseAll(20);
    expect(session.mask).toBe(0);
    session.end(30);
    expect(recordings).toEqual([]);
  });
  it("hands a judged try over at once, and never one that was cut short", () => {
    const recordings: Recording[] = [];
    const make = () =>
      new AttemptSession(
        {
          bindings,
          side: "p1",
          character: "kazuya",
          onChange: () => undefined,
          onVerdict: () => undefined,
          onRecording: (item) => recordings.push(item),
        },
        0,
      );
    const send = (session: AttemptSession, presses: Press[]) =>
      presses.forEach(({ t, code, isDown }) =>
        isDown ? session.press(code, t) : session.letGo(code, t),
      );
    const judged = make();
    send(judged, PRESSES.slice(8, 13));
    judged.end(PRESSES[12].t + 5);
    expect(recordings).toHaveLength(1);
    const cut = make();
    send(cut, PRESSES.slice(8, 11));
    cut.end(PRESSES[10].t + 5);
    expect(recordings).toHaveLength(1);
  });
  it("lines a try up with the target without touching the recording", () => {
    const recordings: Recording[] = [];
    const session = new AttemptSession(
      {
        bindings,
        side: "p1",
        character: "kazuya",
        onChange: () => undefined,
        onVerdict: () => undefined,
        onRecording: (item) => recordings.push(item),
      },
      0,
    );
    for (const { t, code, isDown } of PRESSES.slice(8, 16)) {
      if (isDown) session.press(code, t);
      else session.letGo(code, t);
    }
    for (let now = 1700; now < 2600; now += 16) session.update(now);
    const [recording] = recordings;
    const before = JSON.stringify(recording);
    const cells = cellsOf(makeTake("yours", recording));
    expect([diagonalFrame(cells), punchFrame(cells)]).toEqual([12, 14]);
    expect(JSON.stringify(recording)).toBe(before);
  });
});

describe("the playhead", () => {
  it("stays on frames that exist, also when the steps of a 60 Hz screen add up to almost a whole frame", () => {
    const head = new Playhead({ from: 0, to: 24 }, 1, 12);
    head.isPlaying = true;
    head.advance(13 * FRAME_MS - 1e-8);
    expect(head.position).toBeLessThan(25);
    expect(head.frame).toBe(24);
    for (const rate of [0.1, 0.25, 0.5, 1]) {
      head.rate = rate;
      for (let round = 0; round < 4000; round++) {
        head.advance(round % 7 ? FRAME_MS : FRAME_MS - 1e-9);
        expect(head.frame >= 0 && head.frame <= 24).toBe(true);
      }
    }
  });
  it("steps by exactly one frame at every speed", () => {
    const head = new Playhead({ from: 0, to: 24 }, 0.1, 12);
    head.isPlaying = true;
    head.advance(90);
    head.step(1);
    expect([head.position, head.isPlaying]).toEqual([13, false]);
    head.step(-1);
    expect(head.position).toBe(12);
    head.seek(99);
    expect(head.frame).toBe(24);
  });
  it("plays an opening once and then loops, or stops at the end", () => {
    const head = new Playhead({ from: 0, to: 9, loopFrom: 4 }, 1);
    head.isPlaying = true;
    head.advance(11 * FRAME_MS);
    expect([Math.round(head.position), head.laps]).toEqual([5, 1]);
    head.isLooping = false;
    head.advance(20 * FRAME_MS);
    expect([head.position, head.isPlaying]).toEqual([9, false]);
  });
});

describe("the two fighters of the first picture", () => {
  it.each(STRIP_IDS)("repeat %s without a jump", (id) => {
    const technique = techniqueById(id)!;
    const demo = buildDemo(
      technique,
      methodsFor(technique, "kazuya")[0],
      "kazuya",
    );
    const {
      frames,
      range: { loopFrom = 0, to },
      travel,
    } = demo;
    for (let frame = 1; frame <= to; frame++) {
      const [before, now] = [frames[frame - 1], frames[frame]];
      expect(
        Math.abs(now.rival.x - before.rival.x),
        `${id} ${frame}`,
      ).toBeLessThan(0.09);
      expect(
        Math.abs(now.middle - before.middle),
        `${id} ${frame}`,
      ).toBeLessThan(0.05);
      expect(now.rival.x - now.view.x, `${id} ${frame}`).toBeGreaterThan(0.75);
      expect(now.rival.x - now.view.x, `${id} ${frame}`).toBeLessThan(2.2);
    }
    const next = frames[loopFrom];
    expect(next.view.x + travel - frames[to].view.x).toBeLessThan(0.08);
    expect(Math.abs(next.rival.x + travel - frames[to].rival.x)).toBeLessThan(
      0.05,
    );
    expect(Math.abs(next.middle + travel - frames[to].middle)).toBeLessThan(
      0.05,
    );
    next.rival.pose.forEach((value, slot) =>
      expect(
        Math.abs(value - frames[to].rival.pose[slot]),
        `slot ${slot}`,
      ).toBeLessThan(8),
    );
  });
  it("move evenly between two frames", () => {
    const technique = techniqueById("kbd")!;
    const demo = buildDemo(
      technique,
      methodsFor(technique, "kazuya")[0],
      "kazuya",
    );
    const [a, b, c] = [40, 40.5, 41].map(
      (place) => momentIn(demo, place).view.x,
    );
    expect(b).toBeCloseTo((a + c) / 2, 6);
  });
});

describe("picture quality", () => {
  const feed = (
    governor: QualityGovernor,
    interval: number,
    ms: number,
    work = 3,
  ): void => {
    for (let time = 0; time < ms; time += interval)
      governor.add(interval, work);
  };
  it("goes down after two slow seconds, not after one slow picture", () => {
    const governor = new QualityGovernor();
    feed(governor, 16.7, 5000);
    governor.add(80);
    expect(governor.step).toBe(0);
    feed(governor, 33, 1500);
    expect(governor.step).toBe(0);
    feed(governor, 33, 700);
    expect(governor.step).toBe(1);
  });
  it("stops at the lowest step and comes back slowly", () => {
    const governor = new QualityGovernor();
    feed(governor, 40, 30_000);
    expect(governor.step).toBe(AUTO_STEPS - 1);
    feed(governor, 16.7, 7000);
    expect(governor.step).toBe(AUTO_STEPS - 1);
    feed(governor, 16.7, 4000);
    expect(governor.step).toBe(AUTO_STEPS - 2);
  });
  it("does not swing back and forth when the higher step does not hold", () => {
    const governor = new QualityGovernor();
    let changes = 0;
    for (let time = 0; time < 120_000;) {
      const interval = governor.step === 0 ? 30 : 16.7;
      if (governor.add(interval, 3)) changes++;
      time += interval;
    }
    expect(changes).toBeLessThan(9);
  });
  it("ignores the gap after a pause", () => {
    const governor = new QualityGovernor();
    for (let index = 0; index < 50; index++) governor.add(4000);
    expect(governor.step).toBe(0);
  });
  it.each([60, 90, 120, 144])(
    "shows 30 pictures a second on a %i Hz screen",
    (hz) => {
      const pace = new PicturePace();
      let shown = 0;
      for (let index = 0; index < hz * 10; index++)
        if (pace.isDue(1000 + (index * 1000) / hz, 1000 / 30)) shown++;
      expect(shown).toBeGreaterThan(290);
      expect(shown).toBeLessThan(310);
    },
  );
});

describe("the animation loop of the page", () => {
  const scene = (
    changes: Partial<Scene> = {},
  ): Scene & { drawn: number; elapsed: number } => {
    const own = {
      drawn: 0,
      elapsed: 0,
      isPlaying: () => true,
      visible: 1,
      touchedAt: 0,
      isDirty: false,
      draw: (_: number, elapsed: number) => {
        own.drawn++;
        own.elapsed += elapsed;
      },
      ...changes,
    };
    return own;
  };
  const rig = () => {
    let next: ((now: number) => void) | null = null;
    let now = 1000;
    const loop = new PageLoop(
      {
        request: (callback) => ((next = callback), 1),
        cancel: () => (next = null),
      },
      () => now,
    );
    const run = (count: number, gap = 16): void => {
      for (let index = 0; index < count && next; index++) {
        const callback = next;
        next = null;
        now += gap;
        callback(now);
      }
    };
    return { loop, run };
  };
  it("moves only one picture and draws a still one once", () => {
    const { loop, run } = rig();
    const small = scene({ visible: 0.3 });
    const big = scene({ visible: 0.9 });
    const still = scene({ isPlaying: () => false, isDirty: true });
    for (const item of [small, big, still]) loop.add(item);
    run(10);
    expect([small.drawn, big.drawn, still.drawn]).toEqual([0, 10, 1]);
  });
  it("gives way to the picture in use", () => {
    expect(
      pickLeader([
        scene({ visible: 0.9 }),
        scene({ visible: 0.4, touchedAt: 5 }),
      ])?.touchedAt,
    ).toBe(5);
    expect(pickLeader([scene({ visible: 0 })])).toBeNull();
  });
  it("sleeps when nothing moves, when nothing is seen and when the page is hidden", () => {
    const { loop, run } = rig();
    let isPlaying = true;
    const only = scene({ isPlaying: () => isPlaying });
    loop.add(only);
    run(3);
    expect(loop.isAwake).toBe(true);
    isPlaying = false;
    run(2);
    expect(loop.isAwake).toBe(false);
    isPlaying = true;
    loop.wake();
    run(2);
    loop.setHidden(true);
    expect(loop.isAwake).toBe(false);
    loop.setHidden(false);
    const before = only.elapsed;
    run(1, 90_000);
    expect(only.elapsed).toBe(before);
  });
  it("keeps the clock of a listener going without a moving picture", () => {
    const { loop, run } = rig();
    let ticks = 0;
    const stop = loop.listen(() => ticks++);
    run(5);
    expect(ticks).toBe(5);
    stop();
    run(5);
    expect(ticks).toBe(5);
    expect(loop.isAwake).toBe(false);
  });
});
