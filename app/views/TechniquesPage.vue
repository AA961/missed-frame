<script setup lang="ts">
import { computed, ref } from "vue";
import { CATEGORIES, CHARACTERS, type CategoryId } from "@/types/technique";
import { summarise } from "@/engine/analytics/analytics";
import { CATEGORY_NAMES, CHARACTER_INFO, PENDING } from "@/techniques/library";
import { useSettings } from "@/stores/settings";
import { useTraining } from "@/stores/training";
import DrillBuilder from "@/components/DrillBuilder.vue";
import TechniqueDetail from "@/components/TechniqueDetail.vue";
import AppIcon from "@/components/ui/AppIcon.vue";

const settings = useSettings();
const training = useTraining();
const { state } = settings;
const search = ref("");
const category = ref<CategoryId | "all">("all");
const selectedId = ref(settings.technique.id);
const editing = ref<{ id: string | null } | null>(null);

const rates = computed(() => {
  const groups = new Map<string, { ok: number; all: number }>();
  for (const item of training.attempts) {
    const group = groups.get(item.techniqueId) ?? { ok: 0, all: 0 };
    group.all++;
    if (item.isOk) group.ok++;
    groups.set(item.techniqueId, group);
  }
  return groups;
});
const words = computed(() =>
  search.value.toLowerCase().split(/\s+/).filter(Boolean),
);
const matches = computed(() =>
  settings.available.filter((item) => {
    if (category.value !== "all" && item.category !== category.value)
      return false;
    const text =
      `${item.name} ${item.abbr} ${CATEGORY_NAMES[item.category]} ${item.purpose}`.toLowerCase();
    return words.value.every((word) => text.includes(word));
  }),
);
const groups = computed(() =>
  CATEGORIES.map((id) => ({
    id,
    name: CATEGORY_NAMES[id],
    items: matches.value.filter((item) => item.category === id),
  })).filter((group) => group.items.length),
);
const selected = computed(
  () =>
    settings.available.find((item) => item.id === selectedId.value) ??
    settings.available[0],
);
const rateOf = (id: string): string => {
  const rate = rates.value.get(id);
  return rate ? `${Math.round((rate.ok / rate.all) * 100)}%` : "";
};
const select = (id: string): void => {
  selectedId.value = id;
  editing.value = null;
};
const total = computed(() => summarise(training.attempts));
</script>

<template>
  <main class="library">
    <aside>
      <h1>Techniques</h1>
      <input
        v-model="search"
        type="search"
        class="field"
        placeholder="Search by name or notation"
        aria-label="Search techniques"
      />
      <div class="filters">
        <select v-model="state.character" class="field" aria-label="Character">
          <option v-for="id in CHARACTERS" :key="id" :value="id">
            {{ CHARACTER_INFO[id].name }}
          </option>
        </select>
        <select v-model="category" class="field" aria-label="Category">
          <option value="all">Everything</option>
          <option v-for="id in CATEGORIES" :key="id" :value="id">
            {{ CATEGORY_NAMES[id] }}
          </option>
        </select>
      </div>
      <button type="button" class="btn" @click="editing = { id: null }">
        <AppIcon name="plus" :size="15" />Build your own drill
      </button>
      <p v-if="groups.length === 0" class="muted">
        Nothing matches. Try another word or category.
      </p>
      <section v-for="group in groups" :key="group.id">
        <h2>{{ group.name }}</h2>
        <button
          v-for="item in group.items"
          :key="item.id"
          type="button"
          class="item"
          :aria-current="
            !editing && selected?.id === item.id ? 'true' : undefined
          "
          @click="select(item.id)"
        >
          <span
            >{{ item.name }}<small>{{ item.abbr }}</small></span
          >
          <span class="level" :title="`Difficulty ${item.difficulty} of 5`"
            ><i
              v-for="dot in 5"
              :key="dot"
              :class="{ 'is-on': dot <= item.difficulty }"
          /></span>
          <span class="num rate">{{ rateOf(item.id) }}</span>
        </button>
      </section>
      <details>
        <summary>Waiting for a second source ({{ PENDING.length }})</summary>
        <dl>
          <template v-for="item in PENDING" :key="item.name"
            ><dt>{{ item.name }}</dt>
            <dd class="muted">{{ item.reason }}</dd></template
          >
        </dl>
      </details>
      <p class="label">
        {{ total.attempts }} attempts recorded in this browser.
      </p>
    </aside>
    <div class="pane">
      <DrillBuilder
        v-if="editing"
        :key="editing.id ?? 'new'"
        :drill-id="editing.id"
        @saved="select($event)"
        @closed="editing = null"
      />
      <TechniqueDetail
        v-else-if="selected"
        :key="selected.id"
        :technique="selected"
        @edit="editing = { id: selected.id }"
      />
    </div>
  </main>
</template>

<style scoped lang="scss">
.library {
  display: grid;
  grid-template-columns: 372px minmax(0, 1fr);
  height: 100%;
}
aside {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
  align-content: start;
  overflow-y: auto;
  padding: 18px 16px 40px;
  border-right: 1px solid var(--line);
  background: var(--surface);
}
.filters {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
section {
  display: grid;
}
h2 {
  margin: 8px 0 4px;
  font-size: 16px;
  color: var(--muted);
}
.item {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto 42px;
  align-items: center;
  gap: 10px;
  padding: 7px 10px;
  border: 0;
  border-bottom: 1px solid var(--line);
  background: none;
  text-align: left;
  &:hover {
    background: var(--raised);
  }
  &[aria-current] {
    background: var(--raised);
    box-shadow: inset 3px 0 0 var(--accent);
  }
  small {
    display: block;
    font: 500 14px/1.3 var(--condensed);
    color: var(--muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}
.level {
  display: flex;
  gap: 3px;
  i {
    width: 5px;
    height: 12px;
    border-radius: 1px;
    background: var(--line-strong);
    &.is-on {
      background: var(--text);
    }
  }
}
.rate {
  text-align: right;
  color: var(--muted);
  font-size: 14px;
}
.pane {
  overflow-y: auto;
  padding: 22px 28px 60px;
  > * {
    max-width: 840px;
  }
}
summary {
  cursor: pointer;
  padding: 6px 0;
}
dt {
  font-weight: 500;
  margin-top: 8px;
}
dd {
  font-size: 14px;
}
@media (max-width: 900px) {
  .library {
    grid-template-columns: minmax(0, 1fr);
    height: auto;
  }
  aside {
    border-right: 0;
    border-bottom: 1px solid var(--line);
    max-height: 60vh;
  }
  .pane {
    padding: 18px 16px 48px;
  }
}
</style>
