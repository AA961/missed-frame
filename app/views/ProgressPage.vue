<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { REL_INPUTS } from "@/types/input";
import { CHARACTERS } from "@/types/technique";
import type { AttemptRecord, MistakeCode, SpeedClass } from "@/types/result";
import type { Side } from "@/types/input";
import {
  byDay,
  drillFor,
  filterAttempts,
  median,
  mistakeCounts,
  summarise,
  syncHistogram,
} from "@/engine/analytics/analytics";
import { MISTAKE_NAMES } from "@/engine/coaching/explain";
import { toAbsolute } from "@/engine/input/bindings";
import { CHARACTER_INFO } from "@/techniques/library";
import type { ModeId } from "@/techniques/modes";
import { useTrainer } from "@/composables/useTrainer";
import { useSettings } from "@/stores/settings";
import { useTraining } from "@/stores/training";
import BarList from "@/components/charts/BarList.vue";
import ChartFrame from "@/components/charts/ChartFrame.vue";
import ColumnChart from "@/components/charts/ColumnChart.vue";
import FullKeyboard, { type CodeView } from "@/components/FullKeyboard.vue";

const trainer = useTrainer();
const settings = useSettings();
const training = useTraining();

const filter = reactive<{
  days: number;
  techniqueId: string;
  character: string;
  side: Side | "";
  speedClass: SpeedClass | "";
}>({ days: 14, techniqueId: "", character: "", side: "", speedClass: "" });
const now = ref(Date.now());
const DAY_MS = 86_400_000;
const startOfToday = computed(() => new Date(now.value).setHours(0, 0, 0, 0));
const since = computed(() =>
  filter.days === 0 ? 0 : startOfToday.value - (filter.days - 1) * DAY_MS,
);

const attempts = computed(() =>
  filterAttempts(training.attempts, {
    techniqueId: filter.techniqueId || undefined,
    character: filter.character || undefined,
    side: filter.side || undefined,
    speedClass: filter.speedClass || undefined,
    since: since.value,
  }),
);
const usedTechniques = computed(() =>
  [...new Set(training.attempts.map((item) => item.techniqueId))]
    .map((id) => ({ id, name: settings.nameOf(id) }))
    .sort((a, b) => a.name.localeCompare(b.name)),
);
const summary = computed(() => summarise(attempts.value));
const dayCount = computed(() => {
  if (filter.days) return filter.days;
  const first = training.attempts[0]?.at ?? now.value;
  return Math.min(90, Math.max(7, Math.ceil((now.value - first) / DAY_MS) + 1));
});
const days = computed(() =>
  byDay(attempts.value, training.practice, dayCount.value, now.value),
);
const seconds = computed(() =>
  days.value.reduce((sum, day) => sum + day.seconds, 0),
);

const percent = (value: number): string => `${Math.round(value * 100)}%`;
const minutes = (value: number): string => `${Math.round(value)} min`;
const frames = (value: number | null): string =>
  value === null ? "None yet" : `${Math.round(value * 10) / 10}f`;
const shortDay = (day: string): string =>
  new Date(`${day}T12:00`).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });

const accuracyPoints = computed(() =>
  days.value.map((day) => ({
    label: shortDay(day.day),
    value: day.attempts ? day.accuracy : Number.NaN,
    title: `${shortDay(day.day)}, ${day.attempts} attempts`,
  })),
);
const timePoints = computed(() =>
  days.value.map((day) => ({
    label: shortDay(day.day),
    value: day.seconds / 60,
    title: shortDay(day.day),
  })),
);
const histogram = computed(() => syncHistogram(attempts.value));
const hasSync = computed(() => histogram.value.some((bin) => bin.count > 0));
const syncName = (value: number): string =>
  value === 0
    ? "Same frame"
    : `${Math.abs(value)}${Math.abs(value) === 6 ? " or more" : ""} ${Math.abs(value) === 1 ? "frame" : "frames"} ${value < 0 ? "early" : "late"}`;
const syncPoints = computed(() =>
  histogram.value.map((bin) => ({
    label: bin.sync > 0 ? `+${bin.sync}` : String(bin.sync),
    value: bin.count,
    title: syncName(bin.sync),
    isMarked: bin.sync === 0,
  })),
);

