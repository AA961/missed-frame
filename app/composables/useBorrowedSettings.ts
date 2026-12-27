import { onScopeDispose } from "vue";
import { useSettings } from "@/stores/settings";

/** For an exercise that needs its own pace and guides. The player's choices come back when it closes. */
export const useBorrowedSettings = (): void => {
  const { state } = useSettings();
  const { mode, isTimed, speed, hasGuide, side } = state;
  const metronome = { ...state.metronome };
  const autoSpeed = { ...state.autoSpeed };
  onScopeDispose(() => {
    Object.assign(state, { mode, isTimed, speed, hasGuide, side });
    Object.assign(state.metronome, metronome);
    Object.assign(state.autoSpeed, autoSpeed);
  });
};
