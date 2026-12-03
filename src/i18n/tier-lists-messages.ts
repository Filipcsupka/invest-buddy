import { fill, type Locale } from "./index";

/** Copy for the scanner, insiders and ideas tier segments. Kept apart from messages.ts and tier-messages.ts so parallel branches do not collide. */
const en = {
  streakNote: "The change presets show rules gained or lost this week.",
  changePresetLock: "In the paid tier",
  ideasCount: "{n} ideas are listed.",
};

const sk: typeof en = {
  streakNote: "Filtre zmien ukazujú pravidlá získané alebo stratené tento týždeň.",
  changePresetLock: "V platenej úrovni",
  ideasCount: "Počet nápadov v zozname: {n}.",
};

export type TierListsMessages = typeof en;
const catalog: Record<Locale, TierListsMessages> = { en, sk };
export const getTierListsMessages = (locale: Locale): TierListsMessages => catalog[locale];
export const ideasCountText = (locale: Locale, n: number): string => fill(catalog[locale].ideasCount, { n });
