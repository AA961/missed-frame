<script setup lang="ts">
import { computed } from "vue";
import {
  filterAttempts,
  mistakeCounts,
  summarise,
} from "@/engine/analytics/analytics";
import { MISTAKE_NAMES } from "@/engine/coaching/explain";
import { useTraining } from "@/stores/training";

/** The player's own results with one technique. They come from this browser and are never part of a page from the server. */
const { techniqueId } = defineProps<{ techniqueId: string }>();
const training = useTraining();
const mine = computed(() =>
  training.attempts.filter((item) => item.techniqueId === techniqueId),
);
const stats = computed(() =>
  (["p1", "p2"] as const).map((side) => ({
    side,
    ...summarise(filterAttempts(mine.value, { side })),
  })),
);
const topMistakes = computed(() => mistakeCounts(mine.value).slice(0, 3));
</script>

<template>
  <p v-if="mine.length === 0" class="muted">No attempts yet.</p>
  <template v-else>
    <table>
      <thead>
        <tr>
          <th>Side</th>
          <th>Clean</th>
          <th>Rate</th>
          <th>Best streak</th>
          <th>Usual length</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="item in stats" :key="item.side">
          <td>{{ item.side.toUpperCase() }}</td>
          <td class="num">{{ item.successes }} of {{ item.attempts }}</td>
          <td class="num">
            {{
              item.accuracy === null
                ? "None yet"
                : `${Math.round(item.accuracy * 100)}%`
            }}
          </td>
          <td class="num">{{ item.bestStreak }}</td>
          <td class="num">
            {{
              item.medianFrames === null ? "None yet" : `${item.medianFrames}f`
            }}
          </td>
        </tr>
      </tbody>
    </table>
    <p v-if="topMistakes.length" class="label">
      Most often:
      {{
        topMistakes
          .map((item) => `${MISTAKE_NAMES[item.code]} (${item.count})`)
          .join(", ")
      }}
    </p>
  </template>
</template>
