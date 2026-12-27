import type { AttemptRecord, MistakeCode, SpeedClass } from "@/types/result";
import type { Side } from "@/types/input";

export interface Summary {
  attempts: number;
  successes: number;
  /** 0 to 1, or null when there is nothing to divide. */
  accuracy: number | null;
  bestStreak: number;
  currentStreak: number;
  averageFrames: number | null;
  medianFrames: number | null;
  fastestFrames: number | null;
  /** Standard deviation of clean reps, in frames. Lower is steadier. */
  spread: number | null;
}

const mean = (values: number[]): number | null =>
  values.length
    ? values.reduce((sum, value) => sum + value, 0) / values.length
    : null;

export const median = (values: number[]): number | null => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
};

export const deviation = (values: number[]): number | null => {
  const average = mean(values);
  if (average === null || values.length < 2) return null;
  return Math.sqrt(
    values.reduce((sum, value) => sum + (value - average) ** 2, 0) /
      values.length,
  );
};

/** Expects attempts in the order they happened. */
export const summarise = (attempts: readonly AttemptRecord[]): Summary => {
  const clean = attempts.filter((item) => item.isOk);
  const lengths = clean
    .map((item) => item.frames)
    .filter((frames) => frames > 0);
  let best = 0;
  let streak = 0;
  for (const item of attempts) {
    streak = item.isOk ? streak + 1 : 0;
    best = Math.max(best, streak);
  }
  return {
    attempts: attempts.length,
    successes: clean.length,
    accuracy: attempts.length ? clean.length / attempts.length : null,
    bestStreak: best,
    currentStreak: streak,
    averageFrames: mean(lengths),
    medianFrames: median(lengths),
    fastestFrames: lengths.length ? Math.min(...lengths) : null,
    spread: deviation(lengths),
  };
};

export interface AttemptFilter {
  techniqueId?: string;
  character?: string;
  side?: Side;
  speedClass?: SpeedClass;
  since?: number;
  code?: MistakeCode;
}

export const filterAttempts = (
  attempts: readonly AttemptRecord[],
  filter: AttemptFilter,
): AttemptRecord[] =>
  attempts.filter(
    (item) =>
      (!filter.techniqueId || item.techniqueId === filter.techniqueId) &&
      (!filter.character || item.character === filter.character) &&
      (!filter.side || item.side === filter.side) &&
      (!filter.speedClass || item.speedClass === filter.speedClass) &&
      (!filter.since || item.at >= filter.since) &&
      (!filter.code || item.code === filter.code),
  );

export interface MistakeCount {
  code: MistakeCode;
  count: number;
  share: number;
}

export const mistakeCounts = (
  attempts: readonly AttemptRecord[],
): MistakeCount[] => {
  const counts = new Map<MistakeCode, number>();
  for (const item of attempts)
    if (item.code) counts.set(item.code, (counts.get(item.code) ?? 0) + 1);
  const total = [...counts.values()].reduce((sum, value) => sum + value, 0);
  return [...counts]
    .map(([code, count]) => ({ code, count, share: count / total }))
    .sort((a, b) => b.count - a.count);
};

