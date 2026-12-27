<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, watch } from "vue";
import {
  explainWithFingers,
  extraFrames,
  countOf,
} from "@/engine/coaching/fingerCoach";
import { MISTAKE_NAMES } from "@/engine/coaching/explain";
import {
  directionCells,
  fingerLanes,
  type LaneBar,
} from "@/engine/execution/fingerRows";
import { frameOfTime } from "@/engine/execution/attempt";
import { stepAt } from "@/engine/execution/execution";
import { WRONG_COLOR } from "@/engine/execution/stageFrame";
import { DIR_NAMES, dirOfMask } from "@/engine/input/direction";
import { DIRECTION_BITS } from "@/types/input";
import { codeLabel } from "@/engine/input/bindings";
import { summariseRecording } from "@/engine/replay/recording";
import { useComparison } from "@/composables/useComparison";
import { useFrame } from "@/composables/useFrame";
import { useLab } from "@/composables/useLab";
import { labActions } from "@/composables/useLabKeys";
import { compareBy } from "@/composables/usePracticeView";
import {
  areCamerasLinked,
  secondRig,
  sharedRig,
} from "@/composables/useStageControls";
import { useTrainer } from "@/composables/useTrainer";
import { useSettings } from "@/stores/settings";
import { useTraining } from "@/stores/training";
import AppIcon from "@/components/ui/AppIcon.vue";
import ComparePanel from "./ComparePanel.vue";
import LabGame from "./LabGame.vue";
import LabPlayback from "./LabPlayback.vue";
import LabTimeline from "./LabTimeline.vue";
import LabView from "./LabView.vue";

/** My recorded hands on the left, the correct hands on the right, on the same controller. */
const lab = useLab();
const trainer = useTrainer();
const training = useTraining();
const { state } = useSettings();
const compare = useComparison();
const { player, attempt, setup, mine, correct, stage, correction } = compare;

// Which attempt
const choices = computed(() => {
  void trainer.version.value;
  const last = trainer.lastRecording.value;
  const all =
    last && !training.recordings.some((item) => item.id === last.id)
      ? [last, ...training.recordings]
      : training.recordings;
  return all
    .slice(0, 40)
    .map((recording) => ({ recording, ...summariseRecording(recording) }));
});
const nameOf = ({
  recording,
  clean,
  mistakes,
}: (typeof choices.value)[number]): string => {
  const at = new Date(recording.at).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
  return `${recording.technique.name}, ${at}: ${mistakes ? `${mistakes} ${mistakes === 1 ? "mistake" : "mistakes"}` : `${clean} clean`}`;
};
const open = (id: string): void => {
  const item = choices.value.find((entry) => entry.recording.id === id);
  if (!item) return;
  trainer.openReplay(item.recording, true);
  trainer.touchReplay((current) => {
    current.rate = lab.lab.rate;
    current.isLooping = false;
    if (current.replay.mistakes.length) current.jumpToMistake("first");
    else current.seek(0);
  });
};
const openLatest = (): void => {
  const own = choices.value.filter(
    (item) => item.recording.techniqueId === state.techniqueId,
  );
  const best = own.find((item) => item.mistakes > 0) ?? own[0];
  if (best) open(best.recording.id);
  else trainer.closeReplay();
};
onMounted(() => {
  if (!player.value) openLatest();
});
watch(
  () => [state.techniqueId, training.recordings.length > 0],
  () => {
    if (player.value?.replay.recording.techniqueId !== state.techniqueId)
      openLatest();
  },
);
onBeforeUnmount(() => {
  if (trainer.page.value !== "practice") trainer.closeReplay();
});
const practise = (): void => {
  trainer.closeReplay();
  lab.mode.value = "practise";
};

