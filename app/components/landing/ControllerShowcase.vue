<script setup lang="ts">
import {
  computed,
  markRaw,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  useTemplateRef,
  watch,
} from "vue";
import { deviceById } from "@/controllers/registry";
import { buildSetup } from "@/controllers/setup";
import { FingerWords } from "@/engine/coaching/fingerCoach";
import {
  buildReference,
  maskAt,
  routeForDevice,
} from "@/engine/execution/execution";
import { LabPlayer, SHOWN_AT, finalFrame } from "@/engine/execution/player";
import {
  cellAt,
  sequenceOf,
  type SequenceCell,
} from "@/engine/execution/sequence";
import { DIR_NAMES, dirOfMask } from "@/engine/input/direction";
import { withCancelWindow } from "@/engine/session/practiceSession";
import type { HandPicture } from "@/landing/handPicture";
import { useLanding } from "@/landing/landing";
import type { Scene } from "@/landing/pageLoop";
import { LOW_POWER_PERIOD, PicturePace } from "@/landing/quality";
import type { StageLook } from "@/render/lab/stagePainter";
import { methodsFor } from "@/techniques/library";
import { slugOf } from "@/techniques/slugs";
import { DIRECTION_BITS, isAttack, inputsIn } from "@/types/input";
import { defaultLab, type QualityLevel } from "@/types/lab";
import LandingLink from "./LandingLink.vue";

/** The hands and controllers of the Controller Lab, with the technique that is picked on this page. */
const {
  bindings,
  side,
  technique,
  characterFor,
  isStill,
  quality,
  step,
  isLowPower,
  loop,
} = useLanding();
const DEVICES = [
  { id: "keyboard-tkl", name: "Keyboard", link: "keyboard" },
  { id: "ps-dual", name: "Gamepad", link: "playstation" },
  { id: "stick-viewlix", name: "Stick", link: "stick" },
  { id: "leverless-standard", name: "Leverless", link: "leverless" },
] as const;
const VIEWS = [
  { id: "top", name: "Top view" },
  { id: "player", name: "Player view" },
  { id: "angle", name: "Angled view" },
] as const;
const deviceId = ref<string>("leverless-standard");
const view = ref<string>("top");
const device = computed(() =>
  DEVICES.find((item) => item.id === deviceId.value)!,
);

const demo = computed(() => {
  const setup = buildSetup({
    device: deviceById(deviceId.value),
    bindings: bindings.value,
    side: side.value,
    socd: "neutral",
  });
  const routes = methodsFor(technique.value, characterFor(technique.value)).map(
    (route) => withCancelWindow(route, [11, 13]),
  );
  const { route, reason } = routeForDevice(
    routes,
    routes[0],
    setup.device,
    setup.socd,
  );
  const execution = markRaw(
    buildReference({
      ...setup,
      route,
      reps: route.loop.length ? 4 : 1,
      lead: 10,
      rest: 14,
    }),
  );
  return { setup, route, reason, execution };
});
const words = computed(() => new FingerWords(demo.value.setup));
const cells = computed(() =>
  sequenceOf(demo.value.execution, demo.value.setup),
);
const capital = (text: string): string =>
  text.charAt(0).toUpperCase() + text.slice(1);
/** Every press, hold and release of a step in a few words, for each finger that has a part in it. */
const jobOf = (cell: SequenceCell): string =>
  [
    ...cell.lifted.map((text) => `Let go of ${text}`),
    ...cell.keys.map(
      ({ text, finger, isHeld }) =>
        `${text === "N" ? "Middle" : `${isHeld ? "Hold" : "Press"} ${text}`}${finger ? ` (${finger.replace("-", " ")})` : ""}`,
    ),
  ]
    .map((text, index) =>
      index ? text.charAt(0).toLowerCase() + text.slice(1) : text,
    )
    .join(", ") || cell.sentence;

const player = shallowRef(new LabPlayer(demo.value.execution));
const isPlaying = ref(false);
const active = ref(-1);
const legend = ref({ move: "", strike: "" });
const tell = (): void => {
  const { t, isPlaying: isOn } = player.value;
  const mask = maskAt(demo.value.execution, t);
  const next = cellAt(cells.value, demo.value.execution, t);
  if (active.value !== next) active.value = next;
  if (isPlaying.value !== isOn) isPlaying.value = isOn;
  const dir = dirOfMask(mask & DIRECTION_BITS);
  const move = capital(DIR_NAMES[dir]);
  const strike = inputsIn(mask)
    .filter(isAttack)
    .map((input) => words.value.button(input))
    .join(" + ");
  if (legend.value.move !== move || legend.value.strike !== strike)
    legend.value = { move, strike };
};

