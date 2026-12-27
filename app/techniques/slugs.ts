import {
  CHARACTERS,
  type CharacterId,
  type Technique,
} from "../types/technique";
import { CHARACTER_INFO, TECHNIQUES } from "./library";

const toSlug = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export const slugOf = (technique: Pick<Technique, "name">): string =>
  toSlug(technique.name);
export const slugOfCharacter = (id: CharacterId): string =>
  toSlug(CHARACTER_INFO[id].name);

const BY_SLUG = new Map(TECHNIQUES.map((item) => [slugOf(item), item]));
/** Short names people type or link to. They lead to the full address. */
const BY_SHORT_NAME = new Map<string, Technique>(
  TECHNIQUES.map((item) => [item.id.toLowerCase(), item]),
);
const SIDESTEP = TECHNIQUES.find((item) => item.id === "sidestepUp");
if (SIDESTEP) BY_SHORT_NAME.set("sidestep", SIDESTEP);

export const TECHNIQUE_SLUGS: readonly string[] = [...BY_SLUG.keys()];
export const CHARACTER_SLUGS: readonly string[] =
  CHARACTERS.map(slugOfCharacter);

export const techniqueBySlug = (slug: string): Technique | undefined =>
  BY_SLUG.get(slug);
/** By full address, by id or by short name, for links written by hand. */
export const findTechnique = (text: string): Technique | undefined =>
  BY_SLUG.get(text.toLowerCase()) ?? BY_SHORT_NAME.get(text.toLowerCase());
export const characterBySlug = (slug: string): CharacterId | undefined =>
  CHARACTERS.find(
    (id) =>
      slugOfCharacter(id) === slug || id.toLowerCase() === slug.toLowerCase(),
  );