// Clock
let last = 0;
useFrame((now) => {
  compare.advance(Math.min(100, now - last));
  last = now;
});
watch(
  () => lab.lab.rate,
  (rate) => trainer.touchReplay((current) => (current.rate = rate)),
);
const t = computed(() => {
  void trainer.pulse.value;
  return player.value?.t ?? 0;
});
const frame = computed(() => (void t.value, compare.myFrame()));
const isPlaying = computed(() => {
  void trainer.pulse.value;
  return player.value?.isPlaying ?? false;
});
const isLooping = computed({
  get: () => {
    void trainer.pulse.value;
    return player.value?.isLooping ?? false;
  },
  set: (value) => trainer.touchReplay((current) => (current.isLooping = value)),
});
const act = (action: Parameters<typeof trainer.touchReplay>[0]): void => {
  compare.close();
  trainer.touchReplay(action);
};
labActions.value = (action) => {
  if (!player.value) return false;
  const jobs: Partial<Record<typeof action, () => void>> = {
    replayPause: () => act((current) => current.toggle()),
    prevInput: () => act((current) => current.stepInput(-1)),
    nextInput: () => act((current) => current.stepInput(1)),
    prevFrame: () => act((current) => current.stepFrame(-1)),
    nextFrame: () => act((current) => current.stepFrame(1)),
    replayStart: () => act((current) => current.seek(0)),
    replayEnd: () => act((current) => current.seek(current.replay.durationMs)),
    ...(stage.value ? { exit: compare.close } : {}),
  };
  jobs[action]?.();
  return jobs[action] !== undefined;
};
onBeforeUnmount(() => (labActions.value = null));

// Timeline
const labels = computed(() =>
  Object.fromEntries(
    (setup.value?.device.controls ?? []).map((item) => [
      item.id,
      item.label || item.name || item.id,
    ]),
  ),
);
const marks = computed(() =>
  attempt.value
    ? attempt.value.replay.mistakes.map((item) => ({
        frame: frameOfTime(attempt.value!.replay, item.t),
        text: "",
        color: WRONG_COLOR,
      }))
    : [],
);
const lanes = computed(() => {
  if (!attempt.value || !mine.value || !correct.value) return null;
  const { toMine, replay } = attempt.value;
  const place =
    compareBy.value === "step"
      ? (value: number) => Math.max(0, toMine(value))
      : (value: number) => value;
  const moved = <T extends { start: number; end: number }>(item: T): T => ({
    ...item,
    start: place(item.start),
    end: place(item.end),
  });
  const below = fingerLanes(
    correct.value.execution,
    correct.value.plan.firstFinger,
  ).map((lane) => ({
    ...lane,
    bars: lane.bars.map((bar): LaneBar => moved(bar)),
  }));
  return {
    lanes: fingerLanes(mine.value.execution, mine.value.plan.firstFinger),
    below,
    cells: directionCells(
      mine.value.execution,
      replay.frames.map((item) => item.mask),
    ),
    cellsBelow: directionCells(correct.value.execution).map(moved),
    labels: labels.value,
    frames: replay.frames.length,
    zoom: replay.frames.length > 70 ? 13 : 0,
    marks: marks.value,
    extras: extras.value,
  };
});

