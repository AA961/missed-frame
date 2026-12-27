<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, watch } from "vue";
import type { RelInput } from "@/types/input";
import { DIRECTION_BITS, isAttack } from "@/types/input";
import { capOf } from "@/landing/demo";
import {
  SAMPLE_PUNCH_FRAME,
  TARGET_FRAME,
  sampleExample,
  targetExample,
} from "@/landing/fixtures";
import { useLanding } from "@/landing/landing";
import { attacksOf, cellsOf, makeTake, type FrameCell } from "@/landing/take";
import { usePlayhead } from "@/landing/usePlayhead";
import { techniqueById } from "@/techniques/library";
import KeyCap from "./KeyCap.vue";
import LandingLink from "./LandingLink.vue";
import TransportBar from "./TransportBar.vue";

/** The example with the mistake, frame by frame. Every number here comes from the recognition of the trainer. */
const { side, bindings, labels, loop, isStill, mistakeCalls, practiceLink } =
  useLanding();
const FIRST = 8;
const LAST = 15;
const frames = Array.from(
  { length: LAST - FIRST + 1 },
  (_, index) => FIRST + index,
);
const electric = techniqueById("ewgf")!;

const target = computed(() =>
  makeTake("target", targetExample(bindings.value, side.value)),
);
const sample = computed(() =>
  makeTake("sample", sampleExample(bindings.value, side.value)),
);
const mistake = computed(() => sample.value.replay.mistakes[0].mistake);
const late = computed(() => mistake.value.deltaFrames ?? 0);
const lateMs = computed(() => (mistake.value.deltaMs ?? 0).toFixed(1));

interface Mark {
  /** A fresh press, a key that stays down, neutral, or nothing worth a mark. */
  kind: "press" | "held" | "neutral" | "none";
  text: string;
  name: string;
}
const NONE: Mark = { kind: "none", text: "", name: "" };
const isMove = (input: RelInput): boolean => !isAttack(input);
const directionIn = (cell: FrameCell): Mark => {
  const cap = capOf(cell.mask & DIRECTION_BITS, side.value);
  if (cell.pressed.some(isMove))
    return { kind: "press", text: cap.arrow, name: `new ${cap.name}` };
  if (cell.released.some(isMove) && !(cell.mask & DIRECTION_BITS))
    return {
      kind: "neutral",
      text: "N",
      name: "neutral, every direction let go",
    };
  return cell.mask & DIRECTION_BITS
    ? { kind: "held", text: "", name: `${cap.name} still held` }
    : NONE;
};
const punchIn = (cell: FrameCell): Mark => {
  if (cell.pressed.some(isAttack))
    return { kind: "press", text: "2", name: "new right punch" };
  return attacksOf(cell.mask).length
    ? { kind: "held", text: "", name: "right punch still held" }
    : NONE;
};
const rows = computed(() =>
  (
    [
      ["Target", target.value],
      ["Attempt", sample.value],
    ] as const
  ).map(([name, take]) => {
    const cells = cellsOf(take);
    return {
      name,
      isTry: take.kind !== "target",
      cells: frames.map((frame) => ({
        frame,
        move: directionIn(cells[frame]),
        punch: punchIn(cells[frame]),
      })),
    };
  }),
);
const spoken = (cell: { move: Mark; punch: Mark }): string =>
  [cell.move.name, cell.punch.name].filter(Boolean).join(" and ") || "nothing";

const player = usePlayhead(
  () => ({ from: FIRST, to: LAST }),
  0.1,
  TARGET_FRAME,
);
player.isLooping.value = false;
const { frame, isPlaying } = player;
let last = 0;
let stop: (() => void) | null = null;
const tick = (now: number): void => {
  player.advance(last ? Math.min(100, now - last) : 0);
  last = now;
};
watch(isPlaying, (value) => {
  stop?.();
  last = 0;
  stop = value ? loop.listen(tick) : null;
});
onBeforeUnmount(() => stop?.());
onMounted(() =>
  watch(mistakeCalls, () =>
    isStill.value ? player.seek(SAMPLE_PUNCH_FRAME) : player.restart(),
  ),
);
</script>

