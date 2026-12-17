import { describe, expect, it } from "vitest";
import type { MenuIdea } from "../../shared/types.ts";
import { ideaDish } from "./ideaDish.ts";

const pho: MenuIdea = {
  id: 4,
  kind: "idea",
  text: "Pho",
  url: "https://example.test/pho",
  planned: null,
  pinned: false,
  recipe: null,
};

describe("a dish from Ideetjes or Makkelijk", () => {
  it("keeps the text, the link and where it came from", () => {
    expect(ideaDish(pho)).toEqual({
      recipe: null,
      text: "Pho",
      url: "https://example.test/pho",
      source: { kind: "idea", id: 4, amount: null },
    });
  });

  it("puts a recipe idea on the day as the recipe itself", () => {
    const later: MenuIdea = {
      ...pho,
      id: 5,
      text: "Linzencurry",
      url: null,
      recipe: {
        slug: "linzencurry",
        title: "Linzencurry",
        chapter: "Hoofdgerechten",
        moment: "maaltijd",
        photoKey: null,
      },
    };
    expect(ideaDish(later)).toEqual({
      recipe: { slug: "linzencurry", title: "Linzencurry" },
      text: "Linzencurry",
      url: null,
      source: { kind: "idea", id: 5, amount: null },
    });
  });
});
