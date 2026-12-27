<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  useTemplateRef,
  watch,
} from "vue";
import type { CustomLayout, CustomPart } from "@/types/lab";
import {
  ACTION_NAMES,
  ATTACK_ACTIONS,
  COMBO_ACTIONS,
  MOVE_ACTIONS,
  SPECIAL_ACTIONS,
  codeLabel,
  type GameAction,
} from "@/engine/input/bindings";
import { FINGERS, isFinger, nameOf, sideOf } from "@/engine/hands/rig";
import { FINGER_COLORS, fingerName } from "@/engine/hands/fingerAssignment";
import { frameAt } from "@/engine/execution/stageFrame";
import {
  LIMIT,
  STARTERS,
  exportLayout,
  makeCustom,
  parseLayout,
} from "@/controllers/custom";
import {
  TABLE,
  layoutProblems,
  mirrorParts,
  moveParts,
  reachOutline,
  sizeOf,
  snapShift,
  spreadParts,
  turnParts,
  type Guides,
} from "@/controllers/layoutTools";
import { CUSTOM_PREFIX } from "@/controllers/registry";
import { ask } from "@/composables/useConfirm";
import { useLab } from "@/composables/useLab";
import { isKeyboardCaptured } from "@/composables/useKeyboard";
import { useTrainer } from "@/composables/useTrainer";
import { useSettings } from "@/stores/settings";
import { pickFile, saveFile } from "@/utilities/files";
import SliderField from "@/components/ui/SliderField.vue";
import LabView from "./LabView.vue";

/** Build a controller on a table seen from above. Hands show at once whether it can be played. */
const lab = useLab();
const trainer = useTrainer();
const settings = useSettings();
const { state } = settings;
const copy = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const newId = (): string => `${CUSTOM_PREFIX}${Date.now().toString(36)}`;

const fresh = (starter = STARTERS[0]): CustomLayout => ({
  id: newId(),
  name: `My ${starter.name.toLowerCase()}`,
  parts: starter.make(),
});
const draft = ref<CustomLayout>(
  copy(
    state.lab.layouts.find((item) => item.id === state.lab.deviceId) ??
      state.lab.layouts[0] ??
      fresh(),
  ),
);
const picked = ref<string[]>([]);
const past = shallowRef<string[]>([]);
const future = shallowRef<string[]>([]);
const stored = computed(
  () => state.lab.layouts.find((item) => item.id === draft.value.id) ?? null,
);
const isChanged = computed(
  () => JSON.stringify(stored.value) !== JSON.stringify(draft.value),
);

/** One step that can be undone. Drags remember where they began. */
const remember = (before = JSON.stringify(draft.value)): void => {
  past.value = [...past.value.slice(-60), before];
  future.value = [];
};
const change = (parts: CustomPart[]): void => {
  remember();
  draft.value.parts = parts;
};
const step = (from: typeof past, to: typeof past): void => {
  const last = from.value.at(-1);
  if (!last) return;
  to.value = [...to.value, JSON.stringify(draft.value)];
  from.value = from.value.slice(0, -1);
  draft.value = JSON.parse(last) as CustomLayout;
  picked.value = picked.value.filter((id) =>
    draft.value.parts.some((item) => item.id === id),
  );
};
const undo = (): void => step(past, future);
const redo = (): void => step(future, past);

// What the hands make of it
const device = computed(() => makeCustom(draft.value));
const setup = computed(() => lab.setupFor(device.value));
const demo = computed(() => lab.demoFor(setup.value));
const rest = computed(() => demo.value.plan.poseAt(0));
const start = performance.now();
const read = (now: number) =>
  frameAt(
    demo.value,
    (((now - start) / 1000) * 60 * 0.2) % demo.value.execution.frames,
  );
const problems = computed(() =>
  layoutProblems(draft.value, setup.value).filter(
    (item) => !draft.value.accepted?.includes(item.id),
  ),
);
const accept = (id: string): void => {
  remember();
  draft.value.accepted = [...(draft.value.accepted ?? []), id];
};

