<script setup lang="ts">
import { computed, ref } from "vue";
import {
  HAND_STYLES,
  defaultLab,
  type HandStyle,
  type OverlaySettings,
  type ShownHands,
} from "@/types/lab";
import { renderFps, autoLevel } from "@/composables/useLabPerformance";
import { useLab } from "@/composables/useLab";
import {
  drawer,
  sharedRig,
  type DrawerId,
} from "@/composables/useStageControls";
import { HAND_STYLE_NAMES, QUALITY_NAMES, swatchOf } from "@/render/lab/looks";
import { useSettings } from "@/stores/settings";
import AppIcon from "@/components/ui/AppIcon.vue";
import SegmentedControl from "@/components/ui/SegmentedControl.vue";
import SliderField from "@/components/ui/SliderField.vue";
import ToggleSwitch from "@/components/ui/ToggleSwitch.vue";
import FingerPlan from "./FingerPlan.vue";
import LeverPanel from "./LeverPanel.vue";

const emit = defineEmits<{ saveCamera: [name: string] }>();
const lab = useLab();
const { state } = useSettings();
const percent = (value: number): string => `${Math.round(value * 100)}%`;

const TABS = computed<{ id: DrawerId; name: string }[]>(() => [
  { id: "look", name: "Look" },
  { id: "fingers", name: "Fingers" },
  ...(lab.device.value.lever ? [{ id: "lever" as const, name: "Lever" }] : []),
  { id: "about", name: "Good to know" },
]);
const SHOWN: { value: ShownHands; name: string }[] = [
  { value: "both", name: "Both" },
  { value: "left", name: "Left" },
  { value: "right", name: "Right" },
  { value: "none", name: "None" },
];
const OVERLAYS: { id: keyof OverlaySettings; name: string }[] = [
  { id: "controls", name: "Button labels, even under a finger" },
  { id: "fingerNames", name: "Finger names" },
  { id: "fingerNumbers", name: "Finger numbers, L1 to R5" },
  { id: "upcoming", name: "Ring on the next button" },
  { id: "paths", name: "Finger paths" },
  { id: "contacts", name: "Contact points" },
  { id: "homes", name: "Resting positions" },
  { id: "skeleton", name: "Bones and joints" },
  { id: "outlines", name: "Outlines" },
];
const looks = HAND_STYLES.map((id: HandStyle) => ({
  id,
  name: HAND_STYLE_NAMES[id],
  swatch: swatchOf(id),
}));
const isGlass = computed({
  get: () => state.lab.hand.opacity < 0.9,
  set: (value) => (state.lab.hand.opacity = value ? 0.45 : 1),
});
const cameraName = ref("");
const saveCamera = (): void => {
  emit(
    "saveCamera",
    cameraName.value.trim() || `My view ${state.lab.cameras.length + 1}`,
  );
  cameraName.value = "";
};
const removeCamera = (id: string): void => {
  state.lab.cameras = state.lab.cameras.filter((item) => item.id !== id);
  if (state.lab.camera === id) state.lab.camera = "auto";
};
const reset = (): void => {
  const { hand, overlay, graphics } = defaultLab();
  Object.assign(state.lab.hand, hand);
  Object.assign(state.lab.overlay, overlay);
  Object.assign(state.lab.graphics, graphics);
};
const engineNote = computed(() => {
  if (state.lab.graphics.quality === "flat")
    return "Flat drawing. It moves exactly like the 3D hands.";
  const level =
    state.lab.graphics.quality === "auto"
      ? `Running on ${QUALITY_NAMES[autoLevel.value].toLowerCase()}`
      : "Set by you";
  return `${level}${renderFps.value ? `, ${renderFps.value} pictures a second` : ""}. Inputs are always read at full precision.`;
});
</script>

