import type { CharacterId } from "@/types/technique";

export type ChallengeGoal =
  | { kind: "streak"; count: number }
  | { kind: "total"; count: number }
  | { kind: "noMistake"; seconds: number; minimum: number }
  | { kind: "mostReps"; seconds: number; target: number }
  | { kind: "distance"; seconds: number; metres: number }
  | { kind: "bothSides"; count: number };

export interface Challenge {
  id: string;
  name: string;
  goal: ChallengeGoal;
  /** Null calls random moves from the reaction pool. */
  techniqueId: string | null;
  isTimed: boolean;
  characters?: readonly CharacterId[];
}

const MISHIMAS: readonly CharacterId[] = [
  "kazuya",
  "reina",
  "devilJin",
  "jin",
  "heihachi",
];

export const CHALLENGES: Challenge[] = [
  {
    id: "kbd5",
    name: "5 clean backdash cancels in a row",
    techniqueId: "kbd",
    isTimed: false,
    goal: { kind: "streak", count: 5 },
  },
  {
    id: "kbd10",
    name: "10 clean backdash cancels in a row",
    techniqueId: "kbd",
    isTimed: false,
    goal: { kind: "streak", count: 10 },
  },
  {
    id: "kbd20",
    name: "20 clean backdash cancels in a row",
    techniqueId: "kbd",
    isTimed: false,
    goal: { kind: "streak", count: 20 },
  },
  {
    id: "kbd10p",
    name: "10 backdash cancels in a row on time",
    techniqueId: "kbd",
    isTimed: true,
    goal: { kind: "streak", count: 10 },
  },
  {
    id: "kbd30s",
    name: "30 seconds of backdashing without a mistake",
    techniqueId: "kbd",
    isTimed: false,
    goal: { kind: "noMistake", seconds: 30, minimum: 30 },
  },
  {
    id: "kbdMost",
    name: "Most cancels in 10 seconds",
    techniqueId: "kbd",
    isTimed: false,
    goal: { kind: "mostReps", seconds: 10, target: 20 },
  },
  {
    id: "kbdFar",
    name: "Farthest retreat in 10 seconds",
    techniqueId: "kbd",
    isTimed: false,
    goal: { kind: "distance", seconds: 10, metres: 12 },
  },
  {
    id: "wave10",
    name: "10 wavedashes in a row",
    techniqueId: "wavedash",
    isTimed: false,
    goal: { kind: "streak", count: 10 },
  },
  {
    id: "waveFar",
    name: "Farthest wavedash in 10 seconds",
    techniqueId: "wavedash",
    isTimed: false,
    goal: { kind: "distance", seconds: 10, metres: 14 },
  },
  {
    id: "ewgf5",
    name: "5 electrics in a row",
    techniqueId: "ewgf",
    isTimed: true,
    characters: MISHIMAS,
    goal: { kind: "streak", count: 5 },
  },
  {
    id: "ewgf10",
    name: "10 electrics in a row",
    techniqueId: "ewgf",
    isTimed: true,
    characters: MISHIMAS,
    goal: { kind: "streak", count: 10 },
  },
  {
    id: "pewgf3",
    name: "3 perfect electrics",
    techniqueId: "pewgf",
    isTimed: true,
    characters: MISHIMAS,
    goal: { kind: "total", count: 3 },
  },
  {
    id: "ewgfSides",
    name: "5 electrics on each side",
    techniqueId: "ewgf",
    isTimed: true,
    characters: MISHIMAS,
    goal: { kind: "bothSides", count: 5 },
  },
  {
    id: "kbdSides",
    name: "10 backdash cancels on each side",
    techniqueId: "kbd",
    isTimed: false,
    goal: { kind: "bothSides", count: 10 },
  },
  {
    id: "random10",
    name: "10 random moves in a row",
    techniqueId: null,
    isTimed: false,
    goal: { kind: "streak", count: 10 },
  },
];