// Parts and their choice
const chosen = computed(() =>
  draft.value.parts.filter((item) => picked.value.includes(item.id)),
);
const one = computed(() =>
  chosen.value.length === 1 ? chosen.value[0] : null,
);
const ids = computed(() => new Set(picked.value));
const toneOf = (part: CustomPart): string => {
  const finger = setup.value.fingers[part.id];
  return finger ? FINGER_COLORS[nameOf(finger)] : "var(--line-strong)";
};
const labelOf = (part: CustomPart): string =>
  setup.value.device.controls.find((item) => item.id === part.id)?.label ||
  part.label ||
  (part.type === "lever" ? "Lever" : part.type === "dpad" ? "D-pad" : "");
const add = (type: CustomPart["type"]): void => {
  if (draft.value.parts.length >= LIMIT)
    return trainer.showToast(`A layout holds up to ${LIMIT} parts`);
  const used = new Set(draft.value.parts.map((item) => item.action));
  const free =
    type === "lever" || type === "dpad"
      ? ""
      : ((
          [...MOVE_ACTIONS, ...ATTACK_ACTIONS, ...SPECIAL_ACTIONS] as string[]
        ).find((action) => !used.has(action)) ?? "");
  const id = `part${Date.now().toString(36)}`;
  const size = { button: 2.6, key: 1.8, lever: 3.5, dpad: 3.2 }[type];
  change([
    ...draft.value.parts,
    {
      id,
      type,
      x: 0,
      z: 6,
      size,
      shape: type === "button" ? "round" : "square",
      label: "",
      color: "",
      action: free,
      code: "",
      finger: "",
      group: 0,
    },
  ]);
  picked.value = [id];
};
const remove = (): void => {
  if (!picked.value.length || picked.value.length === draft.value.parts.length)
    return;
  change(draft.value.parts.filter((item) => !ids.value.has(item.id)));
  picked.value = [];
};
const duplicate = (): void => {
  if (draft.value.parts.length + chosen.value.length > LIMIT) return;
  const copies = chosen.value.map((item, index) => ({
    ...item,
    id: `part${Date.now().toString(36)}${index}`,
    x: item.x + 1.5,
    z: item.z + 1.5,
    action: "",
    code: "",
  }));
  change([...draft.value.parts, ...copies]);
  picked.value = copies.map((item) => item.id);
};
const patch = (values: Partial<CustomPart>): void =>
  change(
    draft.value.parts.map((item) =>
      ids.value.has(item.id) ? { ...item, ...values } : item,
    ),
  );
const pickGroup = (group: number): void =>
  void (picked.value = draft.value.parts
    .filter((item) => item.group === group)
    .map((item) => item.id));
const groups = computed(() =>
  [...new Set(draft.value.parts.map((item) => item.group))]
    .filter((group) => group > 0)
    .sort(),
);
const makeGroup = (): void =>
  patch({
    group: Math.min(
      9,
      Math.max(0, ...draft.value.parts.map((item) => item.group)) + 1,
    ),
  });

