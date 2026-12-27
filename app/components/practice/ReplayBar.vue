<script setup lang="ts">
import { computed } from "vue";
import { summariseRecording, exportRecording } from "@/engine/replay/recording";
import { MISTAKE_NAMES } from "@/engine/coaching/explain";
import { useTrainer } from "@/composables/useTrainer";
import { useSettings } from "@/stores/settings";
import { useTraining } from "@/stores/training";
import { saveFile } from "@/utilities/files";
import AppIcon from "@/components/ui/AppIcon.vue";
import FrameGrid from "./FrameGrid.vue";

const trainer = useTrainer();
const training = useTraining();
const { state } = useSettings();
const RATES = [0.05, 0.1, 0.2, 0.25, 0.4, 0.5, 0.6, 0.75, 1];
const player = computed(
  () => (
    void trainer.pulse.value,
    void trainer.version.value,
    trainer.player.value
  ),
);
const info = computed(() => {
  const recording = trainer.player.value?.replay.recording;
  if (!recording) return null;
  const { clean, mistakes } = summariseRecording(recording);
  const isFavourite =
    training.recordings.find((item) => item.id === recording.id)?.isFavourite ??
    false;
  return {
    recording,
    clean,
    mistakes,
    isFavourite,
    time: `${Math.round(recording.speed * 100)}%, timing ${recording.isTimed ? "on" : "off"}`,
  };
});
const now = computed(
  () => (void trainer.pulse.value, player.value ? player.value.t : 0),
);
const isPlaying = computed(
  () => (void trainer.pulse.value, player.value?.isPlaying ?? false),
);
const isLooping = computed(
  () => (void trainer.pulse.value, player.value?.isLooping ?? false),
);
const section = computed(
  () => (void trainer.pulse.value, player.value?.section ?? null),
);
const at = (t: number): string =>
  `${(t / (trainer.player.value?.replay.durationMs || 1)) * 100}%`;

const setRate = (rate: number): void => {
  state.replayRate = rate;
  trainer.touchReplay((current) => (current.rate = rate));
};
const setPause = (value: boolean): void => {
  state.shouldPauseOnMistake = value;
  trainer.touchReplay((current) => (current.shouldPauseOnMistake = value));
};
const setLoop = (): void =>
  trainer.touchReplay((current) => (current.isLooping = !current.isLooping));
const markSection = (edge: "from" | "to"): void =>
  trainer.touchReplay((current) => {
    const [from, to] = current.section ?? [0, current.replay.durationMs];
    const next: [number, number] =
      edge === "from"
        ? [current.t, Math.max(to, current.t + 50)]
        : [Math.min(from, current.t - 50), current.t];
    current.section = [
      Math.max(0, next[0]),
      Math.min(current.replay.durationMs, next[1]),
    ];
    current.repeated = null;
    current.isLooping = true;
  });
const clearSection = (): void =>
  trainer.touchReplay((current) => {
    current.stopRepeating();
    current.section = null;
  });
const repeated = computed(
  () => (void trainer.pulse.value, player.value?.repeated ?? null),
);
/** The mistake at the playhead, or else the next one. */
const nearest = computed(() => {
  void trainer.pulse.value;
  const list = player.value?.replay.mistakes ?? [];
  const index = list.findIndex((item) => item.t >= now.value - 1);
  return index < 0 ? list.length - 1 : index;
});
const repeatMistake = (): void =>
  trainer.touchReplay((current) =>
    current.repeated === null
      ? current.repeatMistake(nearest.value, state.display.mistakeFrames)
      : current.stopRepeating(),
  );
const setReach = (frames: number): void => {
  if (!Number.isFinite(frames)) return;
  state.display.mistakeFrames = Math.min(30, Math.max(1, Math.round(frames)));
  trainer.touchReplay(
    (current) =>
      current.repeated !== null &&
      current.repeatMistake(current.repeated, state.display.mistakeFrames),
  );
};
const saveReplay = (): void => {
  if (info.value)
    saveFile(
      `replay-${info.value.recording.techniqueId}.json`,
      exportRecording(info.value.recording),
    );
};
</script>

