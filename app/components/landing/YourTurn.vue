<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { BIT } from "@/types/input";
import { AttemptSession, type AttemptVerdict } from "@/landing/attemptSession";
import { useLanding } from "@/landing/landing";
import { techniqueById } from "@/techniques/library";
import KeyCap from "./KeyCap.vue";

/** One electric on the visitor's own keys. The keyboard is only listened to after a click, and nothing is saved. */
const { bindings, side, characterFor, labels, loop, isReady } = useLanding();
const electric = techniqueById("ewgf")!;
const isOn = ref(false);
const mask = ref(0);
const verdict = ref<AttemptVerdict | null>(null);
const tries = ref(0);
const hits = ref(0);
const note = ref("");
/** Set for a screen that is mostly touched. Without keys, the steps are shown instead. */
const isTouch = ref(false);
onMounted(
  () =>
    (isTouch.value = matchMedia("(hover: none) and (pointer: coarse)").matches),
);

let session: AttemptSession | null = null;
let stopLoop: (() => void) | null = null;

const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    (target instanceof HTMLInputElement &&
      !["checkbox", "radio", "range", "button"].includes(target.type)) ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement);
/** When it really happened, on the same clock as the pictures. */
const timeOf = (event: KeyboardEvent): number =>
  Math.min(event.timeStamp || performance.now(), performance.now());

const onKeyDown = (event: KeyboardEvent): void => {
  if (!session) return;
  if (event.code === "Escape") {
    event.preventDefault();
    stop("");
    return;
  }
  if (
    isTyping(event.target) ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    !session.isGameKey(event.code)
  )
    return;
  event.preventDefault();
  if (!event.repeat) session.press(event.code, timeOf(event));
};
const onKeyUp = (event: KeyboardEvent): void => {
  if (!session?.isHeld(event.code)) return;
  event.preventDefault();
  session.letGo(event.code, timeOf(event));
};
const onLeave = (): void =>
  stop("Stopped, because the page lost the keyboard.");
const onVisibility = (): void => {
  if (document.hidden) onLeave();
};

const listeners = (
  change: "addEventListener" | "removeEventListener",
): void => {
  window[change]("keydown", onKeyDown as EventListener);
  window[change]("keyup", onKeyUp as EventListener);
  window[change]("blur", onLeave);
  document[change]("visibilitychange", onVisibility);
};
const start = (): void => {
  endGuide();
  const now = performance.now();
  session = new AttemptSession(
    {
      bindings: bindings.value,
      side: side.value,
      character: characterFor(electric),
      onChange: () => (mask.value = session?.mask ?? 0),
      onVerdict: (next) => {
        verdict.value = next;
        tries.value++;
        if (next.isOk) hits.value++;
      },
    },
    now,
  );
  listeners("addEventListener");
  stopLoop = loop.listen((at) => session?.update(Math.max(at, 0)));
  isOn.value = true;
  note.value = "";
};
const stop = (reason: string): void => {
  if (!session) return;
  listeners("removeEventListener");
  stopLoop?.();
  const ending = session;
  session = null;
  ending.end(performance.now());
  mask.value = 0;
  isOn.value = false;
  note.value = reason;
};
watch([bindings, side], () => stop("Stopped, because the keys changed."));
onBeforeUnmount(() => {
  stop("");
  endGuide();
});

// The same steps, shown one after another for a visitor without keys.
const GUIDE_MS = 1100;
const guideStep = ref(-1);
let guideTimer = 0;
const endGuide = (): void => {
  clearInterval(guideTimer);
  guideStep.value = -1;
};
const guide = (): void => {
  stop("");
  endGuide();
  guideStep.value = 0;
  guideTimer = window.setInterval(
    () => (guideStep.value >= 3 ? endGuide() : guideStep.value++),
    GUIDE_MS,
  );
};

const names = computed(() => ({
  fwd: labels.value.key("fwd"),
  down: labels.value.key("down"),
  punch: labels.value.key("2"),
}));
const STEPS = computed(() => [
  `Tap ${names.value.fwd}.`,
  "Let go of everything.",
  `Hold ${names.value.down}.`,
  `Press ${names.value.fwd} and ${names.value.punch} on the same frame, with ${names.value.down} still down.`,
]);
const FWD = BIT.fwd;
const DOWN = BIT.down;
const directions = computed(
  () => mask.value & (FWD | DOWN | BIT.back | BIT.up),
);
const lit = computed(() => ({
  forward: directions.value === FWD || guideStep.value === 0,
  rest: guideStep.value === 1,
  down: directions.value === DOWN || guideStep.value === 2,
  diagonal: directions.value === (DOWN | FWD) || guideStep.value === 3,
  punch: (mask.value & BIT["2"]) !== 0 || guideStep.value === 3,
}));
</script>

