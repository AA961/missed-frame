<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from "vue";
import type { PadProfile, PadSignal } from "@/types/lab";
import { ACTION_NAMES } from "@/engine/input/bindings";
import {
  RIGHT_COLOR,
  frameAt,
  paintParts,
} from "@/engine/execution/stageFrame";
import { deviceById, deviceGroups } from "@/controllers/registry";
import {
  findSignal,
  readSignal,
  signalName,
  type PadState,
} from "@/engine/input/gamepadReader";
import {
  moveSignals,
  signalParts,
  standardSignals,
} from "@/engine/input/padSignals";
import { useControllers } from "@/composables/useControllers";
import { useLab } from "@/composables/useLab";
import { useSettings } from "@/stores/settings";
import AppIcon from "@/components/ui/AppIcon.vue";
import SliderField from "@/components/ui/SliderField.vue";
import LabView from "./LabView.vue";

/** Eight steps from "plugged in" to "ready to play". Nothing is stored before the last one. */
const emit = defineEmits<{ fingers: [] }>();
const controllers = useControllers();
const lab = useLab();
const { state } = useSettings();
const { pads, activePad, activeIndex, snapshot } = controllers;

const STEPS = [
  "Connect",
  "Type",
  "Buttons",
  "Directions",
  "Two at once",
  "Neutral",
  "Fingers",
  "Save",
] as const;
const step = ref(0);
const draft = reactive<{ profile: PadProfile | null }>({ profile: null });
const load = (): void => {
  const known = activePad.value
    ? controllers.profileOf(activePad.value.id)
    : null;
  draft.profile = known
    ? (JSON.parse(JSON.stringify(known)) as PadProfile)
    : null;
};
watch(
  () => activePad.value?.id,
  (id) => {
    load();
    if (!id) step.value = 0;
  },
  { immediate: true },
);

// While the setup is open the controller is read here, and nothing is played with it.
watch(step, (next) => (controllers.isSettingUp.value = next > 0), {
  immediate: true,
});
onBeforeUnmount(() => (controllers.isSettingUp.value = false));

const groups = computed(() =>
  deviceGroups(state.lab.layouts)
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          !["keyboard", "demo"].includes(
            deviceById(item.id, state.lab.layouts).live,
          ) || group.family === "custom",
      ),
    }))
    .filter((group) => group.items.length),
);
const setup = computed(() =>
  draft.profile
    ? lab.setupFor(deviceById(draft.profile.deviceId, state.lab.layouts))
    : null,
);
const isStandard = computed(() => activePad.value?.mapping === "standard");
const chooseType = (id: string): void => {
  if (!draft.profile || !setup.value) return;
  const next = lab.setupFor(deviceById(id, state.lab.layouts));
  draft.profile.signals = Object.keys(draft.profile.signals).length
    ? moveSignals(draft.profile.signals, setup.value, next)
    : isStandard.value
      ? standardSignals(next)
      : {};
  draft.profile.deviceId = id;
};

// Asking for one button after the other
const parts = computed(() => (setup.value ? signalParts(setup.value) : []));
const asked = computed(() =>
  parts.value.filter((part) =>
    step.value === 2 ? !part.isDirection : step.value === 3 && part.isDirection,
  ),
);
const place = ref(0);
const isAsking = ref(false);
let rest: PadState | null = null;
let mustRelease = false;
const ask = (index: number): void => {
  place.value = index;
  isAsking.value = index < asked.value.length;
  mustRelease = true;
};
watch(step, () => {
  isAsking.value = false;
  place.value = 0;
});
const isSame = (a: PadSignal, b: PadSignal): boolean =>
  JSON.stringify(a) === JSON.stringify(b);
const isQuiet = (pad: PadState): boolean =>
  pad.buttons.every((item) => !item.pressed && item.value < 0.3) &&
  pad.axes.every(
    (value, index) => Math.abs(value - (rest?.axes[index] ?? 0)) < 0.35,
  );
watch(snapshot, (pad) => {
  if (!pad || !draft.profile) return;
  if (!isAsking.value) {
    if (pad.buttons.every((item) => !item.pressed)) rest = pad;
    return;
  }
  rest ??= pad;
  if (mustRelease) {
    if (isQuiet(pad)) mustRelease = false;
    return;
  }
  const signal = findSignal(rest, pad);
  if (!signal) return;
  const { key } = asked.value[place.value];
  // One button cannot be two things. The newer answer counts.
  for (const [other, known] of Object.entries(draft.profile.signals))
    if (other !== key && isSame(known, signal))
      delete draft.profile.signals[other];
  draft.profile.signals[key] = signal;
  ask(place.value + 1);
});
const missing = computed(() =>
  parts.value.filter((part) => !draft.profile?.signals[part.key]),
);