<template>
  <section v-if="player && info" class="replay" aria-label="Replay controls">
    <header>
      <h3>Replay: {{ info.recording.technique.name }}</h3>
      <span class="label"
        >{{ info.recording.side.toUpperCase() }}, {{ info.clean }} clean,
        {{ info.mistakes }} {{ info.mistakes === 1 ? "mistake" : "mistakes" }},
        recorded at {{ info.time }}</span
      >
      <span class="row end">
        <button
          type="button"
          class="btn is-small is-quiet"
          :aria-pressed="info.isFavourite"
          :class="{ 'is-on': info.isFavourite }"
          @click="training.toggleFavourite(info.recording.id)"
        >
          <AppIcon name="star" :size="15" />{{
            info.isFavourite ? "Saved" : "Save"
          }}
        </button>
        <button type="button" class="btn is-small is-quiet" @click="saveReplay">
          Export
        </button>
        <button
          type="button"
          class="btn is-small is-primary"
          title="Your hands beside the correct hands, with the correction"
          @click="trainer.openHands()"
        >
          See my hands
        </button>
        <button
          type="button"
          class="btn is-small"
          @click="trainer.closeReplay()"
        >
          <AppIcon name="close" :size="15" />Exit replay
        </button>
      </span>
    </header>

    <div class="scrub">
      <span
        v-if="section"
        class="section"
        :style="{
          left: at(section[0]),
          width: `calc(${at(section[1])} - ${at(section[0])})`,
        }"
      />
      <i
        v-for="input in player.replay.inputs"
        :key="input.index"
        class="tick"
        :class="{ 'is-up': !input.isDown }"
        :style="{ left: at(input.t) }"
      />
      <button
        v-for="(item, index) in player.replay.successes"
        :key="`s${index}`"
        type="button"
        class="mark is-good"
        tabindex="-1"
        :style="{ left: at(item.t) }"
        title="Clean rep"
        aria-label="Go to a clean rep"
        @click="trainer.touchReplay((current) => current.seek(item.t))"
      >
        <AppIcon name="check" :size="12" />
      </button>
      <button
        v-for="(item, index) in player.replay.mistakes"
        :key="`m${index}`"
        type="button"
        class="mark is-bad"
        :style="{ left: at(item.t) }"
        :title="MISTAKE_NAMES[item.mistake.code]"
        :aria-label="`Go to mistake: ${MISTAKE_NAMES[item.mistake.code]}`"
        @click="trainer.touchReplay((current) => current.seek(item.t))"
      >
        <AppIcon name="cross" :size="12" />
      </button>
      <input
        type="range"
        min="0"
        :max="player.replay.durationMs"
        step="1"
        :value="now"
        aria-label="Replay position"
        @input="
          trainer.touchReplay((current) =>
            current.seek(Number(($event.target as HTMLInputElement).value)),
          )
        "
      />
    </div>

    <div class="controls">
      <div class="buttons">
        <button
          type="button"
          class="btn is-small is-icon"
          title="From the start (Home)"
          aria-label="From the start"
          @click="trainer.touchReplay((current) => current.seek(0))"
        >
          <AppIcon name="restart" />
        </button>
        <button
          type="button"
          class="btn is-small"
          title="Previous mistake"
          @click="trainer.touchReplay((current) => current.jumpToMistake(-1))"
        >
          <AppIcon name="prev" :size="14" />Mistake
        </button>
        <button
          type="button"
          class="btn is-small"
          title="Previous input (left arrow)"
          @click="trainer.touchReplay((current) => current.stepInput(-1))"
        >
          <AppIcon name="prev" :size="14" />Input
        </button>
        <button
          type="button"
          class="btn is-small"
          title="Previous frame (Shift and left arrow)"
          @click="trainer.touchReplay((current) => current.stepFrame(-1))"
        >
          <AppIcon name="prevFrame" :size="14" />Frame
        </button>
        <button
          type="button"
          class="btn is-small is-primary play"
          title="Play or pause (Space)"
          @click="trainer.touchReplay((current) => current.toggle())"
        >
          <AppIcon :name="isPlaying ? 'pause' : 'play'" />{{
            isPlaying ? "Pause" : "Play"
          }}
        </button>
        <button
          type="button"
          class="btn is-small"
          title="Next frame (Shift and right arrow)"
          @click="trainer.touchReplay((current) => current.stepFrame(1))"
        >
          Frame<AppIcon name="nextFrame" :size="14" />
        </button>
        <button
          type="button"
          class="btn is-small"
          title="Next input (right arrow)"
          @click="trainer.touchReplay((current) => current.stepInput(1))"
        >
          Input<AppIcon name="next" :size="14" />
        </button>
        <button
          type="button"
          class="btn is-small"
          title="Next mistake"
          @click="trainer.touchReplay((current) => current.jumpToMistake(1))"
        >
          Mistake<AppIcon name="next" :size="14" />
        </button>
        <button
          type="button"
          class="btn is-small"
          title="Next clean rep"
          @click="trainer.touchReplay((current) => current.jumpToSuccess())"
        >
          Clean rep<AppIcon name="next" :size="14" />
        </button>
      </div>
      <div class="buttons">
        <label class="row"
          >Speed
          <select
            class="field small"
            :value="state.replayRate"
            @change="
              setRate(Number(($event.target as HTMLSelectElement).value))
            "
          >
            <option v-for="rate in RATES" :key="rate" :value="rate">
              {{ Math.round(rate * 100) }}%
            </option>
            <option
              v-if="!RATES.includes(state.replayRate)"
              :value="state.replayRate"
            >
              {{ Math.round(state.replayRate * 100) }}%
            </option>
          </select>
          <input
            type="range"
            class="rate"
            min="0.05"
            max="1"
            step="0.01"
            :value="state.replayRate"
            aria-label="Custom replay speed"
            @input="setRate(Number(($event.target as HTMLInputElement).value))"
          />
        </label>
        <button
          type="button"
          class="btn is-small is-quiet"
          :class="{ 'is-on': isLooping }"
          :aria-pressed="isLooping"
          @click="setLoop"
        >
          <AppIcon name="loop" :size="15" />Loop
        </button>
        <button
          type="button"
          class="btn is-small is-quiet"
          title="Loop from here"
          @click="markSection('from')"
        >
          Loop start
        </button>
        <button
          type="button"
          class="btn is-small is-quiet"
          title="Loop up to here"
          @click="markSection('to')"
        >
          Loop end
        </button>
        <button
          v-if="section"
          type="button"
          class="btn is-small is-quiet"
          @click="clearSection"
        >
          Clear
        </button>
        <label class="row check"
          ><input
            type="checkbox"
            :checked="state.shouldPauseOnMistake"
            @change="setPause(($event.target as HTMLInputElement).checked)"
          />Pause on mistakes</label
        >
        <span v-if="player.replay.mistakes.length" class="row repeat">
          <button
            type="button"
            class="btn is-small"
            :class="{ 'is-on': repeated !== null }"
            :aria-pressed="repeated !== null"
            title="Plays the frames around the mistake again and again"
            @click="repeatMistake"
          >
            <AppIcon name="loop" :size="15" />{{
              repeated === null ? "Repeat the mistake" : "Stop repeating"
            }}
          </button>
          <label
            >±
            <input
              type="number"
              class="field small"
              min="1"
              max="30"
              :value="state.display.mistakeFrames"
              aria-label="Frames before and after the mistake"
              @change="
                setReach(Number(($event.target as HTMLInputElement).value))
              "
            />
            frames</label
          >
        </span>
      </div>
    </div>
    <!-- Fighters and hands together need the room, and that view has its own row of inputs. -->
    <FrameGrid v-if="state.display.replay !== 'both'" />
  </section>
