<script setup lang="ts">
import { computed } from "vue";
import type { RepResult } from "@/types/result";
import type { Advice } from "@/engine/coaching/explain";
import { DIR_NAMES, dirOfMask } from "@/engine/input/direction";
import { explainWithFingers } from "@/engine/coaching/fingerCoach";
import { codeLabel } from "@/engine/input/bindings";
import { usePracticeView } from "@/composables/usePracticeView";
import { useControllers } from "@/composables/useControllers";
import { useLab } from "@/composables/useLab";
import { usePrompt } from "@/composables/usePrompt";
import { useTrainer } from "@/composables/useTrainer";
import { useSettings } from "@/stores/settings";
import { MISTAKE_CODES } from "@/types/result";
import { notesFor } from "@/techniques/library";
import AppIcon from "@/components/ui/AppIcon.vue";
import ElectricLanes from "./ElectricLanes.vue";

const trainer = useTrainer();
const { state } = useSettings();
const lab = useLab();
const controllers = useControllers();
const view = usePracticeView();

interface Note extends Partial<Advice> {
  tone: "good" | "bad" | "neutral";
  title: string;
  result?: RepResult;
}

const live = computed<Note>(() => {
  void trainer.version.value;
  const { outcome, results, technique } = trainer.session.value;
  if (outcome?.type === "rep")
    return {
      ...trainer.adviceFor(outcome.result),
      tone: outcome.result.isOk ? "good" : "bad",
      result: outcome.result,
    };
  if (outcome?.type === "wall")
    return {
      tone: "neutral",
      title: "Wall reached",
      what: "No more room this way.",
      fix: "Reset your position, switch side, or pick another stage length in the options.",
    };
  if (outcome?.type === "note")
    return { tone: "bad", title: outcome.title, what: outcome.text };
  if (outcome?.type === "chainEnd")
    return {
      tone: "neutral",
      title: "Chain ended",
      what: "You let go, so the chain is over. That is fine.",
      fix: "Start again from the opening tap.",
      result: results[results.length - 1],
    };
  if (outcome?.type === "detection")
    return {
      tone: outcome.detection.isGood ? "good" : "neutral",
      title: outcome.detection.name,
      what: outcome.detection.detail,
    };
  const [tip] = notesFor(technique, view.value.route).tips;
  return {
    tone: "neutral",
    title: technique.name,
    what: technique.purpose,
    fix: tip,
  };
});

const replayNote = computed<Note | null>(() => {
  const player = trainer.player.value;
  void trainer.pulse.value;
  if (!player) return null;
  const { activeMistake, inputIndex, replay } = player;
  if (activeMistake)
    return {
      ...trainer.adviceFor(
        { isOk: false, mistake: activeMistake.mistake } as RepResult,
        trainer.replayContext.value,
      ),
      tone: "bad",
    };
  const item = replay.inputs[inputIndex];
  if (!item)
    return {
      tone: "neutral",
      title: "Before the first input",
      what: "Press play, or step with the arrow keys.",
    };
  const labels = view.value.labels;
  return {
    tone: "neutral",
    title: `Input ${inputIndex + 1} of ${replay.inputs.length}: ${codeLabel(item.code)} ${item.isDown ? "pressed" : "released"}`,
    what: `Before: ${labels.state(item.heldBefore)}. After: ${labels.state(item.heldAfter)}, which is ${DIR_NAMES[dirOfMask(item.heldAfter)]}.`,
    fix: `Correct here: ${labels.state(item.expectedMask)}.`,
  };
});
const note = computed(() => replayNote.value ?? live.value);
const prompt = usePrompt();
/** One headline: what to do now, or else what just happened. */
const title = computed(() => prompt.value?.text ?? note.value.title);
const lines = computed(() => {
  const { what, fix, tone } = note.value;
  // The headline already says how to put it right.
  if (prompt.value?.tone === "fix") return [what];
  // Between two tries one piece of advice is enough.
  return tone === "neutral" && prompt.value && fix ? [fix] : [what, fix];
});
/** The same mistake told by finger. It comes from the inputs and the finger plan, so it is an inference. */
const byFinger = computed(() => {
  void trainer.pulse.value;
  const player = trainer.player.value;
  const mistake = player
    ? player.activeMistake?.mistake
    : note.value.result?.mistake;
  if (!mistake) return null;
  return explainWithFingers(
    mistake,
    player
      ? lab.setupForRecording(player.replay.recording)
      : controllers.playSetup.value,
  );
});
const detections = computed(() => {
  void trainer.version.value;
  return trainer.player.value
    ? []
    : trainer.session.value.detections.slice(1, 6);
});
const hasRecording = computed(
  () => (
    void trainer.version.value,
    trainer.lastRecording.value !== null || trainer.session.value.attempts > 0
  ),
);
const canPractise = computed(
  () =>
    !trainer.player.value &&
    note.value.result?.mistake !== undefined &&
    MISTAKE_CODES.includes(note.value.result.mistake.code),
);
</script>

<template>
  <section class="coach" :class="`is-${note.tone}`" aria-label="Coach">
    <header>
      <h3>
        <AppIcon
          v-if="note.tone !== 'neutral'"
          :name="note.tone === 'good' ? 'check' : 'cross'"
        /><span aria-live="polite">{{ title }}</span>
      </h3>
      <button
        v-if="!trainer.player.value && hasRecording"
        type="button"
        class="btn is-small"
        title="Replay the last attempt in slow motion (P)"
        @click="trainer.replayLast()"
      >
        <AppIcon name="play" :size="14" />Replay
      </button>
      <button
        v-if="canPractise"
        type="button"
        class="btn is-small"
        title="Practise this mistake on its own"
        @click="note.result && trainer.practiseMistake(note.result)"
      >
        Drill it
      </button>
    </header>
    <template v-if="state.hasCoaching || trainer.player.value">
      <ElectricLanes
        v-if="
          trainer.player.value &&
          note.result?.electric &&
          note.result.segments.length
        "
        :result="note.result"
      />
      <p v-for="(text, index) in lines.filter(Boolean)" :key="index">
        {{ text }}
      </p>
      <p
        v-if="trainer.player.value && byFinger && byFinger.fix !== note.fix"
        class="finger"
        title="Worked out from your inputs and your finger plan. The app cannot see your hands."
      >
        <b>Fingers:</b> {{ byFinger.what }} {{ byFinger.fix }}
      </p>
    </template>
    <ul v-if="detections.length" class="row">
      <li v-for="(item, index) in detections" :key="index" class="label">
        {{ item.name }}
      </li>
    </ul>
  </section>
</template>

<style scoped lang="scss">
.coach {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  min-height: 0;
  padding: 12px 16px;
  overflow-y: auto;
}
header {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}
h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-height: 34px;
  font-size: 25px;
  font-weight: 700;
  line-height: 1.15;
}
.is-good h3 {
  color: var(--accent);
}
.is-bad h3 {
  color: var(--wrong);
}
p {
  color: var(--muted);
  line-height: 1.4;
}
.finger {
  padding-top: 4px;
  border-top: 1px solid var(--line);
}
ul {
  gap: 4px 12px;
}
</style>
