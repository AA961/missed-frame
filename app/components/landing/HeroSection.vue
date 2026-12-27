<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  useTemplateRef,
  watch,
} from "vue";
import FigureArt from "@/components/ui/FigureArt.vue";
import { momentIn } from "@/landing/demo";
import { CAST_IDS, useLanding } from "@/landing/landing";
import type { Scene } from "@/landing/pageLoop";
import { LOW_POWER_PERIOD, PicturePace } from "@/landing/quality";
import { AVATARS } from "@/render/avatars";
import type { FigurePicture } from "@/render/figureShapes";
import HeroBackdrop from "./HeroBackdrop.vue";
import LandingLink from "./LandingLink.vue";
import PictureMenu from "./PictureMenu.vue";

const TITLE = "See the frame\nyou missed.";
/** Places on the drawing of the hall: the floor, the middle between both fighters, and units for one metre. */
const FLOOR = 540;
const MIDDLE = 905;
const SCALE = 192;

const landing = useLanding();
const { cast, side, technique, preview, isPreviewing, demo } = landing;
const { head } = preview;

// The fighters stand still until the visitor asks for something. Only the page loop moves them on.
const place = shallowRef({ position: 0, laps: 0 });
const label = computed(() => {
  const { name } = AVATARS[cast.value];
  const other = AVATARS[CAST_IDS.find((id) => id !== cast.value)!].name;
  return isPreviewing.value
    ? `${name} shows the ${technique.value.name} on the ${side.value === "p1" ? "left" : "right"} side.`
    : `${name} and ${other} face each other in a dojo.`;
});

const picture = computed(() => {
  const face = side.value === "p1" ? 1 : -1;
  const { position, laps } = isPreviewing.value
    ? place.value
    : { position: 0, laps: 0 };
  const { view, rival, middle } = momentIn(demo.value, position);
  const figureOf = (
    { x, pose, action, actionFrame }: typeof view,
    id: (typeof CAST_IDS)[number],
    way: 1 | -1,
  ): FigurePicture => ({
    x: MIDDLE + (x - middle) * face * SCALE,
    y: FLOOR,
    scale: SCALE,
    face: way,
    look: AVATARS[id].colors[0].look,
    pose,
    action,
    actionFrame,
    time: position * 16,
  });
  const other = CAST_IDS.find((id) => id !== cast.value)!;
  return {
    figures: [
      figureOf(rival, other, face === 1 ? -1 : 1),
      figureOf(view, cast.value, face),
    ],
    travelled: (middle + laps * demo.value.travel) * face * SCALE,
  };
});

const pace = new PicturePace();
let waited = 0;
const scene: Scene = {
  isPlaying: () => isPreviewing.value && preview.isPlaying.value,
  visible: 0,
  touchedAt: 0,
  isDirty: true,
  draw: (now, elapsed) => {
    waited += elapsed;
    if (
      landing.isLowPower.value &&
      elapsed > 0 &&
      !pace.isDue(now, LOW_POWER_PERIOD)
    )
      return;
    preview.advance(waited);
    waited = 0;
    place.value = { position: head.position, laps: head.laps };
  },
};
/** This picture is the one in use. It goes on while others wait. */
const touch = (): void => {
  scene.touchedAt = performance.now();
  scene.isDirty = true;
  landing.loop.wake();
};
watch([cast, side, demo, isPreviewing, preview.isPlaying], touch);
watch(preview.frame, () => !preview.isPlaying.value && touch());

const art = useTemplateRef<HTMLElement>("art");
const cleanUp: (() => void)[] = [];
onMounted(() => {
  cleanUp.push(landing.loop.add(scene));
  const seen = new IntersectionObserver(
    (entries) => {
      scene.visible = entries[entries.length - 1].intersectionRatio;
      if (scene.visible) landing.loop.wake();
    },
    { threshold: [0, 0.1, 0.25, 0.5, 0.75, 1] },
  );
  seen.observe(art.value!);
  cleanUp.push(() => seen.disconnect());
});
onBeforeUnmount(() => {
  for (const clean of cleanUp) clean();
});
</script>

