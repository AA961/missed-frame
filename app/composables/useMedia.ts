import { onBeforeUnmount, ref, type Ref } from "vue";

/** Whether a media query holds now. Only for pages that exist in the browser alone. */
export const useMedia = (query: string): Ref<boolean> => {
  const media = matchMedia(query);
  const holds = ref(media.matches);
  const update = (): void => void (holds.value = media.matches);
  media.addEventListener("change", update);
  onBeforeUnmount(() => media.removeEventListener("change", update));
  return holds;
};
