import type { ChapterMoment } from "../../shared/schema.ts";

export interface MomentText {
  /** After "Hoi …" in the book: "wat eten we vandaag?". */
  question: string;
  /** "laatst gegeten", "al een tijd niet gedronken". A dessert is still eaten. */
  had: string;
  /** Under Verras me. */
  notLately: string;
}

const meal: MomentText = {
  question: "wat eten we vandaag?",
  had: "gegeten",
  notLately: "Al even niet gegeten",
};

export const momentText: Record<ChapterMoment, MomentText> = {
  maaltijd: meal,
  toetje: {
    question: "wat snoepen we vandaag?",
    had: "gegeten",
    notLately: "Al even niet gesnoept",
  },
  drankje: {
    question: "wat drinken we vandaag?",
    had: "gedronken",
    notLately: "Al even niet gedronken",
  },
  erbij: meal,
};
