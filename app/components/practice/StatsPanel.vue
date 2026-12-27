<script setup lang="ts">
import { computed } from "vue";
import {
  filterAttempts,
  median,
  summarise,
} from "@/engine/analytics/analytics";
import { FRAME_MS } from "@/engine/timing/constants";
import { MISTAKE_NAMES } from "@/engine/coaching/explain";
import { backdashEfficiency } from "@/engine/recognition/sequenceRunner";
import { useTrainer } from "@/composables/useTrainer";
import { useSettings } from "@/stores/settings";
import { useTraining } from "@/stores/training";

const trainer = useTrainer();
const settings = useSettings();
const training = useTraining();
const { state } = settings;

const percent = (value: number | null): string =>
  value === null ? "None yet" : `${Math.round(value * 100)}%`;
const session = computed(() => {
  void trainer.version.value;
  const current = trainer.session.value;
  const clean = current.results.filter((item) => item.isOk);
  return {
    attempts: current.attempts,
    successes: current.successes,
    accuracy: current.accuracy,
    best: current.bestStreak,
    rhythm: median(
      clean.map((item) => item.frames).filter((value) => value > 0),
    ),
    laps: current.laps,
  };
});
const efficiency = computed(() => {
  void trainer.version.value;
  const reps = trainer.session.value.results
    .slice(-10)
    .filter((item) => item.isOk && item.distance);
  if (reps.length < 3) return null;
  const metres = reps.reduce((sum, item) => sum + (item.distance ?? 0), 0);
  const seconds =
    (reps.reduce((sum, item) => sum + item.frames, 0) * FRAME_MS) / 1000;
  return {
    speed: metres / seconds,
    share: backdashEfficiency(metres, seconds),
  };
});
const slices = computed(
  () => (
    void trainer.version.value,
    trainer.endurance.value?.isOver ? trainer.endurance.value.summary : null
  ),
);
const allTime = computed(() =>
  (["p1", "p2"] as const).map((side) => ({
    side,
    ...summarise(
      filterAttempts(training.attempts, {
        techniqueId: settings.technique.id,
        side,
      }),
    ),
  })),
);
const recentMistakes = computed(() => {
  void trainer.version.value;
  return trainer.session.value.results
    .filter((item) => item.mistake)
    .slice(-5)
    .reverse();
});
</script>

<template>
  <section class="stats" aria-label="Session statistics">
    <dl>
      <div>
        <dt>Attempts</dt>
        <dd>{{ session.successes }} clean of {{ session.attempts }}</dd>
      </div>
      <div>
        <dt>Accuracy</dt>
        <dd>{{ percent(session.accuracy) }}</dd>
      </div>
      <div>
        <dt>Best streak</dt>
        <dd>{{ session.best }}</dd>
      </div>
      <div v-if="session.rhythm !== null">
        <dt>Usual rep</dt>
        <dd>{{ session.rhythm }} frames</dd>
      </div>
      <div v-if="efficiency">
        <dt>Backdash speed</dt>
        <dd>
          {{ efficiency.speed.toFixed(2) }} m/s,
          {{ Math.round(efficiency.share * 100) }}% of very fast
        </dd>
      </div>
      <div v-if="state.stageMode === 'wallToWall'">
        <dt>Laps</dt>
        <dd>{{ session.laps }}</dd>
      </div>
    </dl>
    <template v-if="slices">
      <h4>From start to end of the set</h4>
      <table>
        <thead>
          <tr>
            <th>Part</th>
            <th>Clean</th>
            <th>Usual rep</th>
            <th>Spread</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(slice, index) in slices" :key="index">
            <td>{{ index + 1 }}</td>
            <td class="num">{{ slice.clean }} of {{ slice.attempts }}</td>
            <td class="num">
              {{
                slice.medianFrames === null ? "none" : `${slice.medianFrames}f`
              }}
            </td>
            <td class="num">
              {{
                slice.spread === null ? "none" : `${slice.spread.toFixed(1)}f`
              }}
            </td>
          </tr>
        </tbody>
      </table>
    </template>
    <h4>{{ settings.technique.name }}, all time</h4>
    <table>
      <thead>
        <tr>
          <th>Side</th>
          <th>Clean</th>
          <th>Rate</th>
          <th>Streak</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in allTime" :key="row.side">
          <td>{{ row.side.toUpperCase() }}</td>
          <td class="num">{{ row.successes }} of {{ row.attempts }}</td>
          <td class="num">{{ percent(row.accuracy) }}</td>
          <td class="num">{{ row.bestStreak }}</td>
        </tr>
      </tbody>
    </table>
    <template v-if="recentMistakes.length">
      <h4>Last mistakes</h4>
      <ul>
        <li v-for="(item, index) in recentMistakes" :key="index">
          <button
            type="button"
            class="link"
            @click="trainer.practiseMistake(item)"
          >
            {{ item.mistake && MISTAKE_NAMES[item.mistake.code] }}
          </button>
        </li>
      </ul>
    </template>
  </section>
</template>

<style scoped lang="scss">
.stats {
  display: grid;
  gap: 10px;
  align-content: start;
}
dl div {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 4px 0;
  border-bottom: 1px solid var(--line);
}
dt {
  color: var(--muted);
}
dd {
  text-align: right;
}
.link {
  border: 0;
  background: none;
  padding: 3px 0;
  text-align: left;
  text-decoration: underline;
  text-decoration-color: var(--line-strong);
  text-underline-offset: 3px;
  &:hover {
    color: var(--accent);
  }
}
</style>
