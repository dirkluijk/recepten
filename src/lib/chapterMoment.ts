import { type ChapterMoment, chapterMoments } from "../../shared/schema.ts";

/** A chapter that has no moment yet, from an older offline copy, counts as a meal. */
export function momentOf(chapter: { moment?: string } | undefined): ChapterMoment {
  const moment = chapter?.moment ?? "";
  return (chapterMoments as readonly string[]).includes(moment)
    ? (moment as ChapterMoment)
    : "maaltijd";
}
