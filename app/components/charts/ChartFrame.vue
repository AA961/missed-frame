<script setup lang="ts">
import { ref } from "vue";

const { title, note, columns, rows } = defineProps<{
  title: string;
  note?: string;
  columns: string[];
  rows: (string | number)[][];
}>();
const isTable = ref(false);
</script>

<template>
  <figure>
    <figcaption>
      <div>
        <h3>{{ title }}</h3>
        <p v-if="note" class="label">{{ note }}</p>
      </div>
      <button
        v-if="rows.length"
        type="button"
        class="btn is-small is-quiet"
        :aria-pressed="isTable"
        @click="isTable = !isTable"
      >
        {{ isTable ? "Chart" : "Table" }}
      </button>
    </figcaption>
    <p v-if="rows.length === 0" class="muted empty">
      Nothing to show for these filters yet.
    </p>
    <div v-else-if="isTable" class="table-wrap">
      <table>
        <thead>
          <tr>
            <th v-for="column in columns" :key="column">{{ column }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, index) in rows" :key="index">
            <td v-for="(cell, at) in row" :key="at" class="num">{{ cell }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <slot v-else />
  </figure>
</template>

<style scoped lang="scss">
figure {
  min-width: 0;
  padding-top: 14px;
  border-top: 1px solid var(--line);
}
figcaption {
  display: flex;
  justify-content: space-between;
  align-items: start;
  gap: 12px;
  margin-bottom: 10px;
  min-height: 34px;
}
.empty {
  padding: 20px 0;
}
.table-wrap {
  max-height: 260px;
  overflow: auto;
}
</style>
