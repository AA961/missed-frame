<script setup lang="ts">
import { computed, ref } from "vue";
import type { SocdMode } from "@/types/input";
import { SOUND_CHANNELS, type SoundChannel } from "@/engine/audio/soundEngine";
import { STAGE_NAMES, STAGES } from "@/render/stages";
import { makeLabels } from "@/composables/useLabels";
import { ask } from "@/composables/useConfirm";
import { useTrainer } from "@/composables/useTrainer";
import {
  defaultSettings,
  LAYOUTS,
  NOTATIONS,
  parseSettings,
  THEMES,
  useSettings,
  type NotationId,
} from "@/stores/settings";
import { useTraining } from "@/stores/training";
import { pickFile, saveFile } from "@/utilities/files";
import { LAYOUT_NAMES, NOTATION_NAMES, THEME_NAMES } from "@/utilities/names";
import DemoStage from "@/components/DemoStage.vue";
import FighterPicker from "@/components/practice/FighterPicker.vue";
import FighterPreview from "@/components/practice/FighterPreview.vue";
import GraphicsPanel from "@/components/practice/GraphicsPanel.vue";
import OptionsPanel from "@/components/practice/OptionsPanel.vue";
import ViewPanel from "@/components/practice/ViewPanel.vue";
import BindingEditor from "@/components/settings/BindingEditor.vue";
import KeyTester from "@/components/settings/KeyTester.vue";
import ProfileManager from "@/components/settings/ProfileManager.vue";
import SliderField from "@/components/ui/SliderField.vue";
import ToggleSwitch from "@/components/ui/ToggleSwitch.vue";

const trainer = useTrainer();
const settings = useSettings();
const training = useTraining();
const { state } = settings;

const TABS = [
  { id: "keys", name: "Keys" },
  { id: "practice", name: "Practice" },
  { id: "fighter", name: "Fighter" },
  { id: "view", name: "View and hands" },
  { id: "stage", name: "Stage" },
  { id: "graphics", name: "Graphics" },
  { id: "sound", name: "Sound" },
  { id: "look", name: "Look" },
  { id: "data", name: "Data" },
] as const;
type TabId = (typeof TABS)[number]["id"];
const tab = ref<TabId>("keys");

const SOCD: { id: SocdMode; name: string; text: string }[] = [
  {
    id: "neutral",
    name: "Neutral",
    text: "Left and right together give neutral. This is how Tekken 8 reads a normal keyboard, and the hold-back Korean backdash needs it.",
  },
  {
    id: "last",
    name: "Last key wins",
    text: "The newer direction wins, as with snap tap or rapid trigger features. Holding A and tapping D gives forward, so hold-back backdashing breaks. Release back between taps instead.",
  },
  {
    id: "first",
    name: "First key wins",
    text: "The older direction stays. Tapping D while A is held does nothing, so the cancel never happens.",
  },
];
const CHANNEL_NAMES: Record<SoundChannel, string> = {
  master: "Everything",
  environment: "Stage ambience",
  movement: "Movement",
  input: "Input feedback",
  metronome: "Metronome",
  effects: "Technique effects",
};
const percent = (value: number): string => `${Math.round(value * 100)}%`;
const labels = computed(() =>
  makeLabels({
    bindings: settings.bindings,
    side: state.side,
    notation: state.notation,
  }),
);
const testSound = (): void => {
  trainer.sound.unlock();
  const now = performance.now();
  (["thump", "low", "middle", "high", "thump", "correct"] as const).forEach(
    (name, index) => trainer.sound.play(name, now + index * 260),
  );
};

const message = ref("");
const exportAll = (): void =>
  saveFile(
    `missed-frame-backup-${new Date().toISOString().slice(0, 10)}.json`,
    training.exportAll(state),
  );
const importAll = async (): Promise<void> => {
  const text = await pickFile();
  if (!text) return;
  try {
    const result = await training.importAll(text);
    if (result.settings) {
      const answer = await ask({
        title: "Use the settings in this backup too?",
        text: "Your keys and options here are replaced by the ones in the file.",
        choices: [
          { id: "yes", name: "Use its settings", isPrimary: true },
          { id: "no", name: "Keep mine" },
        ],
      });
      if (answer === "yes")
        settings.replaceAll(parseSettings(JSON.stringify(result.settings)));
    }
    message.value = `Imported ${result.attempts} new attempts.`;
  } catch (error) {
    message.value =
      error instanceof Error ? error.message : "This file cannot be read.";
  }
};
const resetSession = (): void => {
  trainer.rebuild();
  message.value = "This session starts from zero. Your history is still there.";
};
const resetTechnique = async (): Promise<void> => {
  const { id, name } = settings.technique;
  const answer = await ask({
    title: `Delete all ${name} attempts?`,
    text: "Its history and personal bests are lost. Other techniques stay.",
    choices: [{ id: "yes", name: "Delete attempts", isDanger: true }],
  });
  if (answer !== "yes") return;
  await training.resetTechnique(id);
  for (const key of Object.keys(state.bests))
    if (key.startsWith(`streak/${id}/`)) delete state.bests[key];
  message.value = `${name} starts from zero.`;
};
const resetStatistics = async (): Promise<void> => {
  const answer = await ask({
    title: "Delete all statistics?",
    text: "Every attempt, replay, personal best and practice time is lost. Export a backup first if you may want them. Your keys stay.",
    choices: [{ id: "yes", name: "Delete everything", isDanger: true }],
  });
  if (answer !== "yes") return;
  await training.resetAll();
  state.bests = {};
  state.finishedPlans = {};
  message.value = "All statistics are deleted.";
};
const resetSettings = async (): Promise<void> => {
  const answer = await ask({
    title: "Restore all default settings?",
    text: "Keys, options, custom drills and sessions go back to how they were at first. Your statistics stay.",
    choices: [{ id: "yes", name: "Restore defaults", isDanger: true }],
  });
  if (answer !== "yes") return;
  settings.replaceAll(defaultSettings());
  message.value = "Settings are back to their defaults.";
};
</script>

