<script setup lang="ts">
import { computed } from "vue";
import { codeLabel } from "@/engine/input/bindings";

export interface CodeView {
  state: string;
  text?: string;
  /** 0 to 1, for a heat map. */
  share?: number;
}
const {
  views,
  hasNumpad = false,
  isPickable = false,
} = defineProps<{
  views: Record<string, CodeView | undefined>;
  hasNumpad?: boolean;
  isPickable?: boolean;
}>();
const emit = defineEmits<{ pick: [code: string] }>();

interface Cap {
  code: string;
  width: number;
}
const cap = (code: string, width = 1): Cap => ({ code, width });
const letters = (text: string): Cap[] =>
  [...text].map((letter) => cap(`Key${letter}`));
const digits = [..."1234567890"].map((digit) => cap(`Digit${digit}`));

const ROWS: Cap[][] = [
  [cap("Escape"), ...digits, cap("Minus"), cap("Equal"), cap("Backspace", 2)],
  [
    cap("Tab", 1.5),
    ...letters("QWERTYUIOP"),
    cap("BracketLeft"),
    cap("BracketRight"),
    cap("Backslash", 1.5),
  ],
  [
    cap("CapsLock", 1.75),
    ...letters("ASDFGHJKL"),
    cap("Semicolon"),
    cap("Quote"),
    cap("Enter", 2.25),
  ],
  [
    cap("ShiftLeft", 2.25),
    ...letters("ZXCVBNM"),
    cap("Comma"),
    cap("Period"),
    cap("Slash"),
    cap("ArrowUp"),
    cap("ShiftRight", 1.75),
  ],
  [
    cap("ControlLeft", 1.5),
    cap("AltLeft", 1.25),
    cap("Space", 6.25),
    cap("AltRight", 1.25),
    cap("ControlRight", 1.25),
    cap("ArrowLeft"),
    cap("ArrowDown"),
    cap("ArrowRight"),
    cap("Backquote", 0.5),
  ],
];
const PAD: Cap[][] = [
  [
    cap("NumpadDivide"),
    cap("NumpadMultiply"),
    cap("NumpadSubtract"),
    cap("NumpadAdd"),
  ],
  [cap("Numpad7"), cap("Numpad8"), cap("Numpad9")],
  [cap("Numpad4"), cap("Numpad5"), cap("Numpad6")],
  [cap("Numpad1"), cap("Numpad2"), cap("Numpad3"), cap("NumpadEnter")],
  [cap("Numpad0", 2), cap("NumpadDecimal")],
];
const rows = computed(() =>
  ROWS.map((row, index) => ({
    main: row.filter((item) => item.code !== "Backquote"),
    pad: hasNumpad ? PAD[index] : [],
  })),
);
const styleOf = (item: Cap): Record<string, string | number> => {
  const share = views[item.code]?.share;
  return {
    "--w": item.width,
    ...(share === undefined
      ? {}
      : { "--heat": `${Math.round(15 + share * 85)}%` }),
  };
};
const short = (code: string): string =>
  codeLabel(code).replace("Num ", "").replace("Backspace", "Bksp");
</script>

<template>
  <div class="board" :style="{ '--units': hasNumpad ? 19.4 : 15 }">
    <div v-for="(row, index) in rows" :key="index" class="line">
      <component
        :is="isPickable ? 'button' : 'span'"
        v-for="item in row.main"
        :key="item.code"
        class="cap"
        :class="views[item.code] && `is-${views[item.code]!.state}`"
        :type="isPickable ? 'button' : undefined"
        :style="styleOf(item)"
        :title="views[item.code]?.text"
        @click="isPickable && emit('pick', item.code)"
        >{{ short(item.code) }}</component
      >
      <span v-if="hasNumpad" class="split" />
      <span
        v-for="item in row.pad"
        :key="item.code"
        class="cap"
        :class="views[item.code] && `is-${views[item.code]!.state}`"
        :style="styleOf(item)"
        :title="views[item.code]?.text"
        >{{ short(item.code) }}</span
      >
    </div>
  </div>
</template>

<style scoped lang="scss">
.board {
  container-type: inline-size;
  width: 100%;
  max-width: 760px;
  margin: 0 auto;
  display: grid;
  gap: 3px;
}
.line {
  display: flex;
  gap: 0;
}
.cap {
  --u: calc(100cqw / var(--units));
  width: calc(var(--u) * var(--w) - 3px);
  height: clamp(24px, calc(var(--u) * 0.86), 40px);
  margin-right: 3px;
  padding: 0;
  display: grid;
  place-items: center;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 3px;
  background: var(--raised);
  color: var(--muted);
  font: 600 clamp(13px, 2.6cqw, 15px) / 1 var(--condensed);
  white-space: nowrap;
}
button.cap:hover {
  border-color: var(--muted);
}
.split {
  width: calc(100cqw / var(--units) * 0.4);
}
.is-bound {
  border-color: var(--accent);
  color: var(--text);
}
.is-held,
.is-keep {
  background: var(--hold);
  border-color: var(--hold);
  color: var(--on-state);
}
.is-press {
  border: 2px solid var(--expected);
  color: var(--expected);
}
.is-release {
  border: 2px dashed var(--release);
  color: var(--release);
}
.is-wrong {
  background: var(--wrong);
  border-color: var(--wrong);
  color: var(--on-state);
}
.is-heat {
  background: color-mix(
    in srgb,
    var(--series-1) var(--heat, 40%),
    var(--raised)
  );
  color: var(--text);
}
</style>
