<script setup lang="ts">
import { computed } from "vue";
import { useStageView } from "@/composables/useStageView";
import { useTrainer } from "@/composables/useTrainer";
import { MEANING, MEANING_NAMES } from "@/render/lab/meaning";
import { HAND_STYLE_NAMES, swatchOf } from "@/render/lab/looks";
import {
  CORNERS,
  CORNER_NAMES,
  CORNER_SIZES,
  type CornerSize,
  type GuideSettings,
} from "@/stores/displaySettings";
import { useSettings } from "@/stores/settings";
import {
  applyPreset,
  PRESET_IDS,
  PRESETS,
  type PresetId,
} from "@/stores/trainingPresets";
import {
  EMPHASES,
  HAND_STYLES,
  type Emphasis,
  type HandColors,
  type ShownHands,
} from "@/types/lab";
import SegmentedControl from "@/components/ui/SegmentedControl.vue";
import SliderField from "@/components/ui/SliderField.vue";
import ToggleSwitch from "@/components/ui/ToggleSwitch.vue";
import CameraPicker from "./CameraPicker.vue";
import ViewPicker from "./ViewPicker.vue";

/** What the practice page shows. `part` leaves out what another place already has. */
const { part = "all" } = defineProps<{ part?: "all" | "hands" | "display" }>();
const trainer = useTrainer();
const { state } = useSettings();
const { view } = useStageView();
const preset = computed<PresetId>({
  get: () => state.preset.id,
  set: (id) => applyPreset(state, id, trainer.setMode),
});
const SIZE_NAMES: Record<CornerSize, string> = {
  small: "Small",
  medium: "Medium",
  large: "Large",
};
const sizes = CORNER_SIZES.map((value) => ({ value, name: SIZE_NAMES[value] }));
const GUIDES: { id: keyof GuideSettings; name: string; hint?: string }[] = [
  { id: "hasFrameNumbers", name: "Frame numbers" },
  {
    id: "hasTimings",
    name: "Early and late",
    hint: "Hides the words only. Timing checks have their own switch.",
  },
  { id: "hasNextFinger", name: "Next finger on the hands" },
  {
    id: "hasCharacterGuide",
    name: "Fighter shows the technique",
    hint: "While you are not playing.",
  },
  { id: "hasGhost", name: "Ghost of the correct movement" },
];
const EMPHASIS_NAMES: Record<Emphasis, string> = {
  active: "Fingers that press",
  all: "Every finger with a button",
  next: "Only the next finger",
  wrong: "Only wrong fingers",
};
const SHOWN: { value: ShownHands; name: string }[] = [
  { value: "both", name: "Both" },
  { value: "left", name: "Left" },
  { value: "right", name: "Right" },
  { value: "none", name: "None" },
];
const COLORS: { value: HandColors; name: string }[] = [
  { value: "meaning", name: "What it does" },
  { value: "finger", name: "Which finger" },
];
const percent = (value: number): string => `${Math.round(value * 100)}%`;
</script>

