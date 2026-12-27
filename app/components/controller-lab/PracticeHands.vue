<script setup lang="ts">
import { computed } from "vue";
import { moverOf } from "@/controllers/setup";
import { useControllers } from "@/composables/useControllers";
import { useLiveHands } from "@/composables/useLiveHands";
import { sharedRig } from "@/composables/useStageControls";
import { useTrainer } from "@/composables/useTrainer";
import { CameraRig } from "@/render/lab/cameras";
import { useSettings } from "@/stores/settings";
import ControllerList from "./ControllerList.vue";
import LabView from "./LabView.vue";

/** The player's own hands beside the fighter on the Practice page, with all controllers to choose from. */
const {
  isCompact = false,
  isAlone = false,
  hasTools = true,
} = defineProps<{
  /** Only the picture and the name, for a small view. */
  isCompact?: boolean;
  /** The stage has no fighter, so the page puts its own words over the hands. */
  isAlone?: boolean;
  /** The list of controllers and the way to the Controller Lab. */
  hasTools?: boolean;
}>();
/** A small view is always seen straight from the front. A drag over it must not turn the hands. */
const stillRig = Object.assign(new CameraRig(), { isLocked: true });
const trainer = useTrainer();
const controllers = useControllers();
const { state } = useSettings();
const hands = useLiveHands();
const isRunning = computed(
  () => (void trainer.version.value, trainer.session.value.isRunning),
);
const device = computed(() => hands.setup.value.device);
const mover = computed(() => moverOf(controllers.playSetup.value.device));
/** Says what is really played on. The picture alone never claims that a controller is there. */
const note = computed(() => {
  if (controllers.isOnlyShown.value)
    return device.value.live === "gamepad"
      ? "Not connected. Press any button on it."
      : "Not connected. Follows your keyboard.";
  return controllers.source.value === "gamepad"
    ? `Connected: ${controllers.activePad.value?.name ?? "controller"}`
    : "Your keyboard";
});
</script>

<template>
  <section
    class="hands"
    :class="{ 'is-compact': isCompact, 'is-alone': isAlone }"
    aria-label="Your hands, live"
  >
    <div class="picture">
      <LabView
        :read="isRunning ? hands.readMine : hands.readGuide"
        :execution="hands.source.value.execution"
        :rig="isCompact ? stillRig : sharedRig"
        label="Your hands, live"
      />
      <header :class="{ 'is-real': !controllers.isOnlyShown.value }">
        <h2>{{ device.name }}</h2>
        <p><i />{{ note }}</p>
      </header>
      <button
        v-if="!state.lab.hasControllerList && hasTools"
        type="button"
        class="btn is-small open"
        @click="state.lab.hasControllerList = true"
      >
        Controllers
      </button>
      <p v-if="!isRunning && !isCompact && !isAlone" class="say">
        How it is done. Press the first {{ mover ? "direction" : "key" }} to
        start.
      </p>
      <button
        v-if="hasTools"
        type="button"
        class="btn is-small lab"
        @click="trainer.page.value = 'lab'"
      >
        Controller Lab
      </button>
      <slot />
    </div>
    <ControllerList
      v-if="state.lab.hasControllerList && hasTools"
      :current="device.id.split('/')[0]"
      @pick="controllers.pickDevice"
      @close="state.lab.hasControllerList = false"
    />
  </section>
</template>

<style scoped lang="scss">
.hands {
  container: hands / inline-size;
  display: flex;
}
.picture {
  position: relative;
  flex: 1;
  display: flex;
  min-width: 0;
  min-height: 0;
  > :deep(canvas) {
    flex: 1;
    min-width: 0;
  }
}
header {
  position: absolute;
  left: 10px;
  top: 10px;
  max-width: calc(100% - 20px);
  padding: 4px 10px 5px;
  border-radius: var(--radius);
  background: color-mix(in srgb, var(--surface) 88%, transparent);
  pointer-events: none;
  h2 {
    font: 700 18px/1.2 var(--condensed);
  }
  p {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--muted);
    font: 500 15px/1.3 var(--condensed);
  }
  i {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--release);
  }
  &.is-real i {
    background: var(--correct);
  }
}
// The page's own buttons and numbers stand at the top there.
.is-alone {
  header {
    top: var(--hud-top, 12px);
  }
  .open {
    top: calc(var(--hud-top, 12px) + 66px);
  }
  .lab {
    bottom: auto;
    top: calc(var(--hud-top, 12px) + 104px);
  }
}
.is-compact .picture > :deep(canvas) {
  cursor: default;
}
.is-compact header {
  padding: 1px 8px;
  left: 5px;
  top: 5px;
  max-width: calc(100% - 52px);
  h2 {
    font-size: 15px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  p {
    display: none;
  }
}
.say {
  position: absolute;
  left: 10px;
  bottom: 8px;
  max-width: calc(100% - 140px);
  padding: 2px 10px;
  border-radius: 3px;
  background: color-mix(in srgb, var(--surface) 88%, transparent);
  font: 500 15px/1.4 var(--condensed);
}
.btn {
  position: absolute;
  right: 10px;
  background: color-mix(in srgb, var(--surface) 90%, transparent);
}
.open {
  top: 10px;
}
// The button for the next view stands in the corner then.
.picture:has(> .swap) .open {
  right: 58px;
}
@container hands (max-width: 480px) {
  .picture:has(> .swap) .open {
    right: 10px;
    top: 58px;
  }
}
.lab {
  bottom: 8px;
}
@media (max-width: 720px) {
  .hands {
    flex-direction: column;
  }
}
</style>
