<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { BIT, has, REL_INPUTS, type RelInput } from "@/types/input";
import { CHARACTERS, type CharacterId, type Route } from "@/types/technique";
import { buildRoutes, CHARACTER_INFO } from "@/techniques/library";
import { parseSequence } from "@/techniques/parseSequence";
import {
  formatSequence,
  newStep,
  toDraft,
  type Draft,
} from "@/techniques/formatSequence";
import { makeLabels } from "@/composables/useLabels";
import { ask } from "@/composables/useConfirm";
import { useSettings, type CustomDrill } from "@/stores/settings";
import { pickFile, saveFile } from "@/utilities/files";
import AppIcon from "@/components/ui/AppIcon.vue";
import DemoStage from "./DemoStage.vue";
import SequenceStrip from "./SequenceStrip.vue";

const { drillId } = defineProps<{ drillId: string | null }>();
const emit = defineEmits<{ saved: [id: string]; closed: [] }>();
const settings = useSettings();
const { state } = settings;

const FORMAT = "tekken-execution-lab/drill";
const INPUT_NAMES: Record<RelInput, string> = {
  up: "Up",
  back: "Back",
  down: "Down",
  fwd: "Fwd",
  "1": "1",
  "2": "2",
  "3": "3",
  "4": "4",
};

const existing = state.customDrills.find((item) => item.id === drillId);
const drill = reactive<CustomDrill>(
  existing
    ? (JSON.parse(JSON.stringify(existing)) as CustomDrill)
    : {
        id: `custom-${Date.now().toString(36)}`,
        name: "",
        lines: ["f@4(1-10) n@3(1-8) d@3(1-8) df+2"],
        characters: [...CHARACTERS],
        purpose: "",
        electricButton: null,
      },
);
const line = ref(0);
const text = computed({
  get: () => drill.lines[line.value] ?? "",
  set: (value) => (drill.lines[line.value] = value),
});

const checked = computed<{ route: Route | null; error: string }>(() => {
  try {
    const [route] = buildRoutes([
      { id: "preview", name: "Preview", text: text.value },
    ]);
    return { route, error: "" };
  } catch (error) {
    return {
      route: null,
      error: error instanceof Error ? error.message : "This cannot be read.",
    };
  }
});
const allErrors = computed(() => {
  const errors = drill.lines.flatMap((item, index) => {
    try {
      buildRoutes([{ id: "check", name: "Check", text: item }]);
      return [];
    } catch (error) {
      return [
        `Route ${index + 1}: ${error instanceof Error ? error.message : "cannot be read"}`,
      ];
    }
  });
  if (!drill.name.trim()) errors.push("Give the drill a name.");
  if (drill.characters.length === 0)
    errors.push("Pick at least one character.");
  const needsButton =
    drill.electricButton !== null &&
    !drill.lines.every(
      (item) =>
        item.includes(`:${drill.electricButton}`) ||
        item.includes(`+${drill.electricButton}`),
    );
  if (needsButton)
    errors.push(
      `The same-frame check needs an input such as df:${drill.electricButton} in every route.`,
    );
  return errors;
});
const labels = computed(() =>
  makeLabels({
    bindings: settings.bindings,
    side: state.side,
    notation: state.notation,
  }),
);

// The visual editor and the text are two views of the same line.
const draft = computed<Draft | null>(() => {
  try {
    const { opening, loop } = parseSequence(text.value);
    return toDraft(opening, loop);
  } catch {
    return null;
  }
});
const selected = ref(0);
const step = computed(() => draft.value?.steps[selected.value] ?? null);
const write = (change: (next: Draft) => void): void => {
  const current = draft.value;
  if (!current) return;
  const next = JSON.parse(JSON.stringify(current)) as Draft;
  change(next);
  if (next.loopFrom !== null && next.loopFrom >= next.steps.length)
    next.loopFrom = null;
  text.value = formatSequence(next);
};
const toggleInput = (input: RelInput): void =>
  write((next) => (next.steps[selected.value].mask ^= BIT[input]));
