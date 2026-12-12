import { CakeSlice, ChefHat, CookingPot, type LucideIcon, Martini } from "lucide-react";
import { type ChapterMode, chapterModes } from "../../shared/schema.ts";

export interface ModeText {
  /** In /beheer. */
  name: string;
  /** The button on the recipe page. */
  start: string;
  /** Closing cook mode: "Stop met …". */
  verb: string;
  icon: LucideIcon;
}

export const modeTexts: Record<ChapterMode, ModeText> = {
  koken: { name: "Koken", start: "Start koken", verb: "koken", icon: CookingPot },
  bakken: { name: "Bakken", start: "Start bakken", verb: "bakken", icon: CakeSlice },
  bereiden: { name: "Bereiden", start: "Aan de slag", verb: "bereiden", icon: ChefHat },
  mixen: { name: "Mixen", start: "Start mixen", verb: "mixen", icon: Martini },
};

/** A chapter from an older offline cache has no mode yet. */
export function modeOf(chapter: { mode?: string } | undefined): ChapterMode {
  const mode = chapter?.mode;
  return (chapterModes as readonly string[]).includes(mode ?? "")
    ? (mode as ChapterMode)
    : "bereiden";
}
