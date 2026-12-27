import type {
  CategoryId,
  CharacterId,
  Confidence,
  ElectricRule,
  Route,
  Technique,
} from "../types/technique";
import { expandOptional, parseSequence } from "./parseSequence";

const EVERYONE: readonly CharacterId[] = [
  "kazuya",
  "reina",
  "devilJin",
  "jin",
  "heihachi",
  "generic",
];
const MISHIMAS: readonly CharacterId[] = [
  "kazuya",
  "reina",
  "devilJin",
  "jin",
  "heihachi",
];

export const CATEGORY_NAMES: Record<CategoryId, string> = {
  basics: "Basic movement",
  side: "Side movement",
  motions: "Motions and crouch",
  backdash: "Korean backdash",
  mishima: "Crouch dash and wavedash",
  electric: "Wind God Fist and electrics",
  advanced: "Advanced Mishima",
  defence: "Defence and reactions",
  fingers: "Finger drills",
  custom: "My drills",
};

export const CHARACTER_INFO: Record<
  CharacterId,
  { name: string; note: string }
> = {
  kazuya: {
    name: "Kazuya",
    note: "Electric by three routes. The two shortcuts reach i13.",
  },
  reina: {
    name: "Reina",
    note: "Electric and Electric War God Kick. The f,n,df shortcut is reported by players, not listed on Wavu Wiki.",
  },
  devilJin: {
    name: "Devil Jin",
    note: "Electric by the full motion or the f,n,df shortcut.",
  },
  jin: {
    name: "Jin",
    note: "Electric Wind Hook Fist by the full motion. The electric uppercut on 1 also has a shortcut.",
  },
  heihachi: {
    name: "Heihachi",
    note: "Electric and electric Thunder God Fist, both with the f,n,df shortcut.",
  },
  generic: {
    name: "Generic movement",
    note: "Movement that every fighter shares. No electrics.",
  },
};

interface RouteInput {
  id: string;
  name: string;
  text: string;
  confidence?: Confidence;
  note?: string;
  mistakes?: string[];
  tips?: string[];
  characters?: readonly CharacterId[];
  anchor?: "back";
  needsNeutralSocd?: boolean;
}

export const buildRoutes = (inputs: RouteInput[]): Route[] =>
  inputs.flatMap((input) => {
    const { opening, loop } = parseSequence(input.text);
    const variants = expandOptional(opening);
    return (variants.length ? variants : [[]]).map((steps, index) => ({
      ...input,
      id: index === 0 ? input.id : `${input.id}~${index}`,
      confidence: input.confidence ?? "verified",
      opening: steps,
      loop,
    }));
  });

interface TechniqueInput extends Omit<
  Technique,
  "routes" | "characters" | "sources" | "confidence"
> {
  routes: string | RouteInput[];
  characters?: readonly CharacterId[];
  sources?: string[];
  confidence?: Confidence;
}

const define = (input: TechniqueInput): Technique => ({
  ...input,
  characters: input.characters ?? EVERYONE,
  sources: input.sources ?? ["trainer"],
  confidence: input.confidence ?? "target",
  routes: buildRoutes(
    typeof input.routes === "string"
      ? [
          {
            id: "main",
            name: "Standard",
            text: input.routes,
            confidence: input.confidence ?? "target",
          },
        ]
      : input.routes,
  ),
});

const windGodFist = (goal: ElectricRule["goal"]): ElectricRule => ({
  goal,
  button: "2",
  startup: 11,
  moveName: "Wind God Fist",
  electricName: "Electric",
});

const TAP = "@3(1-8)<20";
const CD_IN = `f${TAP} n@2(1-6)<10 d@2(1-6)<10`;
const DASH = `f@4(1-10)<20 n@3(1-10)<20 f@8(1-16)`;

const FULL = {
  id: "full",
  name: "Full motion",
  text: `${CD_IN} df:2`,
  note: "Works for every electric character.",
};
const MIST = {
  id: "mist",
  name: "Skip down: f, n, df+2",
  text: "f@2(1-6)<10 n@2(1-6)<10 df:2",
  note: "Mist Step route. One frame shorter than the full motion, so it can reach i13.",
};
const SKIP_NEUTRAL = {
  id: "slide",
  name: "Skip neutral: f, d, df+2",
  text: "f@2(1-6)<10 d@2(1-6)<10 df:2",
  confidence: "community" as const,
  characters: ["kazuya"] as const,
  note: "Let go of forward and press down on the same frame. Reported by two Kazuya guides, not by Wavu Wiki.",
};
const electricRoutes = (): RouteInput[] => [
  FULL,
  { ...MIST, characters: ["kazuya", "devilJin", "heihachi"] },
  {
    ...MIST,
    id: "mistReina",
    characters: ["reina"],
    confidence: "community",
    note: "Players report this route for Reina. Wavu Wiki lists only the full motion.",
  },
  SKIP_NEUTRAL,
];

