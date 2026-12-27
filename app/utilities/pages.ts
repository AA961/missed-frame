export type PageId =
  | "practice"
  | "lab"
  | "techniques"
  | "train"
  | "replays"
  | "progress"
  | "settings"
  | "mechanics";

/** The one list that ties a page of the trainer to its address. */
export const PAGE_ROUTES = {
  practice: "/practice",
  lab: "/controller-lab",
  techniques: "/techniques",
  train: "/challenges",
  replays: "/replays",
  progress: "/analytics",
  mechanics: "/mechanics",
  settings: "/settings",
} as const satisfies Record<PageId, string>;

const PAGE_BY_PATH = new Map(
  Object.entries(PAGE_ROUTES).map(([id, path]) => [
    path as string,
    id as PageId,
  ]),
);

/** The trainer page behind an address, or null for public pages such as the start page or a guide. */
export const pageOfPath = (path: string): PageId | null =>
  PAGE_BY_PATH.get(path.replace(/(.)\/+$/, "$1")) ?? null;

/** The main menu, in order. */
export const MENU: readonly { id: PageId; name: string }[] = [
  { id: "practice", name: "Practice" },
  { id: "lab", name: "Controller Lab" },
  { id: "techniques", name: "Techniques" },
  { id: "train", name: "Challenges" },
  { id: "replays", name: "Replays" },
  { id: "progress", name: "Analytics" },
  { id: "settings", name: "Settings" },
];