const mistakes = computed(() => mistakeCounts(attempts.value));
const mistakeRows = computed(() =>
  mistakes.value.slice(0, 8).map((item) => ({
    id: item.code,
    name: MISTAKE_NAMES[item.code],
    value: item.count,
    words: `${item.count}, ${percent(item.share)}`,
    action: "Drill it",
  })),
);
const practise = (code: string): void => {
  const examples = attempts.value.filter((item) => item.code === code);
  const latest = examples[examples.length - 1];
  if (!latest) return;
  const action = drillFor(code as MistakeCode, latest.techniqueId);
  trainer.loadTechnique(action.techniqueId, {
    mode: action.mode as ModeId,
    isTimed: action.isTimed,
    speed: action.speed,
  });
};

const sideRows = computed(() => {
  const ids = [...new Set(attempts.value.map((item) => item.techniqueId))];
  return ids
    .map((id) => {
      const rate = (side: Side): { value: number; words: string } => {
        const { accuracy, attempts: count } = summarise(
          filterAttempts(attempts.value, { techniqueId: id, side }),
        );
        return {
          value: accuracy ?? 0,
          words:
            accuracy === null ? "none" : `${percent(accuracy)} of ${count}`,
        };
      };
      const p1 = rate("p1");
      return {
        id,
        name: settings.nameOf(id),
        value: p1.value,
        words: p1.words,
        other: rate("p2"),
        total: attempts.value.filter((item) => item.techniqueId === id).length,
      };
    })
    .sort((a, b) => b.total - a.total)
    .slice(0, 8);
});

const electric = computed(() => {
  const items = attempts.value.filter(
    (item) => item.sync !== undefined && item.speedClass !== "untimed",
  );
  if (items.length === 0) return null;
  const same = items.filter((item) => item.sync === 0).length;
  const perfectTries = items.filter((item) => item.techniqueId === "pewgf");
  return {
    rate: same / items.length,
    count: items.length,
    perfect: perfectTries.length
      ? perfectTries.filter((item) => item.verdict === "perfectElectric")
          .length / perfectTries.length
      : null,
  };
});
const kbd = computed(() => {
  const items = attempts.value.filter(
    (item) => item.isOk && item.cancelFrame !== undefined,
  );
  return items.length
    ? {
        cancel: median(items.map((item) => item.cancelFrame ?? 0)),
        count: items.length,
      }
    : null;
});

const heat = computed(() => {
  const counts = REL_INPUTS.flatMap((input) =>
    (["p1", "p2"] as const).map((side) => ({
      codes: settings.bindings[toAbsolute(input, side)],
      count: attempts.value.filter(
        (item) => item.input === input && item.side === side,
      ).length,
    })),
  );
  const totals = new Map<string, number>();
  for (const { codes, count } of counts)
    if (codes[0]) totals.set(codes[0], (totals.get(codes[0]) ?? 0) + count);
  const top = Math.max(1, ...totals.values());
  return {
    views: Object.fromEntries(
      [...totals].map(([code, count]) => [
        code,
        {
          state: count ? "heat" : "bound",
          text: `${count} mistakes`,
          share: count / top,
        } as CodeView,
      ]),
    ),
    rows: [...totals]
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1]),
  };
});
const heatWords = computed(() =>
  heat.value.rows.map(
    ([code, count]) =>
      [code.replace(/^Key|^Digit/, ""), count] as (string | number)[],
  ),
);

const speedRows = computed(() =>
  (["untimed", "slow", "full"] as const).map((speedClass) => ({
    speedClass,
    ...summarise(filterAttempts(attempts.value, { speedClass })),
  })),
);
const SPEED_NAMES: Record<SpeedClass, string> = {
  untimed: "Timing off",
  slow: "Timing on, slowed down",
  full: "Timing on, full speed",
};

const SESSION_GAP_MS = 20 * 60_000;
const sessions = computed(() => {
  const list: AttemptRecord[][] = [];
  for (const item of attempts.value) {
    const last = list[list.length - 1];
    if (last && item.at - last[last.length - 1].at < SESSION_GAP_MS)
      last.push(item);
    else list.push([item]);
  }
  return list
    .slice(-12)
    .reverse()
    .map((items) => ({
      at: items[0].at,
      length: Math.max(
        1,
        Math.round((items[items.length - 1].at - items[0].at) / 60_000),
      ),
      ...summarise(items),
      names: [...new Set(items.map((item) => item.techniqueId))]
        .map(settings.nameOf)
        .slice(0, 4)
        .join(", "),
    }));
});
const bests = computed(() =>
  Object.entries(settings.state.bests)
    .filter(([key, value]) => key.startsWith("streak/") && value > 1)
    .map(([key, value]) => {
      const [, id, side, speedClass] = key.split("/");
      return {
        key,
        name: settings.nameOf(id),
        side: side.toUpperCase(),
        speed: SPEED_NAMES[speedClass as SpeedClass],
        value,
      };
    })
    .sort((a, b) => b.value - a.value)
    .slice(0, 10),
);
</script>

