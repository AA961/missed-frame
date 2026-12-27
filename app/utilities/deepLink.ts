import { DEVICE_IDS } from "@/controllers/registry";
import type { Side } from "@/types/input";
import type { CharacterId, Technique } from "@/types/technique";
import { baseRouteId, methodsFor } from "@/techniques/library";
import { MODES, type ModeId } from "@/techniques/modes";
import { characterBySlug, findTechnique } from "@/techniques/slugs";

/** What an address can choose: /practice?technique=ewgf&character=kazuya&side=p2&method=full&mode=rhythm&speed=50&timing=on&device=leverless */
export interface TrainingLink {
  technique?: Technique;
  character?: CharacterId;
  side?: Side;
  routeId?: string;
  mode?: ModeId;
  isTimed?: boolean;
  /** 1 is the speed of the game. */
  speed?: number;
  deviceId?: string;
}
export const LINK_KEYS = [
  "technique",
  "character",
  "side",
  "method",
  "mode",
  "timing",
  "speed",
  "device",
] as const;
export type LinkKey = (typeof LINK_KEYS)[number];
type Query = Readonly<Record<string, unknown>>;

const SPEED_PERCENT = { min: 10, max: 120 };
/** These need a goal or a plan as well, which an address cannot carry. */
const MODES_WITHOUT_LINK: readonly ModeId[] = ["challenge", "custom"];
const USUAL_DEVICE: Readonly<Record<string, string>> = {
  keyboard: "keyboard-tkl",
  playstation: "ps-dual",
  xbox: "xb-standard",
  stick: "stick-viewlix",
  leverless: "leverless-standard",
};

const textIn = (query: Query, key: LinkKey): string => {
  const value = query[key];
  const first: unknown = Array.isArray(value) ? value[0] : value;
  return typeof first === "string" ? first.trim() : "";
};
const speedIn = (text: string): number | undefined => {
  if (!/^\d{1,3}$/.test(text)) return undefined;
  const percent = Number(text);
  return percent >= SPEED_PERCENT.min && percent <= SPEED_PERCENT.max
    ? percent / 100
    : undefined;
};

/** Reads a link and leaves out everything that is unknown or does not fit together. */
export const readLink = (query: Query, current: CharacterId): TrainingLink => {
  const link: TrainingLink = {};
  const technique = findTechnique(textIn(query, "technique"));
  const wanted = characterBySlug(textIn(query, "character"));
  if (technique) {
    link.technique = technique;
    const character =
      [wanted, current].find((id) => id && technique.characters.includes(id)) ??
      technique.characters[0];
    if (character !== current) link.character = character;
    const method = methodsFor(technique, character).find(
      (route) => baseRouteId(route.id) === textIn(query, "method"),
    );
    if (method) link.routeId = baseRouteId(method.id);
  } else if (wanted) link.character = wanted;

  const side = textIn(query, "side").toLowerCase();
  if (side === "p1" || side === "p2") link.side = side;
  const mode = MODES.find(
    (id) => id === textIn(query, "mode") && !MODES_WITHOUT_LINK.includes(id),
  );
  if (mode) link.mode = mode;
  const timing = textIn(query, "timing");
  if (timing === "on" || timing === "off") link.isTimed = timing === "on";
  const speed = speedIn(textIn(query, "speed"));
  if (speed !== undefined) link.speed = speed;
  const device = textIn(query, "device").toLowerCase();
  const deviceId = USUAL_DEVICE[device] ?? device;
  if (DEVICE_IDS.includes(deviceId)) link.deviceId = deviceId;
  return link;
};
export const isEmptyLink = (link: TrainingLink): boolean =>
  Object.keys(link).length === 0;
