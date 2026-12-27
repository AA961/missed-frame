import { reactive } from "vue";

/** What the frame around the pages has to know about the trainer, without loading the trainer for it. */
const shell = reactive({
  /** Set once keys, controllers and the clock are running. */
  isReady: false,
  /** The page menu makes room for the stage while you practise. */
  hasNav: true,
});
export const useTrainingShell = () => shell;