const setNumber = (key: "ideal" | "min" | "max" | "hold", event: Event): void =>
  write((next) => {
    const value = Math.max(
      key === "hold" ? 0 : 1,
      Math.min(
        240,
        Math.round(Number((event.target as HTMLInputElement).value) || 0),
      ),
    );
    const item = next.steps[selected.value];
    item[key] = value;
    if (key === "min") item.max = Math.max(item.max, value);
    if (key === "max") item.min = Math.min(item.min, value);
    item.ideal = Math.max(item.min, Math.min(item.max, item.ideal));
  });
const addStep = (): void => {
  const at = selected.value + 1;
  write((next) => {
    // Two equal steps in a row would be one step, so pick an input that differs from both neighbours.
    const taken = [next.steps[at - 1]?.mask, next.steps[at]?.mask];
    next.steps.splice(
      at,
      0,
      newStep([0, BIT.fwd, BIT.down].find((mask) => !taken.includes(mask))),
    );
    if (next.loopFrom !== null && at <= next.loopFrom) next.loopFrom++;
  });
  selected.value = at;
};
const removeStep = (): void => {
  write((next) => next.steps.splice(selected.value, 1));
  selected.value = Math.max(0, selected.value - 1);
};
const moveStep = (by: number): void => {
  const to = selected.value + by;
  write((next) => {
    if (to < 0 || to >= next.steps.length) return;
    next.steps.splice(to, 0, ...next.steps.splice(selected.value, 1));
  });
  selected.value = Math.max(
    0,
    Math.min((draft.value?.steps.length ?? 1) - 1, to),
  );
};
const toggleLoop = (): void =>
  write(
    (next) =>
      (next.loopFrom =
        next.loopFrom === selected.value ? null : selected.value),
  );

const addRoute = (): void => {
  drill.lines.push(text.value);
  line.value = drill.lines.length - 1;
};
const removeRoute = (): void => {
  drill.lines.splice(line.value, 1);
  line.value = 0;
};
const toggleCharacter = (id: CharacterId): void => {
  drill.characters = drill.characters.includes(id)
    ? drill.characters.filter((item) => item !== id)
    : [...drill.characters, id];
};

const save = (): void => {
  if (allErrors.value.length) return;
  const saved = JSON.parse(
    JSON.stringify({ ...drill, name: drill.name.trim() }),
  ) as CustomDrill;
  const index = state.customDrills.findIndex((item) => item.id === saved.id);
  if (index >= 0) state.customDrills[index] = saved;
  else state.customDrills.push(saved);
  if (!saved.characters.includes(state.character))
    state.character = saved.characters[0];
  emit("saved", saved.id);
};
const duplicate = (): void => {
  drill.id = `custom-${Date.now().toString(36)}`;
  drill.name = `${drill.name} copy`;
  save();
};
const remove = async (): Promise<void> => {
  const answer = await ask({
    title: `Delete ${drill.name}?`,
    text: "Its replays stay. The drill itself cannot be brought back.",
    choices: [{ id: "yes", name: "Delete drill", isDanger: true }],
  });
  if (answer !== "yes") return;
  state.customDrills = state.customDrills.filter(
    (item) => item.id !== drill.id,
  );
  emit("closed");
};
const importError = ref("");
const importDrill = async (): Promise<void> => {
  const content = await pickFile();
  if (!content) return;
  try {
    const data = JSON.parse(content) as {
      format?: string;
      drill?: CustomDrill;
    };
    if (data.format !== FORMAT || !Array.isArray(data.drill?.lines))
      throw new Error("This file is not a drill from this app.");
    Object.assign(drill, data.drill, {
      id: `custom-${Date.now().toString(36)}`,
    });
    line.value = 0;
    importError.value = "";
  } catch (error) {
    importError.value =
      error instanceof Error ? error.message : "This file cannot be read.";
  }
};
const exportDrill = (): void =>
  saveFile(
    `drill-${drill.name || "custom"}.json`,
    JSON.stringify({ format: FORMAT, version: 1, drill }, null, 2),
  );
