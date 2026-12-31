import { describe, expect, it } from "vitest";
import { matchBought } from "./match.ts";

const product = (id: string, name: string, quantity = "500 gram") => ({ id, name, quantity });

describe("matchBought", () => {
  const bought = [
    { product: product("k1", "Picnic bio magere kwark"), times: 5 },
    { product: product("u1", "Rode uien", "1 kilo"), times: 3 },
    { product: product("e1", "Picnic boerderij eieren", "10 stuks"), times: 7 },
    { product: product("e2", "Picnic scharreleieren", "6 stuks"), times: 2 },
    { product: product("m1", "Kastanjechampignons", "400 gram"), times: 5 },
    { product: product("c1", "Kokosmelk", "400 ml"), times: 2 },
    { product: product("c2", "Kokosmelk light", "400 ml"), times: 2 },
    { product: product("b1", "Bosui", "1 bos"), times: 2 },
  ];

  it("matches whole words and plurals, and is sure with one candidate or a clear favourite", () => {
    const result = matchBought(
      ["kwark", "magere kwark", "rode ui", "eieren", "kastanjechampignons", "ui"],
      bought,
    );
    expect(result).toEqual([
      { key: "kwark", confidence: "sure", product: bought[0]?.product, times: 5, alternatives: [] },
      {
        key: "magere kwark",
        confidence: "sure",
        product: bought[0]?.product,
        times: 5,
        alternatives: [],
      },
      {
        key: "rode ui",
        confidence: "sure",
        product: bought[1]?.product,
        times: 3,
        alternatives: [],
      },
      {
        key: "eieren",
        confidence: "sure",
        product: bought[2]?.product,
        times: 7,
        alternatives: [],
      },
      {
        key: "kastanjechampignons",
        confidence: "sure",
        product: bought[4]?.product,
        times: 5,
        alternatives: [],
      },
      { key: "ui", confidence: "sure", product: bought[1]?.product, times: 3, alternatives: [] },
    ]);
  });

  it("calls a name with several close candidates doubtful, most bought first", () => {
    expect(matchBought(["kokosmelk"], bought)).toEqual([
      {
        key: "kokosmelk",
        confidence: "doubt",
        product: bought[5]?.product,
        times: 2,
        alternatives: [bought[5]?.product, bought[6]?.product],
      },
    ]);
  });

  it("matches no part of a word and leaves out names without a candidate", () => {
    expect(matchBought(["melk", "bos", "peper"], bought)).toEqual([]);
    expect(matchBought(["ei"], bought)[0]?.product).toEqual(bought[2]?.product);
  });

  it("knows Dutch plurals with a shorter vowel, a doubled or changed consonant, both ways", () => {
    const one = (name: string, productName: string) =>
      matchBought([name], [{ product: product("p", productName), times: 1 }])[0]?.product.id ??
      null;
    expect(one("tomaat", "Picnic tomaten")).toBe("p");
    expect(one("winterpeen", "Winterpenen")).toBe("p");
    expect(one("sperzieboon", "Sperziebonen")).toBe("p");
    expect(one("kip", "Kippen bouten")).toBe("p");
    expect(one("druif", "Witte druiven")).toBe("p");
    expect(one("kaas", "Geraspte kazen mix")).toBe("p");
    expect(one("tomaten", "Tomaat")).toBe("p");
    expect(one("paprika", "Zoete puntpaprika's")).toBeNull();
    expect(one("paprika's", "Rode paprika")).toBe("p");
    expect(one("tomaat", "Tomatenpuree")).toBeNull();
  });

  it("ignores accents and case", () => {
    expect(
      matchBought(
        ["crème fraîche"],
        [{ product: product("f1", "Picnic Creme Fraiche"), times: 4 }],
      ),
    ).toHaveLength(1);
  });
});
