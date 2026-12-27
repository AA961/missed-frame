import { computed, ref, type ComputedRef } from "vue";
import { describeMove, keysOf } from "@/engine/coaching/explain";
import { useSettings } from "@/stores/settings";
import { useFrame } from "./useFrame";
import { usePracticeView } from "./usePracticeView";
import { useTrainer } from "./useTrainer";

export interface Prompt {
  text: string;
  tone?: "fix" | "wait";
}
/** How long after a press the next one is spelled out again. */
const IDLE_MS = 900;

/** One line that says what the fingers do next. Null while the player is in the flow, or when help is hidden. */
export const usePrompt = (): ComputedRef<Prompt | null> => {
  const trainer = useTrainer();
  const { state } = useSettings();
  const view = usePracticeView();
  const isIdle = ref(true);
  useFrame((now) => {
    const last = trainer.session.value.history.at(-1);
    const next = !last || now - last.t > IDLE_MS;
    if (next !== isIdle.value) isIdle.value = next;
  });

  return computed<Prompt | null>(() => {
    void trainer.version.value;
    const current = trainer.session.value;
    const context = {
      bindings: view.value.bindings,
      side: view.value.side,
      technique: view.value.technique,
      mover: view.value.mover,
    };
    if (trainer.player.value) return null;
    if (current.countdownLeft > 0)
      return { text: String(current.countdownLeft) };
    if (current.config.mode === "free")
      return {
        text: current.isRunning
          ? "Move as you like. Every move gets its name."
          : "Press any move key to begin.",
      };
    const first = current.route.opening[0] ?? current.route.loop[0];
    if (!current.isRunning) {
      if (current.scenario)
        return { text: "Press start, then watch the partner." };
      return {
        text: first
          ? `Press ${keysOf(first.mask, context)} to begin`
          : "Press start",
      };
    }
    const { outcome, runner, scenario } = current;
    if (scenario && !scenario.isAnswering)
      return {
        text:
          scenario.phase === "windup"
            ? "Now"
            : scenario.phase === "done"
              ? "Reset your hands"
              : "Watch the partner",
      };
    const expected = current.expectedMask;
    if (
      current.areGuidesHidden ||
      !state.hasGuide ||
      !runner ||
      expected === null
    )
      return null;
    if (outcome?.type === "wall" && !current.mask)
      return {
        text:
          state.stageMode === "wallToWall"
            ? "Wall reached. Switch side to go back."
            : "Wall reached. Reset your position to go again.",
        tone: "wait",
      };
    const isLearning = current.config.mode === "learn";
    if (runner.phase === "broken" || runner.phase === "fix")
      return {
        text: describeMove(current.mask, expected, context),
        tone: "fix",
      };
    if (!isLearning && !isIdle.value) return null;
    if (expected === current.mask)
      return {
        text: `${runner.isWaitingForHold ? "Keep holding" : "Hold"} ${keysOf(current.mask, context)}`,
      };
    return { text: describeMove(current.mask, expected, context) };
  });
};
