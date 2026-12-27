import { defineStore } from "pinia";
import { computed, ref, shallowRef } from "vue";
import type { AttemptRecord } from "@/types/result";
import { dayKey } from "@/engine/analytics/analytics";
import type { Recording } from "@/engine/replay/recording";
import { TrainingDatabase } from "@/engine/storage/database";

const MAX_RECENT_RECORDINGS = 40;
const EXPORT_FORMAT = "tekken-execution-lab/training";

/** Practice history. Everything here comes from real attempts in this browser. */
export const useTraining = defineStore("training", () => {
  const database = new TrainingDatabase();
  const attempts = shallowRef<AttemptRecord[]>([]);
  const recordings = shallowRef<Recording[]>([]);
  const practice = ref<Record<string, number>>({});
  const isLoaded = ref(false);
  const isStored = ref(false);

  let queue: AttemptRecord[] = [];
  let flushTimer: ReturnType<typeof setTimeout> | undefined;

  let loading: Promise<void> | null = null;
  /** Reads the database once, no matter how many pages ask for it. */
  const load = (): Promise<void> => (loading ??= read());
  const read = async (): Promise<void> => {
    isStored.value = await database.connect();
    const [savedAttempts, savedRecordings, savedPractice] = await Promise.all([
      database.all("attempts"),
      database.all("recordings"),
      database.all("practice"),
    ]);
    attempts.value = [...savedAttempts, ...attempts.value].sort(
      (a, b) => a.at - b.at,
    );
    recordings.value = [...recordings.value, ...savedRecordings].sort(
      (a, b) => b.at - a.at,
    );
    practice.value = {
      ...Object.fromEntries(
        savedPractice.map((item) => [item.day, item.seconds]),
      ),
      ...practice.value,
    };
    isLoaded.value = true;
  };

  const flush = (): void => {
    clearTimeout(flushTimer);
    flushTimer = undefined;
    const batch = queue;
    queue = [];
    void database
      .putMany("attempts", batch)
      .catch(() => (isStored.value = false));
  };
  const addAttempt = (attempt: AttemptRecord): void => {
    attempts.value = [...attempts.value, attempt];
    queue.push(attempt);
    flushTimer ??= setTimeout(flush, 1200);
  };

  const addRecording = (recording: Recording): void => {
    const kept: Recording[] = [];
    let recent = 0;
    for (const item of [recording, ...recordings.value]) {
      if (item.isFavourite || recent++ < MAX_RECENT_RECORDINGS) kept.push(item);
      else void database.remove("recordings", item.id);
    }
    recordings.value = kept;
    void database
      .put("recordings", recording)
      .catch(() => (isStored.value = false));
  };
  const toggleFavourite = (id: string): void => {
    recordings.value = recordings.value.map((item) => {
      if (item.id !== id) return item;
      const next = { ...item, isFavourite: !item.isFavourite };
      void database.put("recordings", next);
      return next;
    });
  };
  const removeRecording = (id: string): void => {
    recordings.value = recordings.value.filter((item) => item.id !== id);
    void database.remove("recordings", id);
  };

  const addPractice = (seconds: number): void => {
    const day = dayKey(Date.now());
    const total = (practice.value[day] ?? 0) + seconds;
    practice.value = { ...practice.value, [day]: total };
    void database
      .put("practice", { day, seconds: total })
      .catch(() => (isStored.value = false));
  };

  const resetTechnique = async (techniqueId: string): Promise<void> => {
    flush();
    const removed = attempts.value.filter(
      (item) => item.techniqueId === techniqueId,
    );
    attempts.value = attempts.value.filter(
      (item) => item.techniqueId !== techniqueId,
    );
    const stored = await database.all("attempts");
    const ids = stored
      .filter((item) => item.techniqueId === techniqueId && removed.length > 0)
      .map((item) => item.id);
    await Promise.all(
      ids.map((id) =>
        id === undefined ? undefined : database.remove("attempts", id),
      ),
    );
  };
  const resetAll = async (): Promise<void> => {
    queue = [];
    attempts.value = [];
    practice.value = {};
    recordings.value = [];
    await Promise.all([
      database.clear("attempts"),
      database.clear("practice"),
      database.clear("recordings"),
    ]);
  };

  const exportAll = (settings: unknown): string =>
    JSON.stringify({
      format: EXPORT_FORMAT,
      version: 1,
      exportedAt: new Date().toISOString(),
      settings,
      attempts: attempts.value,
      practice: practice.value,
      recordings: recordings.value,
    });

  /** Merges a backup with what is already here. Attempts that exist are not added twice. */
  const importAll = async (
    text: string,
  ): Promise<{ attempts: number; settings: unknown }> => {
    const data = JSON.parse(text) as {
      format?: string;
      attempts?: AttemptRecord[];
      practice?: Record<string, number>;
      recordings?: Recording[];
      settings?: unknown;
    };
    if (data.format !== EXPORT_FORMAT || !Array.isArray(data.attempts))
      throw new Error("This file is not a training backup from this app.");
    const keyOf = (item: AttemptRecord): string =>
      `${item.at}-${item.techniqueId}-${item.frames}`;
    const known = new Set(attempts.value.map(keyOf));
    const added = data.attempts
      .filter(
        (item) =>
          typeof item.at === "number" &&
          typeof item.techniqueId === "string" &&
          !known.has(keyOf(item)),
      )
      .map(({ id: _id, ...rest }) => rest);
    attempts.value = [...attempts.value, ...added].sort((a, b) => a.at - b.at);
    await database.putMany("attempts", added);
    const merged = { ...practice.value };
    for (const [day, seconds] of Object.entries(data.practice ?? {}))
      merged[day] = Math.max(merged[day] ?? 0, Number(seconds) || 0);
    practice.value = merged;
    await database.putMany(
      "practice",
      Object.entries(merged).map(([day, seconds]) => ({ day, seconds })),
    );
    const ids = new Set(recordings.value.map((item) => item.id));
    const replays = (data.recordings ?? []).filter((item) => !ids.has(item.id));
    recordings.value = [...recordings.value, ...replays].sort(
      (a, b) => b.at - a.at,
    );
    await database.putMany("recordings", replays);
    return { attempts: added.length, settings: data.settings };
  };

  const today = computed(() => practice.value[dayKey(Date.now())] ?? 0);
  if (typeof window !== "undefined") window.addEventListener("pagehide", flush);
  return {
    attempts,
    recordings,
    practice,
    isLoaded,
    isStored,
    today,
    load,
    addAttempt,
    addRecording,
    toggleFavourite,
    removeRecording,
    addPractice,
    resetTechnique,
    resetAll,
    exportAll,
    importAll,
    flush,
  };
});