</template>

<style scoped lang="scss">
.replay {
  display: grid;
  gap: 8px;
  padding: 8px 14px 10px;
  border-block: 1px solid var(--line);
  background: var(--surface);
  min-width: 0;
}
header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 14px;
  .end {
    margin-left: auto;
  }
}
.scrub {
  position: relative;
  height: 34px;
  margin: 0 8px;
  input {
    position: absolute;
    inset: auto -8px 0;
    width: calc(100% + 16px);
    height: 20px;
  }
}
.tick {
  position: absolute;
  top: 14px;
  width: 2px;
  height: 18px;
  background: var(--hold);
  opacity: 0.8;
  pointer-events: none;
  &.is-up {
    background: var(--release);
    height: 10px;
  }
}
.mark {
  position: absolute;
  top: 0;
  z-index: 1;
  translate: -50% 0;
  width: 18px;
  height: 16px;
  display: grid;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: 3px;
  color: var(--on-state);
  &.is-good {
    background: var(--correct);
  }
  &.is-bad {
    background: var(--wrong);
    z-index: 2;
  }
}
.section {
  position: absolute;
  top: 12px;
  height: 22px;
  background: color-mix(in srgb, var(--accent) 20%, transparent);
  border-inline: 2px solid var(--accent);
}
.controls {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 6px 18px;
}
.buttons {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}
.play {
  min-width: 84px;
}
.small {
  min-height: 30px;
  padding: 0 4px;
}
.rate {
  width: 90px;
}
.repeat {
  gap: 6px;
  .field {
    width: 52px;
  }
}
.check {
  gap: 6px;
  padding: 0 8px;
  white-space: nowrap;
}
</style>