<template>
  <main class="page">
    <div class="page-head">
      <h1>Analytics</h1>
      <div class="row">
        <select v-model.number="filter.days" class="field" aria-label="Period">
          <option :value="1">Today</option>
          <option :value="7">7 days</option>
          <option :value="14">14 days</option>
          <option :value="30">30 days</option>
          <option :value="0">All time</option>
        </select>
        <select
          v-model="filter.techniqueId"
          class="field"
          aria-label="Technique"
        >
          <option value="">All techniques</option>
          <option
            v-for="item in usedTechniques"
            :key="item.id"
            :value="item.id"
          >
            {{ item.name }}
          </option>
        </select>
        <select v-model="filter.character" class="field" aria-label="Character">
          <option value="">All characters</option>
          <option v-for="id in CHARACTERS" :key="id" :value="id">
            {{ CHARACTER_INFO[id].name }}
          </option>
        </select>
        <select v-model="filter.side" class="field" aria-label="Side">
          <option value="">Both sides</option>
          <option value="p1">P1</option>
          <option value="p2">P2</option>
        </select>
        <select v-model="filter.speedClass" class="field" aria-label="Timing">
          <option value="">Any timing</option>
          <option v-for="(name, id) in SPEED_NAMES" :key="id" :value="id">
            {{ name }}
          </option>
        </select>
      </div>
    </div>

    <section v-if="training.attempts.length === 0" class="blank">
      <h2>No attempts yet</h2>
      <p class="muted">
        Everything on this page comes from your own reps. Do a few and come
        back.
      </p>
      <button
        type="button"
        class="btn is-primary"
        @click="trainer.page.value = 'practice'"
      >
        Go to practice
      </button>
    </section>
    <template v-else>
      <dl class="tiles">
        <div>
          <dt>Clean reps</dt>
          <dd>{{ summary.successes }}</dd>
          <dd class="label">of {{ summary.attempts }} attempts</dd>
        </div>
        <div>
          <dt>Accuracy</dt>
          <dd>
            {{
              summary.accuracy === null ? "None yet" : percent(summary.accuracy)
            }}
          </dd>
          <dd class="label">for these filters</dd>
        </div>
        <div>
          <dt>Best streak</dt>
          <dd>{{ summary.bestStreak }}</dd>
          <dd class="label">in a row</dd>
        </div>
        <div>
          <dt>Time practised</dt>
          <dd>{{ minutes(seconds / 60) }}</dd>
          <dd class="label">all techniques</dd>
        </div>
        <div v-if="electric">
          <dt>Electric rate</dt>
          <dd>{{ percent(electric.rate) }}</dd>
          <dd class="label">
            {{ electric.count }} timed tries{{
              electric.perfect === null
                ? ""
                : `, perfect ${percent(electric.perfect)}`
            }}
          </dd>
        </div>
        <div v-if="kbd">
          <dt>Usual backdash cancel</dt>
          <dd>Frame {{ kbd.cancel }}</dd>
          <dd class="label">target 11 to 13</dd>
        </div>
        <div v-if="filter.techniqueId">
          <dt>Usual rep length</dt>
          <dd>{{ frames(summary.medianFrames) }}</dd>
          <dd class="label">
            fastest {{ frames(summary.fastestFrames) }}, average
            {{ frames(summary.averageFrames) }}, spread
            {{ frames(summary.spread) }}
          </dd>
        </div>
      </dl>

      <div class="charts">
        <ChartFrame
          title="Accuracy by day"
          :columns="['Day', 'Attempts', 'Accuracy']"
          :rows="
            days
              .filter((day) => day.attempts)
              .map((day) => [
                shortDay(day.day),
                day.attempts,
                percent(day.accuracy),
              ])
          "
          ><ColumnChart
            :points="accuracyPoints"
            :format="percent"
            :max="1"
            is-line
        /></ChartFrame>
        <ChartFrame
          title="Practice time by day"
          note="Minutes with your hands on the keys"
          :columns="['Day', 'Minutes']"
          :rows="
            days
              .filter((day) => day.seconds)
              .map((day) => [shortDay(day.day), Math.round(day.seconds / 60)])
          "
          ><ColumnChart
            :points="timePoints"
            :format="(value) => `${Math.round(value * 10) / 10}`"
        /></ChartFrame>
        <ChartFrame
          v-if="hasSync"
          title="Punch timing"
          note="Frames between down-forward and the button. Zero is the electric."
          :columns="['Timing', 'Tries']"
          :rows="histogram.map((bin) => [syncName(bin.sync), bin.count])"
          ><ColumnChart :points="syncPoints"
        /></ChartFrame>
        <ChartFrame
          title="Mistakes"
          note="What went wrong most often"
          :columns="['Mistake', 'Count', 'Share']"
          :rows="
            mistakes.map((item) => [
              MISTAKE_NAMES[item.code],
              item.count,
              percent(item.share),
            ])
          "
          ><BarList
            :rows="mistakeRows"
            :max="mistakes[0]?.count ?? 1"
            @pick="practise"
        /></ChartFrame>
        <ChartFrame
          title="P1 against P2"
          note="Accuracy on each side"
          :columns="['Technique', 'P1', 'P2']"
          :rows="sideRows.map((row) => [row.name, row.words, row.other.words])"
          ><BarList :rows="sideRows" :max="1" :legend="['P1', 'P2']"
        /></ChartFrame>
        <ChartFrame
          title="Keys that cause mistakes"
          note="The brighter the key, the more mistakes it was part of. Shown on your current bindings."
          :columns="['Key', 'Mistakes']"
          :rows="heatWords"
          ><FullKeyboard :views="heat.views"
        /></ChartFrame>
      </div>

      <div class="tables">
        <section>
          <h2>By timing setting</h2>
          <p class="label">Slowed practice is kept apart from full speed.</p>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Setting</th>
                  <th>Clean</th>
                  <th>Rate</th>
                  <th>Best streak</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in speedRows" :key="row.speedClass">
                  <td>{{ SPEED_NAMES[row.speedClass] }}</td>
                  <td class="num">{{ row.successes }} of {{ row.attempts }}</td>
                  <td class="num">
                    {{
                      row.accuracy === null ? "None yet" : percent(row.accuracy)
                    }}
                  </td>
                  <td class="num">{{ row.bestStreak }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
        <section v-if="bests.length">
          <h2>Personal bests</h2>
          <p class="label">Longest clean streaks, per side and timing.</p>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Technique</th>
                  <th>Side</th>
                  <th>Setting</th>
                  <th>Streak</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in bests" :key="row.key">
                  <td>{{ row.name }}</td>
                  <td>{{ row.side }}</td>
                  <td>{{ row.speed }}</td>
                  <td class="num">{{ row.value }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
        <section class="wide">
          <h2>Sessions</h2>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Started</th>
                  <th>Length</th>
                  <th>Clean</th>
                  <th>Rate</th>
                  <th>Techniques</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in sessions" :key="row.at">
                  <td>
                    {{
                      new Date(row.at).toLocaleString(undefined, {
                        day: "numeric",
                        month: "short",
                        hour: "numeric",
                        minute: "2-digit",
                      })
                    }}
                  </td>
                  <td class="num">{{ row.length }} min</td>
                  <td class="num">{{ row.successes }} of {{ row.attempts }}</td>
                  <td class="num">{{ percent(row.accuracy ?? 0) }}</td>
                  <td>{{ row.names }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </template>
  </main>
</template>

<style scoped lang="scss">
.tiles {
  display: flex;
  flex-wrap: wrap;
  gap: 18px 44px;
  padding: 4px 0 22px;
  dt {
    color: var(--muted);
  }
  dd:not(.label) {
    font: 600 32px/1.15 var(--body);
  }
}
.charts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 460px), 1fr));
  gap: 26px 44px;
}
.tables {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 460px), 1fr));
  gap: 30px 44px;
  margin-top: 36px;
}
.wide {
  grid-column: 1 / -1;
}
h2 {
  font-size: 20px;
}
.blank {
  display: grid;
  justify-items: start;
  gap: 12px;
  padding: 40px 0;
}
</style>