// The table
const svg = useTemplateRef<SVGSVGElement>("svg");
/** The part of the table in the picture. It only changes between drags, so nothing slides away under the pointer. */
const area = ref({ x: -16, y: -8, w: 32, h: 18 });
const fit = (): void => {
  const { parts } = draft.value;
  const half = Math.min(
    TABLE.right,
    Math.max(
      15,
      ...parts.map((item) => Math.abs(item.x) + sizeOf(item)[0] / 2 + 4),
    ),
  );
  const back = Math.max(
    TABLE.back,
    Math.min(-7, ...parts.map((item) => item.z - 4)),
  );
  const front = Math.min(
    TABLE.front,
    Math.max(9, ...parts.map((item) => item.z + 5)),
  );
  area.value = { x: -half, y: back, w: half * 2, h: front - back };
};
const hasGrid = ref(true);
const hasGuides = ref(true);
const hasReach = ref(true);
const guides = ref<Guides>({ x: null, z: null });
const pointAt = (event: PointerEvent): [number, number] => {
  const matrix = svg.value!.getScreenCTM()!.inverse();
  const spot = new DOMPoint(event.clientX, event.clientY).matrixTransform(
    matrix,
  );
  return [spot.x, spot.y];
};
let drag: {
  kind: "move" | "size";
  from: [number, number];
  parts: CustomPart[];
  before: string;
  hasMoved: boolean;
} | null = null;
const grab = (
  event: PointerEvent,
  part: CustomPart,
  kind: "move" | "size" = "move",
): void => {
  if (event.shiftKey)
    picked.value = ids.value.has(part.id)
      ? picked.value.filter((id) => id !== part.id)
      : [...picked.value, part.id];
  else if (!ids.value.has(part.id)) picked.value = [part.id];
  svg.value!.setPointerCapture(event.pointerId);
  drag = {
    kind,
    from: pointAt(event),
    parts: copy(draft.value.parts),
    before: JSON.stringify(draft.value),
    hasMoved: false,
  };
};
const pull = (event: PointerEvent): void => {
  if (!drag) return;
  const [x, z] = pointAt(event);
  const shift: [number, number] = [x - drag.from[0], z - drag.from[1]];
  if (!drag.hasMoved && Math.hypot(...shift) < 0.15) return;
  drag.hasMoved = true;
  if (drag.kind === "size") {
    const { parts } = drag;
    draft.value.parts = parts.map((item) =>
      ids.value.has(item.id)
        ? {
            ...item,
            size:
              Math.round(
                Math.max(1, Math.min(8, item.size + shift[0] + shift[1])) * 10,
              ) / 10,
          }
        : item,
    );
    return;
  }
  const moved = drag.parts.filter((item) => ids.value.has(item.id));
  const snapped = snapShift(
    moved,
    drag.parts.filter((item) => !ids.value.has(item.id)),
    shift,
    { hasGrid: hasGrid.value, hasGuides: hasGuides.value && !event.altKey },
  );
  guides.value = snapped.guides;
  draft.value.parts = moveParts(drag.parts, ids.value, snapped.shift);
};
const drop = (): void => {
  if (drag?.hasMoved) remember(drag.before);
  drag = null;
  guides.value = { x: null, z: null };
  fit();
};
const shownFinger = computed(() =>
  one.value ? setup.value.fingers[one.value.id] : undefined,
);
const reach = computed(() => {
  if (!hasReach.value) return [];
  const list = shownFinger.value
    ? [shownFinger.value]
    : [
        ...new Set(
          Object.values(setup.value.controls).flatMap((item) =>
            item && setup.value.fingers[item.id]
              ? [setup.value.fingers[item.id]]
              : [],
          ),
        ),
      ];
  return list.flatMap((finger) => {
    const hand = rest.value.hands[sideOf(finger)];
    if (!hand || (setup.value.device.lever && sideOf(finger) === "left"))
      return [];
    return [
      {
        finger,
        color: FINGER_COLORS[nameOf(finger)],
        points: reachOutline(hand, finger, setup.value.device.deck + 0.9)
          .map((point) => point.join())
          .join(" "),
      },
    ];
  });
});

// Keyboard: small moves, delete, undo
const onKey = (event: KeyboardEvent): void => {
  if (isBindingKey.value) {
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.code !== "Escape" && one.value)
      patch({
        code: event.code,
        label: one.value.label || codeLabel(event.code),
      });
    stopBinding();
    return;
  }
  const target = event.target as HTMLElement;
  if (
    ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName) &&
    (target as HTMLInputElement).type !== "range" &&
    (target as HTMLInputElement).type !== "checkbox"
  )
    return;
  const nudge = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  }[event.code];
  const isCommand = event.ctrlKey || event.metaKey;
  if (nudge && picked.value.length)
    change(
      moveParts(draft.value.parts, ids.value, [
        nudge[0] * (event.shiftKey ? 1 : 0.25),
        nudge[1] * (event.shiftKey ? 1 : 0.25),
      ]),
    );
  else if (event.code === "Delete" || event.code === "Backspace") remove();
  else if (isCommand && event.code === "KeyZ") (event.shiftKey ? redo : undo)();
  else if (isCommand && event.code === "KeyY") redo();
  else if (isCommand && event.code === "KeyD") duplicate();
  else if (isCommand && event.code === "KeyA")
    picked.value = draft.value.parts.map((item) => item.id);
  else return;
  event.preventDefault();
  event.stopImmediatePropagation();
};
const isBindingKey = ref(false);
const bindKey = (): void => {
  isBindingKey.value = true;
  isKeyboardCaptured.value = true;
};
const stopBinding = (): void => {
  isBindingKey.value = false;
  isKeyboardCaptured.value = false;
};
watch(one, stopBinding);
watch(() => draft.value.id, fit, { immediate: true });
onMounted(() => window.addEventListener("keydown", onKey, true));
onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKey, true);
  stopBinding();
});

