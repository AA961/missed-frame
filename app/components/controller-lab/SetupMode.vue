<script lang="ts">
import { computed, ref } from "vue";

export type SetupTab = "fingers" | "buttons" | "pad" | "designer";
/** Kept while other modes are open, and set by links that lead here. */
export const setupTab = ref<SetupTab>("fingers");
</script>

<script setup lang="ts">
import { fingerName, FINGER_COLORS } from "@/engine/hands/fingerAssignment";
import { nameOf } from "@/engine/hands/rig";
import { deviceById, deviceGroups } from "@/controllers/registry";
import { useControllers } from "@/composables/useControllers";
import { useLab } from "@/composables/useLab";
import { usePlacement } from "@/composables/usePlacement";
import { sharedRig } from "@/composables/useStageControls";
import { useSettings } from "@/stores/settings";
import SegmentedControl from "@/components/ui/SegmentedControl.vue";
import AppIcon from "@/components/ui/AppIcon.vue";
import ButtonMap from "./ButtonMap.vue";
import FingerPlan from "./FingerPlan.vue";
import LabView from "./LabView.vue";
import LayoutDesigner from "./LayoutDesigner.vue";
import PadMonitor from "./PadMonitor.vue";
import PadWizard from "./PadWizard.vue";

/** Fingers, buttons, a real controller, and controllers of your own. */
const lab = useLab();
const controllers = useControllers();
const { state } = useSettings();
const placement = usePlacement();
const { steps, index, step, isDone, isRight, isLive, wrong } = placement;
const TABS: { value: SetupTab; name: string }[] = [
  { value: "fingers", name: "Fingers" },
  { value: "buttons", name: "Buttons" },
  { value: "pad", name: "My real controller" },
  { value: "designer", name: "Controller designer" },
];

/** Boxes that type like a keyboard can be shown as what they are. */
const typing = computed(() =>
  deviceGroups(state.lab.layouts).filter((group) =>
    ["keyboard", "leverless", "mixbox", "custom"].includes(group.family),
  ),
);
const chooseTyping = (id: string): void => {
  state.lab.keyDeviceId = id;
  state.lab.deviceId = id;
};
const keyDevice = computed(() =>
  deviceById(state.lab.keyDeviceId, state.lab.layouts),
);
</script>

