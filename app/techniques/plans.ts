import type { Side } from "@/types/input";
import type { ModeId } from "./modes";

export interface PlanBlock {
  techniqueId: string;
  mode: ModeId;
  /** A block ends after this many seconds or clean reps, whichever is set. */
  seconds?: number;
  reps?: number;
  isTimed?: boolean;
  speed?: number;
  side?: Side | "switch";
  hasMetronome?: boolean;
  isRest?: boolean;
}

export interface Plan {
  id: string;
  name: string;
  summary: string;
  blocks: PlanBlock[];
  isRepeating?: boolean;
}

const minutes = (value: number): number => Math.round(value * 60);

export const PLAN_LENGTHS = [5, 10, 15, 20, 30] as const;

/** Shares a session length over the core skills. Electrics are left out for characters without them. */
export const buildSession = (length: number, hasElectric: boolean): Plan => {
  const share = (part: number): number => minutes((length * part) / 15);
  const blocks: PlanBlock[] = [
    { techniqueId: "forwardDash", mode: "rhythm", seconds: share(1) },
    { techniqueId: "backdash", mode: "rhythm", seconds: share(1) },
    {
      techniqueId: "kbd",
      mode: "rhythm",
      seconds: share(3),
      hasMetronome: true,
      speed: 0.6,
    },
    {
      techniqueId: "kbd",
      mode: "precision",
      seconds: share(2),
      isTimed: true,
      speed: 0.8,
    },
    { techniqueId: "wavedash", mode: "rhythm", seconds: share(3), speed: 0.6 },
    hasElectric
      ? {
          techniqueId: "ewgf",
          mode: "precision",
          seconds: share(3),
          isTimed: true,
          speed: 1,
        }
      : {
          techniqueId: "crouchDash",
          mode: "precision",
          seconds: share(3),
          isTimed: true,
          speed: 1,
        },
    { techniqueId: "kbd", mode: "rhythm", seconds: share(2), side: "switch" },
  ];
  return {
    id: `daily${length}`,
    name: `${length} minute session`,
    summary:
      "Movement, backdash rhythm and precision, wavedash, electrics, then your other side.",
    blocks,
  };
};

/** Ten steps from single inputs to playing without help. */
export const PROGRESSION: Plan[] = [
  {
    id: "stage1",
    name: "1. Know each input",
    summary: "Step by step, no clock.",
    blocks: [
      { techniqueId: "backdash", mode: "learn", reps: 5 },
      { techniqueId: "forwardDash", mode: "learn", reps: 5 },
      { techniqueId: "crouchDash", mode: "learn", reps: 5 },
    ],
  },
  {
    id: "stage2",
    name: "2. Right order, slowly",
    summary: "Korean backdash and wavedash at your pace.",
    blocks: [
      { techniqueId: "kbd", mode: "learn", reps: 8 },
      { techniqueId: "kbd", mode: "rhythm", reps: 10 },
      { techniqueId: "wavedash", mode: "learn", reps: 6 },
    ],
  },
  {
    id: "stage3",
    name: "3. A steady rhythm",
    summary: "With the metronome at 40 to 50%.",
    blocks: [
      {
        techniqueId: "kbd",
        mode: "rhythm",
        reps: 15,
        speed: 0.4,
        hasMetronome: true,
      },
      {
        techniqueId: "wavedash",
        mode: "rhythm",
        reps: 10,
        speed: 0.5,
        hasMetronome: true,
      },
    ],
  },
  {
    id: "stage4",
    name: "4. Timing checks on",
    summary: "Half speed, every frame judged.",
    blocks: [
      {
        techniqueId: "kbdCancel",
        mode: "precision",
        reps: 10,
        isTimed: true,
        speed: 0.5,
      },
      {
        techniqueId: "kbd",
        mode: "precision",
        reps: 12,
        isTimed: true,
        speed: 0.5,
      },
    ],
  },
  {
    id: "stage5",
    name: "5. Up to full speed",
    summary: "70%, 85%, then 100%.",
    blocks: [
      {
        techniqueId: "kbd",
        mode: "precision",
        reps: 10,
        isTimed: true,
        speed: 0.7,
      },
      {
        techniqueId: "kbd",
        mode: "precision",
        reps: 10,
        isTimed: true,
        speed: 0.85,
      },
      {
        techniqueId: "kbd",
        mode: "precision",
        reps: 10,
        isTimed: true,
        speed: 1,
      },
    ],
  },
  {
    id: "stage6",
    name: "6. Consistency",
    summary: "Longer sets, with a short rest.",
    blocks: [
      { techniqueId: "kbd", mode: "rhythm", seconds: 60 },
      { techniqueId: "kbd", mode: "rhythm", seconds: 15, isRest: true },
      { techniqueId: "wavedash", mode: "rhythm", seconds: 60 },
    ],
  },
  {
    id: "stage7",
    name: "7. The other side",
    summary: "Everything mirrored.",
    blocks: [
      { techniqueId: "kbd", mode: "rhythm", reps: 12, side: "switch" },
      { techniqueId: "wavedash", mode: "rhythm", reps: 10 },
    ],
  },
  {
    id: "stage8",
    name: "8. Combine techniques",
    summary: "Retreat, step, rush in.",
    blocks: [
      { techniqueId: "backdashSidestep", mode: "rhythm", reps: 8 },
      { techniqueId: "dashBlock", mode: "rhythm", reps: 8 },
      { techniqueId: "crouchDash", mode: "rhythm", reps: 8 },
    ],
  },
  {
    id: "stage9",
    name: "9. Under pressure",
    summary: "Random calls and a partner who attacks.",
    blocks: [
      { techniqueId: "dashBlockReact", mode: "rhythm", reps: 8 },
      { techniqueId: "kbd", mode: "reaction", reps: 10 },
    ],
  },
  {
    id: "stage10",
    name: "10. Without help",
    summary: "From memory, guides hidden.",
    blocks: [
      { techniqueId: "kbd", mode: "shadow", reps: 9 },
      { techniqueId: "wavedash", mode: "shadow", reps: 9 },
    ],
  },
];

