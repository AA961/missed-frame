<script setup lang="ts">
import { nextTick, useTemplateRef, watch } from "vue";
import { isKeyboardCaptured } from "@/composables/useKeyboard";
import { useQuestion } from "@/composables/useConfirm";

const open = useQuestion();
const dialog = useTemplateRef<HTMLDialogElement>("dialog");

watch(open, async (current) => {
  isKeyboardCaptured.value = current !== null;
  if (!current) return dialog.value?.close();
  await nextTick();
  dialog.value?.showModal();
});
</script>

<template>
  <dialog
    ref="dialog"
    aria-labelledby="question-title"
    @cancel.prevent="open?.answer('cancel')"
  >
    <template v-if="open">
      <h2 id="question-title">{{ open.question.title }}</h2>
      <p>{{ open.question.text }}</p>
      <div class="row">
        <button
          v-for="choice in open.question.choices"
          :key="choice.id"
          type="button"
          class="btn"
          :class="{
            'is-primary': choice.isPrimary,
            'is-danger': choice.isDanger,
          }"
          @click="open.answer(choice.id)"
        >
          {{ choice.name }}
        </button>
        <button
          type="button"
          class="btn is-quiet"
          @click="open.answer('cancel')"
        >
          Cancel
        </button>
      </div>
    </template>
  </dialog>
</template>

<style scoped lang="scss">
dialog {
  width: min(440px, calc(100vw - 32px));
  padding: 22px;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--text);
  &::backdrop {
    background: rgb(0 0 0 / 0.6);
  }
  p {
    margin: 8px 0 18px;
    color: var(--muted);
  }
}
</style>