</script>

<template>
  <article class="builder">
    <header class="row">
      <h2>{{ existing ? "Edit drill" : "New drill" }}</h2>
      <button type="button" class="btn is-small is-quiet" @click="importDrill">
        Import</button
      ><button type="button" class="btn is-small is-quiet" @click="exportDrill">
        Export
      </button>
    </header>
    <p v-if="importError" class="error">{{ importError }}</p>
    <label class="stack"
      >Name<input
        v-model="drill.name"
        class="field"
        maxlength="60"
        placeholder="For example: Backdash into low parry"
    /></label>
    <label class="stack"
      >What it is for<input
        v-model="drill.purpose"
        class="field"
        maxlength="140"
    /></label>

    <div class="stack">
      <span class="row"
        >Sequence
        <button
          v-for="(_, index) in drill.lines"
          :key="index"
          type="button"
          class="btn is-small"
          :class="{ 'is-on': index === line }"
          @click="
            line = index;
            selected = 0;
          "
        >
          Route {{ index + 1 }}
        </button>
        <button
          v-if="drill.lines.length < 4"
          type="button"
          class="btn is-small is-quiet"
          @click="addRoute"
        >
          <AppIcon name="plus" :size="14" />Another way to do it
        </button>
        <button
          v-if="drill.lines.length > 1"
          type="button"
          class="btn is-small is-quiet"
          @click="removeRoute"
        >
          Remove route
        </button>
      </span>
      <textarea
        v-model="text"
        class="field"
        rows="2"
        spellcheck="false"
        aria-label="Sequence in notation"
      />
      <p v-if="checked.error" class="error" role="alert">{{ checked.error }}</p>
      <p v-else class="label">
        Write directions as f, b, d, u, df, n and buttons as 1 to 4. @3 is the
        target in frames, (1-6) the allowed range, ? is optional, | starts the
        repeated part.
      </p>
    </div>

    <template v-if="draft && step">
      <ol class="chips" aria-label="Steps">
        <li
          v-for="(item, index) in draft.steps"
          :key="index"
          :class="{ 'is-loop': index === draft.loopFrom }"
        >
          <button
            type="button"
            :aria-pressed="index === selected"
            @click="selected = index"
          >
            <b>{{ labels.state(item.mask) }}</b><small
              >{{ item.hold ? `hold ${item.hold}f` : `${item.ideal}f`
              }}{{ item.isOptional ? ", optional" : "" }}</small
            >
          </button>
        </li>
      </ol>
      <div class="editor">
        <div class="row">
          <button
            v-for="input in REL_INPUTS"
            :key="input"
            type="button"
            class="btn is-small"
            :class="{ 'is-on': has(step.mask, input) }"
            :aria-pressed="has(step.mask, input)"
            @click="toggleInput(input)"
          >
            {{ INPUT_NAMES[input] }}
          </button>
        </div>
        <div class="row numbers">
          <label
            >Target<input
              type="number"
              class="field"
              min="1"
              max="240"
              :value="step.ideal"
              @change="setNumber('ideal', $event)"
          /></label>
          <label
            >Shortest<input
              type="number"
              class="field"
              min="1"
              max="240"
              :value="step.min"
              @change="setNumber('min', $event)"
          /></label>
          <label
            >Longest<input
              type="number"
              class="field"
              min="1"
              max="240"
              :value="step.max"
              @change="setNumber('max', $event)"
          /></label>
          <label
            >Must hold<input
              type="number"
              class="field"
              min="0"
              max="240"
              :value="step.hold"
              @change="setNumber('hold', $event)"
          /></label>
        </div>
        <div class="row">
          <label class="row"
            ><input
              type="checkbox"
              :checked="step.isOptional"
              @change="
                write(
                  (next) =>
                    (next.steps[selected].isOptional =
                      !next.steps[selected].isOptional),
                )
              "
            />Optional</label
          >
          <label class="row"
            ><input
              type="checkbox"
              :checked="step.isJust"
              @change="
                write(
                  (next) =>
                    (next.steps[selected].isJust =
                      !next.steps[selected].isJust),
                )
              "
            />Button on the same frame</label
          >
          <button
            type="button"
            class="btn is-small"
            :class="{ 'is-on': draft.loopFrom === selected }"
            @click="toggleLoop"
          >
            {{
              draft.loopFrom === selected
                ? "Repeats from here"
                : "Repeat from here"
            }}
          </button>
        </div>
        <div class="row">
          <button type="button" class="btn is-small" @click="addStep">
            <AppIcon name="plus" :size="14" />Add step
          </button>
          <button
            type="button"
            class="btn is-small"
            :disabled="selected === 0"
            @click="moveStep(-1)"
          >
            Move left
          </button>
          <button
            type="button"
            class="btn is-small"
            :disabled="selected >= draft.steps.length - 1"
            @click="moveStep(1)"
          >
            Move right
          </button>
          <button
            type="button"
            class="btn is-small"
            :disabled="draft.steps.length < 2"
            @click="removeStep"
          >
            Remove step
          </button>
        </div>
      </div>
    </template>

    <template v-if="checked.route">
      <DemoStage
        :route="checked.route"
        :character="state.character"
        :side="state.side"
        :rate="0.5"
        :labels="labels"
      />
      <div class="scroll">
        <SequenceStrip :route="checked.route" :labels="labels" has-frames />
      </div>
    </template>

    <fieldset>
      <legend>Characters</legend>
      <label v-for="id in CHARACTERS" :key="id" class="row"
        ><input
          type="checkbox"
          :checked="drill.characters.includes(id)"
          @change="toggleCharacter(id)"
        />{{ CHARACTER_INFO[id].name }}</label
      >
    </fieldset>
    <label class="stack"
      >Same-frame check
      <select v-model="drill.electricButton" class="field">
        <option :value="null">Off</option>
        <option value="1">On button 1</option>
        <option value="2">On button 2</option>
        <option value="3">On button 3</option>
      </select>
    </label>
    <p class="label">
      Your drill is mirrored for P2 on its own. Times are training targets, not
      game data.
    </p>
    <ul v-if="allErrors.length" class="error">
      <li v-for="error in allErrors" :key="error">{{ error }}</li>
    </ul>
    <div class="row">
      <button
        type="button"
        class="btn is-primary"
        :disabled="allErrors.length > 0"
        @click="save"
      >
        Save drill
      </button>
      <button v-if="existing" type="button" class="btn" @click="duplicate">
        Save as a copy
      </button>
      <button type="button" class="btn is-quiet" @click="emit('closed')">
        Close
      </button>
      <button
        v-if="existing"
        type="button"
        class="btn is-quiet"
        @click="remove"
      >
        Delete
      </button>
    </div>
  </article>
</template>

<style scoped lang="scss">
.builder {
  display: grid;
  gap: 14px;
  min-width: 0;
}
.stack {
  display: grid;
  gap: 6px;
}
.error {
  color: var(--wrong);
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  button {
    display: grid;
    justify-items: center;
    padding: 5px 11px;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius);
    background: var(--surface);
    &[aria-pressed="true"] {
      border-color: var(--accent);
      box-shadow: inset 0 0 0 1px var(--accent);
    }
  }
  b {
    font: 700 18px/1.2 var(--condensed);
  }
  small {
    font: 500 13px/1.2 var(--condensed);
    color: var(--muted);
  }
  .is-loop {
    border-left: 3px solid var(--hold);
    padding-left: 7px;
  }
}
.editor {
  display: grid;
  gap: 10px;
  padding: 12px 0;
  border-block: 1px solid var(--line);
}
.numbers {
  gap: 14px;
  label {
    display: grid;
    gap: 3px;
  }
  input {
    width: 84px;
  }
}
fieldset {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 18px;
  border: 0;
  padding: 0;
  margin: 0;
}
legend {
  padding: 0;
  margin-bottom: 6px;
}
.scroll {
  overflow-x: auto;
}
</style>
