import { effectScope } from "vue";

const disposers = new Set<() => void>();

/**
 * Makes one shared instance for the whole browser tab. It lives in its own scope, so its watchers go on
 * when the page that asked for it first is left. A server answers many people, so there it refuses to run.
 */
export const oncePerBrowser = <T>(
  name: string,
  create: () => T,
  dispose?: (instance: T) => void,
): (() => T) => {
  let shared: { instance: T } | null = null;
  return () => {
    if (import.meta.server)
      throw new Error(`${name} only exists in the browser`);
    if (shared) return shared.instance;
    const scope = effectScope(true);
    const made = { instance: scope.run(create) as T };
    shared = made;
    const clear = (): void => {
      dispose?.(made.instance);
      scope.stop();
      shared = null;
      disposers.delete(clear);
    };
    disposers.add(clear);
    return made.instance;
  };
};

/** Ends everything made above. Only for when the app itself goes away. */
export const disposeShared = (): void =>
  [...disposers].reverse().forEach((dispose) => dispose());