<template>
  <main class="page">
    <h1>Settings</h1>
    <div class="tabs" role="tablist">
      <button
        v-for="item in TABS"
        :key="item.id"
        type="button"
        role="tab"
        :aria-selected="tab === item.id"
        @click="tab = item.id"
      >
        {{ item.name }}
      </button>
      <button
        type="button"
        class="more"
        @click="trainer.page.value = 'mechanics'"
      >
        Mechanics and limits
      </button>
    </div>

    <template v-if="tab === 'keys'">
      <ProfileManager />
      <BindingEditor />
      <hr class="rule" />
      <h2>Opposite directions together</h2>
      <p class="muted">
        Pick what your keyboard or controller does when left and right are held
        at once. Change this only if yours is not neutral.
      </p>
      <div class="choices">
        <label v-for="item in SOCD" :key="item.id"
          ><input
            v-model="state.socd"
            type="radio"
            name="socd"
            :value="item.id"
          /><span
            ><b>{{ item.name }}</b
            ><br />{{ item.text }}</span
          ></label
        >
      </div>
      <hr class="rule" />
      <h2>Keyboard test</h2>
      <KeyTester />
    </template>

    <OptionsPanel v-else-if="tab === 'practice'" class="wide-options" />

    <div v-else-if="tab === 'fighter'" class="split">
      <FighterPicker :has-preview="false" />
      <FighterPreview class="big" />
    </div>
    <div v-else-if="tab === 'view'" class="split even">
      <ViewPanel part="display" /><ViewPanel part="hands" />
    </div>
    <div v-else-if="tab === 'graphics'" class="split even">
      <GraphicsPanel /><DemoStage
        class="preview"
        :route="settings.technique.routes[0]"
        :character="state.character"
        :side="state.side"
        :rate="0.6"
        :labels="labels"
      />
    </div>

    <div v-else-if="tab === 'stage'" class="split">
      <div class="stack">
        <label class="stack-field"
          >Stage<select v-model="state.arena.stage" class="field">
            <option v-for="id in STAGES" :key="id" :value="id">
              {{ STAGE_NAMES[id] }}
            </option>
          </select></label
        >
        <SliderField
          v-model="state.arena.zoom"
          label="Character size"
          :min="0.6"
          :max="1.3"
          :step="0.05"
          :format="percent"
        />
        <SliderField
          v-model="state.arena.brightness"
          label="Background brightness"
          :min="0.3"
          :max="1"
          :step="0.05"
          :format="percent"
        />
        <ToggleSwitch
          v-model="state.arena.isCameraFixed"
          label="Fixed camera"
          hint="The stage stays still and you move across it."
        />
        <ToggleSwitch
          v-model="state.arena.hasGrid"
          label="Floor lines and distance"
        />
        <ToggleSwitch v-model="state.arena.hasTrails" label="Movement trails" />
        <ToggleSwitch
          v-model="state.arena.hasLimbMarks"
          label="Name every attack"
          hint="1 left punch, 2 right punch, 3 left kick, 4 right kick, beside the hand or leg that hits."
        />
        <ToggleSwitch
          v-model="state.arena.hasParticles"
          label="Dust, petals and snow"
        />
        <ToggleSwitch v-model="state.arena.hasShake" label="Screen shake" />
        <ToggleSwitch
          v-model="state.arena.isMotionReduced"
          label="Reduce motion"
          hint="Turns off trails, particles, shake and flashes."
        />
        <ToggleSwitch v-model="state.hasOpponent" label="Training partner" />
      </div>
      <DemoStage
        class="preview"
        :route="settings.technique.routes[0]"
        :character="state.character"
        :side="state.side"
        :rate="0.6"
        :labels="labels"
      />
    </div>

    <div v-else-if="tab === 'sound'" class="stack narrow">
      <SliderField
        v-for="channel in SOUND_CHANNELS"
        :key="channel"
        v-model="state.sound[channel]"
        :label="CHANNEL_NAMES[channel]"
        :min="0"
        :max="1"
        :step="0.05"
        :format="percent"
      />
      <div>
        <button type="button" class="btn" @click="testSound">
          Play a sample
        </button>
      </div>
    </div>

    <div v-else-if="tab === 'look'" class="stack">
      <h2>Theme</h2>
      <div class="themes">
        <button
          v-for="id in THEMES"
          :key="id"
          type="button"
          :data-look="id"
          :aria-pressed="state.theme === id"
          @click="state.theme = id"
        >
          <span class="swatch"><i /><i /><i /></span>{{ THEME_NAMES[id] }}
        </button>
      </div>
      <div class="narrow stack">
        <label class="stack-field"
          >Layout<select v-model="state.layout" class="field">
            <option v-for="id in LAYOUTS" :key="id" :value="id">
              {{ LAYOUT_NAMES[id] }}
            </option>
          </select></label
        >
        <label class="stack-field"
          >Show inputs as<select v-model="state.notation" class="field">
            <option v-for="id in NOTATIONS" :key="id" :value="id">
              {{ NOTATION_NAMES[id as NotationId] }}
            </option>
          </select></label
        >
        <label class="stack-field"
          >Keyboard on the practice page<select
            v-model="state.keyboard"
            class="field"
          >
            <option value="compact">My keys only</option>
            <option value="full">Full keyboard</option>
          </select></label
        >
      </div>
    </div>

    <div v-else class="stack">
      <p>
        {{
          training.isStored
            ? "Everything is stored in this browser on this computer. Nothing is sent anywhere."
            : "This browser blocks storage here, so history is lost when you close the page. Export a backup to keep it."
        }}
        {{ training.attempts.length }} attempts and
        {{ training.recordings.length }} replays so far.
      </p>
      <div class="row">
        <button type="button" class="btn is-primary" @click="exportAll">
          Export everything</button
        ><button type="button" class="btn" @click="importAll">
          Import a backup
        </button>
      </div>
      <hr class="rule" />
      <h2>Start over</h2>
      <div class="row">
        <button type="button" class="btn" @click="resetSession">
          Reset this session
        </button>
        <button type="button" class="btn" @click="resetTechnique">
          Delete {{ settings.technique.name }} attempts
        </button>
        <button type="button" class="btn" @click="resetSettings">
          Restore default settings
        </button>
        <button type="button" class="btn is-danger" @click="resetStatistics">
          Delete all statistics
        </button>
      </div>
      <p v-if="message" role="status">{{ message }}</p>
    </div>
  </main>
