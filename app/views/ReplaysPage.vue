<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import type { Verdict } from "@/types/result";
import { MISTAKE_NAMES } from "@/engine/coaching/explain";
import {
  exportRecording,
  importRecording,
  summariseRecording,
  type Recording,
} from "@/engine/replay/recording";
import { ask } from "@/composables/useConfirm";
import { useTrainer } from "@/composables/useTrainer";
import { useTraining } from "@/stores/training";
import { pickFile, saveFile } from "@/utilities/files";
import AppIcon from "@/components/ui/AppIcon.vue";

const trainer = useTrainer();
const training = useTraining();
const filter = reactive({
  techniqueId: "",
  kind: "all" as "all" | "favourites" | "mistakes" | "clean",
});
const error = ref("");

const BEST_NAMES: Partial<Record<Verdict, string>> = {
  perfectElectric: "Perfect electric",
  electric: "Electric",
  wgf: "Wind God Fist",
  perfect: "Perfect",
  good: "Good",
  correct: "Correct",
};
const techniques = computed(() => [
  ...new Map(
    training.recordings.map((item) => [item.techniqueId, item.technique.name]),
  ),
]);
const rows = computed(() =>
  training.recordings
    .map((recording) => ({
      recording,
      ...summariseRecording(recording),
      first: recording.marks.find((mark) => mark.result.mistake)?.result
        .mistake,
    }))
    .filter((row) => {
      if (
        filter.techniqueId &&
        row.recording.techniqueId !== filter.techniqueId
      )
        return false;
      if (filter.kind === "favourites") return row.recording.isFavourite;
      if (filter.kind === "mistakes") return row.mistakes > 0;
      return filter.kind !== "clean" || row.mistakes === 0;
    }),
);
const importReplay = async (): Promise<void> => {
  const text = await pickFile();
  if (!text) return;
  try {
    const recording = importRecording(text);
    training.addRecording(recording);
    error.value = "";
    trainer.openReplay(recording);
  } catch (problem) {
    error.value =
      problem instanceof Error ? problem.message : "This file cannot be read.";
  }
};
const remove = async (recording: Recording): Promise<void> => {
  const answer = recording.isFavourite
    ? await ask({
        title: "Delete this saved replay?",
        text: "You marked it to keep. It cannot be brought back.",
        choices: [{ id: "yes", name: "Delete replay", isDanger: true }],
      })
    : "yes";
  if (answer === "yes") training.removeRecording(recording.id);
};
const when = (at: number): string =>
  new Date(at).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
</script>

<template>
  <main class="page">
    <div class="page-head">
      <h1>Replays</h1>
      <div class="row">
        <select
          v-model="filter.techniqueId"
          class="field"
          aria-label="Technique"
        >
          <option value="">All techniques</option>
          <option v-for="[id, name] in techniques" :key="id" :value="id">
            {{ name }}
          </option>
        </select>
        <select v-model="filter.kind" class="field" aria-label="Which replays">
          <option value="all">All replays</option>
          <option value="favourites">Saved</option>
          <option value="mistakes">With mistakes</option>
          <option value="clean">Clean</option>
        </select>
        <button type="button" class="btn" @click="importReplay">Import</button>
      </div>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p class="label">
      The last 40 attempts are kept. Saved ones stay until you delete them.
      Watching a replay never changes your statistics.
    </p>
    <p v-if="rows.length === 0" class="blank">
      {{
        training.recordings.length
          ? "No replay fits these filters."
          : "No replays yet. Practise something and your attempts are recorded on their own."
      }}
    </p>
    <ul v-else>
      <li
        v-for="{ recording, clean, mistakes, best, first } in rows"
        :key="recording.id"
      >
        <button
          type="button"
          class="btn is-icon"
          :aria-label="`Play replay of ${recording.technique.name}`"
          @click="trainer.openReplay(recording)"
        >
          <AppIcon name="play" />
        </button>
        <div class="what">
          <b>{{ recording.technique.name }}</b>
          <span class="label"
            >{{ when(recording.at) }}, {{ recording.side.toUpperCase() }},
            {{ Math.round(recording.speed * 100) }}%, timing
            {{ recording.isTimed ? "on" : "off" }}</span
          >
        </div>
        <div class="how">
          <span
            ><AppIcon name="check" :size="15" class="ok" />{{
              clean
            }}
            clean</span
          >
          <span v-if="mistakes"
            ><AppIcon name="cross" :size="15" class="bad" />{{ mistakes }}
            {{ mistakes === 1 ? "mistake" : "mistakes"
            }}<template v-if="first"
              >, first: {{ MISTAKE_NAMES[first.code] }}</template
            ></span
          >
          <span v-else-if="best" class="muted">{{ BEST_NAMES[best] }}</span>
        </div>
        <div class="row">
          <button
            type="button"
            class="btn is-small"
            :title="`Your hands and the correct hands in ${recording.technique.name}`"
            @click="trainer.openHands(recording)"
          >
            See my hands
          </button>
          <button
            type="button"
            class="btn is-small is-quiet"
            :class="{ 'is-on': recording.isFavourite }"
            :aria-pressed="recording.isFavourite"
            @click="training.toggleFavourite(recording.id)"
          >
            <AppIcon name="star" :size="15" />{{
              recording.isFavourite ? "Saved" : "Save"
            }}
          </button>
          <button
            type="button"
            class="btn is-small is-quiet"
            @click="
              saveFile(
                `replay-${recording.techniqueId}.json`,
                exportRecording(recording),
              )
            "
          >
            Export
          </button>
          <button
            type="button"
            class="btn is-small is-quiet"
            @click="remove(recording)"
          >
            Delete
          </button>
        </div>
      </li>
    </ul>
  </main>
</template>

<style scoped lang="scss">
ul {
  margin-top: 14px;
  border-top: 1px solid var(--line);
}
li {
  display: grid;
  grid-template-columns: auto minmax(180px, 1fr) minmax(180px, 1fr) auto;
  align-items: center;
  gap: 16px;
  padding: 10px 0;
  border-bottom: 1px solid var(--line);
}
.what {
  display: grid;
}
.how {
  display: grid;
  span {
    display: flex;
    align-items: center;
    gap: 6px;
  }
}
.ok {
  color: var(--correct);
}
.bad,
.error {
  color: var(--wrong);
}
.blank {
  padding: 36px 0;
}
@media (max-width: 800px) {
  li {
    grid-template-columns: auto 1fr;
  }
  .how,
  .row {
    grid-column: 2;
  }
}
</style>