// Numbers and words
const shownMistake = computed(
  () =>
    correction.value?.mistake ??
    (void t.value, player.value?.activeMistake?.mistake ?? null),
);
const advice = computed(() =>
  shownMistake.value && setup.value
    ? {
        title: MISTAKE_NAMES[shownMistake.value.code],
        ...explainWithFingers(shownMistake.value, setup.value),
      }
    : null,
);
const phase = computed(() => {
  if (!correct.value) return "";
  void t.value;
  const step = stepAt(
    correct.value.execution,
    correction.value?.correctAt ?? compare.correctFrame(),
  );
  if (!step) return "Before the start";
  const attacks = (["1", "2", "3", "4"] as const).filter(
    (input) => step.mask & (16 << (Number(input) - 1)),
  );
  const name = DIR_NAMES[dirOfMask(step.mask & DIRECTION_BITS)];
  return `${name.charAt(0).toUpperCase()}${name.slice(1)}${attacks.length ? ` + ${attacks.join("+")}` : ""}${correct.value.execution.steps.at(-1)!.rep > 0 ? `, round ${step.rep + 1}` : ""}`;
});
const numbers = computed(() => {
  void t.value;
  const current = player.value;
  if (!current || !attempt.value) return null;
  const index = current.inputIndex;
  const input = current.replay.inputs[index];
  const gap = attempt.value.gaps.get(index);
  const difference = gap ? gap.mine - gap.correct : null;
  return {
    input: `${index + 1} of ${current.replay.inputs.length}`,
    key: input
      ? `${codeLabel(input.code)} ${input.isDown ? "down" : "up"}`
      : "Nothing yet",
    frame: `${current.frameIndex + 1}`,
    phase: phase.value,
    mine: gap ? countFrames(gap.mine) : null,
    correct: gap ? countFrames(gap.correct) : null,
    difference:
      difference === null
        ? null
        : difference === 0
          ? "Same"
          : `${countFrames(Math.abs(difference))} ${difference > 0 ? "slower" : "faster"}`,
    ms: difference
      ? `${Math.round(Math.abs(difference) * current.replay.frameMs)} ms`
      : "",
    isOff: difference !== null && difference !== 0,
  };
});
const countFrames = (count: number): string =>
  `${count} ${count === 1 ? "frame" : "frames"}`;

/** The electric rep that is on screen, against the shortest route. */
const rep = computed(() => {
  void t.value;
  const { replay } = player.value ?? {};
  if (!replay) return null;
  const results = replay.recording.marks
    .map((mark) => mark.result)
    .filter((result) => result.electric);
  return (
    results.find((result) => result.t - 400 >= (player.value?.t ?? 0)) ??
    results.at(-1) ??
    null
  );
});
const motion = computed(() => {
  if (!rep.value?.electric || !setup.value || !attempt.value) return null;
  const notes = extraFrames(rep.value, attempt.value.replay.route, setup.value);
  const count = notes.reduce((sum, note) => sum + note.extra, 0);
  const { sync, motionFrames, bestMotionFrames } = rep.value.electric;
  const verdict =
    sync !== 0
      ? `The punch came ${countOf(sync, "frame")} ${sync > 0 ? "late" : "early"}, so this is not an electric.`
      : count
        ? `Electric. Perfect Electric missed by ${countOf(count, "directional frame")}.`
        : "Perfect Electric. No frame could be saved.";
  return { notes, count, verdict, sync, motionFrames, bestMotionFrames };
});
const extras = computed(() => {
  if (!motion.value || !rep.value || !attempt.value) return [];
  let at = Math.floor(
    frameOfTime(attempt.value.replay, rep.value.startT) + 1e-6,
  );
  return motion.value.notes.flatMap((note) => {
    const end = at + note.frames;
    const from = at + note.best;
    at = end;
    return note.extra ? [{ start: from, end }] : [];
  });
});

const hasGame = computed(() => lab.lab.view.startsWith("game"));
const hasHands = computed(() => lab.lab.view !== "game");
const only = computed(() =>
  lab.lab.view === "controller" || lab.lab.view === "gameController"
    ? { shown: "none" as const }
    : undefined,
);
const myFighter = () => player.value?.frame.mine ?? null;
const correctFighter = () => {
  const current = player.value;
  if (!current) return null;
  return current.replay.frames[
    Math.max(
      0,
      Math.min(
        current.replay.frames.length - 1,
        Math.floor(compare.correctFrame()),
      ),
    )
  ].reference;
};
const isMyTurn = computed(
  () => stage.value === "repeat" || stage.value === "done",
);
const markSection = (edge: 0 | 1): void =>
  act((current) => {
    const [from, to] = current.section ?? [0, current.replay.durationMs];
    current.section =
      edge === 0
        ? [current.t, Math.max(to, current.t + 50)]
        : [Math.min(from, Math.max(0, current.t - 50)), current.t];
    current.isLooping = true;
  });
const section = computed(
  () => (void trainer.pulse.value, player.value?.section ?? null),
);
</script>