</template>

<style scoped lang="scss">
.tabs {
  display: flex;
  gap: 4px;
  margin: 12px 0 22px;
  border-bottom: 1px solid var(--line);
  overflow-x: auto;
  button {
    flex: none;
    padding: 9px 14px;
    border: 0;
    border-bottom: 3px solid transparent;
    background: none;
    font: 600 17px/1 var(--condensed);
    color: var(--muted);
    &:hover {
      color: var(--text);
    }
    &[aria-selected="true"] {
      color: var(--text);
      border-color: var(--accent);
    }
  }
  .more {
    margin-left: auto;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
}
.choices {
  display: grid;
  gap: 12px;
  margin-top: 12px;
  label {
    display: grid;
    grid-template-columns: 20px 1fr;
    gap: 10px;
    max-width: 74ch;
    cursor: pointer;
  }
  input {
    margin-top: 4px;
  }
}
.stack {
  display: grid;
  gap: 14px;
  align-content: start;
}
.stack-field {
  display: grid;
  gap: 5px;
}
.narrow {
  max-width: 420px;
}
.split {
  display: grid;
  grid-template-columns: minmax(0, 380px) minmax(0, 1fr);
  gap: 40px;
  align-items: start;
}
.even {
  grid-template-columns: minmax(0, 460px) minmax(0, 460px);
}
.preview {
  height: 340px;
}
.big :deep(canvas) {
  height: 440px;
}
.wide-options {
  columns: 2 320px;
  column-gap: 56px;
  display: block;
  :deep(fieldset) {
    break-inside: avoid;
    margin-bottom: 8px;
    padding: 14px 0;
    border-top: 1px solid var(--line);
  }
}
.themes {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: 12px;
  max-width: 900px;
  button {
    display: grid;
    gap: 9px;
    padding: 12px;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius);
    background: var(--bg);
    color: var(--text);
    text-align: left;
    font-weight: 500;
    &[aria-pressed="true"] {
      box-shadow: 0 0 0 2px var(--accent);
    }
  }
}
.swatch {
  display: grid;
  grid-template-columns: 2fr 1fr 1fr;
  height: 44px;
  gap: 4px;
  i {
    border-radius: 2px;
    background: var(--raised);
    &:nth-child(2) {
      background: var(--accent);
    }
    &:nth-child(3) {
      background: var(--line-strong);
    }
  }
}
@media (max-width: 860px) {
  .split,
  .even {
    grid-template-columns: minmax(0, 1fr);
  }
  .preview {
    height: 240px;
    order: -1;
  }
}
</style>