const canvas = useTemplateRef<HTMLCanvasElement>("canvas");
let picture: HandPicture | null = null;
let isGone = false;
let size: [number, number] = [0, 0];
const pace = new PicturePace();

const qualityLevel = computed<QualityLevel>(() =>
  quality.value === "performance"
    ? "low"
    : quality.value === "quality"
      ? "high"
      : step.value >= 2
        ? "low"
        : "medium",
);
const look = computed<StageLook>(() => {
  const { hand, overlay, graphics } = defaultLab();
  return {
    hand: {
      ...hand,
      style: "glass",
      colors: "finger",
      emphasis: "active",
      opacity: 0.86,
    },
    overlay: { ...overlay, fingerNames: false, upcoming: false },
    graphics: {
      ...graphics,
      quality: qualityLevel.value,
      shadows: quality.value === "quality" ? "auto" : "off",
    },
    autoLevel: "medium",
    inside: null,
    theme: "landing",
  };
});

const scene: Scene = {
  isPlaying: () => picture !== null && player.value.isPlaying,
  visible: 0,
  touchedAt: 0,
  isDirty: true,
  draw: (now, elapsed) => {
    if (!picture || size[0] < 2) return;
    if (elapsed) player.value.advance(elapsed);
    if (isLowPower.value && elapsed && !pace.isDue(now, LOW_POWER_PERIOD))
      return;
    tell();
    if (
      picture.draw({
        take: demo.value,
        t: player.value.t,
        view: view.value,
        size,
        elapsed: isStill.value ? 0 : elapsed,
      })
    )
      redraw();
  },
};
const redraw = (): void => {
  scene.isDirty = true;
  loop.wake();
};
const touch = (change: (current: LabPlayer) => void): void => {
  change(player.value);
  scene.touchedAt = performance.now();
  tell();
  redraw();
};
watch(
  demo,
  (next, before) => {
    const old = player.value;
    player.value = new LabPlayer(next.execution);
    // The same technique on another controller goes on from the same frame.
    if (before.execution.frames === next.execution.frames)
      player.value.t = old.t;
    player.value.isPlaying = old.isPlaying;
    tell();
    redraw();
  },
  { flush: "post" },
);
watch(look, (next) => {
  if (picture?.setLook(next)) redraw();
});
watch(view, () => redraw());
watch(isStill, (value) =>
  touch((current) => {
    current.isPlaying = !value;
    if (value && current.t < 1) showStrike(current);
  }),
);
/** A still picture shows the moment that matters: the strike, together with its direction. */
const showStrike = (current: LabPlayer): void => {
  current.t = (finalFrame(demo.value.execution) ?? 10) + SHOWN_AT;
};
const showStep = (index: number): void =>
  touch((current) => current.seek(cells.value[index].start + SHOWN_AT));

const cleanUp: (() => void)[] = [];
onMounted(() => {
  const element = canvas.value!;
  player.value.isPlaying = !isStill.value;
  if (isStill.value) showStrike(player.value);
  tell();
  cleanUp.push(loop.add(scene));
  const sizes = new ResizeObserver(([entry]) => {
    size = [entry.contentRect.width, entry.contentRect.height];
    redraw();
  });
  sizes.observe(element);
  const seen = new IntersectionObserver(
    (entries) => {
      const entry = entries[entries.length - 1];
      scene.visible = entry.isIntersecting
        ? Math.min(
            1,
            entry.intersectionRect.height /
              (Math.min(entry.boundingClientRect.height, innerHeight) || 1),
          )
        : 0;
      if (scene.visible) redraw();
    },
    { threshold: [0, 0.1, 0.25, 0.5, 0.75, 1] },
  );
  seen.observe(element);
  const near = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      near.disconnect();
      void import("@/landing/handPicture").then(
        ({ HandPicture: Picture }) => {
          if (isGone) return;
          picture = new Picture(element, look.value);
          waitForScene();
        },
        () => undefined,
      );
    },
    { rootMargin: "400px 0px" },
  );
  near.observe(element);
  cleanUp.push(
    () => sizes.disconnect(),
    () => seen.disconnect(),
    () => near.disconnect(),
  );
});
/** The 3D part arrives on its own. Without a graphics card the picture waits until the hands can be worked out without one. */
let waiting = 0;
const waitForScene = (): void => {
  redraw();
  if (!picture?.isWaiting) return;
  waiting = window.setTimeout(waitForScene, 200);
};
onBeforeUnmount(() => {
  isGone = true;
  clearTimeout(waiting);
  for (const clean of cleanUp) clean();
  picture?.dispose();
  picture = null;
});