// Tests
const held = computed(() => {
  const pad = snapshot.value;
  const { profile } = draft;
  if (!pad || !profile) return [];
  return parts.value.filter(
    (part) =>
      profile.signals[part.key] &&
      readSignal(pad, profile.signals[part.key], profile, false),
  );
});
const most = ref(0);
const sawPair = ref(false);
const quietSince = ref<number | null>(null);
const isCalm = ref(false);
const opposite = ref("");
watch(held, (list) => {
  if (step.value === 4) {
    most.value = Math.max(most.value, list.length);
    if (
      list.some((part) => part.isDirection) &&
      list.some((part) => !part.isDirection)
    )
      sawPair.value = true;
  }
  if (step.value !== 5) return;
  const now = performance.now();
  quietSince.value = list.length ? null : (quietSince.value ?? now);
  if (quietSince.value !== null && now - quietSince.value > 700)
    isCalm.value = true;
  const sides = list
    .filter((part) => part.action === "left" || part.action === "right")
    .map((part) => part.action);
  if (sides.length === 2)
    opposite.value =
      "Both arrive. This app decides what they mean, as set under Settings.";
  else if (sides.length === 1) opposite.value ||= `Only ${sides[0]} so far.`;
});
watch(step, () => {
  most.value = 0;
  sawPair.value = false;
  quietSince.value = null;
  isCalm.value = false;
  opposite.value = "";
});
const drift = computed(() =>
  Math.max(
    0,
    ...(snapshot.value?.axes ?? [])
      .filter((value) => Math.abs(value) <= 1)
      .map((value) => Math.abs(value)),
  ),
);
const hasOpposites = computed(() => setup.value?.device.mover === null);

// The chosen controller, with everything that is down right now lit up
const demo = computed(() => (setup.value ? lab.demoFor(setup.value) : null));
const controlOf = (key: string): string =>
  setup.value &&
  ["left", "right", "up", "down"].includes(key) &&
  setup.value.device.mover
    ? setup.value.device.mover
    : key;
const read = () => {
  if (!demo.value) return null;
  const next = isAsking.value ? asked.value[place.value] : null;
  return frameAt(demo.value, 0, {
    tags: next
      ? [
          {
            control: controlOf(next.key),
            text: next.isDirection ? next.name : "This one",
            color: RIGHT_COLOR,
          },
        ]
      : [],
    paint: (lit) =>
      paintParts(
        lit,
        held.value.map((part) => ({
          control: controlOf(part.key),
          finger: demo.value!.setup.fingers[controlOf(part.key)] ?? null,
        })),
        RIGHT_COLOR,
      ),
  });
};

const canGoOn = computed(() => step.value > 0 || activePad.value !== null);
const isSaved = ref(false);
const save = (): void => {
  if (!draft.profile) return;
  controllers.saveProfile(draft.profile);
  state.lab.deviceId = draft.profile.deviceId;
  isSaved.value = true;
};
const again = (): void => {
  isSaved.value = false;
  step.value = 0;
};
const percent = (value: number): string => `${Math.round(value * 100)}%`;
const openFingers = (): void => {
  if (!draft.profile) return;
  // Everything shown so far is kept, because this leaves the setup for a moment.
  controllers.saveProfile(draft.profile);
  state.lab.deviceId = draft.profile.deviceId;
  emit("fingers");
};
</script>