<template>
  <section
    id="how-it-works"
    class="analysis wrap"
    aria-labelledby="analysis-title"
  >
    <div class="copy">
      <h2 id="analysis-title">Two frames <span class="is-wrong">late</span></h2>
      <p>
        The motion was right. The punch came <b>{{ lateMs }} ms late.</b> Press
        right punch (2) on the same frame as down-forward (d/f).
      </p>
      <LandingLink :to="practiceLink(electric)"
        >Practise this electric</LandingLink
      >
    </div>
    <div class="panel">
      <p class="title">
        <span>Electric, sample attempt</span
        ><strong>{{ late }} frames late</strong>
      </p>
      <table>
        <caption class="sr-only">
          Inputs of the target and of a sample attempt from frame
          {{
            FIRST
          }}
          to
          {{
            LAST
          }}
        </caption>
        <thead>
          <tr>
            <th scope="col">Frame</th>
            <th
              v-for="item in frames"
              :key="item"
              scope="col"
              :class="{
                'is-right': item === TARGET_FRAME,
                'is-late': item === SAMPLE_PUNCH_FRAME,
                'is-now': item === frame,
              }"
            >
              {{ String(item).padStart(2, "0") }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.name">
            <th scope="row">{{ row.name }}</th>
            <td
              v-for="cell in row.cells"
              :key="cell.frame"
              :class="{
                'is-right': cell.frame === TARGET_FRAME,
                'is-late': cell.frame === SAMPLE_PUNCH_FRAME,
                'is-now': cell.frame === frame,
              }"
            >
              <span class="sr-only">{{ spoken(cell) }}</span>
              <span class="marks" aria-hidden="true">
                <template
                  v-for="(mark, index) in [cell.move, cell.punch]"
                  :key="index"
                >
                  <KeyCap
                    v-if="mark.kind === 'press' && !(index === 1 && !row.isTry)"
                    :text="mark.text"
                    :tone="
                      index === 1
                        ? 'wrong'
                        : cell.frame === TARGET_FRAME
                          ? 'direction'
                          : 'plain'
                    "
                  />
                  <b v-else-if="mark.kind === 'press'" class="with"
                    >+{{ mark.text }}</b
                  >
                  <KeyCap
                    v-else-if="mark.kind === 'neutral'"
                    text="N"
                    tone="quiet"
                  />
                  <i
                    v-else-if="mark.kind === 'held'"
                    class="held"
                    :class="{ strike: index === 1 }"
                  />
                </template>
              </span>
            </td>
          </tr>
        </tbody>
      </table>
      <TransportBar
        :player="player"
        :from="FIRST"
        :to="LAST"
        name="Move through the sample attempt"
        :marks="[
          {
            frame: TARGET_FRAME,
            tone: 'right',
            name: 'down-forward, the target for the punch',
          },
          {
            frame: SAMPLE_PUNCH_FRAME,
            tone: 'wrong',
            name: 'the punch of the sample',
          },
        ]"
      />
    </div>
    <p class="legend">
      <span><KeyCap text="→" />new press</span
      ><span><i class="held" />still held</span
      ><span><KeyCap text="N" tone="quiet" />all directions let go</span
      ><span
        >2 is right punch in game notation. On your keyboard it is&nbsp;<b
          >{{ labels.key("2") }}.</b
        ></span
      >
    </p>
  </section>
</template>