export const dayKey = (at: number): string => {
  const date = new Date(at);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

export interface DayPoint {
  day: string;
  attempts: number;
  accuracy: number;
  seconds: number;
}

export const byDay = (
  attempts: readonly AttemptRecord[],
  practice: Record<string, number>,
  days: number,
  now: number,
): DayPoint[] =>
  Array.from({ length: days }, (_, index) => {
    const date = new Date(now);
    date.setDate(date.getDate() - (days - 1 - index));
    const day = dayKey(date.getTime());
    const items = attempts.filter((item) => dayKey(item.at) === day);
    return {
      day,
      attempts: items.length,
      accuracy: items.length
        ? items.filter((item) => item.isOk).length / items.length
        : 0,
      seconds: practice[day] ?? 0,
    };
  });

/** Counts of punch timing, from `from` to `to` frames around the diagonal. The ends collect everything beyond. */
export const syncHistogram = (
  attempts: readonly AttemptRecord[],
  from = -6,
  to = 6,
): { sync: number; count: number }[] => {
  const bins = Array.from({ length: to - from + 1 }, (_, index) => ({
    sync: from + index,
    count: 0,
  }));
  for (const item of attempts) {
    if (item.sync === undefined) continue;
    bins[Math.max(from, Math.min(to, item.sync)) - from].count++;
  }
  return bins;
};

export interface Recommendation {
  id: string;
  text: string;
  action: {
    techniqueId: string;
    side?: Side;
    isTimed?: boolean;
    speed?: number;
    mode?: string;
  };
  button: string;
}

/** The isolated exercise for a mistake. */
export const drillFor = (
  code: MistakeCode,
  techniqueId: string,
): Recommendation["action"] => {
  const isElectric = /electric|ewgf|wgf/i.test(techniqueId);
  switch (code) {
    case "attackEarly":
    case "attackLate":
      return {
        techniqueId: "syncDrill",
        isTimed: true,
        speed: 0.5,
        mode: "precision",
      };
    case "missingDiagonal":
      return {
        techniqueId: isElectric ? "diagonalDrill" : techniqueId,
        isTimed: false,
        mode: "learn",
      };
    case "timingEarly":
    case "timingLate":
      return techniqueId === "kbd"
        ? {
            techniqueId: "kbdCancel",
            isTimed: true,
            speed: 0.5,
            mode: "precision",
          }
        : { techniqueId, isTimed: true, speed: 0.5, mode: "precision" };
    case "slowMotion":
      return {
        techniqueId: "pewgf",
        isTimed: true,
        speed: 0.25,
        mode: "precision",
      };
    case "overlap":
    case "releasedAnchor":
    case "releasedEarly":
    case "extraKey":
      return { techniqueId, isTimed: false, speed: 0.4, mode: "learn" };
    default:
      return { techniqueId, isTimed: false, speed: 0.5, mode: "rhythm" };
  }
};

const MIN_SAMPLE = 12;

/** Suggestions from recorded attempts only. Nothing is shown until there is enough to go on. */
export const recommend = (
  attempts: readonly AttemptRecord[],
  nameOf: (id: string) => string,
  nameOfMistake: (code: MistakeCode) => string,
): Recommendation[] => {
  const recent = attempts.slice(-600);
  const result: Recommendation[] = [];
  const ids = [...new Set(recent.map((item) => item.techniqueId))];
  for (const id of ids) {
    const mine = recent.filter((item) => item.techniqueId === id);
    const p1 = summarise(mine.filter((item) => item.side === "p1"));
    const p2 = summarise(mine.filter((item) => item.side === "p2"));
    if (
      p1.attempts >= MIN_SAMPLE &&
      p2.attempts >= MIN_SAMPLE &&
      p1.accuracy !== null &&
      p2.accuracy !== null &&
      Math.abs(p1.accuracy - p2.accuracy) >= 0.15
    ) {
      const side: Side = p1.accuracy < p2.accuracy ? "p1" : "p2";
      const weak = side === "p1" ? p1.accuracy : p2.accuracy;
      const strong = side === "p1" ? p2.accuracy : p1.accuracy;
      result.push({
        id: `side-${id}`,
        text: `${nameOf(id)} is ${Math.round(weak * 100)}% on ${side.toUpperCase()} and ${Math.round(strong * 100)}% on the other side.`,
        action: { techniqueId: id, side },
        button: `Practise ${side.toUpperCase()}`,
      });
    }
    const last = mine.slice(-30);
    const [top] = mistakeCounts(last);
    if (top && last.length >= MIN_SAMPLE && top.count >= 4) {
      result.push({
        id: `mistake-${id}`,
        text: `${nameOfMistake(top.code)}: ${top.count} of your last ${last.length} ${nameOf(id)} attempts.`,
        action: drillFor(top.code, id),
        button: "Practise this mistake",
      });
    }
    const distances = mine
      .filter((item) => item.isOk && item.cancelFrame !== undefined)
      .slice(-20);
    const cancel = mean(distances.map((item) => item.cancelFrame ?? 0));
    if (
      id === "kbd" &&
      distances.length >= MIN_SAMPLE &&
      cancel !== null &&
      (cancel < 10 || cancel > 15)
    ) {
      result.push({
        id: "cancel",
        text: `Your backdash cancel lands on frame ${cancel.toFixed(1)} on average. The target is 11 to 13.`,
        action: {
          techniqueId: "kbdCancel",
          isTimed: true,
          speed: 0.5,
          mode: "precision",
        },
        button: "Drill the cancel",
      });
    }
  }
  return result.slice(0, 5);
};
