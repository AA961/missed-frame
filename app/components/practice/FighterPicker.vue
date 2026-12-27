<script setup lang="ts">
import { computed } from "vue";
import portraitClassic from "@/assets/portraits/classic.webp";
import { POSES } from "@/engine/simulation/poses";
import {
  AVATAR_IDS,
  AVATARS,
  colorsOf,
  EFFECT_LEVELS,
  EFFECT_NAMES,
  isDrawn,
  type AvatarId,
} from "@/render/avatars";
import { useSettings } from "@/stores/settings";
import SegmentedControl from "@/components/ui/SegmentedControl.vue";
import SliderField from "@/components/ui/SliderField.vue";
import ToggleSwitch from "@/components/ui/ToggleSwitch.vue";
import FigureArt from "@/components/ui/FigureArt.vue";
import FighterPreview from "./FighterPreview.vue";

/** Chooses who is on the stage. Nothing here touches the session, so it can be changed in the middle of a rep. */
const { hasPreview = true } = defineProps<{ hasPreview?: boolean }>();
const { state } = useSettings();
const fighter = computed(() => state.arena.fighter);
const chosen = computed(() => AVATARS[fighter.value.avatar]);
const partner = computed(() => AVATARS[fighter.value.partner]);
const effects = EFFECT_LEVELS.map((value) => ({
  value,
  name: EFFECT_NAMES[value],
}));
const percent = (value: number): string => `${Math.round(value * 100)}%`;
/** The upper body in guard, in the chosen colours. */
const portraitOf = (id: AvatarId) => ({
  pose: POSES.stand,
  look: colorsOf(id, fighter.value.colors[id]).look,
  x: 118,
  y: 402,
  scale: 200,
  face: 1 as const,
});
</script>

<template>
  <section class="picker" aria-label="Your fighter">
    <div class="cards" role="radiogroup" aria-label="Fighter">
      <button
        v-for="id in AVATAR_IDS"
        :key="id"
        type="button"
        role="radio"
        :aria-checked="fighter.avatar === id"
        @click="fighter.avatar = id"
      >
        <svg v-if="isDrawn(id)" viewBox="0 0 240 276" aria-hidden="true">
          <rect width="240" height="276" fill="#5e6a74" />
          <FigureArt :figure="portraitOf(id)" />
        </svg>
        <img v-else :src="portraitClassic" alt="" width="240" height="276" />
        <b>{{ AVATARS[id].name }}</b><small>{{ AVATARS[id].role }}</small>
      </button>
    </div>
    <FighterPreview v-if="hasPreview" />
    <p class="muted">
      {{ chosen.about }} Looks only: moves, timing and distance are the same for
      everyone.
    </p>
    <fieldset v-if="chosen.colors.length > 1">
      <legend>Colours</legend>
      <div class="colours" role="radiogroup" aria-label="Colours">
        <button
          v-for="item in chosen.colors"
          :key="item.id"
          type="button"
          role="radio"
          :aria-checked="fighter.colors[chosen.id] === item.id"
          @click="fighter.colors[chosen.id] = item.id"
        >
          <i
            :style="{
              background: `linear-gradient(135deg, ${item.dots[0]} 50%, ${item.dots[1]} 50%)`,
            }"
          />{{ item.name }}
        </button>
      </div>
    </fieldset>
    <fieldset>
      <legend>Others on the stage</legend>
      <label class="line"
        >Training partner
        <select v-model="fighter.partner" class="field">
          <option v-for="id in AVATAR_IDS" :key="id" :value="id">
            {{ AVATARS[id].name }}
          </option>
        </select></label
      >
      <label v-if="partner.colors.length > 1" class="line"
        >Partner's colours
        <select v-model="fighter.partnerColors[partner.id]" class="field">
          <option
            v-for="item in partner.colors"
            :key="item.id"
            :value="item.id"
          >
            {{ item.name }}
          </option>
        </select></label
      >
      <label class="line"
        >Correct example
        <select v-model="fighter.reference" class="field">
          <option value="same">Same as mine</option>
          <option v-for="id in AVATAR_IDS" :key="id" :value="id">
            {{ AVATARS[id].name }}
          </option>
        </select></label
      >
      <SliderField
        v-model="state.arena.ghostOpacity"
        label="Ghost strength"
        :min="0.1"
        :max="0.9"
        :step="0.05"
        :format="percent"
      />
    </fieldset>
    <fieldset>
      <legend>Electric effects</legend>
      <SegmentedControl
        v-model="fighter.effects"
        label="Electric effects"
        :options="effects"
      />
      <ToggleSwitch
        v-model="fighter.isFlashReduced"
        label="No flashes"
        hint="Keeps the light steady and dim."
      />
    </fieldset>
    <fieldset>
      <legend>Fighter details</legend>
      <ToggleSwitch
        v-model="state.arena.hasLimbMarks"
        label="Mark the hand or leg that attacks"
      />
      <ToggleSwitch v-model="state.arena.hasTrails" label="Movement trails" />
    </fieldset>
  </section>
</template>

<style scoped lang="scss">
.picker {
  display: grid;
  gap: 12px;
}
.cards {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  max-width: 420px;
  button {
    display: grid;
    gap: 1px;
    padding: 0 0 7px;
    overflow: hidden;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius);
    background: var(--bg);
    color: var(--text);
    text-align: center;
    &[aria-checked="true"] {
      border-color: var(--accent);
      box-shadow: 0 0 0 2px var(--accent);
    }
  }
  img,
  svg {
    display: block;
    width: 100%;
    height: auto;
  }
  b {
    font: 700 18px/1.2 var(--condensed);
    margin-top: 5px;
  }
  small {
    color: var(--muted);
    font: 500 14px/1.15 var(--condensed);
    padding: 0 4px;
  }
}
fieldset {
  display: grid;
  gap: 7px;
  margin: 0;
  padding: 12px 0 0;
  border: 0;
  border-top: 1px solid var(--line);
}
legend {
  float: left;
  font: 700 17px/1.2 var(--condensed);
}
.colours {
  display: grid;
  gap: 5px;
  button {
    display: flex;
    align-items: center;
    gap: 9px;
    min-height: 34px;
    padding: 0 9px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: none;
    color: var(--text);
    font: 500 16px/1.1 var(--condensed);
    &[aria-checked="true"] {
      border-color: var(--accent);
      background: var(--raised);
    }
  }
  i {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    border: 1px solid var(--line-strong);
  }
}
.line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  .field {
    max-width: 170px;
  }
}
</style>
