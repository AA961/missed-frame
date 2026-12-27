<script setup lang="ts">
import { computed } from "vue";
import { STAGE_MODES, type StageMode } from "@/engine/session/practiceSession";
import { techniquesFor } from "@/techniques/library";
import { useTrainer } from "@/composables/useTrainer";
import { NOTATIONS, useSettings, type NotationId } from "@/stores/settings";
import SliderField from "@/components/ui/SliderField.vue";
import ToggleSwitch from "@/components/ui/ToggleSwitch.vue";
import { NOTATION_NAMES } from "@/utilities/names";

const trainer = useTrainer();
const settings = useSettings();
const { state } = settings;

const STAGE_MODE_NAMES: Record<StageMode, string> = {
  walls: "Walls on both ends",
  reset: "Reset at the wall",
  wallToWall: "Wall to wall",
  endless: "Infinite, no walls",
};
const percent = (value: number): string => `${Math.round(value * 100)}%`;
const isMuted = computed({
  get: () => state.sound.master === 0,
  set: (value) => (state.sound.master = value ? 0 : 0.7),
});
const reactionChoices = computed(() =>
  techniquesFor(state.character, settings.customTechniques).filter(
    (item) => !item.scenario && item.category !== "defence",
  ),
);
const togglePool = (id: string): void => {
  state.reactionPool = state.reactionPool.includes(id)
    ? state.reactionPool.filter((item) => item !== id)
    : [...state.reactionPool, id];
};
const hasPartner = computed(() => settings.technique.scenario !== undefined);
const ENDURANCE = [30, 60, 180, 300];
</script>