export const TECHNIQUES: Technique[] = [
  // Basic movement
  define({
    id: "walkF",
    name: "Walk forward",
    abbr: "f",
    category: "basics",
    difficulty: 1,
    routes: "f!20",
    purpose: "Close distance slowly while staying ready to block.",
    mistakes: ["Tapping instead of holding, which only twitches you forward."],
    tips: ["Hold forward and count to three. Let go to stop at once."],
  }),
  define({
    id: "walkB",
    name: "Walk backward",
    abbr: "b",
    category: "basics",
    difficulty: 1,
    routes: "b!20",
    purpose: "Give up a little space while guarding.",
    mistakes: ["Letting go too soon."],
    tips: ["Holding back also blocks high and mid attacks."],
  }),
  define({
    id: "guard",
    name: "Standing guard",
    abbr: "b",
    category: "basics",
    difficulty: 1,
    routes: "f!8 n? b!15",
    purpose: "Stop an advance and hold guard.",
    mistakes: ["Holding forward and back together, which reads as neutral."],
    tips: ["Move from forward to back in one motion, then keep holding."],
  }),
  define({
    id: "crouch",
    name: "Crouch",
    abbr: "d",
    category: "basics",
    difficulty: 1,
    routes: "d!15",
    purpose: "Duck under highs and throws.",
    mistakes: ["A quick tap is a sidestep, not a crouch."],
    tips: ["Hold down until the fighter is fully low."],
  }),
  define({
    id: "lowGuard",
    name: "Low guard",
    abbr: "db",
    category: "basics",
    difficulty: 1,
    routes: "db!15",
    purpose: "Block low attacks.",
    mistakes: ["Holding only down. That ducks, but it does not block lows."],
    tips: ["Hold back and down together."],
  }),
  define({
    id: "forwardDash",
    name: "Forward dash",
    abbr: "f,f",
    category: "basics",
    difficulty: 1,
    routes: DASH,
    purpose: "Cover ground quickly.",
    mistakes: [
      "No release between the two taps.",
      "Holding the first tap too long.",
    ],
    tips: [
      "Tap, let go, tap. Holding the second tap turns the dash into a run.",
    ],
  }),
  define({
    id: "backdash",
    name: "Backdash",
    abbr: "b,b",
    category: "basics",
    difficulty: 1,
    sources: ["wavuBackdash", "mishimaryuBackdash"],
    confidence: "verified",
    routes: "b@4(1-10)<20 n@3(1-10)<20 b@8(1-26)",
    purpose: "Leave attack range and make moves whiff.",
    mistakes: ["The first tap is held, so the second one never registers."],
    tips: [
      "Two light taps. This is also the opening of every Korean backdash.",
    ],
  }),
  define({
    id: "dashBlock",
    name: "Dash block",
    abbr: "f,f,b",
    category: "basics",
    difficulty: 2,
    routes: "f@4(1-10)<20 n@3(1-10)<20 f@6(1-14) n? b!8",
    purpose: "Move in and be ready to block straight away.",
    mistakes: [
      "Holding the dash too long before guarding.",
      "Forward and back overlapping, which reads as neutral.",
    ],
    tips: [
      "The second forward is short. Your finger is already on its way to back.",
    ],
  }),
  define({
    id: "backdashBlock",
    name: "Backdash block",
    abbr: "b,b (hold)",
    category: "basics",
    difficulty: 1,
    routes: "b@4(1-10)<20 n@3(1-10)<20 b!20",
    purpose: "Backdash, then stay in guard while you recover.",
    mistakes: ["Letting go during the recovery."],
    tips: ["Keep the second back held."],
  }),
  define({
    id: "run",
    name: "Run",
    abbr: "f,f (hold)",
    category: "basics",
    difficulty: 1,
    routes: "f@4(1-10)<20 n@3(1-10)<20 f!24",
    purpose: "Cross long distances.",
    mistakes: ["Releasing forward, which stops at a dash."],
    tips: ["Same as a dash with the second forward held."],
  }),
  define({
    id: "instantRun",
    name: "Instant while running",
    abbr: "f,f,F",
    category: "basics",
    difficulty: 3,
    routes: "f@3(1-6)<12 n@2(1-6)<12 f@3(1-6)<12 n@2(1-6)<12 f!10",
    purpose: "Get running attacks without running first.",
    mistakes: ["One of the three taps is held too long."],
    tips: ["Three quick taps. Hold only the last."],
  }),

  // Side movement
  define({
    id: "sidestepUp",
    name: "Sidestep to the background",
    abbr: "SSL / SSR",
    category: "side",
    difficulty: 1,
    routes: "u@3(1-6)<10 n@4(1-20)",
    purpose: "Step around straight attacks.",
    mistakes: ["Holding up too long, which jumps."],
    tips: ["A quick tap, then let go."],
  }),
  define({
    id: "sidestepDown",
    name: "Sidestep to the foreground",
    abbr: "SSL / SSR",
    category: "side",
    difficulty: 1,
    routes: "d@3(1-6)<10 n@4(1-20)",
    purpose: "Step the other way.",
    mistakes: ["Holding down too long, which crouches."],
    tips: ["A quick tap, then let go."],
  }),
  define({
    id: "sidewalkUp",
    name: "Sidewalk to the background",
    abbr: "SWL / SWR",
    category: "side",
    difficulty: 2,
    routes: "u@3(1-8)<16 n@3(1-10)<16 u!14",
    purpose: "Keep circling to beat moves with some tracking.",
    mistakes: ["The second tap is not held."],
    tips: ["Tap once, then hold the second press."],
  }),
  define({
    id: "sidewalkDown",
    name: "Sidewalk to the foreground",
    abbr: "SWL / SWR",
    category: "side",
    difficulty: 2,
    routes: "d@3(1-8)<16 n@3(1-10)<16 d!14",
    purpose: "Circle toward the screen.",
    mistakes: ["Holding the first press, which crouches."],
    tips: ["Tap once, then hold the second press."],
  }),
  define({
    id: "sidestepBlock",
    name: "Sidestep block",
    abbr: "SS,b",
    category: "side",
    difficulty: 2,
    routes: "u@3(1-6)<10 n@6(1-14) b!8",
    purpose: "Step, then guard before the next attack.",
    mistakes: ["Waiting too long to guard."],
    tips: ["Tap, let the step start, then hold back."],
  }),
  define({
    id: "sidestepCancel",
    name: "Sidestep cancel",
    abbr: "SSC",
    category: "side",
    difficulty: 3,
    routes: `u@3(1-6)<10 n@4(1-10) ${DASH}`,
    purpose: "Cut a sidestep short with a dash.",
    mistakes: ["No release between the taps."],
    tips: ["One small step, then straight into the double tap."],
    confidence: "approximate",
  }),
  define({
    id: "backdashSidestep",
    name: "Backdash into sidestep",
    abbr: "b,b,SS",
    category: "side",
    difficulty: 2,
    routes: "b@4(1-10)<20 n@3(1-10)<20 b@10(4-18) n@2(1-8) u@3(1-6) n@4(1-20)",
    purpose: "Change angle after making space.",
    mistakes: ["Pressing up while back is still held."],
    tips: ["Let the dash slide, release, then tap up."],
  }),

  // Motions
  define({
    id: "qcf",
    name: "Quarter circle forward",
    abbr: "qcf",
    category: "motions",
    difficulty: 2,
    routes: "d@3(1-8)<14 df@3(1-8)<14 f@4(1-14)",
    purpose: "Down, down-forward, forward.",
    mistakes: [
      "Down let go before forward is pressed, so the diagonal is missing.",
    ],
    tips: ["Down stays held while forward joins it."],
    confidence: "verified",
    sources: ["wavuWave"],
  }),
  define({
    id: "qcb",
    name: "Quarter circle back",
    abbr: "qcb",
    category: "motions",
    difficulty: 2,
    routes: "d@3(1-8)<14 db@3(1-8)<14 b@4(1-14)",
    purpose: "Down, down-back, back.",
    mistakes: ["The diagonal is missing."],
    tips: ["Overlap down and back for a moment."],
  }),
  define({
    id: "hcf",
    name: "Half circle forward",
    abbr: "hcf",
    category: "motions",
    difficulty: 3,
    routes: "b@3(1-8)<14 db@3(1-8)<14 d@3(1-8)<14 df@3(1-8)<14 f@4(1-14)",
    purpose: "Roll from back to forward through down.",
    mistakes: ["A corner is skipped."],
    tips: [
      "Roll your fingers: back, down joins, back leaves, forward joins, down leaves.",
    ],
  }),
  define({
    id: "hcb",
    name: "Half circle back",
    abbr: "hcb",
    category: "motions",
    difficulty: 3,
    routes: "f@3(1-8)<14 df@3(1-8)<14 d@3(1-8)<14 db@3(1-8)<14 b@4(1-14)",
    purpose: "Roll from forward to back through down.",
    mistakes: ["A corner is skipped."],
    tips: ["The same finger roll the other way."],
  }),
  define({
    id: "fullCrouch",
    name: "Full crouch transition",
    abbr: "FC",
    category: "motions",
    difficulty: 2,
    routes: "d!14 df!8",
    purpose: "Reach full crouch, then creep forward for crouching attacks.",
    mistakes: ["Adding forward before you are fully low."],
    tips: ["Hold down, wait, then add forward."],
    confidence: "approximate",
  }),
  define({
    id: "crouchCancel",
    name: "Crouch cancel",
    abbr: "cc",
    category: "motions",
    difficulty: 2,
    routes: "d!10 n? u@3(1-6)<10 n@4(1-20)",
    purpose: "Stand up at once from a crouch.",
    mistakes: ["Holding up too long."],
    tips: ["From crouch, roll straight to a quick up tap."],
    confidence: "approximate",
  }),
  define({
    id: "whileStanding",
    name: "While standing attack",
    abbr: "ws1",
    category: "motions",
    difficulty: 2,
    routes: "d!14 n@4(1-10) 1@3(1-20)",
    purpose: "Attack as you rise from a crouch.",
    mistakes: ["Pressing the button before letting go of down."],
    tips: ["Let go of down first. Then press."],
    confidence: "verified",
    sources: ["wavuHeihachi"],
  }),
  define({
    id: "instantWs",
    name: "Instant while standing",
    abbr: "iWS4",
    category: "motions",
    difficulty: 4,
    routes: "d@3(1-6)<8 n@2(1-4)<8 4@3(1-20)",
    purpose: "A while standing attack without a visible crouch.",
    mistakes: ["Down held too long.", "No neutral before the button."],
    tips: ["Down, neutral, attack. Keep it tight."],
    confidence: "approximate",
  }),

  // Korean backdash
  define({
    id: "kbd",
    name: "Korean backdash",
    abbr: "KBD",
    category: "backdash",
    difficulty: 3,
    sources: ["wavuCancel", "mishimaryuBackdash", "junkfood"],
    confidence: "verified",
    purpose:
      "Chain backdashes faster than one can recover, to leave range while staying safe.",
    routes: [
      {
        id: "socd",
        name: "Keep back held",
        text: "b@4(1-12)<20 n@3(1-10)<20 b@11(10-12) | db@2(1-5) b@2(1-5) bf@2(1-5) b@11(10-12)",
        anchor: "back",
        needsNeutralSocd: true,
        note: "For keyboards and button boxes. Back stays down the whole time. Tap down, then tap forward. Back plus forward reads as neutral.",
      },
      {
        id: "trad",
        name: "Release back",
        text: "b@4(1-12)<20 n@3(1-10)<20 b@11(10-12) | db@2(1-5) b@2(1-5) n@2(1-5) b@11(10-12)",
        note: "The traditional way, for a d-pad, a stick or any keyboard. Letting go and pressing back again gives the next backdash.",
        mistakes: [
          "Holding back the whole time. Without a neutral there is no next backdash.",
          "Lifting straight from down-back. Go through back first.",
          "Cancelling before the backdash has travelled.",
        ],
        tips: [
          "Let go of back once in every round: down-back, back, let go, back again.",
          "Let the dash slide first. Then do the rest in one quick motion.",
        ],
      },
      {
        id: "step",
        name: "Up cancel",
        text: "b@4(1-12)<20 n@3(1-10)<20 b@11(10-12) | u@2(1-5) n@2(1-5) b@3(1-8) n@2(1-6) b@11(10-12)",
        note: "Cancels with a sidestep. Slower, and it drops your guard during the step, so Wavu Wiki does not recommend it.",
      },
    ],
    mistakes: [
      "Letting go of back, which ends the chain.",
      "Down and forward overlapping.",
      "Cancelling before the backdash has travelled.",
    ],
    tips: [
      "Back never moves. Down and forward never overlap.",
      "Let the dash slide, then do the three quick inputs together.",
    ],
  }),
  define({
    id: "kbdCancel",
    name: "Cancel timing drill",
    abbr: "b,b,db",
    category: "backdash",
    difficulty: 2,
    sources: ["mishimaryuBackdash"],
    confidence: "community",
    purpose: "One backdash and one cancel, to learn how long to let it travel.",
    routes: "b@4(1-12)<20 n@3(1-10)<20 b@11(10-12) db@4(1-30)",
    mistakes: ["Cancelling too early, which throws distance away."],
    tips: ["Wait for the slide, then add down."],
  }),

  // Crouch dash
  define({
    id: "crouchDash",
    name: "Crouch dash",
    abbr: "CD",
    category: "mishima",
    difficulty: 2,
    characters: EVERYONE,
    sources: ["wavuWave", "mishimaryuWave"],
    confidence: "verified",
    purpose: "Slide in low and set up every Mishima mix-up.",
    routes: `${CD_IN} df@6(1-20)`,
    mistakes: [
      "No neutral after forward.",
      "Down let go before forward, so there is no diagonal.",
    ],
    tips: [
      "Here down and forward must overlap. In a Korean backdash they must not.",
    ],
  }),
  define({
    id: "mistStep",
    name: "Mist step",
    abbr: "f,n,df",
    category: "mishima",
    difficulty: 3,
    characters: ["kazuya"],
    sources: ["wavuKazuya"],
    confidence: "verified",
    purpose: "Kazuya can skip down. This is the start of his fastest electric.",
    routes: "f@3(1-6)<10 n@2(1-6)<10 df@6(1-20)",
    mistakes: [
      "Down lands a frame before forward, which makes it a normal crouch dash.",
    ],
    tips: ["Press down and forward at exactly the same time."],
  }),
  define({
    id: "wavedash",
    name: "Wavedash",
    abbr: "WD",
    category: "mishima",
    difficulty: 4,
    sources: ["wavuWave", "mishimaryuWave"],
    confidence: "verified",
    purpose: "Chain crouch dashes to rush in while staying low and lined up.",
    routes: [
      {
        id: "full",
        name: "With a cancel forward",
        text: "| f@3(1-8)<20 n@2(1-6)<12 d@2(1-6)<10 df@5(1-14)<20 f@3(1-10) n@3(1-8)",
        note: "Each crouch dash is cancelled by forward, then the next one starts with its own forward.",
      },
      {
        id: "short",
        name: "One forward per wave",
        text: "| f@3(1-10)<20 n@2(1-6)<12 d@2(1-6)<10 df@6(1-14)<20",
        confidence: "community",
        note: "The cancel forward also starts the next crouch dash. Taught by Prima Games.",
      },
    ],
    mistakes: [
      "Releasing forward instead of down out of the diagonal.",
      "No cancel forward.",
      "No neutral before down.",
    ],
    tips: [
      "Lift down first and keep forward for a moment. That lift is the cancel.",
    ],
  }),
  define({
    id: "waveGuard",
    name: "Crouch dash into guard",
    abbr: "CD,b",
    category: "mishima",
    difficulty: 3,
    characters: ["jin", "devilJin", "heihachi"],
    sources: ["wavuWave", "wavuJin", "wavuDevilJin", "wavuHeihachi"],
    confidence: "verified",
    purpose: "Bait a panic move and block it.",
    routes: `${CD_IN} df@4(1-6) b!8`,
    mistakes: [
      "Guarding too late. Devil Jin can only stand up into guard in the first 6 frames.",
    ],
    tips: ["Leave the diagonal straight to back."],
  }),
  define({
    id: "cdSidestep",
    name: "Crouch dash into sidestep",
    abbr: "CD,u",
    category: "mishima",
    difficulty: 3,
    characters: ["kazuya", "jin", "devilJin", "heihachi"],
    sources: ["wavuKazuya", "wavuJin"],
    confidence: "verified",
    purpose: "Change angle out of a crouch dash.",
    routes: `${CD_IN} df@4(1-14) u@3(1-6)<10 n@4(1-20)`,
    mistakes: ["Holding up too long."],
    tips: ["Roll off the diagonal and tap up."],
  }),

  // Electrics
  define({
    id: "wgf",
    name: "Wind God Fist",
    abbr: "WGF",
    category: "electric",
    difficulty: 3,
    characters: MISHIMAS,
    electric: windGodFist("wgf"),
    sources: ["wavuKazuya", "tekkenHistory"],
    confidence: "verified",
    purpose: "Learn the motion and the punch before chasing the electric.",
    routes: `${CD_IN} df@4(1-10)<20 df+2@3(1-30)`,
    mistakes: [
      "Punching before the diagonal.",
      "Waiting until the crouch dash is over.",
    ],
    tips: ["Reach the diagonal first. Then press the punch."],
  }),
  define({
    id: "diagonalDrill",
    name: "Diagonal drill: hold down, add forward",
    abbr: "d,df",
    category: "electric",
    difficulty: 1,
    characters: MISHIMAS,
    confidence: "target",
    purpose: "Feel the overlap that every crouch dash and electric needs.",
    routes: "d@16(1-60) | df@8(1-30) d@16(1-60)",
    mistakes: ["Letting go of down when forward goes in."],
    tips: ["Down never moves. Only the forward finger taps."],
  }),
  define({
    id: "syncDrill",
    name: "Sync drill: hold down, then forward + 2",
    abbr: "d,df:2",
    category: "electric",
    difficulty: 2,
    characters: MISHIMAS,
    electric: windGodFist("electric"),
    confidence: "target",
    purpose: "Only the last beat of the electric, with nothing in front of it.",
    routes: "d@20(1-60) | df:2@6(1-30) d@24(1-60)",
    mistakes: ["One finger leads the other."],
    tips: ["Rest both fingers on the keys. Drop them as one."],
  }),
  define({
    id: "punchDrill",
    name: "Attack hand only",
    abbr: "2",
    category: "electric",
    difficulty: 1,
    characters: MISHIMAS,
    purpose: "Only the punch, short and light, always with the same finger.",
    routes: "| 2@4(1-20) n@20(1-120)",
    mistakes: ["Holding the punch, so the next one does not come out."],
    tips: ["The finger rests on the button. It only drops, it never swings."],
  }),
  define({
    id: "ewgf",
    name: "Electric Wind God Fist",
    abbr: "EWGF",
    category: "electric",
    difficulty: 4,
    characters: MISHIMAS,
    electric: windGodFist("electric"),
    sources: [
      "wavuKazuya",
      "wavuDevilJin",
      "wavuReina",
      "wavuJin",
      "wavuHeihachi",
      "mishimaryuEwgf",
      "hitbox",
    ],
    confidence: "verified",
    purpose:
      "A launcher that is safe on block. The punch must land on the first down-forward frame.",
    routes: electricRoutes(),
    mistakes: [
      "The punch is a frame or more late, which gives a normal Wind God Fist.",
      "The punch comes before the diagonal.",
      "No neutral after forward.",
    ],
    tips: [
      "Down is held first. Then forward and the punch drop together.",
      "If you get normal ones, the punch is late. Think of leading with it.",
    ],
  }),
  define({
    id: "pewgf",
    name: "Perfect Electric",
    abbr: "PEWGF",
    category: "electric",
    difficulty: 5,
    characters: MISHIMAS,
    electric: windGodFist("perfect"),
    sources: ["wavuKazuya", "wavuDevilJin", "kazuyaGuide", "tekkenHistory"],
    confidence: "verified",
    purpose: "The electric with no wasted frame in the motion.",
    routes: [
      {
        ...MIST,
        text: "f@1(1-1)<10 n@1(1-1)<10 df:2",
        characters: ["kazuya", "devilJin", "heihachi"],
      },
      {
        ...MIST,
        id: "mistReina",
        text: "f@1(1-1)<10 n@1(1-1)<10 df:2",
        characters: ["reina"],
        confidence: "community",
        note: "Players report this route for Reina. Wavu Wiki lists only the full motion.",
      },
      { ...SKIP_NEUTRAL, text: "f@1(1-1)<10 d@1(1-1)<10 df:2" },
      {
        ...FULL,
        name: "Full motion, one frame each",
        text: "f@1(1-1)<10 n@1(1-1)<10 d@1(1-1)<10 df:2",
        note: "The fastest full motion reaches i14.",
      },
    ],
    mistakes: [
      "Forward or neutral held for a second frame.",
      "Down lands a frame before forward.",
    ],
    tips: [
      "Practise at 25 to 50% first. At full speed each step is one sixtieth of a second.",
    ],
  }),
  define({
    id: "doubleElectric",
    name: "Double electric",
    abbr: "EWGF x2",
    category: "electric",
    difficulty: 5,
    characters: MISHIMAS,
    electric: windGodFist("electric"),
    confidence: "approximate",
    sources: ["wavuKazuya", "trainer"],
    purpose:
      "Two electrics in a row. The first must recover before the next motion counts.",
    routes: `${CD_IN} df:2@4(1-12) n@30(20-44)<60 ${CD_IN} df:2`,
    mistakes: [
      "Starting the second motion during recovery. A crouch dash cannot be buffered.",
    ],
    tips: ["Wait for the fighter to stand, then go again."],
  }),
  define({
    id: "tripleElectric",
    name: "Triple electric",
    abbr: "EWGF x3",
    category: "electric",
    difficulty: 5,
    characters: MISHIMAS,
    electric: windGodFist("electric"),
    confidence: "approximate",
    sources: ["wavuKazuya", "trainer"],
    purpose: "Three in a row, as in the classic juggle.",
    routes: `${CD_IN} df:2@4(1-12) n@30(20-44)<60 ${CD_IN} df:2@4(1-12) n@30(20-44)<60 ${CD_IN} df:2`,
    mistakes: ["Rushing the third one."],
    tips: ["Keep the same rhythm for all three."],
  }),

  // Advanced
  define({
    id: "dashElectric",
    name: "Dash electric",
    abbr: "f,f,n,d,df:2",
    category: "advanced",
    difficulty: 5,
    characters: MISHIMAS,
    electric: windGodFist("electric"),
    purpose: "The second forward of the dash also starts the crouch dash.",
    routes:
      "f@4(1-10)<20 n@3(1-10)<20 f@5(1-14)<20 n@2(1-6)<10 d@2(1-6)<10 df:2",
    mistakes: ["A third forward is added."],
    tips: ["Dash, neutral, down, then both together."],
    confidence: "community",
    sources: ["trainer"],
  }),
  define({
    id: "deepDashElectric",
    name: "Deep dash electric",
    abbr: "dash, EWGF",
    category: "advanced",
    difficulty: 5,
    characters: MISHIMAS,
    electric: windGodFist("electric"),
    purpose: "Let the dash travel before the electric, to reach a far target.",
    routes:
      "f@4(1-10)<20 n@3(1-10)<20 f@14(10-20)<24 n@2(1-6)<10 d@2(1-6)<10 df:2",
    mistakes: ["Cutting the dash short."],
    tips: ["Hold the second forward until the dash is nearly done."],
    confidence: "approximate",
  }),
  define({
    id: "waveElectric",
    name: "Wavedash electric",
    abbr: "WD, EWGF",
    category: "advanced",
    difficulty: 5,
    characters: MISHIMAS,
    electric: windGodFist("electric"),
    purpose: "Rush in with one wave, then the electric.",
    routes: `${CD_IN} df@5(1-14)<20 f@3(1-10) n@3(1-8) ${CD_IN} df:2`,
    mistakes: ["The cancel forward is missing."],
    tips: [
      "Same hands as the wavedash. Only the last diagonal gets the punch.",
    ],
    confidence: "verified",
    sources: ["wavuWave"],
  }),
  define({
    id: "backdashElectric",
    name: "Backdash electric",
    abbr: "b,b, EWGF",
    category: "advanced",
    difficulty: 5,
    characters: MISHIMAS,
    electric: windGodFist("electric"),
    purpose: "Make a move whiff, then punish it.",
    routes: `b@4(1-10)<20 n@3(1-10)<20 b@12(8-24) n@2(1-8) ${CD_IN} df:2`,
    mistakes: ["Going forward while back is still held."],
    tips: ["Let go of back fully before forward."],
    confidence: "approximate",
  }),
  define({
    id: "sidestepElectric",
    name: "Sidestep electric",
    abbr: "SS, EWGF",
    category: "advanced",
    difficulty: 5,
    characters: MISHIMAS,
    electric: windGodFist("electric"),
    purpose: "Step an attack and launch.",
    routes: `u@3(1-6)<10 n@8(1-18) ${CD_IN} df:2`,
    mistakes: ["Starting the motion while up is held."],
    tips: ["Tap up, breathe, then the motion."],
    confidence: "approximate",
  }),
  define({
    id: "thunderGodFist",
    name: "Thunder God Fist",
    abbr: "CD+1",
    category: "advanced",
    difficulty: 3,
    characters: ["kazuya", "devilJin", "heihachi", "reina"],
    electric: {
      goal: "cdMove",
      button: "1",
      startup: 20,
      moveName: "Thunder God Fist",
      electricName: "Thunder God Fist",
    },
    purpose: "The mid threat out of a crouch dash.",
    routes: `${CD_IN} df+1@3(1-30)`,
    mistakes: ["Punching before the diagonal."],
    tips: ["Same motion, left punch. It does not need to be same-frame."],
    confidence: "verified",
    sources: ["wavuKazuya", "wavuDevilJin", "wavuHeihachi", "wavuReina"],
  }),
  define({
    id: "hellsweep",
    name: "Hellsweep",
    abbr: "CD+4",
    category: "advanced",
    difficulty: 3,
    characters: MISHIMAS,
    electric: {
      goal: "cdMove",
      button: "4",
      startup: 16,
      moveName: "Hellsweep",
      electricName: "Hellsweep",
    },
    purpose:
      "The low threat out of a crouch dash. The drill covers the first hit.",
    routes: `${CD_IN} df+4@3(1-30)`,
    mistakes: ["Letting go of the diagonal before the kick."],
    tips: ["Keep down and forward held while you press the kick."],
    confidence: "verified",
    sources: ["wavuKazuya", "wavuHeihachi", "wavuReina", "wavuJin"],
  }),
  define({
    id: "waveHellsweep",
    name: "Wavedash hellsweep",
    abbr: "WD, CD+4",
    category: "advanced",
    difficulty: 4,
    characters: MISHIMAS,
    electric: {
      goal: "cdMove",
      button: "4",
      startup: 16,
      moveName: "Hellsweep",
      electricName: "Hellsweep",
    },
    purpose: "The low half of the wavedash mix-up.",
    routes: `${CD_IN} df@5(1-14)<20 f@3(1-10) n@3(1-8) ${CD_IN} df+4@3(1-30)`,
    mistakes: ["The cancel forward is missing."],
    tips: ["One clean wave, then hold the diagonal and kick."],
    confidence: "verified",
    sources: ["wavuWave", "wavuKazuya"],
  }),
  define({
    id: "waveMid",
    name: "Wavedash into mid",
    abbr: "WD, CD+1",
    category: "advanced",
    difficulty: 4,
    characters: ["kazuya", "devilJin", "heihachi", "reina"],
    electric: {
      goal: "cdMove",
      button: "1",
      startup: 20,
      moveName: "Thunder God Fist",
      electricName: "Thunder God Fist",
    },
    purpose: "The mid half of the wavedash mix-up.",
    routes: `${CD_IN} df@5(1-14)<20 f@3(1-10) n@3(1-8) ${CD_IN} df+1@3(1-30)`,
    mistakes: ["The cancel forward is missing."],
    tips: ["Same start as the hellsweep, so the opponent has to guess."],
    confidence: "verified",
    sources: ["wavuWave", "wavuKazuya"],
  }),
  define({
    id: "electricWarGodKick",
    name: "Electric War God Kick",
    abbr: "EWGK",
    category: "advanced",
    difficulty: 4,
    characters: ["reina"],
    electric: {
      goal: "electric",
      button: "3",
      startup: 15,
      moveName: "War God Kick",
      electricName: "Electric War God Kick",
    },
    purpose: "Reina's electric on 3.",
    routes: `${CD_IN} df:3`,
    mistakes: ["The kick is late, which gives the normal War God Kick."],
    tips: ["Same timing as the electric, with left kick."],
    confidence: "verified",
    sources: ["wavuReina"],
  }),
  define({
    id: "omenThunderGodFist",
    name: "Omen Thunder God Fist",
    abbr: "OTGF",
    category: "advanced",
    difficulty: 4,
    characters: ["heihachi"],
    electric: {
      goal: "electric",
      button: "1",
      startup: 19,
      moveName: "Thunder God Fist",
      electricName: "Omen Thunder God Fist",
    },
    purpose: "Heihachi's electric on 1.",
    routes: [
      { id: "mist", name: "f, n, df+1", text: "f@2(1-6)<10 n@2(1-6)<10 df:1" },
      { id: "full", name: "Full motion", text: `${CD_IN} df:1` },
    ],
    mistakes: ["The punch is late."],
    tips: ["Skipping down gives the stronger version."],
    confidence: "verified",
    sources: ["wavuHeihachi"],
  }),
  define({
    id: "electricUppercut",
    name: "Electric Thrusting Uppercut",
    abbr: "CD.df:1",
    category: "advanced",
    difficulty: 4,
    characters: ["jin"],
    electric: {
      goal: "electric",
      button: "1",
      startup: 16,
      moveName: "Thrusting Uppercut",
      electricName: "Electric Thrusting Uppercut",
    },
    purpose: "Jin's electric on 1.",
    routes: [
      { id: "full", name: "Full motion", text: `${CD_IN} df:1` },
      {
        id: "mist",
        name: "Skip down: f, n, df+1",
        text: "f@2(1-6)<10 n@2(1-6)<10 df:1",
      },
    ],
    mistakes: ["The punch is late."],
    tips: ["Same timing as the electric, with left punch."],
    confidence: "verified",
    sources: ["wavuJin"],
  }),

  // Defence and reactions
  define({
    id: "dashBlockReact",
    name: "Dash in and block",
    abbr: "f,f,b",
    category: "defence",
    difficulty: 3,
    scenario: "dashBlock",
    routes: "f@4(1-10)<20 n@3(1-10)<20 f@6(1-14) n? b!8",
    purpose:
      "A training partner attacks at random. Dash in, then guard before it connects.",
    mistakes: ["Guarding without a dash.", "Guarding after the hit."],
    tips: ["Watch for the wind-up, not the hit."],
  }),
  define({
    id: "punishElectric",
    name: "Block, then electric",
    abbr: "block, EWGF",
    category: "defence",
    difficulty: 5,
    characters: MISHIMAS,
    scenario: "punish",
    electric: windGodFist("electric"),
    routes: electricRoutes(),
    purpose: "Block the attack, then answer with an electric.",
    mistakes: ["Going forward before the block is over."],
    tips: [
      "Hold back until the hit lands on your guard. Then start the motion.",
    ],
  }),
  define({
    id: "whiffElectric",
    name: "Whiff punish with electric",
    abbr: "whiff, EWGF",
    category: "defence",
    difficulty: 5,
    characters: MISHIMAS,
    scenario: "whiffPunish",
    electric: windGodFist("electric"),
    routes: electricRoutes(),
    purpose: "The partner swings and misses. Launch before they recover.",
    mistakes: ["Starting before the swing."],
    tips: ["React to the swing itself."],
  }),
  define({
    id: "lowParry",
    name: "Low parry",
    abbr: "df",
    category: "defence",
    difficulty: 3,
    scenario: "lowParry",
    routes: "df!4",
    purpose: "Parry lows with down-forward. Block mids by standing.",
    mistakes: ["Ducking a mid."],
    tips: ["Stay standing until you see the low start."],
  }),
  define({
    id: "throwBreak",
    name: "Throw breaks",
    abbr: "1 / 2 / 1+2",
    category: "defence",
    difficulty: 3,
    scenario: "throwBreak",
    routes: "1+2@3(1-20)",
    purpose: "Read the arm, press the button.",
    mistakes: ["Pressing 1+2 for everything."],
    tips: ["Left arm is 1, right arm is 2, both arms is 1+2."],
    confidence: "community",
    sources: ["tekkenPages"],
  }),

  // Finger drills. They train the hands, not a move, so they work for everyone.
  define({
    id: "fingerHold",
    name: "Hold one finger, alternate two",
    abbr: "hold b, tap d and f",
    category: "fingers",
    difficulty: 2,
    purpose:
      "One direction stays down while two others take turns, as in a Korean backdash with back held.",
    routes: [
      {
        id: "back",
        name: "Hold back",
        text: "b@10(1-60) | db@6(1-30) b@5(1-30) bf@6(1-30) b@5(1-30)",
        confidence: "target",
        anchor: "back",
        needsNeutralSocd: true,
      },
      {
        id: "down",
        name: "Hold down",
        text: "d@10(1-60) | db@6(1-30) d@5(1-30) df@6(1-30) d@5(1-30)",
        confidence: "target",
        note: "Needs no opposite directions, so it also works on a d-pad or a lever.",
        mistakes: ["Losing down on the way across."],
        tips: ["Down stays pressed. Rock between down-back and down-forward."],
      },
    ],
    mistakes: [
      "The resting finger lifts together with the tapping one.",
      "The two tapping fingers overlap.",
    ],
    tips: ["Press the held key lightly. Tension spreads to the other fingers."],
  }),
  define({
    id: "fingerAlternate",
    name: "Alternate two fingers",
    abbr: "d, f, d, f",
    category: "fingers",
    difficulty: 1,
    purpose: "Two fingers take turns, with a clear gap between them.",
    routes: "| d@6(1-30) n@5(1-30) f@6(1-30) n@5(1-30)",
    mistakes: ["The second finger lands before the first one is up."],
    tips: ["Think lift, then press."],
  }),
  define({
    id: "fingerTap",
    name: "Hold one, tap the other",
    abbr: "hold d, tap f",
    category: "fingers",
    difficulty: 1,
    purpose: "Creates a diagonal again and again without losing the first key.",
    routes: "d@12(1-60) | df@6(1-30) d@8(1-60)",
    mistakes: ["Down lifts when forward goes in."],
    tips: ["Only one finger moves."],
  }),
  define({
    id: "fingerRelease",
    name: "Release one, keep the other",
    abbr: "df, d, df, f",
    category: "fingers",
    difficulty: 2,
    purpose: "Both fingers are down, and they lift in turns.",
    routes: "| df@8(1-40) d@8(1-40) df@8(1-40) f@8(1-40)",
    mistakes: ["Both fingers lift at once."],
    tips: ["Move the finger that lifts, not the hand."],
  }),
  define({
    id: "fingerPair",
    name: "Two fingers on the same frame",
    abbr: "1+2",
    category: "fingers",
    difficulty: 2,
    purpose: "Two buttons that go down as one.",
    routes: "| n:1+2@5(1-30) n@16(1-90)",
    mistakes: ["One finger leads the other."],
    tips: [
      "Rest both fingers on the buttons first, then drop the whole hand a little.",
    ],
  }),
  define({
    id: "fingerTriple",
    name: "Three fingers on the same frame",
    abbr: "df:2",
    category: "fingers",
    difficulty: 3,
    purpose: "Down, forward and punch as one press.",
    routes: "| df:2@5(1-30) n@18(1-90)",
    mistakes: ["The punch comes after the direction."],
    tips: ["Touch all three keys before you press."],
  }),
  define({
    id: "fingerSync",
    name: "Left and right hand together",
    abbr: "f:2",
    category: "fingers",
    difficulty: 2,
    purpose: "One finger of each hand on the same frame, over and over.",
    routes: "| f:2@5(1-30) n@16(1-90)",
    mistakes: ["The punch follows the direction."],
    tips: ["Listen for one click, not two."],
  }),
  define({
    id: "fingerNeutral",
    name: "Quick neutral",
    abbr: "f, n, f, n",
    category: "fingers",
    difficulty: 1,
    purpose: "Fast taps with a real gap between them.",
    routes: "| f@3(1-20) n@3(1-20)",
    mistakes: ["The key is never fully released."],
    tips: ["Small movements. The finger stays close to the key."],
  }),
  define({
    id: "fingerRoll",
    name: "Roll down to forward",
    abbr: "d, df, f",
    category: "fingers",
    difficulty: 2,
    purpose: "One finger rolls over the other, the way a crouch dash ends.",
    routes: "| d@5(1-30) df@5(1-30) f@5(1-30) n@10(1-60)",
    mistakes: [
      "Down is up before forward is down, so the diagonal is missing.",
    ],
    tips: ["Every press overlaps the next one."],
  }),
];