<template>
  <div class="wizard">
    <ol class="steps">
      <li
        v-for="(name, index) in STEPS"
        :key="name"
        :class="{
          'is-now': index === step,
          'is-done': index < step || isSaved,
        }"
      >
        <button type="button" :disabled="!activePad" @click="step = index">
          {{ index + 1 }}. {{ name }}
        </button>
      </li>
    </ol>
    <div class="card">
      <template v-if="!controllers.isSupported">
        <h3>This page cannot read controllers</h3>
        <p>
          The browser or the page around it does not allow it. Open the file
          from your computer in Chrome, Edge or Firefox and try again. The
          keyboard always works.
        </p>
      </template>
      <template v-else-if="isSaved">
        <h3>{{ draft.profile?.name }} is ready</h3>
        <p>
          It is recognised the next time you plug it in. Press any button to
          play with it.
        </p>
        <button
          type="button"
          class="btn is-primary"
          @click="lab.mode.value = 'practise'"
        >
          Practise with it</button
        ><button type="button" class="btn" @click="again">
          Change something
        </button>
      </template>
      <template v-else-if="step === 0">
        <h3>{{ pads.length ? "Connected" : "Connect your controller" }}</h3>
        <p v-if="!pads.length">
          Plug it in or pair it, then press any button on it. Browsers only show
          a controller after its first press.
        </p>
        <ul v-else class="found">
          <li v-for="pad in pads" :key="pad.index">
            <label
              ><input
                v-model="activeIndex"
                type="radio"
                name="pad"
                :value="pad.index"
              />{{ pad.name }}</label
            ><span class="muted">{{
              pad.mapping === "standard"
                ? "Standard layout, buttons are known"
                : "Own layout, buttons have to be shown once"
            }}</span>
          </li>
        </ul>
      </template>
      <template v-else-if="draft.profile && setup">
        <template v-if="step === 1">
          <h3>What does it look like?</h3>
          <p>This only chooses the picture and the names of the buttons.</p>
          <select
            class="field"
            :value="draft.profile.deviceId"
            aria-label="Type of controller"
            @change="chooseType(($event.target as HTMLSelectElement).value)"
          >
            <optgroup
              v-for="group in groups"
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
        </template>
        <template v-else-if="step === 2 || step === 3">
          <h3 v-if="isAsking" class="ask">
            Press <b>{{ asked[place]?.name }}</b>
          </h3>
          <h3 v-else>{{ step === 2 ? "Buttons" : "Directions" }}</h3>
          <p v-if="isAsking">
            Then let go. {{ place + 1 }} of {{ asked.length }}.
          </p>
          <p
            v-else-if="asked.every((part) => draft.profile!.signals[part.key])"
          >
            All of them are known. Press them to check, or show them again.
          </p>
          <p v-else>
            Show each one once, and the app remembers which signal it sends.
          </p>
          <ul class="map">
            <li
              v-for="(part, index) in asked"
              :key="part.key"
              :class="{
                'is-now': isAsking && index === place,
                'is-down': held.includes(part),
              }"
            >
              <button type="button" @click="ask(index)">
                <b>{{ part.name }}</b><span class="muted">{{
                  part.isDirection || ACTION_NAMES[part.action] === part.name
                    ? ""
                    : ACTION_NAMES[part.action]
                }}</span
                ><span>{{ signalName(draft.profile.signals[part.key]) }}</span>
              </button>
            </li>
          </ul>
          <div class="row">
            <button
              type="button"
              class="btn"
              :class="{ 'is-primary': !isAsking && missing.length }"
              @click="ask(0)"
            >
              {{
                isAsking ? "From the start" : "Show them one by one"
              }}</button><button
              v-if="isAsking"
              type="button"
              class="btn"
              @click="ask(place + 1)"
            >
              Skip this one
            </button>
          </div>
          <label v-if="step === 3" class="check"
            ><input v-model="draft.profile.hasStick" type="checkbox" />The left
            stick gives directions as well</label
          >
        </template>
        <template v-else-if="step === 4">
          <h3>Press two attacks together, then a direction with an attack</h3>
          <p class="result" :class="{ 'is-good': most >= 2 }">
            {{
              most >= 2
                ? `${most} buttons arrived together.`
                : "Waiting for two buttons at once."
            }}
          </p>
          <p class="result" :class="{ 'is-good': sawPair }">
            {{
              sawPair
                ? "A direction and an attack arrive together. Electrics are possible."
                : "Waiting for a direction with an attack."
            }}
          </p>
        </template>
        <template v-else-if="step === 5">
          <h3>Let go of everything</h3>
          <p class="result" :class="{ 'is-good': isCalm }">
            {{
              isCalm
                ? "Quiet. Nothing is stuck."
                : held.length
                  ? `Still on: ${held.map((part) => part.name).join(", ")}`
                  : "Listening…"
            }}
          </p>
          <p
            v-if="draft.profile.hasStick && drift > draft.profile.deadZone"
            class="result is-bad"
          >
            The stick rests at {{ percent(drift) }}. Raise the dead zone above
            that.
          </p>
          <template v-if="hasOpposites"
            ><h3>Now hold left and right together</h3>
            <p
              class="result"
              :class="{ 'is-good': opposite.startsWith('Both') }"
            >
              {{
                opposite ||
                "If nothing shows up while both are down, the controller turns them into neutral by itself."
              }}
            </p></template
          >
          <SliderField
            v-model="draft.profile.deadZone"
            label="Dead zone: ignores small stick movement"
            :min="0.05"
            :max="0.6"
            :step="0.01"
            :format="percent"
          />
          <SliderField
            v-model="draft.profile.threshold"
            label="Counts as pressed from"
            :min="0.1"
            :max="0.95"
            :step="0.01"
            :format="percent"
          />
        </template>
        <template v-else-if="step === 6">
          <h3>Fingers</h3>
          <p>{{ setup.grip.name }}: {{ setup.grip.note }}</p>
          <button type="button" class="btn" @click="openFingers">
            Change grip or fingers
          </button>
        </template>
        <template v-else>
          <h3>Save</h3>
          <label class="name"
            >Name
            <input v-model="draft.profile.name" class="field" maxlength="40"
          /></label>
          <p v-if="missing.length" class="result is-bad">
            Not shown yet: {{ missing.map((part) => part.name).join(", ") }}.
          </p>
          <button type="button" class="btn is-primary" @click="save">
            Save controller
          </button>
        </template>
      </template>
      <div v-if="step > 0 && !isSaved && demo" class="look">
        <LabView
          :read="read"
          :execution="demo.execution"
          camera="player"
          label="Your controller"
        />
      </div>
      <div v-if="controllers.isSupported && !isSaved" class="row foot">
        <button v-if="step > 0" type="button" class="btn" @click="step--">
          <AppIcon name="prev" :size="14" />Back</button
        ><button
          v-if="step < STEPS.length - 1"
          type="button"
          class="btn"
          :class="{
            'is-primary':
              !isAsking && !(missing.length && (step === 2 || step === 3)),
          }"
          :disabled="!canGoOn"
          @click="step++"
        >
          Next<AppIcon name="next" :size="14" />
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.wizard {
  display: grid;
  gap: 12px;
  align-content: start;
}
.steps {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
  button {
    min-height: 32px;
    padding: 0 9px;
    border: 0;
    border-bottom: 3px solid var(--line);
    background: none;
    color: var(--muted);
    font: 600 15px/1 var(--condensed);
    &:disabled {
      opacity: 0.6;
    }
  }
  .is-done button {
    border-color: var(--correct);
  }
  .is-now button {
    color: var(--text);
    border-color: var(--accent);
  }
}
.card {
  display: grid;
  justify-items: start;
  gap: 10px;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  h3 {
    margin: 0;
    font: 700 24px/1.2 var(--condensed);
  }
  p {
    margin: 0;
    line-height: 1.45;
  }
}
.ask b {
  padding: 2px 12px;
  border-radius: 4px;
  background: var(--accent);
  color: var(--on-accent);
}
.map {
  width: 100%;
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  button {
    display: grid;
    grid-template-columns: auto 1fr auto;
    gap: 8px;
    width: 100%;
    min-height: 36px;
    align-items: center;
    padding: 0 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: none;
    color: var(--text);
    text-align: left;
    font: 500 16px/1.1 var(--condensed);
  }
  .is-now button {
    border-color: var(--accent);
  }
  .is-down button {
    background: var(--correct);
    color: #11161a;
    .muted {
      color: inherit;
    }
  }
}
.found {
  margin: 0;
  padding: 0;
  list-style: none;
  li {
    display: grid;
    padding: 6px 0;
  }
  label {
    display: flex;
    gap: 8px;
    font-weight: 600;
  }
}
.row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.look {
  display: flex;
  width: 100%;
  height: 250px;
  overflow: hidden;
  border-radius: var(--radius);
  > :deep(canvas) {
    flex: 1;
    min-width: 0;
  }
}
.foot {
  width: 100%;
  padding-top: 10px;
  border-top: 1px solid var(--line);
}
.check,
.name {
  display: flex;
  align-items: center;
  gap: 8px;
}
.result {
  padding: 6px 12px;
  border-left: 3px solid var(--line-strong);
  background: var(--raised);
  &.is-good {
    border-color: var(--correct);
  }
  &.is-bad {
    border-color: var(--wrong);
  }
}
.card > :deep(.slider) {
  width: min(420px, 100%);
}
</style>
