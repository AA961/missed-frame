<script setup lang="ts">
import type { SequenceCell } from "@/engine/execution/sequence";
import { shortFinger } from "@/engine/execution/sequence";
import { FINGER_COLORS } from "@/engine/hands/fingerAssignment";
import { nameOf, type FingerId } from "@/engine/hands/rig";

/** Keys, fingers and directions of one round, always in step with the hands. */
const { cells, active, isLever } = defineProps<{
  cells: readonly SequenceCell[];
  active: number;
  isLever: boolean;
}>();
const emit = defineEmits<{ pick: [index: number] }>();
const colorOf = (finger: FingerId | null): string =>
  finger ? FINGER_COLORS[nameOf(finger)] : "var(--muted)";
</script>

<template>
  <div class="rows" :style="{ '--count': cells.length }">
    <div class="names" aria-hidden="true">
      <span>{{ isLever ? "Move" : "Press" }}</span><span>Finger</span
      ><span>Game reads</span>
    </div>
    <ol>
      <li
        v-for="(cell, index) in cells"
        :key="index"
        :class="{
          'is-now': index === active,
          'is-loop': cell.isLoop,
          'is-first': cell.isLoop && !cells[index - 1]?.isLoop,
        }"
      >
        <button
          type="button"
          :aria-label="cell.sentence"
          :title="cell.sentence"
          @click="emit('pick', index)"
        >
          <span class="keys">
            <template v-if="cell.keys.length"
              ><b
                v-for="key in cell.keys"
                :key="key.text"
                :style="{ '--tone': colorOf(key.finger) }"
                >{{ key.text }}<small v-if="key.isHeld">hold</small></b
              ></template
            >
            <i v-else>{{
              cell.lifted.length ? `lift ${cell.lifted.join(" ")}` : "·"
            }}</i>
          </span>
          <span class="fingers">{{
            [
              ...new Set(
                cell.keys.map((key) => shortFinger(key.finger, isLever)),
              ),
            ].join(" + ") || "·"
          }}</span>
          <span class="reads"
            >{{ cell.arrow
            }}<template v-if="cell.attacks"> {{ cell.attacks }}</template></span
          >
        </button>
      </li>
    </ol>
  </div>
</template>

<style scoped lang="scss">
.rows {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 10px;
  padding: 6px 14px;
  background: var(--surface);
}
.names {
  display: grid;
  grid-template-rows: 30px 20px 26px;
  align-items: center;
  color: var(--muted);
  font: 500 14px/1 var(--condensed);
}
ol {
  display: flex;
  min-width: 0;
  overflow-x: auto;
  scrollbar-width: thin;
}
li {
  flex: 0 1 92px;
  min-width: 58px;
  &.is-first {
    margin-left: 8px;
    border-left: 2px solid var(--line-strong);
    padding-left: 8px;
    flex-basis: 100px;
  }
}
button {
  display: grid;
  grid-template-rows: 30px 20px 26px;
  align-items: center;
  justify-items: center;
  width: 100%;
  padding: 0 4px;
  border: 0;
  border-radius: var(--radius);
  background: none;
  font-family: var(--condensed);
  &:hover {
    background: var(--raised);
  }
}
.keys {
  display: flex;
  gap: 4px;
  font-size: 19px;
  line-height: 1;
  white-space: nowrap;
  b {
    padding: 3px 9px;
    border-radius: 3px;
    background: color-mix(in srgb, var(--tone) 24%, transparent);
    box-shadow: inset 0 -2px 0 var(--tone);
    font-weight: 700;
  }
  small {
    margin-left: 5px;
    font: 500 13px/1 var(--condensed);
    color: var(--muted);
  }
  i {
    font: 500 14px/1 var(--condensed);
    color: var(--muted);
  }
}
.fingers {
  font-size: 14px;
  font-weight: 600;
  color: var(--muted);
  white-space: nowrap;
}
.reads {
  font-size: 18px;
  font-weight: 700;
  white-space: nowrap;
}
.is-now button {
  background: var(--raised);
  box-shadow: inset 0 0 0 1.5px var(--accent);
  .fingers {
    color: var(--text);
  }
  .keys b {
    background: var(--tone);
    color: #11161a;
    box-shadow: none;
    small {
      color: #11161a;
    }
  }
}
</style>