<template>
  <aside class="drawer" aria-label="Lab options">
    <header>
      <nav>
        <button
          v-for="item in TABS"
          :key="item.id"
          type="button"
          :aria-current="drawer === item.id ? 'true' : undefined"
          @click="drawer = item.id"
        >
          {{ item.name }}
        </button>
      </nav>
      <button
        type="button"
        class="btn is-small is-icon is-quiet"
        aria-label="Close"
        @click="drawer = null"
      >
        <AppIcon name="close" :size="16" />
      </button>
    </header>
    <div v-if="drawer === 'look'" class="content">
      <h3>Hands</h3>
      <SegmentedControl
        v-model="state.lab.hand.shown"
        label="Hands to show"
        :options="SHOWN"
      />
      <div class="styles" role="radiogroup" aria-label="Hand style">
        <button
          v-for="item in looks"
          :key="item.id"
          type="button"
          role="radio"
          :aria-checked="state.lab.hand.style === item.id"
          @click="state.lab.hand.style = item.id"
        >
          <i :style="{ background: item.swatch }" />{{ item.name }}
        </button>
      </div>
      <SliderField
        v-model="state.lab.hand.opacity"
        label="Hand opacity"
        :min="0.1"
        :max="1"
        :step="0.05"
        :format="percent"
      />
      <SliderField
        v-model="state.lab.hand.palmOpacity"
        label="Palm opacity"
        :min="0"
        :max="1"
        :step="0.05"
        :format="percent"
      />
      <SliderField
        v-model="state.lab.hand.size"
        label="Hand size"
        :min="0.85"
        :max="1.15"
        :step="0.01"
        :format="percent"
      />
      <ToggleSwitch v-model="isGlass" label="See-through hands" />
      <ToggleSwitch
        v-model="state.lab.hand.hasTipsOnly"
        label="Fingertips only"
      />
      <ToggleSwitch
        v-model="state.lab.hand.hasLights"
        label="Colour the finger that works"
      />
      <h3>Marks</h3>
      <ToggleSwitch
        v-for="item in OVERLAYS"
        :key="item.id"
        v-model="state.lab.overlay[item.id]"
        :label="item.name"
      />
      <h3>Camera</h3>
      <ToggleSwitch
        v-model="state.lab.isCameraLocked"
        label="Lock the camera"
        hint="Nothing moves it any more, not even a technique change."
      />
      <ToggleSwitch
        v-model="state.lab.hasMistakeZoom"
        label="Come closer to a mistake"
      />
      <SliderField
        v-model="state.lab.graphics.cameraSmoothing"
        label="Camera glide"
        :min="0"
        :max="1"
        :step="0.05"
        :format="percent"
      />
      <form class="save" @submit.prevent="saveCamera">
        <input
          v-model="cameraName"
          class="field"
          placeholder="Name for this view"
          maxlength="24"
          aria-label="Name for this view"
        /><button type="submit" class="btn">Save view</button>
      </form>
      <ul v-if="state.lab.cameras.length" class="views">
        <li v-for="item in state.lab.cameras" :key="item.id">
          {{ item.name
          }}<button
            type="button"
            class="btn is-small is-quiet"
            @click="removeCamera(item.id)"
          >
            Delete
          </button>
        </li>
      </ul>
      <button
        v-if="sharedRig.isMoved"
        type="button"
        class="btn is-small"
        @click="sharedRig.reset()"
      >
        Reset camera
      </button>
      <h3>Graphics</h3>
      <label class="line"
        >Quality
        <select v-model="state.lab.graphics.quality" class="field">
          <option v-for="(name, id) in QUALITY_NAMES" :key="id" :value="id">
            {{ name }}
          </option>
        </select></label
      >
      <label class="line"
        >Shadows
        <select v-model="state.lab.graphics.shadows" class="field">
          <option value="auto">Follow quality</option>
          <option value="high">Soft</option>
          <option value="low">Simple</option>
          <option value="off">Off</option>
        </select></label
      >
      <label class="line"
        >Hand detail
        <select v-model="state.lab.graphics.handDetail" class="field">
          <option value="auto">Follow quality</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select></label
      >
      <label class="line"
        >Pictures a second
        <select v-model.number="state.lab.graphics.fps" class="field">
          <option :value="0">As the screen allows</option>
          <option :value="60">60</option>
          <option :value="30">30</option>
        </select></label
      >
      <p class="muted">{{ engineNote }}</p>
      <button type="button" class="btn is-small is-quiet" @click="reset">
        Back to the usual look
      </button>
    </div>
    <div v-else-if="drawer === 'fingers'" class="content"><FingerPlan /></div>
    <div
      v-else-if="drawer === 'lever' && lab.device.value.lever"
      class="content"
    >
      <LeverPanel />
    </div>
    <div v-else class="content">
      <h3>What this app can know</h3>
      <p>
        The app sees which button goes down and up, and when. It cannot see your
        hands. The fingers on screen come from your finger plan.
      </p>
      <p>
        A replay shows hand motion rebuilt from your recorded inputs. Press and
        release times are measured. The way between two buttons is drawn in.
      </p>
      <h3>{{ lab.setup.value.device.name }}</h3>
      <p>{{ lab.setup.value.device.liveNote }}</p>
      <p>{{ lab.setup.value.grip.name }}: {{ lab.setup.value.grip.note }}</p>
      <p v-if="lab.setup.value.grip.confidence === 'approximate'" class="muted">
        This grip is an approximation. Players describe it differently.
      </p>
      <h3>Controllers in the browser</h3>
      <p>
        A browser reads a controller many times a second and gets no message for
        each press, so a press can be placed a few milliseconds late. Keys come
        with their own time stamp.
      </p>
      <p>
        Two very fast presses between two readings can look like one. Keyboards
        do not have this limit, but some cannot send every group of three or
        more keys.
      </p>
      <h3>Hand model</h3>
      <p>
        The hand shape comes from the WebXR Input Profiles project (MIT licence,
        © 2019 Amazon). Controllers are drawn for this app and show no brand.
      </p>
    </div>
  </aside>
</template>

<style scoped lang="scss">
.drawer {
  display: flex;
  flex-direction: column;
  width: 316px;
  min-height: 0;
  border-left: 1px solid var(--line);
  background: var(--surface);
}
header {
  display: flex;
  align-items: center;
  padding: 4px 6px 0;
  border-bottom: 1px solid var(--line);
  nav {
    display: flex;
    flex: 1;
  }
  nav button {
    min-height: 36px;
    padding: 0 9px;
    border: 0;
    border-bottom: 2px solid transparent;
    background: none;
    color: var(--muted);
    font: 600 16px/1 var(--condensed);
    &[aria-current] {
      color: var(--text);
      border-color: var(--accent);
    }
  }
}
.content {
  position: relative;
  flex: 1;
  display: grid;
  align-content: start;
  gap: 8px;
  overflow-y: auto;
  padding: 12px 14px 24px;
  font-size: 15px;
  line-height: 1.45;
  h3 {
    margin: 10px 0 0;
    font: 700 18px/1.2 var(--condensed);
    &:first-child {
      margin-top: 0;
    }
  }
  p {
    margin: 0;
  }
}
.styles {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  button {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 34px;
    padding: 0 8px;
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
    width: 18px;
    height: 18px;
    border-radius: 50%;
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
.save {
  display: flex;
  gap: 6px;
  .field {
    flex: 1;
    min-width: 0;
  }
}
.views {
  margin: 0;
  padding: 0;
  list-style: none;
  li {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
}
@media (max-width: 900px) {
  .drawer {
    position: absolute;
    inset: 0 0 0 auto;
    z-index: 6;
    width: min(316px, 100%);
  }
}
</style>