<style scoped lang="scss">
.analysis {
  display: grid;
  grid-template-columns: minmax(0, 0.95fr) minmax(0, 1.7fr);
  gap: 16px clamp(40px, 7vw, 100px);
  padding-block: 64px 56px;
}
.copy {
  display: grid;
  align-content: start;
  justify-items: start;
  padding-top: 12px;
  h2 {
    margin: 0 0 16px;
  }
  p {
    max-width: 24em;
  }
  .link {
    margin-top: 24px;
  }
}
.panel {
  padding: 24px 32px 22px;
  border-radius: 8px;
  background: var(--surface);
}
.title {
  display: flex;
  gap: 26px;
  max-width: none;
  margin-bottom: 28px;
  color: var(--ivory);
  font: 600 15px/1.4 var(--condensed);
  i {
    font-style: normal;
  }
  strong {
    margin-left: auto;
    color: var(--coral);
    font-weight: 700;
  }
}
table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
  font: 600 15px/1 var(--condensed);
  font-variant-numeric: tabular-nums;
  --cap: 36px;
}
th,
td {
  padding: 0;
  border-bottom: 1px solid var(--line);
  font: 600 15px/1 var(--condensed);
  text-align: center;
  vertical-align: middle;
}
th[scope="col"] {
  height: 31px;
  color: var(--ivory);
  &:first-child {
    width: 18%;
    text-align: left;
  }
}
th[scope="row"] {
  color: var(--ivory);
  text-align: left;
}
th[scope="col"]:first-child,
th[scope="row"] {
}
td {
  height: 73px;
}
th[scope="col"] + th,
td {
  border-left: 1px solid var(--line);
}
tr > :last-child {
  border-right: 1px solid var(--line);
}
tbody tr:last-child > * {
  border-bottom: 0;
}
.is-right {
  background: rgb(111 227 220 / 0.16);
  &[scope="col"] {
    color: var(--mint);
    font-weight: 700;
  }
}
.is-late {
  background: rgb(255 177 153 / 0.16);
  &[scope="col"] {
    color: var(--coral);
    font-weight: 700;
  }
}
thead .is-now {
  box-shadow: inset 0 3px 0 var(--mint);
}
tbody .is-now {
  background-image: linear-gradient(
    rgb(255 255 255 / 0.05),
    rgb(255 255 255 / 0.05)
  );
}
.marks {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
}
.with {
  color: var(--amber);
  font: 600 16px/1 var(--condensed);
}
.held {
  display: inline-block;
  width: 16px;
  height: 3px;
  background: var(--line-strong);
  &.strike {
    background: var(--amber);
  }
}
.transport {
  margin-top: 26px;
  padding-top: 14px;
  border-top: 1px solid var(--line-strong);
}
.legend {
  grid-column: 2;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 22px;
  max-width: none;
  font-size: 14px;
  --cap: 22px;
  > span {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  :deep(.cap) {
    padding: 0 3px;
  }
  > span:last-child {
    display: inline;
  }
}
@media (max-width: 1100px) {
  .analysis {
    grid-template-columns: minmax(0, 1fr);
    gap: 34px;
  }
  .legend {
    grid-column: 1;
    margin-top: -16px;
  }
  .copy p {
    max-width: 34em;
  }
}
@media (max-width: 760px) {
  .analysis {
    padding-block: 46px 40px;
    gap: 28px;
  }
  .copy h2 {
    margin: 18px 0 20px;
  }
  .panel {
    padding: 16px 11px 12px;
  }
  .title {
    gap: 16px;
    margin-bottom: 14px;
  }
  table {
    --cap: 25px;
  }
  th,
  td {
    font-size: 13px;
  }
  th[scope="col"]:first-child {
    width: 17%;
    letter-spacing: 0;
  }
  th[scope="row"] {
    letter-spacing: 0;
  }
  td {
    height: 49px;
  }
  .marks {
    flex-direction: column;
    gap: 4px;
    :deep(.cap) {
      padding: 0 2px;
      border-radius: 4px;
    }
  }
  .with {
    font-size: 13px;
  }
  .held {
    width: 11px;
  }
  .transport {
    margin-top: 14px;
    gap: 6px;
  }
}
@media (max-width: 370px) {
  table {
    --cap: 22px;
  }
  th,
  td {
    font-size: 12px;
  }
  th[scope="col"]:first-child {
    width: 19%;
  }
}
</style>