<template>
  <section class="hero" aria-labelledby="hero-title">
    <div ref="art" class="art">
      <HeroBackdrop
        class="hall"
        role="img"
        :aria-label="label"
        :travelled="picture.travelled"
      >
        <template v-for="(figure, index) in picture.figures" :key="index">
          <ellipse
            :cx="figure.x"
            :cy="FLOOR + 3"
            :rx="0.52 * SCALE"
            :ry="0.065 * SCALE"
            fill="rgb(20 8 16 / 0.42)"
          />
          <FigureArt :figure="figure" />
        </template>
      </HeroBackdrop>
      <div class="shade" />
    </div>

    <div class="copy wrap">
      <h1 id="hero-title">{{ TITLE }}</h1>
      <p class="lead">
        A free, unofficial Tekken 8 trainer. Practise Korean backdash, wavedash
        and electrics, and see exactly which input went wrong.
      </p>
      <div class="actions">
        <LandingLink :to="landing.practiceLink(technique)" kind="button"
          >Start practising</LandingLink
        >
        <a
          href="#how-it-works"
          class="replay"
          @click="landing.mistakeCalls.value++"
          ><span class="round"
            ><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M2.500 1v10L11 6z" fill="currentColor" /></svg></span
          >Replay the mistake</a
        >
      </div>
    </div>

    <div class="tools wrap">
      <div class="view">
        <fieldset class="names">
          <legend class="sr-only">
            Fighter who shows the moves on this page. This is only a look and
            changes no inputs.
          </legend>
          <label v-for="id in CAST_IDS" :key="id"
            ><input
              v-model="cast"
              type="radio"
              name="cast"
              :value="id"
              class="sr-only"
            /><span>{{ AVATARS[id].name }}</span></label
          >
        </fieldset>
        <PictureMenu />
      </div>
    </div>
  </section>
</template>

<style scoped lang="scss">
.hero {
  position: relative;
  display: grid;
  grid-template-rows: 1fr auto;
  height: clamp(560px, 42vw, 700px);
  border-bottom: 1px solid var(--line);
  overflow: hidden;
}
.art {
  position: absolute;
  inset: 0 0 0 auto;
  width: min(100%, max(84vw, 900px));
  max-width: 1500px;
}
.hall {
  position: absolute;
  inset: 0;
}
.shade {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(90deg, var(--ink) 4%, transparent 46%);
}

.copy {
  position: relative;
  align-self: center;
  padding-top: 40px;
  pointer-events: none;
  > * {
    pointer-events: auto;
  }
}
h1 {
  margin: 0 0 18px;
  font: 700 clamp(52px, 5.8vw, 88px) / 1.02 var(--condensed);
  white-space: pre;
}
.lead {
  max-width: 25em;
  font-size: 19px;
  line-height: 1.55;
  color: var(--text);
}
.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 26px;
  margin-top: 28px;
}
.replay {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  min-height: 44px;
  color: var(--ivory);
  font: 600 17px/1 var(--body);
  text-decoration: none;
  &:hover {
    color: var(--mint);
  }
}

.tools {
  position: relative;
  display: flex;
  justify-content: flex-end;
  min-height: 64px;
  align-items: center;
  pointer-events: none;
  > * {
    pointer-events: auto;
  }
}
.view {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 4px 12px;
  border-radius: var(--radius);
  background: var(--deep);
}
.names {
  display: flex;
  gap: 16px;
  margin: 0;
  padding: 0;
  border: 0;
  label {
    cursor: pointer;
  }
  span {
    display: block;
    padding: 6px 0 5px;
    border-bottom: 2px solid transparent;
    color: var(--muted);
    font: 500 17px/1 var(--body);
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
    outline-offset: 5px;
  }
}

@media (max-width: 1240px) {
  .art {
    width: 72vw;
  }
  .lead {
    max-width: 21em;
    font-size: 17px;
  }
}
@media (max-width: 860px) {
  .hero {
    display: flex;
    flex-direction: column;
    height: auto;
    overflow: visible;
  }
  .art {
    position: relative;
    width: 100%;
    height: clamp(230px, 70.5vw, 420px);
  }
  .shade {
    display: none;
  }
  .copy {
    padding-block: 26px 36px;
  }
  h1 {
    margin: 0 0 14px;
    font-size: clamp(42px, 12vw, 80px);
  }
  .lead {
    max-width: 34em;
  }
  .actions {
    margin-top: 22px;
  }
  .tools {
    order: 1;
    min-height: 52px;
  }
  .copy {
    order: 2;
  }
}
</style>