/** Things we could not confirm well enough to score. Listed, never playable. */
export const PENDING: { name: string; reason: string }[] = [
  {
    name: "Perfect Electric after a counter hit d/f+2 (Kazuya)",
    reason:
      "One community guide gives an exact 45 frame delay. We found no second source, so there is no scoring.",
  },
  {
    name: "f, d, df+2 for Reina, Devil Jin, Jin and Heihachi",
    reason:
      "Sources disagree on who can skip neutral. It is enabled for Kazuya only.",
  },
  {
    name: "f, n, df+2 for Jin",
    reason: "Wavu Wiki lists that shortcut for his 1, not his 2.",
  },
  {
    name: "Hellsweep follow-ups",
    reason:
      "Each fighter has a different string and delay window. The drill covers the first hit.",
  },
  {
    name: "Backdash distance for each character",
    reason: "The public tables are not included in the pages we could read.",
  },
];

export const techniqueById = (
  id: string,
  custom: readonly Technique[] = [],
): Technique | undefined =>
  TECHNIQUES.find((item) => item.id === id) ??
  custom.find((item) => item.id === id);

export const routesFor = (
  technique: Technique,
  character: CharacterId,
): Route[] =>
  technique.routes.filter(
    (route) => !route.characters || route.characters.includes(character),
  );

export const baseRouteId = (id: string): string => id.split("~")[0];

/** Routes the player can choose between. Variants made from optional steps are folded together. */
export const methodsFor = (
  technique: Technique,
  character: CharacterId,
): Route[] =>
  routesFor(technique, character).filter(
    (route) => route.id === baseRouteId(route.id),
  );

/** Leaves out the methods that need left and right together, when the controller cannot do that. */
export const possibleRoutes = (
  routes: Route[],
  canHoldOpposites = true,
): Route[] => {
  const possible = routes.filter(
    (route) => canHoldOpposites || !route.needsNeutralSocd,
  );
  return possible.length ? possible : routes;
};

export const techniquesFor = (
  character: CharacterId,
  custom: readonly Technique[] = [],
): Technique[] =>
  [...TECHNIQUES, ...custom].filter((item) =>
    item.characters.includes(character),
  );

/** What to watch for. A method can have its own advice, because hands move differently in it. */
export const notesFor = (
  technique: Technique,
  route?: Route,
): { mistakes: string[]; tips: string[] } => ({
  mistakes: route?.mistakes ?? technique.mistakes,
  tips: route?.tips ?? technique.tips,
});
