<script setup lang="ts">
import { computed, watch, type Component } from "vue";
import type { LabMode, LabView } from "@/types/lab";
import { CATEGORIES, type Route } from "@/types/technique";
import { canHoldOpposites } from "@/engine/execution/execution";
import { deviceById, deviceGroups } from "@/controllers/registry";
import { useControllers } from "@/composables/useControllers";
import { useLab } from "@/composables/useLab";
import {
  drawer,
  lastOrbit,
  sharedRig,
  type DrawerId,
} from "@/composables/useStageControls";
import { useTrainer } from "@/composables/useTrainer";
import { CAMERAS } from "@/render/lab/cameras";
import { useSettings } from "@/stores/settings";
import { ELECTRIC_EXERCISES } from "@/techniques/phases";
import {
  CATEGORY_NAMES,
  CHARACTER_INFO,
  baseRouteId,
} from "@/techniques/library";
import { CHARACTERS } from "@/types/technique";
import ControllerList from "@/components/controller-lab/ControllerList.vue";
import CompareMode from "@/components/controller-lab/CompareMode.vue";
import DevicesMode from "@/components/controller-lab/DevicesMode.vue";
import LabDrawer from "@/components/controller-lab/LabDrawer.vue";
import LearnMode from "@/components/controller-lab/LearnMode.vue";
import PractiseMode from "@/components/controller-lab/PractiseMode.vue";
import SetupMode from "@/components/controller-lab/SetupMode.vue";
import RhythmMode from "@/components/controller-lab/RhythmMode.vue";
import WatchMode from "@/components/controller-lab/WatchMode.vue";
import AppIcon from "@/components/ui/AppIcon.vue";

const settings = useSettings();
const { state } = settings;
const trainer = useTrainer();
const lab = useLab();
const controllers = useControllers();

