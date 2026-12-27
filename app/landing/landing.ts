import {
  computed,
  inject,
  onBeforeUnmount,
  onMounted,
  provide,
  ref,
  shallowRef,
  watch,
  type InjectionKey,
} from "vue";
import type { Side } from "@/types/input";
import type { CharacterId, Technique } from "@/types/technique";
import { makeLabels } from "@/composables/useLabels";
import { defaultProfiles, type Bindings } from "@/engine/input/bindings";
import type { AvatarId } from "@/render/avatars";
import { parseSettings, SETTINGS_KEY } from "@/stores/settings";
import { methodsFor, techniqueById } from "@/techniques/library";
import { slugOf } from "@/techniques/slugs";
import { buildDemo } from "./demo";
import { PageLoop } from "./pageLoop";
import {
  QUALITY_CHOICES,
  QualityGovernor,
  type QualityChoice,
} from "./quality";
import { usePlayhead } from "./usePlayhead";

/** The two fighters of this page. */
export const CAST_IDS = ["zaid", "sora"] as const satisfies readonly AvatarId[];
export type CastId = (typeof CAST_IDS)[number];

/** Techniques of the strip under the picture, in order. */
export const STRIP_IDS = ["kbd", "ewgf", "wavedash", "forwardDash"] as const;

/** What the visitor picked on this page. It is kept apart from the settings of the trainer. */
const PAGE_KEY = "tekken-execution-lab/start-page";

const readPage = (): Partial<
  Record<"cast" | "quality" | "isLowPower" | "isStill", unknown>
> => {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(PAGE_KEY) ?? "{}");
    return typeof data === "object" && data !== null ? data : {};
  } catch {
    return {};
  }
};

const createLanding = () => {
  const cast = ref<CastId>("zaid");
  const side = ref<Side>("p1");
  const techniqueId = ref<string>("kbd");
  const bindings = shallowRef<Bindings>(defaultProfiles()[0].bindings);
  const character = ref<CharacterId>("kazuya");
  /** True once the saved settings of this browser are known. */
  const isReady = ref(false);
  const isLowPower = ref(false);
  const quality = ref<QualityChoice>("auto");
  const step = ref(0);
  const prefersStill = ref(false);
  /** The visitor's own choice. Null follows the system. */
  const isStillChosen = ref<boolean | null>(null);
  const isStill = computed({
    get: () => isStillChosen.value ?? prefersStill.value,
    set: (value: boolean) => (isStillChosen.value = value),
  });

  const loop = new PageLoop();
  const governor = new QualityGovernor();
  loop.onPicture = (interval, work) => {
    if (quality.value !== "auto" || isLowPower.value) return;
    if (governor.add(interval, work)) step.value = governor.step;
  };

  const technique = computed<Technique>(
    () => techniqueById(techniqueId.value) ?? techniqueById("ewgf")!,
  );
  const labels = computed(() =>
    makeLabels({
      bindings: bindings.value,
      side: side.value,
      notation: "keys",
    }),
  );
  const characterFor = (item: Technique): CharacterId =>
    item.characters.includes(character.value)
      ? character.value
      : item.characters[0];

  /** The trainer, set up for one technique. Everything the address leaves out stays as the player has it. */
  const practiceLink = (item: Technique, method?: string): string => {
    const query = new URLSearchParams({
      technique: slugOf(item),
      ...(isReady.value ? { side: side.value } : {}),
      ...(method ? { method } : {}),
    });
    return `/practice?${query.toString()}`;
  };

  /** The technique of the strip, shown by the big fighter. */
  const demo = computed(() => {
    const own = characterFor(technique.value);
    return buildDemo(technique.value, methodsFor(technique.value, own)[0], own);
  });
  const preview = usePlayhead(() => demo.value.range, 0.5);
  /** The big fighter does the technique and does not stand in the pose of the first picture. */
  const isPreviewing = ref(false);
  const startPreview = (): void => {
    isPreviewing.value = true;
    preview.restart();
  };
  const endPreview = (): void => {
    isPreviewing.value = false;
    preview.pause();
  };
  /** Goes up each time the visitor asks to see the mistake. */
  const mistakeCalls = ref(0);

  const cleanUp: (() => void)[] = [];
  onMounted(() => {
    try {
      const saved = localStorage.getItem(SETTINGS_KEY);
      if (saved) {
        const settings = parseSettings(saved);
        bindings.value = (
          settings.profiles.find((item) => item.id === settings.profileId) ??
          settings.profiles[0]
        ).bindings;
        side.value = settings.side;
        character.value = settings.character;
      }
    } catch {
      // Settings that cannot be read are dealt with by the trainer. The page shows the usual keys.
    }
    const page = readPage();
    cast.value = CAST_IDS.find((id) => id === page.cast) ?? cast.value;
    quality.value =
      QUALITY_CHOICES.find((id) => id === page.quality) ?? quality.value;
    isLowPower.value = page.isLowPower === true;
    isStillChosen.value =
      typeof page.isStill === "boolean" ? page.isStill : null;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const follow = (): void => void (prefersStill.value = reduced.matches);
    follow();
    reduced.addEventListener("change", follow);
    const onVisibility = (): void => loop.setHidden(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    cleanUp.push(
      () => reduced.removeEventListener("change", follow),
      () => document.removeEventListener("visibilitychange", onVisibility),
    );
    isReady.value = true;
  });
  watch([cast, quality, isLowPower, isStillChosen], () => {
    if (!isReady.value) return;
    try {
      localStorage.setItem(
        PAGE_KEY,
        JSON.stringify({
          cast: cast.value,
          quality: quality.value,
          isLowPower: isLowPower.value,
          ...(isStillChosen.value === null
            ? {}
            : { isStill: isStillChosen.value }),
        }),
      );
    } catch {
      // Without storage the choice counts for this visit.
    }
  });
  onBeforeUnmount(() => {
    loop.setHidden(true);
    for (const clean of cleanUp) clean();
  });

  return {
    cast,
    side,
    techniqueId,
    technique,
    bindings,
    character,
    characterFor,
    labels,
    isReady,
    quality,
    step,
    isLowPower,
    isStill,
    demo,
    preview,
    isPreviewing,
    startPreview,
    endPreview,
    mistakeCalls,
    loop,
    practiceLink,
  };
};
export type Landing = ReturnType<typeof createLanding>;

const LANDING: InjectionKey<Landing> = Symbol("landing");
/** Called once, by the page. */
export const provideLanding = (): Landing => {
  const landing = createLanding();
  provide(LANDING, landing);
  return landing;
};
export const useLanding = (): Landing => {
  const landing = inject(LANDING);
  if (!landing) throw new Error("Only for parts of the start page");
  return landing;
};
