import type { Confidence } from "@/types/technique";

export const FRAME_MS = 1000 / 60;

/**
 * Every number the trainer leans on, with how sure we are about it.
 * Nothing here is official Bandai Namco data.
 */
export interface TimingFact {
  id: string;
  label: string;
  value: string;
  confidence: Confidence;
  source: string;
}

export const TIMING = {
  /** Cancel region for the backdash, counting its first frame as 1. */
  cancelFrom: 11,
  cancelTo: 13,
  backdashFrames: 26,
  backdashMetres: 0.638,
  /** Set speed that Mishima Dojo grades as very fast. */
  fastBackdashMetresPerSecond: 1.88,
  /** Wavu Wiki: Wind God Step recovers in full crouch at frame 20. */
  crouchDashFrames: 20,
  windGodFistStartup: 11,
  /** How long a double tap stays open while timing checks are on. */
  doubleTapFrames: 20,
  dashFrames: 22,
  dashMetres: 0.8,
  crouchDashMetres: 1.05,
  sidestepFrames: 20,
  runMetresPerFrame: 0.055,
  walkMetresPerFrame: 0.016,
  sidewalkPerFrame: 0.045,
  throwBreakFrames: 20,
  electricRecovery: 24,
} as const;

export const TIMING_FACTS: TimingFact[] = [
  {
    id: "grid",
    label: "Game speed",
    value: "60 frames per second, 16.67 ms each",
    confidence: "verified",
    source: "mishimaryuFrames",
  },
  {
    id: "ewgf",
    label: "Electric",
    value: "Down-forward and the punch on the same frame",
    confidence: "verified",
    source: "wavuKazuya",
  },
  {
    id: "i14",
    label: "Fastest electric, full motion",
    value: "i14: 11 frame attack after 3 motion frames",
    confidence: "verified",
    source: "wavuKazuya",
  },
  {
    id: "i13",
    label: "Fastest electric, Kazuya and Devil Jin shortcut",
    value: "i13: 11 frame attack after 2 motion frames",
    confidence: "verified",
    source: "wavuKazuya",
  },
  {
    id: "cd",
    label: "Crouch dash",
    value: "Recovers in full crouch at frame 20",
    confidence: "verified",
    source: "wavuKazuya",
  },
  {
    id: "wgf",
    label: "Wind God Fist window",
    value: "Punch 1 to 19 frames after down-forward",
    confidence: "community",
    source: "tekkenHistory",
  },
  {
    id: "cancel",
    label: "Backdash cancel",
    value: "Frame 11 to 13, best at 12 to 13",
    confidence: "community",
    source: "mishimaryuBackdash",
  },
  {
    id: "distance",
    label: "Full backdash",
    value: "0.638 m average of five Mishima-style fighters",
    confidence: "community",
    source: "mishimaryuBackdash",
  },
  {
    id: "recovery",
    label: "Backdash without a cancel",
    value: "26 frames, still being checked by the source",
    confidence: "community",
    source: "mishimaryuBackdash",
  },
  {
    id: "throw",
    label: "Throw break window",
    value: "About 20 frames",
    confidence: "community",
    source: "tekkenPages",
  },
  {
    id: "tap",
    label: "Double tap window",
    value: "20 frames",
    confidence: "target",
    source: "trainer",
  },
  {
    id: "steps",
    label: "Length of each tap in a drill",
    value: "Shown on every technique page",
    confidence: "target",
    source: "trainer",
  },
  {
    id: "dash",
    label: "Dash, run, sidestep and crouch dash distance",
    value: "Chosen to look right",
    confidence: "approximate",
    source: "trainer",
  },
];

export const SOURCES: Record<string, { title: string; url?: string }> = {
  wavuCancel: {
    title: "Wavu Wiki: Backdash cancel",
    url: "https://wavu.wiki/t/Backdash_cancel",
  },
  wavuBackdash: {
    title: "Wavu Wiki: Backdash",
    url: "https://wavu.wiki/t/Backdash",
  },
  wavuWave: {
    title: "Wavu Wiki: Wave dash",
    url: "https://wavu.wiki/t/Wave_dash",
  },
  wavuKazuya: {
    title: "Wavu Wiki: Kazuya movelist",
    url: "https://wavu.wiki/t/Kazuya_movelist",
  },
  wavuDevilJin: {
    title: "Wavu Wiki: Devil Jin movelist",
    url: "https://wavu.wiki/t/Devil_Jin_movelist",
  },
  wavuJin: {
    title: "Wavu Wiki: Jin movelist",
    url: "https://wavu.wiki/t/Jin_movelist",
  },
  wavuHeihachi: {
    title: "Wavu Wiki: Heihachi movelist",
    url: "https://wavu.wiki/t/Heihachi_movelist",
  },
  wavuReina: {
    title: "Wavu Wiki: Reina movelist",
    url: "https://wavu.wiki/t/Reina_movelist",
  },
  mishimaryuBackdash: {
    title: "Mishima Dojo: Backdash",
    url: "https://mishimaryu.com/en/guide/backdash/",
  },
  junkfood: {
    title: "Junkfood Arcades: Korean backdash",
    url: "https://junkfoodarcades.com/pages/move-lab/korean-backdash-standard",
  },
  mishimaryuEwgf: {
    title: "Mishima Dojo: EWGF",
    url: "https://mishimaryu.com/en/guide/ewgf/",
  },
  mishimaryuWave: {
    title: "Mishima Dojo: Wave dash",
    url: "https://mishimaryu.com/en/guide/wave-dash/",
  },
  mishimaryuFrames: {
    title: "Mishima Dojo: Frames and judging",
    url: "https://mishimaryu.com/en/guide/frames/",
  },
  tekkenHistory: {
    title: "Tekken History: PEWGF trainer",
    url: "https://tekkenhistory.com/en/pewgf",
  },
  hitbox: {
    title: "Hit Box: Tekken 8 electrics",
    url: "https://www.hitboxarcade.com/blogs/hit-box/hb-t8-ewgf",
  },
  prima: {
    title: "Prima Games: electrics in Tekken 8",
    url: "https://primagames.com/gaming/how-to-do-electrics-in-tekken-8",
  },
  kazuyaGuide: {
    title: "Kazuya beginner guide (community document)",
    url: "https://docs.google.com/document/u/0/d/1d2vVm9Ti8NwGbPCw5lY4Lj0yhg8nx5wZrn3oHQ7u1YA/mobilebasic",
  },
  tekkenPages: {
    title: "tekken8.pages.dev: throw breaks",
    url: "https://tekken8.pages.dev/",
  },
  trainer: { title: "Training value chosen for this app" },
};
