import { computed, type WritableComputedRef } from "vue";
import { useRouter } from "vue-router";
import { PAGE_ROUTES, pageOfPath, type PageId } from "@/utilities/pages";

/**
 * The open page, read from the address and changed by going there. The router is the only place that knows it.
 * Works with the router of Nuxt and with the in-memory router of the single HTML file.
 */
export const useTrainingNavigation = (): WritableComputedRef<
  PageId | null,
  PageId
> => {
  const router = useRouter();
  return computed({
    get: () => pageOfPath(router.currentRoute.value.path),
    set: (id) => {
      if (pageOfPath(router.currentRoute.value.path) !== id)
        void router.push(PAGE_ROUTES[id]);
    },
  });
};