// Sideways drags turn the controller. A finger that moves up or down scrolls the page.
let from: { id: number; x: number; y: number } | null = null;
const onDown = (event: PointerEvent): void => {
  if (event.button === 0)
    from = { id: event.pointerId, x: event.clientX, y: event.clientY };
};
const onMove = (event: PointerEvent): void => {
  if (from?.id !== event.pointerId) return;
  const target = event.currentTarget as HTMLElement;
  if (!target.hasPointerCapture(event.pointerId))
    target.setPointerCapture(event.pointerId);
  picture?.turn(
    event.clientX - from.x,
    event.pointerType === "touch" ? 0 : event.clientY - from.y,
  );
  from = { id: event.pointerId, x: event.clientX, y: event.clientY };
  touch(() => undefined);
};
const onUp = (): void => void (from = null);
const label = computed(
  () =>
    `Two see-through hands on a ${device.value.name.toLowerCase()} do the ${technique.value.name}.`,
);
</script>

<template>
  <section id="controllers" class="lab wrap" aria-labelledby="lab-title">
    <div class="copy">
      <h2 id="lab-title">Watch your fingers</h2>
      <p>
        Which finger presses what, and when to let go. Pick what you play on.
      </p>
      <fieldset class="tabs">
        <legend class="sr-only">Controller</legend>
        <label v-for="item in DEVICES" :key="item.id"
          ><input
            v-model="deviceId"
            type="radio"
            name="device"
            :value="item.id"
            class="sr-only"
          /><span>{{ item.name }}</span></label
        >
      </fieldset>
      <LandingLink
        :to="`/controller-lab?technique=${slugOf(technique)}&device=${device.link}`"
        kind="button"
        >Open Controller Lab</LandingLink
      >
    </div>
    <div class="show">
      <canvas
        ref="canvas"
        role="img"
        :aria-label="label"
        @pointerdown="onDown"
        @pointermove="onMove"
        @pointerup="onUp"
        @pointercancel="onUp"
      />
      <div class="under">
        <p class="legend">
          <span class="mint">{{ legend.move }}</span><span
            class="amber"
            :class="{ 'is-off': !legend.strike }"
            >{{ legend.strike ? `Strike ${legend.strike}` : "No strike" }}</span
          >
        </p>
        <button
          type="button"
          class="round"
          :aria-label="isPlaying ? 'Pause the hands' : 'Play the hands'"
          @click="touch((current) => current.toggle())"
        >
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
            <path
              :d="isPlaying ? 'M2 1h3v10H2zM7 1h3v10H7z' : 'M2.500 1v10L11 6z'"
              fill="currentColor"
            />
          </svg>
        </button>
        <label class="views"
          ><span class="sr-only">Camera</span
          ><select v-model="view">
            <option v-for="item in VIEWS" :key="item.id" :value="item.id">
              {{ item.name }}
            </option>
          </select></label
        >
      </div>
      <h3>
        {{ technique.name
        }}<small>{{ demo.route.name }} on {{ demo.setup.device.name }}</small>
      </h3>
      <ol class="steps">
        <li v-for="(cell, index) in cells" :key="index">
          <button
            type="button"
            :aria-current="index === active ? 'step' : undefined"
            @click="showStep(index)"
          >
            <b
              >{{ cell.arrow
              }}<template v-if="cell.attacks">
                + {{ cell.attacks }}</template
              ></b
            ><span>{{ jobOf(cell) }}</span>
          </button>
        </li>
      </ol>
      <p class="note">
        <template v-if="demo.reason"
          >This controller cannot hold left and right together, so “{{
            demo.route.name
          }}” is shown. </template
        >These hands are a guide. They do not track yours.
      </p>
    </div>
  </section>
</template>