const MODES: { id: LabMode; name: string }[] = [
  { id: "watch", name: "Watch" },
  { id: "practise", name: "Practise" },
  { id: "compare", name: "Compare" },
  { id: "learn", name: "Learn" },
  { id: "rhythm", name: "Rhythm" },
  { id: "devices", name: "Controllers" },
  { id: "setup", name: "Set up" },
];
const VIEW_OF: Partial<Record<LabMode, Component>> = {
  watch: WatchMode,
  practise: PractiseMode,
  compare: CompareMode,
  rhythm: RhythmMode,
  learn: LearnMode,
  devices: DevicesMode,
  setup: SetupMode,
};
/** Parts of the electric, next to the technique itself. */
const exercises = computed(() =>
  ELECTRIC_EXERCISES.some(
    (item) => item.id === state.techniqueId && item.id !== "crouchDash",
  )
    ? ELECTRIC_EXERCISES.filter((item) =>
        settings.available.some((other) => other.id === item.id),
      )
    : [],
);
const VIEWS: { id: LabView; name: string }[] = [
  { id: "both", name: "Hands and controller" },
  { id: "controller", name: "Controller only" },
  { id: "gameBoth", name: "Game, hands, controller" },
  { id: "gameController", name: "Game and controller" },
  { id: "game", name: "Game only" },
];
const techniqueGroups = computed(() =>
  CATEGORIES.map((id) => ({
    id,
    name: CATEGORY_NAMES[id],
    items: settings.available.filter((item) => item.category === id),
  })).filter((group) => group.items.length),
);
const allGroups = computed(() => deviceGroups(state.lab.layouts));
const isPlaying = computed(() => lab.mode.value === "practise");
const deviceId = computed({
  get: () =>
    isPlaying.value
      ? controllers.shownSetup.value.device.id
      : state.lab.deviceId,
  set: (id) => {
    if (isPlaying.value) controllers.pickDevice(id);
    else if (deviceById(id, state.lab.layouts).live === "keyboard")
      state.lab.keyDeviceId = id;
    state.lab.deviceId = id;
  },
});
/** The list sits on the right of the hands wherever one controller is shown. */
const canList = computed(() => lab.mode.value === "watch" || isPlaying.value);
const hasList = computed(
  () => canList.value && state.lab.hasControllerList && !drawer.value,
);
const gripId = computed({
  get: () => lab.setup.value.grip.id,
  set: (id) => (state.lab.grips[state.lab.deviceId] = id),
});
const isLive = computed(() => isPlaying.value || lab.mode.value === "rhythm");
/** The method that the hands on this page really show. */
const routeId = computed({
  get: () =>
    isLive.value ? trainer.routeId.value : baseRouteId(lab.demo.value.route.id),
  set: (id) => (state.routes[settings.technique.id] = id),
});
const isPossible = (route: Route): boolean => {
  const { device, socd } = isLive.value
    ? controllers.shownSetup.value
    : lab.setup.value;
  return !route.needsNeutralSocd || canHoldOpposites(device, socd);
};
// A controller in the player's hands is the one to learn on. Another one can still be picked afterwards.
watch(
  () =>
    controllers.source.value === "gamepad"
      ? controllers.padSetup.value?.device.id
      : undefined,
  (id) => id && (state.lab.deviceId = id),
  { immediate: true },
);
const cameras = computed(() => [
  ...CAMERAS,
  { id: "split", name: "Two hands, two views" },
  ...state.lab.cameras.filter((item) => item.deviceId === state.lab.deviceId),
]);
const setCamera = (id: string): void => {
  state.lab.camera = id;
  sharedRig.reset();
};
watch(
  () => state.lab.isCameraLocked,
  (isLocked) => (sharedRig.isLocked = isLocked),
  { immediate: true },
);
const saveCamera = (name: string): void => {
  const orbit = lastOrbit.value;
  if (!orbit) return;
  const id = `view-${Date.now().toString(36)}`;
  state.lab.cameras = [
    ...state.lab.cameras,
    {
      id,
      name,
      deviceId: state.lab.deviceId,
      target: [...orbit.target],
      yaw: orbit.yaw,
      pitch: orbit.pitch,
      distance: orbit.distance,
    },
  ];
  setCamera(id);
};
const toggleDrawer = (id: DrawerId): void =>
  void (drawer.value = drawer.value === id ? null : id);
</script>

