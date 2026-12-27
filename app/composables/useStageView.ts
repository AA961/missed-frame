import { computed } from "vue";
import { NEXT_VIEWS, type PracticeViewId } from "@/stores/displaySettings";
import { useSettings } from "@/stores/settings";

/** What fills the stage of the Practice page. The session goes on whatever is chosen. */
export const useStageView = () => {
  const { state } = useSettings();
  const view = computed<PracticeViewId>({
    get: () => (state.lab.hasPracticeHands ? state.display.view : "character"),
    set: (next) => {
      state.lab.hasPracticeHands = next !== "character";
      if (next !== "character") state.display.view = next;
    },
  });
  /** The view one click away. Null when this one has no neighbour. */
  const next = computed(() => NEXT_VIEWS[view.value] ?? null);
  const goOn = (): void => {
    if (next.value) view.value = next.value;
  };
  return { view, next, goOn };
};