// Files and storage
const load = (layout: CustomLayout): void => {
  draft.value = copy(layout);
  picked.value = [];
  past.value = [];
  future.value = [];
};
const mayLeave = async (): Promise<boolean> =>
  !isChanged.value ||
  !past.value.length ||
  (await ask({
    title: "Leave without saving?",
    text: `${draft.value.name} has changes that are not saved.`,
    choices: [{ id: "leave", name: "Leave them", isDanger: true }],
  })) === "leave";
const open = async (id: string): Promise<void> => {
  if (!(await mayLeave())) return;
  const starter = STARTERS.find((item) => `new/${item.id}` === id);
  load(
    starter
      ? fresh(starter)
      : (state.lab.layouts.find((item) => item.id === id) ?? fresh()),
  );
};
/** Keys on a layout that do something else in the key settings of the app. */
const otherKeys = computed(() =>
  draft.value.parts.filter(
    (item) =>
      item.code &&
      item.action &&
      settings.bindings[item.action as GameAction] &&
      !settings.bindings[item.action as GameAction].includes(item.code),
  ),
);
const useKeys = (): void => {
  for (const part of otherKeys.value) {
    for (const actions of Object.values(settings.bindings)) {
      const at = actions.indexOf(part.code);
      if (at >= 0) actions.splice(at, 1);
    }
    settings.bindings[part.action as GameAction] = [
      part.code,
      ...settings.bindings[part.action as GameAction],
    ].slice(0, 3);
  }
};
const save = (): void => {
  draft.value.name = draft.value.name.trim() || "My controller";
  const layout = copy(draft.value);
  state.lab.layouts = stored.value
    ? state.lab.layouts.map((item) => (item.id === layout.id ? layout : item))
    : [...state.lab.layouts, layout];
  state.lab.deviceId = layout.id;
  if (makeCustom(layout).live === "keyboard") state.lab.keyDeviceId = layout.id;
  trainer.showToast(`${layout.name} saved. It works in every part of the lab.`);
};
const removeLayout = async (): Promise<void> => {
  if (
    (await ask({
      title: `Delete ${draft.value.name}?`,
      text: "Replays made with it keep their own copy.",
      choices: [{ id: "delete", name: "Delete", isDanger: true }],
    })) !== "delete"
  )
    return;
  const { id } = draft.value;
  state.lab.layouts = state.lab.layouts.filter((item) => item.id !== id);
  for (const key of ["deviceId", "keyDeviceId"] as const)
    if (state.lab[key] === id) state.lab[key] = "keyboard-tkl";
  load(state.lab.layouts[0] ?? fresh());
};
const share = (): void =>
  saveFile(
    `${draft.value.name.replace(/[^\w-]+/g, "-").toLowerCase() || "controller"}.json`,
    exportLayout(draft.value),
  );
const importFile = async (): Promise<void> => {
  const source = await pickFile();
  if (!source || !(await mayLeave())) return;
  try {
    load(parseLayout(source));
    past.value = [JSON.stringify(draft.value)];
  } catch (error) {
    trainer.showToast(
      error instanceof SyntaxError
        ? "This file could not be read"
        : (error as Error).message,
    );
  }
};
const reset = (): void => {
  remember();
  draft.value.parts = copy(stored.value?.parts ?? STARTERS[0].make());
  draft.value.accepted = [];
};
const COLORS = [
  "",
  "#d8dde2",
  "#e0574a",
  "#4a90e0",
  "#e7b93c",
  "#58b368",
  "#8d63d8",
  "#23282d",
];
</script>

