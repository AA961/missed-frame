<script setup lang="ts">
export interface BarRow {
  id: string;
  name: string;
  value: number;
  words: string;
  /** A second value beside the first, for a two-sided comparison. */
  other?: { value: number; words: string };
  action?: string;
}
const { rows, max, legend } = defineProps<{
  rows: BarRow[];
  max: number;
  legend?: [string, string];
}>();
const emit = defineEmits<{ pick: [id: string] }>();
const size = (value: number): string =>
  `${Math.max(0, Math.min(100, (value / max) * 100))}%`;
</script>

<template>
  <div>
    <p v-if="legend" class="legend label">
      <i class="one" />{{ legend[0] }} <i class="two" />{{ legend[1] }}
    </p>
    <ul>
      <li v-for="row in rows" :key="row.id">
        <span class="name">{{ row.name }}</span>
        <span class="bars">
          <span class="bar" :title="`${row.name}: ${row.words}`"
            ><i class="one" :style="{ width: size(row.value) }" /><b
              class="num"
              >{{ row.words }}</b
            ></span
          >
          <span
            v-if="row.other"
            class="bar"
            :title="`${row.name}: ${row.other.words}`"
            ><i class="two" :style="{ width: size(row.other.value) }" /><b
              class="num"
              >{{ row.other.words }}</b
            ></span
          >
        </span>
        <button
          v-if="row.action"
          type="button"
          class="btn is-small"
          @click="emit('pick', row.id)"
        >
          {{ row.action }}
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped lang="scss">
ul {
  display: grid;
  gap: 9px;
}
li {
  display: grid;
  grid-template-columns: minmax(90px, 170px) minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
}
.name {
  line-height: 1.3;
}
.bars {
  display: grid;
  gap: 2px;
}
.bar {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding-right: 64px;
}
i {
  height: 14px;
  min-width: 2px;
  border-radius: 0 4px 4px 0;
}
b {
  flex: none;
  margin-right: -64px;
  font: 600 14px/1 var(--condensed);
  white-space: nowrap;
}
.one {
  background: var(--series-1);
}
.two {
  background: var(--series-2);
}
.legend {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-bottom: 9px;
  i {
    display: inline-block;
    width: 12px;
    height: 12px;
    border-radius: 2px;
  }
  i + i,
  .two {
    margin-left: 0;
  }
  .two {
    margin-left: 10px;
  }
}
</style>
