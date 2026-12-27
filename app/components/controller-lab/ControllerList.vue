<script setup lang="ts">
import { computed, nextTick, onMounted, useTemplateRef, watch } from "vue";
import { deviceById, deviceGroups } from "@/controllers/registry";
import { useControllers } from "@/composables/useControllers";
import { useSettings } from "@/stores/settings";
import { useTrainer } from "@/composables/useTrainer";
import AppIcon from "@/components/ui/AppIcon.vue";
import DevicePicture from "./DevicePicture.vue";

/** What is really plugged in, and every controller the hands can be shown on. */
const { current } = defineProps<{ current: string }>();
const emit = defineEmits<{ pick: [id: string]; close: [] }>();

const { state } = useSettings();
const trainer = useTrainer();
const controllers = useControllers();
const root = useTemplateRef<HTMLElement>("root");

const groups = computed(() =>
  deviceGroups(state.lab.layouts).map((group) => ({
    ...group,
    items: group.items.map((item) => deviceById(item.id, state.lab.layouts)),
  })),
);
const isOnPad = computed(() => controllers.source.value === "gamepad");
const pads = computed(() =>
  controllers.pads.value.map((pad) => ({
    ...pad,
    isInUse: isOnPad.value && controllers.activeIndex.value === pad.index,
    device: deviceById(
      controllers.profileOf(pad.id)?.deviceId ?? "generic-usb",
      state.lab.layouts,
    ),
  })),
);
const keyboard = computed(() => controllers.keySetup.value.device);

const usePad = (index: number, isReady: boolean, deviceId: string): void => {
  if (!isReady) {
    state.lab.mode = "setup";
    trainer.page.value = "lab";
    return;
  }
  controllers.useSource("gamepad", index);
  emit("pick", deviceId);
};
const useKeys = (): void => {
  controllers.useSource("keyboard");
  emit("pick", keyboard.value.id);
};

/** Keeps the chosen one in sight inside the list, without moving the page. */
const showCurrent = async (): Promise<void> => {
  await nextTick();
  const list = root.value;
  const item = list?.querySelector<HTMLElement>('[aria-pressed="true"]');
  if (!list || !item) return;
  const box = list.getBoundingClientRect();
  const own = item.getBoundingClientRect();
  if (own.bottom > box.bottom) list.scrollTop += own.bottom - box.bottom + 24;
  if (own.top < box.top) list.scrollTop -= box.top - own.top + 40;
  if (own.right > box.right) list.scrollLeft += own.right - box.right + 24;
};
watch(() => current, showCurrent);
onMounted(showCurrent);
</script>

<template>
  <aside class="list" aria-label="Controllers">
    <section class="found" aria-label="Detected">
      <h4>
        Detected<button
          type="button"
          class="btn is-small is-icon is-quiet"
          aria-label="Hide the controller list"
          @click="emit('close')"
        >
          <AppIcon name="close" :size="15" />
        </button>
      </h4>
      <button
        v-for="pad in pads"
        :key="pad.index"
        type="button"
        class="item"
        :class="{ 'is-used': pad.isInUse }"
        @click="usePad(pad.index, pad.isReady, pad.device.id)"
      >
        <DevicePicture :device="pad.device" /><span
          ><b>{{ pad.name }}</b
          ><small class="state" :class="pad.isReady ? 'is-on' : 'is-new'"
            ><i />{{
              !pad.isReady
                ? "Set up once"
                : pad.isInUse
                  ? "In use"
                  : "Connected"
            }}</small
          ></span
        >
      </button>
      <button
        type="button"
        class="item"
        :class="{ 'is-used': !isOnPad }"
        @click="useKeys"
      >
        <DevicePicture :device="keyboard" /><span
          ><b>Keyboard</b
          ><small class="state" :class="{ 'is-on': !isOnPad }"
            ><i />{{ isOnPad ? "Ready" : "In use" }}</small
          ></span
        >
      </button>
      <p v-if="!controllers.isSupported" class="hint">
        This page may not read controllers. The downloaded app can.
      </p>
      <p v-else-if="!pads.length" class="hint">
        Plug in a controller and press any button on it.
      </p>
    </section>
    <div ref="root" class="rest">
      <section
        v-for="group in groups"
        :key="group.family"
        class="all"
        :aria-label="group.name"
      >
        <h4>{{ group.name }}</h4>
        <button
          v-for="item in group.items"
          :key="item.id"
          type="button"
          class="item"
          :aria-pressed="item.id === current"
          @click="emit('pick', item.id)"
        >
          <DevicePicture :device="item" /><span>{{ item.name }}</span>
        </button>
      </section>
    </div>
  </aside>
</template>

<style scoped lang="scss">
.list {
  flex: none;
  display: flex;
  flex-direction: column;
  width: 212px; /* As tall as the picture beside it, however long the list is. */
  height: 0;
  min-height: 100%;
  border-left: 1px solid var(--line);
  background: var(--surface);
}
.rest {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  scrollbar-width: thin;
}
section {
  padding: 0 6px 8px;
}
.found {
  flex: none;
  max-height: 60%;
  overflow-y: auto;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--line);
  h4 {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 3px 0 1px 6px;
    .btn {
      min-height: 26px;
    }
  }
}
h4 {
  padding: 6px 6px 3px;
  color: var(--muted);
  font: 500 14px/1.3 var(--condensed);
}
.item {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  min-height: 44px;
  padding: 4px 6px;
  border: 1px solid transparent;
  border-radius: var(--radius);
  background: none;
  text-align: left;
  font: 500 15px/1.2 var(--condensed);
  &:hover {
    background: var(--raised);
  }
  &[aria-pressed="true"] {
    border-color: var(--accent);
    background: color-mix(in srgb, var(--accent) 16%, var(--surface));
  }
  span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  b {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    font-weight: 600;
    font-size: 16px;
  }
}
.is-used {
  background: var(--raised);
}
.state {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--muted);
  font: 500 14px/1.3 var(--condensed);
  i {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--line-strong);
  }
  &.is-on i {
    background: var(--correct);
  }
  &.is-new {
    color: var(--release);
    i {
      background: var(--release);
    }
  }
}
.hint {
  padding: 4px 6px 0;
  color: var(--muted);
  font: 500 14px/1.35 var(--condensed);
}
// With a panel open the hands need the room more than the drawings do.
@container hands (min-width: 392px) and (max-width: 560px) {
  .list {
    width: 146px;
    .item {
      min-height: 34px;
    }
    .item canvas {
      display: none;
    }
  }
}
@media (max-width: 720px) {
  .list {
    flex-direction: row;
    width: 100%;
    height: 76px;
    min-height: 0;
    overflow: auto hidden;
    border-left: 0;
    border-top: 1px solid var(--line);
  }
  .rest {
    display: flex;
    flex: none;
    overflow: visible;
  }
  .found h4,
  h4,
  .hint {
    display: none;
  }
  section {
    display: flex;
    flex: none;
    padding: 5px 4px;
  }
  .found {
    max-height: none;
    border-bottom: 0;
    border-right: 1px solid var(--line);
  }
  .item {
    width: 172px;
  }
}
</style>
