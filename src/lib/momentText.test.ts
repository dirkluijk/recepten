import { describe, expect, it } from "vitest";
import { momentText } from "./momentText.ts";

describe("words per moment", () => {
  it("asks what we eat, snack or drink", () => {
    expect(momentText.maaltijd.question).toBe("wat eten we vandaag?");
    expect(momentText.toetje.question).toBe("wat snoepen we vandaag?");
    expect(momentText.drankje.question).toBe("wat drinken we vandaag?");
    expect(momentText.erbij.question).toBe("wat eten we vandaag?");
  });

  it("only changes the verb for a drink", () => {
    expect(momentText.maaltijd.had).toBe("gegeten");
    expect(momentText.toetje.had).toBe("gegeten");
    expect(momentText.drankje.had).toBe("gedronken");
  });

  it("says a dessert was not snacked in a while", () => {
    expect(momentText.maaltijd.notLately).toBe("Al even niet gegeten");
    expect(momentText.toetje.notLately).toBe("Al even niet gesnoept");
    expect(momentText.drankje.notLately).toBe("Al even niet gedronken");
  });
});