<template>
  <div class="compare">
    <div v-if="!player || !mine || !correct || !lanes" class="empty">
      <h2>No attempt of {{ lab.technique.value.name }} yet</h2>
      <p>
        Every attempt is kept as a replay. Play it once and your hands show up
        here next to the correct ones.
      </p>
      <button type="button" class="btn is-primary" @click="practise">
        Practise now
      </button>
    </div>
    <template v-else>
      <div class="stage">
        <section class="side" aria-label="Your hands">
          <LabGame
            v-if="hasGame"
            :view="myFighter"
            :side="setup!.side"
            label="Your fighter"
          />
          <LabView
            v-if="hasHands"
            :read="compare.readMine"
            :execution="mine.execution"
            :rig="sharedRig"
            :hand="only"
            :focus="compare.focus.value"
            label="Your hands, reconstructed from your inputs"
          />
          <header>
            <h2>{{ isMyTurn ? "Your turn" : "You" }}</h2>
            <p>
              {{
                isMyTurn
                  ? "These hands follow the keys you press now."
                  : "Hand motion reconstructed from your recorded inputs."
              }}
            </p>
          </header>
        </section>
        <ComparePanel
          :advice="advice"
          :numbers="numbers"
          :motion="motion"
          :stage="stage"
          :words-setup="setup!"
          :states="compare.repeatStates.value"
          :position="compare.drillLeft.value.position"
          :slips="compare.drillLeft.value.slips"
          :mistakes="player.replay.mistakes.length"
          @show="compare.showCorrection()"
          @loop="compare.loopBoth()"
          @repeat="compare.repeat()"
          @watch="compare.enter('watch')"
          @resume="compare.resume()"
          @close="compare.close()"
        />
        <section class="side" aria-label="Correct hands">
          <LabGame
            v-if="hasGame"
            :view="correctFighter"
            :side="setup!.side"
            label="The correct execution"
          />
          <LabView
            v-if="hasHands"
            :read="compare.readCorrect"
            :execution="correct.execution"
            :rig="areCamerasLinked ? sharedRig : secondRig"
            :hand="only"
            :focus="compare.focus.value"
            label="The correct hands"
          />
          <header>
            <h2>Correct</h2>
            <p>
              {{ setup!.device.name }}, {{ setup!.grip.name.toLowerCase() }}
            </p>
          </header>
        </section>
      </div>
      <LabPlayback
        v-model:rate="lab.lab.rate"
        v-model:loop="isLooping"
        :is-playing="isPlaying"
        :position="Math.floor(frame) + 1"
        :total="player.replay.frames.length"
        @toggle="act((current) => current.toggle())"
        @restart="act((current) => current.seek(0))"
        @frame="(step) => act((current) => current.stepFrame(step))"
        @input="(step) => act((current) => current.stepInput(step))"
      >
        <button
          type="button"
          class="btn is-small"
          :disabled="!player.replay.mistakes.length"
          @click="act((current) => current.jumpToMistake(1))"
        >
          Next mistake
        </button>
        <button
          type="button"
          class="btn is-small"
          :disabled="!player.replay.successes.length"
          @click="act((current) => current.jumpToSuccess())"
        >
          Clean rep
        </button>
        <details class="more">
          <summary
            class="btn is-small is-icon is-quiet"
            title="More"
            aria-label="More playback options"
          >
            <AppIcon name="sliders" :size="16" />
          </summary>
          <div class="menu">
            <label class="check"
              ><input
                v-model="state.shouldPauseOnMistake"
                type="checkbox"
                @change="
                  trainer.touchReplay(
                    (current) =>
                      (current.shouldPauseOnMistake =
                        state.shouldPauseOnMistake),
                  )
                "
              />Stop at every mistake</label
            >
            <label class="check"
              ><input v-model="areCamerasLinked" type="checkbox" />Turn both
              cameras together</label
            >
            <button type="button" class="btn is-small" @click="markSection(0)">
              Loop starts here
            </button>
            <button type="button" class="btn is-small" @click="markSection(1)">
              Loop ends here
            </button>
            <button
              v-if="section"
              type="button"
              class="btn is-small"
              @click="act((current) => (current.section = null))"
            >
              Remove loop
            </button>
          </div>
        </details>
      </LabPlayback>
      <div class="pick">
        <select
          class="field"
          aria-label="Attempt"
          :value="player.replay.recording.id"
          @change="open(($event.target as HTMLSelectElement).value)"
        >
          <option
            v-for="item in choices"
            :key="item.recording.id"
            :value="item.recording.id"
          >
            {{ nameOf(item) }}
          </option>
          <option
            v-if="
              !choices.some(
                (item) => item.recording.id === player!.replay.recording.id,
              )
            "
            :value="player.replay.recording.id"
          >
            {{ player.replay.recording.technique.name }}
          </option>
        </select>
        <span class="key"
          ><i class="mine" />You <i class="right" />Correct</span
        >
        <slot />
        <label class="align"
          >Line up by
          <select v-model="compareBy" class="field">
            <option value="step">input</option>
            <option value="time">time</option>
          </select></label
        >
      </div>
      <LabTimeline
        class="lanes"
        :data="lanes"
        :time="() => compare.myFrame()"
        @seek="
          (target) => {
            compare.close();
            compare.seekFrame(target + 0.98);
          }
        "
      />
    </template>
  </div>