<template>
  <section
    class="turn wrap"
    :class="{ 'is-on': isOn }"
    aria-labelledby="turn-title"
  >
    <div class="text">
      <h2 id="turn-title">Your turn</h2>
      <p v-if="!isOn && !verdict">
        Use the sample keys below. This attempt stays out of your stats.
      </p>
      <p v-else-if="!verdict">
        Tap {{ names.fwd }}, let go, hold {{ names.down }}, then add
        {{ names.fwd }} and {{ names.punch }} together.
      </p>
      <p v-else class="verdict" :class="{ 'is-ok': verdict.isOk }">
        <b>{{ verdict.title }}.</b> {{ verdict.text }}
      </p>
    </div>
    <div class="keys">
      <p class="caps" :aria-label="STEPS.join(' ')" role="img">
        <KeyCap :text="names.fwd" :is-active="lit.forward" /><KeyCap
          text="N"
          tone="quiet"
          :is-active="lit.rest"
        /><KeyCap :text="names.down" :is-active="lit.down" /><i>›</i>
        <KeyCap :text="names.down" :is-active="lit.diagonal" /><i>+</i
        ><KeyCap :text="names.fwd" :is-active="lit.diagonal" /><i>+</i
        ><KeyCap :text="names.punch" tone="strike" :is-active="lit.punch" />
      </p>
      <p class="small">
        <template v-if="guideStep >= 0">{{
          STEPS[guideStep]
        }}</template><template v-else-if="isOn"
          >Listening to your keyboard. Escape stops it.</template
        ><template v-else-if="note">{{ note }}</template
        ><template v-else>N means neutral: let go of everything.</template>
      </p>
    </div>
    <div class="go">
      <button v-if="isOn" type="button" class="main" @click="stop('')">
        Stop<kbd>Esc</kbd>
      </button>
      <button v-else-if="isTouch" type="button" class="main" @click="guide">
        Show me the steps
      </button>
      <button
        v-else
        type="button"
        class="main"
        :disabled="!isReady"
        @click="start"
      >
        {{ tries ? "Go again" : "Enable keyboard"
        }}<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M2.500 13.500 13 3M5.600 2.800h7.600v7.600" />
        </svg>
      </button>
      <button
        v-if="!isOn"
        type="button"
        class="side"
        @click="isTouch ? start() : guide()"
      >
        {{ isTouch ? "I have a keyboard" : "Show me the steps" }}
      </button>
      <span v-else class="side num"
        >{{ tries }} {{ tries === 1 ? "try" : "tries" }},
        {{ hits }} electric</span
      >
    </div>
    <p class="sr-only" role="status">
      {{
        isOn
          ? verdict
            ? `${verdict.title}. ${verdict.text}`
            : "The keyboard is on. Escape stops it."
          : note
      }}
    </p>
  </section>
</template>

<style scoped lang="scss">
.turn {
  display: grid;
  grid-template-columns: minmax(0, 1.18fr) auto minmax(210px, 0.72fr);
  align-items: center;
  gap: 20px clamp(24px, 4vw, 60px);
  min-height: 124px;
  padding-block: 22px;
  border-block: 1px solid var(--line);
  background: var(--raised);
  --line-strong: #8f4256;
}
.is-on {
  box-shadow: inset 0 3px 0 var(--mint);
}
h2 {
  margin-bottom: 4px;
  font-size: 34px;
  line-height: 1.1;
}
.text p {
  max-width: 32em;
  font-size: 16px;
  line-height: 1.5;
}
.verdict b {
  color: var(--coral);
}
.is-ok b {
  color: var(--mint);
}
.caps {
  display: flex;
  align-items: center;
  gap: 9px;
  --cap: 40px;
  i {
    font-style: normal;
    color: var(--muted);
  }
}
.small {
  min-height: 1.4em;
  margin-top: 8px;
  font-size: 14px;
  line-height: 1.4;
}
.go {
  display: grid;
  justify-items: end;
  gap: 6px;
}
.main {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 20px;
  min-width: 210px;
  min-height: 54px;
  padding: 0 25px;
  background: var(--mint);
  color: var(--on-accent);
  font: 600 17px/1 var(--body);
  white-space: nowrap;
  border-radius: var(--radius);
  &:hover {
    background: #9af0ea;
  }
  &:focus-visible {
    outline: 3px solid var(--on-accent);
    outline-offset: -6px;
  }
  path {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.6;
  }
  kbd {
    padding: 3px 7px;
    border: 1px solid currentColor;
    border-radius: 4px;
    font: 600 16px/1 var(--condensed);
  }
}
.side {
  min-height: 28px;
  color: var(--muted);
  font-size: 14px;
  line-height: 28px;
  text-decoration: underline;
  text-underline-offset: 4px;
  &:hover {
    color: var(--mint);
  }
  &.num {
    text-decoration: none;
    color: var(--muted);
  }
}
@media (max-width: 1100px) {
  .turn {
    grid-template-columns: minmax(0, 1fr) auto;
  }
  .text {
    grid-column: 1 / -1;
  }
}
@media (max-width: 760px) {
  .turn {
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
    padding-block: 24px;
  }
  h2 {
    font-size: 34px;
  }
  .caps {
    flex-wrap: wrap;
    gap: 7px;
    --cap: min(37px, 9.4vw);
  }
  .go {
    justify-items: start;
  }
  .main {
    min-width: 0;
    min-height: 46px;
    padding: 0 17px;
    font-size: 16px;
  }
}
</style>