<style scoped lang="scss">
.lab {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr);
  gap: 34px clamp(32px, 4vw, 60px);
  padding-block: 64px 60px;
  border-block: 1px solid var(--line-strong);
  background: var(--ink);
}
.copy {
  display: grid;
  align-content: start;
  justify-items: start;
  h2 {
    margin: 0 0 16px;
  }
  p {
    max-width: 24em;
  }
}
.tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 24px;
  margin: 20px 0 22px;
  padding: 0;
  border: 0;
  label {
    cursor: pointer;
  }
  span {
    display: block;
    padding: 8px 0 7px;
    border-bottom: 2px solid transparent;
    color: var(--muted);
    font: 500 16px/1.1 var(--body);
  }
  label:hover span {
    color: var(--ivory);
  }
  :checked + span,
  label:hover :checked + span {
    border-color: var(--mint);
    color: var(--mint);
    font-weight: 600;
  }
  :focus-visible + span {
    outline: 2px solid var(--mint);
    outline-offset: 4px;
  }
}
.show {
  min-width: 0;
  --raised: var(--ink);
}
canvas {
  width: 100%;
  height: clamp(300px, 26vw, 460px);
  mask:
    linear-gradient(90deg, transparent, #000 5%, #000 95%, transparent)
      intersect,
    linear-gradient(transparent, #000 7%, #000 90%, transparent);
  touch-action: pan-y;
  cursor: grab;
  &:active {
    cursor: grabbing;
  }
}
.under {
  display: flex;
  align-items: center;
  gap: 18px;
  margin-top: 12px;
}
.legend {
  display: flex;
  gap: 22px;
  margin-right: auto;
  font-size: 15px;
  font-weight: 500;
  span {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    color: var(--ivory);
    min-width: 8.4em;
    &::before {
      content: "";
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: var(--mint);
    }
  }
  .amber {
    min-width: 0;
    &::before {
      border-radius: 1px;
      background: var(--amber);
    }
  }
  .is-off {
    color: var(--muted);
    &::before {
      background: var(--line-strong);
    }
  }
}
.views select {
  appearance: none;
  padding: 8px 20px 8px 6px;
  border: 0;
  background: transparent
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='6'%3E%3Cpath d='m1 1 3 3.500L7 1' fill='none' stroke='%23e3bcb5' stroke-width='1.500'/%3E%3C/svg%3E")
    right 4px center no-repeat;
  color: var(--ivory);
  font: 600 15px/1.3 var(--condensed);
  cursor: pointer;
  option {
    background: var(--surface);
  }
}
h3 {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 14px;
  margin: 14px 0 8px;
  font: 600 17px/1.3 var(--body);
  small {
    color: var(--muted);
    font-weight: 400;
    font-size: 15px;
  }
}
.steps {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(250px, 100%), 1fr));
  gap: 0 26px;
  border-top: 1px solid var(--line-strong);
  button {
    display: grid;
    grid-template-columns: 58px minmax(0, 1fr);
    align-items: center;
    width: 100%;
    min-height: 40px;
    padding: 5px 0 5px 8px;
    border-bottom: 1px solid var(--line);
    border-left: 2px solid transparent;
    text-align: left;
    font-size: 15px;
    line-height: 1.35;
    color: var(--muted);
    &:hover {
      color: var(--ivory);
    }
    &[aria-current] {
      border-left-color: var(--mint);
      background: var(--raised);
      color: var(--ivory);
    }
    &:focus-visible {
      outline-offset: -2px;
    }
  }
  b {
    font: 700 16px/1 var(--body);
  }
}
.note {
  max-width: none;
  margin-top: 12px;
  font-size: 14px;
}
@media (max-width: 1100px) {
  .lab {
    grid-template-columns: minmax(0, 1fr);
  }
  .copy p {
    max-width: 34em;
  }
  canvas {
    height: clamp(250px, 46vw, 460px);
  }
}
@media (max-width: 760px) {
  .lab {
    padding-block: 46px 40px;
    gap: 22px;
  }
  .copy h2 {
    margin: 18px 0 20px;
  }
  .tabs {
    margin: 18px 0 20px;
    gap: 4px 18px;
  }
  canvas {
    height: 62vw;
    min-height: 210px;
  }
  .under {
    gap: 10px;
  }
  .legend {
    gap: 12px;
    font-size: 14px;
    white-space: nowrap;
    span {
      min-width: 7em;
      gap: 6px;
    }
    .amber {
      min-width: 0;
    }
  }
  .views {
    max-width: 96px;
    select {
      width: 100%;
      font-size: 11px;
      letter-spacing: 0;
    }
  }
}
</style>