</template>

<style scoped lang="scss">
.compare {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}
.empty {
  display: grid;
  justify-items: start;
  align-content: center;
  gap: 12px;
  max-width: 520px;
  height: 100%;
  margin: 0 auto;
  padding: 24px;
  h2,
  p {
    margin: 0;
  }
  p {
    color: var(--muted);
  }
}
.stage {
  flex: 1;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 264px minmax(0, 1fr);
  min-height: 200px;
}
.side {
  position: relative;
  display: grid;
  grid-auto-rows: minmax(0, 1fr);
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}
.side header {
  position: absolute;
  left: 12px;
  top: 10px;
  pointer-events: none;
  padding: 4px 10px;
  border-radius: var(--radius);
  background: color-mix(in srgb, var(--surface) 86%, transparent);
  h2 {
    margin: 0;
    font: 700 20px/1.15 var(--condensed);
  }
  p {
    margin: 0;
    font-size: 13px;
    line-height: 1.3;
    color: var(--muted);
  }
}
.pick {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 16px;
  padding: 4px 12px;
  background: var(--surface);
  border-top: 1px solid var(--line);
  .field {
    min-height: 28px;
    font-size: 14px;
  }
}
.pick :slotted(.tools) {
  position: static;
  margin-left: auto;
}
.key {
  display: flex;
  align-items: center;
  gap: 6px;
  font: 500 15px/1 var(--condensed);
  color: var(--muted);
  i {
    width: 18px;
    border-radius: 2px;
    background: var(--text);
  }
  .mine {
    height: 10px;
  }
  .right {
    height: 6px;
    margin-left: 8px;
    opacity: 0.5;
  }
}
.align {
  display: flex;
  align-items: center;
  gap: 6px;
  font: 500 15px/1 var(--condensed);
  color: var(--muted);
}
.lanes {
  flex: none;
  background: var(--surface);
}
.more {
  position: relative;
  summary {
    list-style: none;
  }
  summary::-webkit-details-marker {
    display: none;
  }
}
.menu {
  position: absolute;
  left: 0;
  bottom: 38px;
  z-index: 5;
  display: grid;
  gap: 6px;
  width: 230px;
  padding: 10px;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius);
  background: var(--raised);
}
.check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
}
@media (max-width: 1000px) {
  .stage {
    grid-template-columns: 1fr 1fr;
    grid-template-rows: minmax(180px, 1fr) auto;
  }
  .stage > :nth-child(2) {
    grid-column: 1 / 3;
    grid-row: 2;
  }
}
@media (max-width: 640px) {
  .side header p {
    display: none;
  }
}
</style>
