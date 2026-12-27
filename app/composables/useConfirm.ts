import { shallowRef } from "vue";

export interface Question {
  title: string;
  text: string;
  choices: {
    id: string;
    name: string;
    isDanger?: boolean;
    isPrimary?: boolean;
  }[];
}

const open = shallowRef<{
  question: Question;
  answer: (id: string) => void;
} | null>(null);

/** Asks through the app's own dialog. Resolves with the chosen id, or "cancel". */
export const ask = (question: Question): Promise<string> =>
  new Promise((resolve) => {
    open.value = {
      question,
      answer: (id) => {
        open.value = null;
        resolve(id);
      },
    };
  });

export const useQuestion = () => open;
