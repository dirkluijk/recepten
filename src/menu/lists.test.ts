import { describe, expect, it } from "vitest";
import { parseFreezerLines, parseIdeaLines } from "./lists.ts";

describe("parseIdeaLines", () => {
  it("makes an idea of every line and skips empty ones", () => {
    expect(parseIdeaLines("Pho\n\n  iets met pepersaus?  \n")).toEqual([
      { text: "Pho", url: null },
      { text: "iets met pepersaus?", url: null },
    ]);
  });

  it("drops list bullets and checkboxes from a pasted note", () => {
    expect(
      parseIdeaLines(
        "- Pho\n• Shoarma pita\n* Nasi\n☐ Wraps\n☑ Soep\n[ ] Pasta\n[x] Rijst\n1. Wok\n2) Taco's",
      ),
    ).toEqual(
      ["Pho", "Shoarma pita", "Nasi", "Wraps", "Soep", "Pasta", "Rijst", "Wok", "Taco's"].map(
        (text) => ({
          text,
          url: null,
        }),
      ),
    );
  });

  it("takes a link out of the text", () => {
    expect(
      parseIdeaLines("Ramen https://example.test/ramen\nhttps://www.example.test/curry"),
    ).toEqual([
      { text: "Ramen", url: "https://example.test/ramen" },
      { text: "example.test", url: "https://www.example.test/curry" },
    ]);
  });
});

describe("parseIdeaLines with a broken link", () => {
  it("keeps a line whose link is not a real address as text", () => {
    expect(parseIdeaLines("http://[\nPho http://[x")).toEqual([
      { text: "http://[", url: null },
      { text: "Pho http://[x", url: null },
    ]);
  });
});

describe("parseFreezerLines", () => {
  it("reads a name with a count and a unit", () => {
    expect(parseFreezerLines("boontjes 2 zakken\nBladerdeeg 3 plakjes")).toEqual([
      { name: "Boontjes", count: 2, unit: "zakken" },
      { name: "Bladerdeeg", count: 3, unit: "plakjes" },
    ]);
  });

  it("reads a count in front and a count without a unit", () => {
    expect(parseFreezerLines("2x pompoensoep\n3 pizza's\nKippensoep 2")).toEqual([
      { name: "Pompoensoep", count: 2, unit: null },
      { name: "Pizza's", count: 3, unit: null },
      { name: "Kippensoep", count: 2, unit: null },
    ]);
  });

  it("capitalises the first letter", () => {
    expect(parseFreezerLines("pizzadeeg")).toEqual([
      { name: "Pizzadeeg", count: null, unit: null },
    ]);
  });

  it("keeps a line without a count as a name", () => {
    expect(parseFreezerLines("- restje chili\n\nGehaktballen in saus")).toEqual([
      { name: "Restje chili", count: null, unit: null },
      { name: "Gehaktballen in saus", count: null, unit: null },
    ]);
  });
});