<template>
  <section class="panel" aria-label="View">
    <template v-if="part !== 'hands'">
      <fieldset>
        <legend>Training preset</legend>
        <select v-model="preset" class="field" aria-label="Training preset">
          <option v-for="id in PRESET_IDS" :key="id" :value="id">
            {{ PRESETS[id].name }}
          </option>
        </select>
        <p class="muted">
          {{ PRESETS[preset].about
          }}<template v-if="preset !== 'own'">
            Your own settings come back when you choose them again.</template
          >
        </p>
      </fieldset>
      <fieldset>
        <legend>Layout</legend>
        <ViewPicker />
        <template v-if="view === 'corner' || view === 'cornerFighter'">
          <label class="line"
            >Corner
            <select v-model="state.display.corner" class="field">
              <option v-for="id in CORNERS" :key="id" :value="id">
                {{ CORNER_NAMES[id] }}
              </option>
            </select></label
          >
          <SegmentedControl
            v-model="state.display.cornerSize"
            label="Size of the corner view"
            :options="sizes"
          />
        </template>
        <button
          type="button"
          class="btn"
          @click="
            state.layout = state.layout === 'focus' ? 'advanced' : 'focus'
          "
        >
          {{
            state.layout === "focus"
              ? "Leave focus"
              : "Focus: hide everything else"
          }}
        </button>
      </fieldset>
      <fieldset>
        <legend>Camera</legend>
        <CameraPicker />
        <SliderField
          v-model="state.arena.zoom"
          label="Fighter size"
          :min="0.6"
          :max="1.3"
          :step="0.05"
          :format="percent"
        />
      </fieldset>
      <fieldset>
        <legend>Guidance</legend>
        <ToggleSwitch v-model="state.hasGuide" label="Expected inputs" />
        <ToggleSwitch
          v-for="item in GUIDES"
          :key="item.id"
          v-model="state.guide[item.id]"
          :label="item.name"
          :hint="item.hint"
        />
        <ToggleSwitch v-model="state.metronome.isOn" label="Metronome" />
        <ToggleSwitch
          v-model="state.isTimed"
          label="Timing checks"
          hint="Judges how long you hold each input."
        />
      </fieldset>
    </template>
    <fieldset v-if="part !== 'display'">
      <legend>Hands</legend>
      <p class="muted">
        The app sees buttons, not hands. The fingers follow your inputs and your
        finger plan.
      </p>
      <SegmentedControl
        v-model="state.lab.hand.shown"
        label="Hands to show"
        :options="SHOWN"
      />
      <div class="styles" role="radiogroup" aria-label="Hand style">
        <button
          v-for="id in HAND_STYLES"
          :key="id"
          type="button"
          role="radio"
          :aria-checked="state.lab.hand.style === id"
          @click="state.lab.hand.style = id"
        >
          <i :style="{ background: swatchOf(id) }" />{{ HAND_STYLE_NAMES[id] }}
        </button>
      </div>
      <label class="line"
        >Highlight
        <select v-model="state.lab.hand.emphasis" class="field">
          <option v-for="id in EMPHASES" :key="id" :value="id">
            {{ EMPHASIS_NAMES[id] }}
          </option>
        </select></label
      >
      <span>Colours show</span>
      <SegmentedControl
        v-model="state.lab.hand.colors"
        label="Colours show"
        :options="COLORS"
      />
      <ul v-if="state.lab.hand.colors === 'meaning'" class="key">
        <li v-for="(color, id) in MEANING" :key="id">
          <i :style="{ background: color }" />{{ MEANING_NAMES[id] }}
        </li>
      </ul>
      <SliderField
        v-model="state.lab.hand.opacity"
        label="Hand opacity"
        :min="0.1"
        :max="1"
        :step="0.05"
        :format="percent"
      />
    </fieldset>
  </section>
</template>

<style scoped lang="scss">
.panel {
  display: grid;
  gap: 14px;
}
fieldset {
  display: grid;
  gap: 8px;
  min-width: 0;
  margin: 0;
  padding: 12px 0 0;
  border: 0;
  border-top: 1px solid var(--line);
  justify-items: start;
  &:first-child {
    border-top: 0;
    padding-top: 0;
  }
}
legend {
  float: left;
  font: 700 17px/1.2 var(--condensed);
}
.line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  .field {
    max-width: 180px;
  }
}
.slider {
  width: 100%;
}
.styles {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  width: 100%;
  button {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 34px;
    padding: 3px 8px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: none;
    color: var(--text);
    font: 500 15px/1.1 var(--condensed);
    text-align: left;
    &[aria-checked="true"] {
      border-color: var(--accent);
      background: var(--raised);
    }
  }
  i {
    flex: none;
    width: 16px;
    height: 16px;
    border-radius: 50%;
  }
}
.key {
  display: flex;
  flex-wrap: wrap;
  gap: 3px 12px;
  margin: 0;
  padding: 0;
  list-style: none;
  font: 500 15px/1.3 var(--condensed);
  li {
    display: flex;
    align-items: center;
    gap: 5px;
  }
  i {
    width: 10px;
    height: 10px;
    border-radius: 50%;
  }
}
</style>
