import { createMemoryHistory, createRouter, type Router } from "vue-router";
import { PAGE_ROUTES } from "@/utilities/pages";
import LabPage from "@/views/LabPage.vue";
import MechanicsPage from "@/views/MechanicsPage.vue";
import PracticePage from "@/views/PracticePage.vue";
import ProgressPage from "@/views/ProgressPage.vue";
import ReplaysPage from "@/views/ReplaysPage.vue";
import SettingsPage from "@/views/SettingsPage.vue";
import TechniquesPage from "@/views/TechniquesPage.vue";
import TrainPage from "@/views/TrainPage.vue";

const VIEWS = {
  practice: PracticePage,
  lab: LabPage,
  techniques: TechniquesPage,
  train: TrainPage,
  replays: ReplaysPage,
  progress: ProgressPage,
  mechanics: MechanicsPage,
  settings: SettingsPage,
} as const satisfies Record<keyof typeof PAGE_ROUTES, unknown>;

/** A file opened from the disk has no addresses of its own, so the pages only live in memory. */
export const makeRouter = async (): Promise<Router> => {
  const ids = Object.keys(PAGE_ROUTES) as (keyof typeof PAGE_ROUTES)[];
  const router = createRouter({
    history: createMemoryHistory(),
    routes: ids.map((id) => ({ path: PAGE_ROUTES[id], component: VIEWS[id] })),
  });
  await router.push(PAGE_ROUTES.practice);
  return router;
};