<template>
  <div class="designer">
    <section class="board">
      <div class="tools">
        <select
          class="field"
          :value="stored ? draft.id : ''"
          aria-label="Layout"
          @change="open(($event.target as HTMLSelectElement).value)"
        >
          <option v-if="!stored" value="">{{ draft.name }} (new)</option>
          <optgroup v-if="state.lab.layouts.length" label="Made by you">
            <option
              v-for="item in state.lab.layouts"
              :key="item.id"
              :value="item.id"
            >
              {{ item.name }}
            </option>
          </optgroup>
          <optgroup label="Start a new one from">
            <option
              v-for="item in STARTERS"
              :key="item.id"
              :value="`new/${item.id}`"
            >
              {{ item.name }}
            </option>
          </optgroup>
        </select>
        <button type="button" class="btn is-small" @click="add('button')">
          + Button</button
        ><button type="button" class="btn is-small" @click="add('key')">
          + Key</button
        ><button
          type="button"
          class="btn is-small"
          :disabled="
            draft.parts.some(
              (item) => item.type === 'lever' || item.type === 'dpad',
            )
          "
          @click="add('lever')"
        >
          + Lever</button
        ><button
          type="button"
          class="btn is-small"
          :disabled="
            draft.parts.some(
              (item) => item.type === 'lever' || item.type === 'dpad',
            )
          "
          @click="add('dpad')"
        >
          + D-pad
        </button>
        <span class="gap" />
        <button
          type="button"
          class="btn is-small"
          :disabled="!past.length"
          @click="undo"
        >
          Undo</button
        ><button
          type="button"
          class="btn is-small"
          :disabled="!future.length"
          @click="redo"
        >
          Redo</button
        ><button
          type="button"
          class="btn is-small"
          @click="change(mirrorParts(draft.parts))"
        >
          Mirror</button
        ><button type="button" class="btn is-small" @click="reset">
          Reset
        </button>
      </div>
      <svg
        ref="svg"
        :viewBox="`${area.x} ${area.y} ${area.w} ${area.h}`"
        role="application"
        aria-label="Controller seen from above. Drag parts to move them."
        @pointermove="pull"
        @pointerup="drop"
        @pointercancel="drop"
        @pointerdown.self="picked = []"
      >
        <defs>
          <pattern
            id="designer-grid"
            width="1"
            height="1"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="0" cy="0" r="0.045" />
            <circle cx="1" cy="0" r="0.045" />
            <circle cx="0" cy="1" r="0.045" />
            <circle cx="1" cy="1" r="0.045" />
          </pattern>
        </defs>
        <rect
          v-if="hasGrid"
          class="grid"
          :x="TABLE.left"
          :y="TABLE.back"
          :width="TABLE.right - TABLE.left"
          :height="TABLE.front - TABLE.back"
          fill="url(#designer-grid)"
        />
        <polygon
          v-for="item in reach"
          :key="item.finger"
          class="reach"
          :class="{ 'is-one': reach.length === 1 }"
          :points="item.points"
          :style="{ '--tone': item.color }"
        />
        <line
          v-if="guides.x !== null"
          class="guide"
          :x1="guides.x"
          :x2="guides.x"
          :y1="TABLE.back"
          :y2="TABLE.front"
        />
        <line
          v-if="guides.z !== null"
          class="guide"
          :y1="guides.z"
          :y2="guides.z"
          :x1="TABLE.left"
          :x2="TABLE.right"
        />
        <g
          v-for="part in draft.parts"
          :key="part.id"
          class="part"
          :class="{
            'is-picked': ids.has(part.id),
            'is-bad': problems.some(
              (item) => item.isBlocking && item.parts.includes(part.id),
            ),
          }"
          :transform="`translate(${part.x} ${part.z})`"
          :style="{ '--tone': toneOf(part) }"
          @pointerdown.stop="grab($event, part)"
        >
          <g :transform="`rotate(${-(part.turn ?? 0)})`">
            <circle
              v-if="
                part.type === 'lever' ||
                (part.type === 'button' && part.shape === 'round')
              "
              :r="part.type === 'lever' ? 1.75 : part.size / 2"
              :style="{ fill: part.color || undefined }"
            />
            <path
              v-else-if="part.type === 'dpad'"
              :d="`M${-part.size / 6} ${-part.size / 2}h${part.size / 3}v${part.size / 3}h${part.size / 3}v${part.size / 3}h${-part.size / 3}v${part.size / 3}h${-part.size / 3}v${-part.size / 3}h${-part.size / 3}v${-part.size / 3}h${part.size / 3}z`"
            />
            <rect
              v-else
              :x="-(part.shape === 'bar' ? part.size * 1.1 : part.size / 2)"
              :y="-part.size / 2"
              :width="part.shape === 'bar' ? part.size * 2.2 : part.size"
              :height="part.size"
              rx="0.25"
              :style="{ fill: part.color || undefined }"
            />
          </g>
          <text
            :style="{
              fontSize: `${labelOf(part).length > 3 ? 0.7 : 1.05}px`,
              fill: ['#d8dde2', '#e7b93c'].includes(part.color)
                ? '#11161a'
                : undefined,
            }"
          >
            {{ labelOf(part) }}
          </text>
          <rect
            v-if="one?.id === part.id && part.type !== 'lever'"
            class="handle"
            :x="sizeOf(part)[0] / 2 - 0.1"
            :y="sizeOf(part)[1] / 2 - 0.1"
            width="0.7"
            height="0.7"
            @pointerdown.stop="grab($event, part, 'size')"
          />
        </g>
      </svg>
      <div class="tools is-low">
        <label><input v-model="hasGrid" type="checkbox" />Grid</label
        ><label><input v-model="hasGuides" type="checkbox" />Line up</label
        ><label><input v-model="hasReach" type="checkbox" />Finger reach</label
        ><span class="muted"
          >Drag to move. Shift-click picks more. Arrow keys nudge.</span
        ><span class="gap" /><button
          v-for="group in groups"
          :key="group"
          type="button"
          class="btn is-small is-quiet"
          @click="pickGroup(group)"
        >
          Group {{ group }}
        </button>
      </div>
    </section>
    <aside>
      <div class="preview">
        <LabView
          :read="read"
          :execution="demo.execution"
          camera="player"
          label="Hands on your controller"
        />
      </div>
      <div class="content">
        <label class="line"
          >Name <input v-model="draft.name" class="field" maxlength="40"
        /></label>
        <label class="line"
          >Grip
          <select
            class="field"
            :value="setup.grip.id"
            @change="
              state.lab.grips[draft.id] = (
                $event.target as HTMLSelectElement
              ).value
            "
          >
            <option
              v-for="item in device.grips"
              :key="item.id"
              :value="item.id"
            >
              {{ item.name }}
            </option>
          </select></label
        >
        <div
          v-for="item in problems.slice(0, 3)"
          :key="item.id"
          class="conflict"
          :class="{ 'is-bad': item.isBlocking }"
        >
          <p>{{ item.text }}</p>
          <div>
            <button
              v-if="item.parts.length"
              type="button"
              class="btn is-small"
              @click="picked = item.parts"
            >
              Show</button
            ><button
              type="button"
              class="btn is-small is-quiet"
              @click="accept(item.id)"
            >
              Keep it anyway
            </button>
          </div>
        </div>
        <p v-if="problems.length > 3" class="muted">
          And {{ problems.length - 3 }} more.
        </p>
        <p v-if="!problems.length" class="good">These hands can play it.</p>
        <div v-if="otherKeys.length" class="conflict">
          <p>
            {{ otherKeys.map((part) => codeLabel(part.code)).join(", ") }}
            {{ otherKeys.length === 1 ? "does" : "do" }} something else in your
            key settings.
          </p>
          <div>
            <button type="button" class="btn is-small" @click="useKeys">
              Use the keys of this layout
            </button>
          </div>
        </div>
        <template v-if="chosen.length">
          <h3>{{ one ? labelOf(one) || "Part" : `${chosen.length} parts` }}</h3>
          <template v-if="one && one.type !== 'lever' && one.type !== 'dpad'">
            <label class="line"
              >Does
              <select
                class="field"
                :value="one.action"
                @change="
                  patch({ action: ($event.target as HTMLSelectElement).value })
                "
              >
                <option value="">Nothing</option>
                <option
                  v-for="action in [
                    ...MOVE_ACTIONS,
                    ...ATTACK_ACTIONS,
                    ...SPECIAL_ACTIONS,
                    ...COMBO_ACTIONS,
                  ]"
                  :key="action"
                  :value="action"
                >
                  {{ ACTION_NAMES[action] }}
                </option>
              </select></label
            >
            <label class="line"
              >Label
              <input
                class="field"
                :value="one.label"
                maxlength="12"
                placeholder="As it does"
                @change="
                  patch({ label: ($event.target as HTMLInputElement).value })
                "
            /></label>
            <div class="line">
              Key on your keyboard
              <span
                ><button
                  type="button"
                  class="btn is-small"
                  :class="{ 'is-on': isBindingKey }"
                  @click="bindKey"
                >
                  {{
                    isBindingKey
                      ? "Press a key"
                      : one.code
                        ? codeLabel(one.code)
                        : "None"
                  }}</button
                ><button
                  v-if="one.code && !isBindingKey"
                  type="button"
                  class="btn is-small is-quiet"
                  @click="patch({ code: '' })"
                >
                  Clear
                </button></span
              >
            </div>
          </template>
          <label v-if="one?.type !== 'lever'" class="line"
            >Finger
            <select
              class="field"
              :value="one ? one.finger : ''"
              @change="
                patch({ finger: ($event.target as HTMLSelectElement).value })
              "
            >
              <option value="">
                {{
                  one && isFinger(setup.fingers[one.id]) && !one.finger
                    ? `Automatic, ${fingerName(setup.fingers[one.id])}`
                    : "Automatic"
                }}
              </option>
              <option v-for="finger in FINGERS" :key="finger" :value="finger">
                {{ fingerName(finger) }}
              </option>
            </select></label
          >
          <label
            v-if="
              chosen.every(
                (part) => part.type === 'button' || part.type === 'key',
              )
            "
            class="line"
            >Shape
            <select
              class="field"
              :value="chosen[0].shape"
              @change="
                patch({
                  shape: ($event.target as HTMLSelectElement)
                    .value as CustomPart['shape'],
                })
              "
            >
              <option value="round">Round</option>
              <option value="square">Square</option>
              <option value="bar">Wide bar</option>
            </select></label
          >
          <SliderField
            v-if="one && one.type !== 'lever'"
            :model-value="one.size"
            label="Size"
            :min="1"
            :max="6"
            :step="0.1"
            :format="(value) => `${value.toFixed(1)} cm`"
            @update:model-value="patch({ size: $event })"
          />
          <div class="line">
            Colour
            <span class="swatches"
              ><button
                v-for="color in COLORS"
                :key="color"
                type="button"
                :class="{ 'is-on': chosen[0].color === color }"
                :style="{ background: color || 'var(--raised)' }"
                :aria-label="color || 'Usual colour'"
                @click="patch({ color })"
            /></span>
          </div>
          <div class="row">
            <button
              type="button"
              class="btn is-small"
              @click="change(turnParts(draft.parts, ids, -15))"
            >
              Turn left</button
            ><button
              type="button"
              class="btn is-small"
              @click="change(turnParts(draft.parts, ids, 15))"
            >
              Turn right</button
            ><template v-if="chosen.length > 1"
              ><button
                type="button"
                class="btn is-small"
                @click="change(spreadParts(draft.parts, ids, 1.08))"
              >
                Wider</button
              ><button
                type="button"
                class="btn is-small"
                @click="change(spreadParts(draft.parts, ids, 0.92))"
              >
                Closer</button
              ><button type="button" class="btn is-small" @click="makeGroup">
                Group
              </button></template
            ><button type="button" class="btn is-small" @click="duplicate">
              Copy</button
            ><button
              type="button"
              class="btn is-small is-danger"
              @click="remove"
            >
              Remove
            </button>
          </div>
        </template>
        <p v-else class="muted">
          Pick a part to change what it does, which finger plays it, and how it
          looks.
        </p>
      </div>
      <footer>
        <button
          type="button"
          class="btn is-primary"
          :disabled="!isChanged"
          @click="save"
        >
          {{ isChanged ? "Save" : "Saved" }}</button><button
          type="button"
          class="btn"
          @click="share"
        >
          Export</button
        ><button type="button" class="btn" @click="importFile">Import</button
        ><button
          v-if="stored"
          type="button"
          class="btn is-quiet is-danger"
          @click="removeLayout"
        >
          Delete
        </button>
      </footer>
    </aside>
  </div>