<template>
  <div class="setup">
    <header>
      <SegmentedControl
        v-model="setupTab"
        label="What to set up"
        :options="TABS"
      />
    </header>
    <LayoutDesigner v-if="setupTab === 'designer'" />
    <div v-else-if="setupTab === 'pad'" class="columns">
      <div class="scroll">
        <PadWizard @fingers="setupTab = 'fingers'" />
        <section class="typing">
          <h3>Does your controller type like a keyboard?</h3>
          <p class="muted">
            Some leverless boxes and mixboxes send keys instead of controller
            signals. Choose what should be drawn while keys arrive.
          </p>
          <select
            class="field"
            :value="keyDevice.id"
            aria-label="Device that sends keys"
            @change="chooseTyping(($event.target as HTMLSelectElement).value)"
          >
            <optgroup
              v-for="group in typing"
              :key="group.family"
              :label="group.name"
            >
              <option
                v-for="item in group.items"
                :key="item.id"
                :value="item.id"
              >
                {{ item.name }}
              </option>
            </optgroup>
          </select>
        </section>
      </div>
      <div class="scroll"><PadMonitor /></div>
    </div>
    <div v-else class="columns is-stage">
      <section class="stage" aria-label="Your fingers on the controller">
        <LabView
          :read="placement.read"
          :execution="lab.demo.value.execution"
          :rig="sharedRig"
          :overlay="{ homes: true }"
          label="Where your fingers go"
        />
        <slot />
        <div
          v-if="setupTab === 'fingers'"
          class="guide"
          :class="{ 'is-right': isRight, 'is-wrong': wrong }"
          role="status"
        >
          <template v-if="step">
            <span class="num">{{ index + 1 }} of {{ steps.length }}</span>
            <h2>{{ step.title }}</h2>
            <p>{{ wrong ?? step.text }}</p>
            <p v-if="!isLive" class="muted">
              {{ lab.setup.value.device.name }} is not connected, so the hands
              only show it.
              {{
                controllers.isSupported
                  ? "Connect it under My real controller to try it."
                  : ""
              }}
            </p>
          </template>
          <template v-else-if="isDone"
            ><h2>Every finger is in place</h2>
            <p>
              Your controller cannot tell which finger you used, so watch your
              hands while you do this.
            </p></template
          >
          <div class="row">
            <button
              type="button"
              class="btn is-small"
              :disabled="index === 0"
              @click="placement.go(index - 1)"
            >
              <AppIcon name="prev" :size="14" />Back</button
            ><button
              v-if="!isDone"
              type="button"
              class="btn is-small"
              @click="placement.go(index + 1)"
            >
              {{ isLive ? "Skip" : "Next"
              }}<AppIcon name="next" :size="14" /></button
            ><button
              v-else
              type="button"
              class="btn is-small is-primary"
              @click="placement.go(0)"
            >
              Once more</button
            ><button
              v-if="isDone"
              type="button"
              class="btn is-small"
              @click="lab.mode.value = 'practise'"
            >
              Practise {{ lab.technique.value.name }}
            </button>
          </div>
          <ol>
            <li
              v-for="(item, place) in steps"
              :key="place"
              :class="{ 'is-now': place === index, 'is-done': place < index }"
            >
              <button
                type="button"
                :title="item.title"
                :aria-label="item.title"
                @click="placement.go(place)"
              >
                <i
                  v-for="part in item.parts"
                  :key="part.input"
                  :style="{
                    background: part.finger
                      ? FINGER_COLORS[nameOf(part.finger)]
                      : 'var(--line-strong)',
                  }"
                  :title="part.finger ? fingerName(part.finger) : ''"
                />
              </button>
            </li>
          </ol>
        </div>
      </section>
      <div class="scroll">
        <FingerPlan v-if="setupTab === 'fingers'" /><ButtonMap v-else />
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.setup {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  > header {
    padding: 8px 12px;
    border-bottom: 1px solid var(--line);
  }
}
.columns {
  flex: 1;
  display: grid;
  grid-template-columns: 1.25fr 1fr;
  min-height: 0;
  > * + * {
    border-left: 1px solid var(--line);
  }
  &.is-stage {
    grid-template-columns: 1fr 360px;
  }
}
.scroll {
  position: relative;
  min-height: 0;
  overflow-y: auto;
  padding: 14px 16px;
  display: grid;
  gap: 14px;
  align-content: start;
}
.stage {
  position: relative;
  display: flex;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  > :deep(canvas) {
    flex: 1;
    min-width: 0;
  }
}
.guide {
  position: absolute;
  left: 14px;
  bottom: 14px;
  width: min(470px, calc(100% - 28px));
  display: grid;
  gap: 6px;
  padding: 12px 16px;
  border-left: 4px solid var(--accent);
  border-radius: var(--radius);
  background: color-mix(in srgb, var(--surface) 94%, transparent);
  &.is-right {
    border-color: var(--correct);
  }
  &.is-wrong {
    border-color: var(--wrong);
  }
  h2 {
    margin: 0;
    font: 700 24px/1.15 var(--condensed);
  }
  p {
    margin: 0;
    line-height: 1.4;
  }
  > .num {
    color: var(--muted);
    font-size: 14px;
  }
  ol {
    display: flex;
    gap: 3px;
    margin: 2px 0 0;
    padding: 0;
    list-style: none;
  }
  li {
    flex: 1;
    button {
      display: flex;
      gap: 1px;
      width: 100%;
      padding: 6px 0;
      border: 0;
      background: none;
      opacity: 0.35;
      i {
        flex: 1;
        height: 5px;
        border-radius: 2px;
      }
    }
    &.is-now button,
    &.is-done button {
      opacity: 1;
    }
    &.is-now i {
      height: 9px;
    }
  }
}
.row {
  display: flex;
  gap: 6px;
}
.typing {
  display: grid;
  gap: 8px;
  justify-items: start;
  h3,
  p {
    margin: 0;
  }
  h3 {
    font: 700 19px/1.2 var(--condensed);
  }
}
@media (max-width: 860px) {
  .columns,
  .columns.is-stage {
    grid-template-columns: 1fr;
    overflow-y: auto;
    > * + * {
      border-left: 0;
    }
  }
  .stage {
    min-height: 420px;
  }
  .scroll {
    overflow: visible;
  }
}
</style>
