// Data as the Vue version stored it: settings of version 1, and records of the kind its database holds.
export const LEGACY_SETTINGS = {
  version: 1,
  profileId: "mine",
  character: "jin",
  side: "p2",
  techniqueId: "wavedash",
  mode: "precision",
  isTimed: true,
  speed: 0.75,
  theme: "crimson",
  layout: "advanced",
  bests: { "streak/kbd/p1/full": 23 },
  finishedPlans: { "electric-3": 1764000000000 },
  stageMode: "walls",
  hasAutoFullscreen: false,
  arena: { quality: "medium" },
  lab: { graphics: { quality: "flat" }, hand: { style: "dark" } },
  customPlans: [
    {
      id: "plan-own",
      name: "My warm-up",
      summary: "Your own session.",
      isRepeating: false,
      blocks: [{ techniqueId: "kbd", mode: "rhythm", seconds: 60 }],
    },
  ],
  customDrills: [
    {
      id: "drill-own",
      name: "My drill",
      lines: ["b@4(1-10) n@3(1-10) b@6(1-18)"],
      characters: ["jin", "kazuya"],
      purpose: "",
      electricButton: null,
    },
  ],
};
const DAY = 86400000;
const START = Date.UTC(2026, 10, 1, 18);
export const LEGACY_ATTEMPTS = Array.from({ length: 120 }, (_, index) => ({
  at: START + Math.floor(index / 12) * DAY + index * 4000,
  techniqueId: index % 3 ? "kbd" : "ewgf",
  routeId: index % 3 ? "hold" : "full",
  character: "jin",
  side: index % 2 ? "p1" : "p2",
  mode: "rhythm",
  speedClass: "slow",
  speed: 0.6,
  isOk: index % 4 !== 0,
  verdict: index % 4 ? "correct" : "mistake",
  frames: 20 + (index % 7),
  ms: 400 + index,
  ...(index % 4 ? {} : { code: "overlap", input: "fwd" }),
}));
export const LEGACY_PRACTICE = Array.from({ length: 10 }, (_, index) => ({
  day: new Date(START + index * DAY).toISOString().slice(0, 10),
  seconds: 300 + index * 20,
}));

/** Runs in the page, before the app: writes the old database exactly as version 1 created it. */
export const writeLegacyDatabase = ({ attempts, practice, recordings }) =>
  new Promise((done, fail) => {
    const opening = indexedDB.open("tekken-execution-lab", 1);
    opening.onupgradeneeded = () => {
      opening.result.createObjectStore("attempts", {
        keyPath: "id",
        autoIncrement: true,
      });
      opening.result.createObjectStore("recordings", { keyPath: "id" });
      opening.result.createObjectStore("practice", { keyPath: "day" });
    };
    opening.onerror = () => fail(opening.error);
    opening.onsuccess = () => {
      const transaction = opening.result.transaction(
        ["attempts", "practice", "recordings"],
        "readwrite",
      );
      attempts.forEach((item) => transaction.objectStore("attempts").put(item));
      practice.forEach((item) => transaction.objectStore("practice").put(item));
      recordings.forEach((item) =>
        transaction.objectStore("recordings").put(item),
      );
      transaction.oncomplete = () => {
        opening.result.close();
        done();
      };
    };
  });
export const countRecords = () =>
  new Promise((done, fail) => {
    const opening = indexedDB.open("tekken-execution-lab");
    opening.onerror = () => fail(opening.error);
    opening.onsuccess = async () => {
      const db = opening.result;
      const count = (name) =>
        new Promise((ready) => {
          const request = db.transaction(name).objectStore(name).count();
          request.onsuccess = () => ready(request.result);
        });
      const all = {
        version: db.version,
        attempts: await count("attempts"),
        recordings: await count("recordings"),
        practice: await count("practice"),
      };
      db.close();
      done(all);
    };
  });