/** The ten electric levels, from one finger to a perfect route. */
export const ELECTRIC_LEVELS: Plan[] = [
  {
    id: "ewgf1",
    name: "1. Hold down, add forward",
    summary: "Only the diagonal.",
    blocks: [{ techniqueId: "diagonalDrill", mode: "learn", reps: 10 }],
  },
  {
    id: "ewgf2",
    name: "2. Hold down, add forward and punch",
    summary: "No clock yet.",
    blocks: [{ techniqueId: "syncDrill", mode: "rhythm", reps: 15 }],
  },
  {
    id: "ewgf3",
    name: "3. Same frame",
    summary: "The sync drill with timing on.",
    blocks: [
      {
        techniqueId: "syncDrill",
        mode: "precision",
        reps: 15,
        isTimed: true,
        speed: 1,
      },
    ],
  },
  {
    id: "ewgf4",
    name: "4. The whole motion, slowly",
    summary: "Order only.",
    blocks: [
      { techniqueId: "ewgf", mode: "learn", reps: 5 },
      { techniqueId: "ewgf", mode: "rhythm", reps: 10 },
    ],
  },
  {
    id: "ewgf5",
    name: "5. Electric at full speed",
    summary: "Timing on.",
    blocks: [
      {
        techniqueId: "ewgf",
        mode: "precision",
        reps: 10,
        isTimed: true,
        speed: 1,
      },
    ],
  },
  {
    id: "ewgf6",
    name: "6. Repeated electrics",
    summary: "Two in a row.",
    blocks: [
      {
        techniqueId: "doubleElectric",
        mode: "precision",
        reps: 5,
        isTimed: true,
        speed: 1,
      },
    ],
  },
  {
    id: "ewgf7",
    name: "7. Both sides",
    summary: "Ten here, ten there.",
    blocks: [
      {
        techniqueId: "ewgf",
        mode: "precision",
        reps: 10,
        isTimed: true,
        speed: 1,
      },
      {
        techniqueId: "ewgf",
        mode: "precision",
        reps: 10,
        isTimed: true,
        speed: 1,
        side: "switch",
      },
    ],
  },
  {
    id: "ewgf8",
    name: "8. After movement",
    summary: "Backdash, sidestep and wavedash into electric.",
    blocks: [
      {
        techniqueId: "backdashElectric",
        mode: "precision",
        reps: 5,
        isTimed: true,
        speed: 1,
      },
      {
        techniqueId: "sidestepElectric",
        mode: "precision",
        reps: 5,
        isTimed: true,
        speed: 1,
      },
      {
        techniqueId: "waveElectric",
        mode: "precision",
        reps: 5,
        isTimed: true,
        speed: 1,
      },
    ],
  },
  {
    id: "ewgf9",
    name: "9. Under pressure",
    summary: "Block or make it whiff, then electric.",
    blocks: [
      {
        techniqueId: "punishElectric",
        mode: "precision",
        reps: 5,
        isTimed: true,
        speed: 1,
      },
      {
        techniqueId: "whiffElectric",
        mode: "precision",
        reps: 5,
        isTimed: true,
        speed: 1,
      },
    ],
  },
  {
    id: "ewgf10",
    name: "10. Perfect electric",
    summary: "One frame per step, slow first.",
    blocks: [
      {
        techniqueId: "pewgf",
        mode: "precision",
        reps: 5,
        isTimed: true,
        speed: 0.3,
      },
      {
        techniqueId: "pewgf",
        mode: "precision",
        reps: 5,
        isTimed: true,
        speed: 0.6,
      },
      {
        techniqueId: "pewgf",
        mode: "precision",
        reps: 3,
        isTimed: true,
        speed: 1,
      },
    ],
  },
];

export const blockLabel = (
  block: PlanBlock,
  nameOf: (id: string) => string,
): string => {
  if (block.isRest) return `Rest ${block.seconds} s`;
  const amount = block.reps
    ? `${block.reps} x`
    : `${Math.round(((block.seconds ?? 60) / 60) * 10) / 10} min`;
  const extras = [
    block.speed ? `${Math.round(block.speed * 100)}%` : "",
    block.isTimed ? "timing on" : "",
    block.side === "switch" ? "switch side" : "",
  ].filter(Boolean);
  return `${amount} ${nameOf(block.techniqueId)}${extras.length ? ` (${extras.join(", ")})` : ""}`;
};