</template>

<style scoped lang="scss">
.designer {
  flex: 1;
  display: grid;
  grid-template-columns: 1fr 340px;
  min-height: 0;
}
.board {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  border-right: 1px solid var(--line);
}
.tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  .field {
    max-width: 210px;
    min-height: 32px;
  }
  label {
    display: flex;
    align-items: center;
    gap: 5px;
    margin-right: 8px;
  }
  .gap {
    flex: 1;
  }
  &.is-low {
    border-top: 1px solid var(--line);
    min-height: 44px;
    font-size: 15px;
  }
}
svg {
  flex: 1;
  width: 100%;
  min-height: 0;
  background: var(--bg);
  touch-action: none;
  user-select: none;
}
.grid {
  pointer-events: none;
}
pattern circle {
  fill: var(--line-strong);
}
.reach {
  fill: var(--tone);
  fill-opacity: 0.045;
  stroke: var(--tone);
  stroke-opacity: 0.4;
  stroke-width: 0.05;
  pointer-events: none;
  &.is-one {
    fill-opacity: 0.12;
    stroke-opacity: 0.9;
  }
}
.guide {
  stroke: var(--accent);
  stroke-width: 0.06;
  pointer-events: none;
}
.part {
  cursor: grab;
  circle,
  rect,
  path {
    fill: var(--raised);
    stroke: var(--tone);
    stroke-width: 0.16;
  }
  text {
    fill: var(--text);
    text-anchor: middle;
    dominant-baseline: central;
    font-family: var(--condensed);
    font-weight: 700;
    pointer-events: none;
  }
  &.is-picked {
    circle,
    rect,
    path {
      stroke: var(--text);
      stroke-width: 0.22;
    }
  }
  &.is-bad:not(.is-picked) {
    circle,
    rect,
    path {
      stroke: var(--wrong);
      stroke-dasharray: 0.5 0.25;
    }
  }
  .handle {
    fill: var(--accent);
    stroke: none;
    cursor: nwse-resize;
  }
}
aside {
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: var(--surface);
}
.preview {
  flex: none;
  display: flex;
  height: 190px;
  border-bottom: 1px solid var(--line);
  > :deep(canvas) {
    flex: 1;
    min-width: 0;
  }
}
.content {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: grid;
  gap: 8px;
  align-content: start;
  padding: 10px 14px;
  position: relative;
  p {
    margin: 0;
    line-height: 1.4;
  }
  h3 {
    margin: 4px 0 0;
    font: 700 20px/1.2 var(--condensed);
  }
}
.line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  .field {
    width: 180px;
    min-height: 32px;
  }
}
.row {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.swatches {
  display: flex;
  gap: 5px;
  button {
    width: 24px;
    height: 24px;
    padding: 0;
    border: 2px solid var(--line-strong);
    border-radius: 50%;
    &.is-on {
      border-color: var(--accent);
    }
  }
}
.conflict {
  display: grid;
  gap: 5px;
  padding: 6px 10px;
  border-left: 3px solid var(--hold);
  background: var(--raised);
  font-size: 15px;
  &.is-bad {
    border-color: var(--wrong);
  }
  > div {
    display: flex;
    gap: 6px;
  }
}
.good {
  color: var(--correct);
  font-weight: 600;
}
footer {
  display: flex;
  gap: 6px;
  padding: 10px 14px;
  border-top: 1px solid var(--line);
}
@media (max-width: 900px) {
  .designer {
    grid-template-columns: 1fr;
    overflow-y: auto;
  }
  .board svg {
    min-height: 300px;
  }
}
</style>