<template>
  <main class="lab">
    <header class="bar">
      <select
        v-model="state.techniqueId"
        class="field technique"
        aria-label="Technique"
      >
        <optgroup
          v-for="group in techniqueGroups"
          :key="group.id"
          :label="group.name"
        >
          <option v-for="item in group.items" :key="item.id" :value="item.id">
            {{ item.name }}
          </option>
        </optgroup>
      </select>
      <select
        v-if="exercises.length"
        v-model="state.techniqueId"
        class="field method"
        aria-label="Part to train"
      >
        <option v-for="item in exercises" :key="item.id" :value="item.id">
          {{ item.name }}
        </option>
      </select>
      <select
        v-if="lab.methods.value.length > 1"
        v-model="routeId"
        class="field method"
        aria-label="Method"
      >
        <option
          v-for="item in lab.methods.value"
          :key="item.id"
          :value="baseRouteId(item.id)"
          :disabled="!isPossible(item)"
        >
          {{ item.name }}{{ isPossible(item) ? "" : " (keyboards)" }}
        </option>
      </select>
      <select
        v-if="lab.mode.value !== 'compare' && lab.mode.value !== 'devices'"
        v-model="deviceId"
        class="field device"
        aria-label="Controller"
      >
        <optgroup
          v-for="group in allGroups"
          :key="group.family"
          :label="group.name"
        >
          <option v-for="item in group.items" :key="item.id" :value="item.id">
            {{ item.name }}
          </option>
        </optgroup>
      </select>
      <button
        type="button"
        class="btn is-small"
        :title="`You are on the ${state.side === 'p1' ? 'left' : 'right'}. Switch side`"
        @click="trainer.switchSide()"
      >
        <AppIcon name="swap" :size="16" />{{ state.side.toUpperCase() }}
      </button>
      <select
        v-model="state.character"
        class="field character"
        aria-label="Character"
      >
        <option v-for="id in CHARACTERS" :key="id" :value="id">
          {{ CHARACTER_INFO[id].name }}
        </option>
      </select>
      <nav aria-label="Lab mode">
        <button
          v-for="item in MODES"
          :key="item.id"
          type="button"
          :aria-current="lab.mode.value === item.id ? 'page' : undefined"
          @click="lab.mode.value = item.id"
        >
          {{ item.name }}
        </button>
      </nav>
    </header>
    <div class="body">
      <component :is="VIEW_OF[lab.mode.value] ?? WatchMode">
        <div class="tools">
          <select
            :value="state.lab.view"
            class="field"
            aria-label="What to show"
            @change="
              state.lab.view = ($event.target as HTMLSelectElement)
                .value as LabView
            "
          >
            <option v-for="item in VIEWS" :key="item.id" :value="item.id">
              {{ item.name }}
            </option>
          </select>
          <select
            :value="state.lab.camera"
            class="field"
            aria-label="Camera"
            @change="setCamera(($event.target as HTMLSelectElement).value)"
          >
            <option v-for="item in cameras" :key="item.id" :value="item.id">
              {{ item.name }}
            </option>
          </select>
          <button
            v-if="sharedRig.isMoved"
            type="button"
            class="btn is-small"
            @click="sharedRig.reset()"
          >
            Reset camera
          </button>
          <select
            v-if="lab.mode.value === 'watch'"
            v-model="gripId"
            class="field"
            aria-label="Grip"
          >
            <option
              v-for="item in lab.setup.value.device.grips"
              :key="item.id"
              :value="item.id"
            >
              {{ item.name }}
            </option>
          </select>
          <button
            v-if="canList && !hasList"
            type="button"
            class="btn is-small"
            @click="((drawer = null), (state.lab.hasControllerList = true))"
          >
            Controllers
          </button>
          <button
            type="button"
            class="btn is-small"
            :class="{ 'is-on': drawer === 'look' }"
            @click="toggleDrawer('look')"
          >
            <AppIcon name="sliders" :size="16" />Look
          </button>
        </div>
      </component>
      <LabDrawer v-if="drawer" @save-camera="saveCamera" />
      <ControllerList
        v-else-if="hasList"
        :current="deviceId.split('/')[0]"
        @pick="deviceId = $event"
        @close="state.lab.hasControllerList = false"
      />
    </div>
  </main>
</template>

<style scoped lang="scss">
.lab {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}
.bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  padding: 5px 12px;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
  .field {
    min-height: 32px;
  }
}
.technique {
  max-width: 194px;
}
.method {
  max-width: 142px;
}
.device {
  max-width: 176px;
}
.character {
  max-width: 104px;
}
nav {
  display: flex;
  margin-left: auto;
  overflow-x: auto;
  scrollbar-width: none;
}
nav button {
  min-height: 32px;
  padding: 0 11px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: none;
  color: var(--muted);
  font: 600 16px/1 var(--condensed);
  white-space: nowrap;
  &:hover {
    color: var(--text);
  }
  &[aria-current="page"] {
    color: var(--text);
    border-bottom-color: var(--accent);
  }
}
.body {
  position: relative;
  flex: 1;
  display: flex;
  min-height: 0;
  > :first-child {
    flex: 1;
    min-width: 0;
  }
}
.tools {
  position: absolute;
  top: 10px;
  right: 12px;
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
  .field,
  .btn {
    min-height: 30px;
    background: color-mix(in srgb, var(--surface) 90%, transparent);
    font-size: 14px;
  }
}
@media (max-width: 720px) {
  .body {
    flex-direction: column;
  }
}
</style>