<template>
  <section class="options" aria-label="Practice options">
    <fieldset>
      <legend>Starting</legend>
      <ToggleSwitch
        v-model="state.hasAutoFullscreen"
        label="Full screen when I start"
        hint="Esc leaves full screen."
      />
      <ToggleSwitch
        v-model="state.hasCountdown"
        label="Count down before I start"
      />
    </fieldset>
    <fieldset>
      <legend>Judging</legend>
      <ToggleSwitch
        v-model="state.isTimed"
        label="Timing checks"
        hint="Off: only the order counts."
      />
      <SliderField
        v-if="state.isTimed"
        v-model="state.tolerance"
        label="Tolerance"
        :min="0"
        :max="6"
        :format="(value) => `${value} frames`"
      />
      <SliderField
        v-else
        v-model="state.overlapMs"
        label="Finger overlap allowed"
        :min="0"
        :max="80"
        :step="5"
        :format="(value) => `${value} ms`"
      />
      <div v-if="settings.technique.category === 'backdash'" class="pair">
        <SliderField
          v-model="state.cancelFrom"
          label="Cancel from"
          :min="6"
          :max="state.cancelTo"
          :format="(value) => `f${value}`"
        />
        <SliderField
          v-model="state.cancelTo"
          label="to"
          :min="state.cancelFrom"
          :max="22"
          :format="(value) => `f${value}`"
        />
      </div>
      <ToggleSwitch
        v-model="state.shouldPauseOnMistake"
        label="Replay pauses on mistakes"
      />
      <ToggleSwitch
        v-model="state.hasInstantReplay"
        label="Show every mistake right away"
        hint="Practice stops and the slow replay opens."
      />
    </fieldset>
    <fieldset>
      <legend>Speed</legend>
      <SliderField
        v-model="state.speed"
        label="Practice speed"
        :min="0.1"
        :max="1.2"
        :step="0.05"
        :format="percent"
      />
      <ToggleSwitch
        v-model="state.autoSpeed.isOn"
        label="Raise the speed for me"
      />
      <template v-if="state.autoSpeed.isOn">
        <SliderField
          v-model="state.autoSpeed.after"
          label="After clean reps in a row"
          :min="3"
          :max="30"
        />
        <SliderField
          v-model="state.autoSpeed.step"
          label="By"
          :min="0.05"
          :max="0.2"
          :step="0.05"
          :format="percent"
        />
        <SliderField
          v-model="state.autoSpeed.minAccuracy"
          label="Slow down below"
          :min="0.3"
          :max="0.9"
          :step="0.05"
          :format="percent"
        />
      </template>
    </fieldset>
    <fieldset>
      <legend>Guides</legend>
      <ToggleSwitch v-model="state.hasGuide" label="Show what comes next" />
      <ToggleSwitch v-model="state.hasLane" label="Rhythm lane" />
      <ToggleSwitch v-model="state.hasInputHistory" label="Input history" />
      <ToggleSwitch v-model="state.hasCoaching" label="Coaching text" />
      <label class="choice"
        >Show inputs as
        <select v-model="state.notation" class="field">
          <option v-for="id in NOTATIONS" :key="id" :value="id">
            {{ NOTATION_NAMES[id as NotationId] }}
          </option>
        </select>
      </label>
      <label class="choice"
        >Keyboard
        <select v-model="state.keyboard" class="field">
          <option value="compact">My keys only</option>
          <option value="full">Full keyboard</option>
        </select>
      </label>
    </fieldset>
    <fieldset>
      <legend>Metronome and sound</legend>
      <ToggleSwitch v-model="state.metronome.isOn" label="Metronome" />
      <template v-if="state.metronome.isOn">
        <label class="choice"
          >Beat
          <select v-model="state.metronome.source" class="field">
            <option value="technique">Follows the technique</option>
            <option value="steady">Steady tempo</option>
          </select>
        </label>
        <SliderField
          v-if="state.metronome.source === 'steady'"
          v-model="state.metronome.bpm"
          label="Tempo"
          :min="40"
          :max="400"
          :step="5"
          :format="(value) => `${value} BPM`"
        />
        <SliderField
          v-if="state.metronome.source === 'steady'"
          v-model="state.metronome.accentEvery"
          label="Accent every"
          :min="2"
          :max="8"
          :format="(value) => `${value} beats`"
        />
        <ToggleSwitch
          v-model="state.metronome.hasStereoCues"
          label="Left and right cues"
        />
      </template>
      <SliderField
        v-model="state.sound.master"
        label="Volume"
        :min="0"
        :max="1"
        :step="0.05"
        :format="percent"
      />
      <ToggleSwitch v-model="isMuted" label="Mute everything" />
    </fieldset>
    <fieldset>
      <legend>Stage</legend>
      <label class="choice"
        >Ends
        <select v-model="state.stageMode" class="field">
          <option v-for="id in STAGE_MODES" :key="id" :value="id">
            {{ STAGE_MODE_NAMES[id] }}
          </option>
        </select>
      </label>
      <SliderField
        v-if="state.stageMode !== 'endless'"
        v-model="state.stageMetres"
        label="Length"
        :min="6"
        :max="30"
        :format="(value) => `${value} m`"
      />
      <ToggleSwitch v-model="state.hasOpponent" label="Training partner" />
      <button
        type="button"
        class="btn is-small"
        @click="trainer.session.value.resetPosition()"
      >
        Reset position
      </button>
    </fieldset>
    <fieldset>
      <legend>Sides</legend>
      <label class="choice"
        >Change side
        <select v-model="state.autoSide.mode" class="field">
          <option value="off">Only when I ask</option>
          <option value="alternate">Take turns</option>
          <option value="random">At random</option>
          <option value="weak">Stay on my weak side</option>
        </select>
      </label>
      <SliderField
        v-if="state.autoSide.mode !== 'off'"
        v-model="state.autoSide.after"
        label="Every"
        :min="1"
        :max="50"
        :format="(value) => `${value} attempts`"
      />
    </fieldset>
    <fieldset v-if="hasPartner">
      <legend>Partner</legend>
      <SliderField
        v-model="state.scenario.windupFrames"
        label="Attack speed"
        :min="18"
        :max="60"
        :format="(value) => `${value} frames`"
      />
      <SliderField
        v-model="state.scenario.minWaitFrames"
        label="Shortest wait"
        :min="20"
        :max="state.scenario.maxWaitFrames"
        :step="5"
        :format="(value) => `${(value / 60).toFixed(1)} s`"
      />
      <SliderField
        v-model="state.scenario.maxWaitFrames"
        label="Longest wait"
        :min="state.scenario.minWaitFrames"
        :max="360"
        :step="5"
        :format="(value) => `${(value / 60).toFixed(1)} s`"
      />
    </fieldset>
    <fieldset v-if="state.mode === 'endurance'">
      <legend>Endurance</legend>
      <label class="choice"
        >Length
        <select v-model.number="state.enduranceSeconds" class="field">
          <option v-for="seconds in ENDURANCE" :key="seconds" :value="seconds">
            {{ seconds < 60 ? `${seconds} seconds` : `${seconds / 60} min` }}
          </option>
          <option
            v-if="!ENDURANCE.includes(state.enduranceSeconds)"
            :value="state.enduranceSeconds"
          >
            {{ state.enduranceSeconds }} seconds
          </option>
        </select>
      </label>
      <SliderField
        v-model="state.enduranceSeconds"
        label="Or set your own"
        :min="15"
        :max="900"
        :step="15"
        :format="(value) => `${value} s`"
      />
    </fieldset>
    <fieldset v-if="state.mode === 'reaction'">
      <legend>Moves that can be called</legend>
      <label v-for="item in reactionChoices" :key="item.id" class="tick"
        ><input
          type="checkbox"
          :checked="state.reactionPool.includes(item.id)"
          @change="togglePool(item.id)"
        />{{ item.name }}</label
      >
    </fieldset>
  </section>
</template>

<style scoped lang="scss">
.options {
  display: grid;
}
fieldset {
  display: grid;
  gap: 7px;
  margin: 0;
  padding: 12px 0;
  border: 0;
  border-top: 1px solid var(--line);
  min-width: 0;
  &:first-child {
    border-top: 0;
    padding-top: 0;
  }
}
legend {
  float: left;
  padding: 0;
  margin-bottom: 4px;
  font: 600 17px/1.2 var(--condensed);
}
legend + * {
  clear: both;
}
.choice {
  display: grid;
  grid-template-columns: 1fr minmax(0, 1.4fr);
  align-items: center;
  gap: 10px;
}
.pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}
.tick {
  display: flex;
  align-items: center;
  gap: 9px;
}
</style>
