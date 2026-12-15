import { describe, expect, it } from "vitest";
import type { Ingredient } from "../../shared/types.ts";
import { ingredientsForStep, ingredientsForSteps } from "./match.ts";

const refs = (names: string[]) =>
  names.map((name, index) => ({
    key: `0-${index}`,
    ingredient: { amount: null, unit: null, name, note: null } satisfies Ingredient,
    group: null,
  }));

const names = (step: string, list: string[]) =>
  ingredientsForStep(step, refs(list)).map((ref) => ref.ingredient.name);

describe("ingredientsForStep", () => {
  it("finds ingredients named in the step", () => {
    expect(
      names("Voeg kikkererwten, tomaten en de bouillonblokjes toe.", [
        "kikkererwten",
        "tomaten",
        "bouillonblokje",
        "feta",
      ]),
    ).toEqual(["kikkererwten", "tomaten", "bouillonblokje"]);
  });

  it("treats plural and singular as the same", () => {
    expect(names("Fruit de uien glazig.", ["ui", "rode ui"])).toEqual(["ui", "rode ui"]);
    expect(names("Snijd de ui.", ["uien"])).toEqual(["uien"]);
  });

  it("does not match a word inside another word", () => {
    expect(names("Fruit de knoflook.", ["ui"])).toEqual([]);
    expect(names("Zet de pan op het vuur.", ["peper"])).toEqual([]);
  });

  it("matches the last word of a longer name", () => {
    expect(names("Rasp de kaas erover.", ["oude kaas"])).toEqual(["oude kaas"]);
  });

  it("takes a whole group when the step names it", () => {
    const list = [
      {
        key: "0-0",
        ingredient: { amount: null, unit: null, name: "yoghurt", note: null },
        group: "Voor de marinade",
      },
      {
        key: "1-0",
        ingredient: { amount: null, unit: null, name: "kip", note: null },
        group: "Voor de schotel",
      },
      {
        key: "1-1",
        ingredient: { amount: null, unit: null, name: "ui", note: null },
        group: "Voor de schotel",
      },
    ];

    expect(ingredientsForStep("Meng de marinade met de kip.", list).map((ref) => ref.key)).toEqual([
      "0-0",
      "1-0",
    ]);
  });

  it("ignores case and accents", () => {
    expect(names("Voeg de CRÈME FRAÎCHE toe.", ["crème fraîche"])).toEqual(["crème fraîche"]);
  });

  describe("compounds", () => {
    it("finds a compound ingredient by its head word in the step", () => {
      expect(names("Smelt de boter in een pan.", ["roomboter", "suiker"])).toEqual(["roomboter"]);
      expect(names("Bak de champignons.", ["kastanjechampignons"])).toEqual([
        "kastanjechampignons",
      ]);
      expect(names("Rooster de noten.", ["ongezouten pistachenoten"])).toEqual([
        "ongezouten pistachenoten",
      ]);
      expect(names("Bak de vis kort.", ["witvis"])).toEqual(["witvis"]);
    });

    it("finds an ingredient inside a compound in the step", () => {
      expect(names("Voeg de tuinerwten toe.", ["erwten"])).toEqual(["erwten"]);
      // Only the head counts: the knoflook in it stays unlinked.
      expect(names("Maak een knoflookmayonaise.", ["mayonaise", "knoflook"])).toEqual([
        "mayonaise",
      ]);
    });

    it("leaves a head word alone when another ingredient has it too", () => {
      expect(names("Verhit de olie.", ["zonnebloemolie", "olijfolie"])).toEqual([]);
      expect(names("Verhit de olie.", ["olie", "sesamolie"])).toEqual(["olie"]);
      expect(names("Besprenkel met sesamolie.", ["olie", "sesamolie"])).toEqual(["sesamolie"]);
    });

    it("does not take generic head words", () => {
      expect(names("Kook de pasta.", ["misopasta"])).toEqual([]);
      expect(names("Giet het water af.", ["rozenwater"])).toEqual([]);
      expect(names("Maak de saus.", ["sojasaus"])).toEqual([]);
      expect(names("Schil de appels.", ["aardappelen"])).toEqual([]);
      expect(names("Voeg de andere kruiden toe.", ["koriander"])).toEqual([]);
    });

    it("keeps short parts out", () => {
      expect(names("Snijd de ui.", ["bosui"])).toEqual([]);
      expect(names("Rasp de kaas.", ["roomkaasje"])).toEqual([]);
    });
  });

  describe("irregular forms", () => {
    it("matches plurals that double a vowel or change the word", () => {
      expect(names("Snijd de tomaat in blokjes.", ["tomaten"])).toEqual(["tomaten"]);
      expect(names("Pel de bananen.", ["banaan"])).toEqual(["banaan"]);
      expect(names("Klop het ei los.", ["eieren"])).toEqual(["eieren"]);
      expect(names("Klop de eieren los.", ["ei"])).toEqual(["ei"]);
      expect(names("Rooster de noten.", ["noot"])).toEqual(["noot"]);
    });

    it("does not turn a stem into a word of its own", () => {
      expect(names("Meng per kom de saus.", ["peer"])).toEqual([]);
    });

    it("reads past an apostrophe plural, brackets and how it is packed", () => {
      expect(names("Snijd de paprika in reepjes.", ["paprika’s"])).toEqual(["paprika’s"]);
      expect(names("Voeg de tomaten toe.", ["tomaten in blik"])).toEqual(["tomaten in blik"]);
      expect(names("Hak de dadels fijn.", ["dadels zonder pit"])).toEqual(["dadels zonder pit"]);
      expect(names("Los het bouillonblokje op.", ["bouillonblokje (groente)"])).toEqual([
        "bouillonblokje (groente)",
      ]);
      expect(names("Voeg de kersen toe.", ["kersen uit pot"])).toEqual(["kersen uit pot"]);
    });
  });
});

describe("ingredientsForSteps", () => {
  const steps = (list: string[], ingredients: string[]) =>
    ingredientsForSteps(list, refs(ingredients)).map((step) =>
      step.map((ref) => ref.ingredient.name),
    );

  it("gives a step about the other ingredients everything no step names", () => {
    expect(
      steps(
        ["Fruit de ui.", "Voeg de andere ingrediënten toe en laat stoven."],
        ["ui", "linzen", "kokosmelk"],
      ),
    ).toEqual([["ui"], ["linzen", "kokosmelk"]]);
    expect(steps(["Meng alle ingrediënten."], ["yoghurt", "honing"])).toEqual([
      ["yoghurt", "honing"],
    ]);
    expect(
      steps(["Bak de kip.", "Voeg de rest van de ingrediënten toe."], ["kip", "room"]),
    ).toEqual([["kip"], ["room"]]);
  });

  it("links nothing extra when more than one step says so", () => {
    expect(
      steps(
        ["Meng de andere ingrediënten.", "Fruit de ui.", "Voeg de overige ingrediënten toe."],
        ["ui", "linzen"],
      ),
    ).toEqual([[], ["ui"], []]);
  });

  it("leaves the rest of one ingredient alone", () => {
    expect(
      steps(["Kook de rijst.", "Roer de rest van de room erdoor."], ["rijst", "room", "zout"]),
    ).toEqual([["rijst"], ["room"]]);
  });

  it("reads 'alles' and 'de rest' the same way, once per recipe", () => {
    expect(
      steps(["Kook de bulgur.", "Voeg alles toe aan de bulgur."], ["bulgur", "munt", "feta"]),
    ).toEqual([["bulgur"], ["bulgur", "munt", "feta"]]);
    expect(steps(["Fruit de ui.", "Voeg de rest toe."], ["ui", "bonen"])).toEqual([
      ["ui"],
      ["bonen"],
    ]);
    expect(
      steps(["Meng alles.", "Fruit de ui.", "Voeg de andere ingrediënten toe."], ["ui", "bonen"]),
    ).toEqual([[], ["ui"], []]);
  });

  it("gives dry and wet steps only what is clearly dry or wet", () => {
    expect(
      steps(
        [
          "Meng de droge ingrediënten.",
          "Klop de natte ingrediënten los.",
          "Meng beide en bak 30 minuten.",
        ],
        [
          "zelfrijzend bakmeel",
          "basterdsuiker",
          "snufje zout",
          "eieren",
          "karnemelk",
          "roomboter",
          "rozijnen",
        ],
      ),
    ).toEqual([
      ["zelfrijzend bakmeel", "basterdsuiker", "snufje zout"],
      ["eieren", "karnemelk", "roomboter"],
      [],
    ]);
  });

  it("gives the other ingredients what dry and wet left", () => {
    expect(
      steps(
        ["Meng de droge ingrediënten.", "Voeg de andere ingrediënten toe."],
        ["bloem", "cacao", "melk", "walnoten"],
      ),
    ).toEqual([
      ["bloem", "cacao"],
      ["melk", "walnoten"],
    ]);
  });

  it("keeps the links of every other step as they are", () => {
    expect(steps(["Fruit de ui.", "Bak de kip."], ["ui", "kip", "zout"])).toEqual([
      ["ui"],
      ["kip"],
    ]);
  });

  describe("exceptions", () => {
    it("leaves out what comes after behalve or zonder", () => {
      expect(names("Bak de ui, zonder knoflook.", ["ui", "knoflook"])).toEqual(["ui"]);
      expect(names("Rooster de noten zonder olie of boter.", ["noten", "olie", "boter"])).toEqual([
        "noten",
      ]);
      expect(names("Voeg de peper (behalve de dragon) toe.", ["peper", "dragon"])).toEqual([
        "peper",
      ]);
    });

    it("stops the exception at the next part of the sentence", () => {
      expect(names("Verhit de pan zonder boter en bak de vis.", ["boter", "vis"])).toEqual(["vis"]);
      expect(names("Meng alles behalve de ham. Strooi de kaas erover.", ["ham", "kaas"])).toEqual([
        "kaas",
      ]);
    });
  });
});

describe("ingredientsForSteps and exceptions", () => {
  const steps = (list: string[], ingredients: string[]) =>
    ingredientsForSteps(list, refs(ingredients)).map((step) =>
      step.map((ref) => ref.ingredient.name),
    );

  it("does not give the excepted ingredient to a step about all ingredients", () => {
    expect(
      steps(["Meng alles behalve de ham.", "Leg de ham erop."], ["ham", "ei", "bloem"]),
    ).toEqual([["ei", "bloem"], ["ham"]]);
    expect(steps(["Meng alle ingrediënten behalve de kaas."], ["kaas", "ei"])).toEqual([["ei"]]);
  });
});

describe("explicit links", () => {
  const steps = (
    list: string[],
    ingredients: string[],
    links: { step: number; ingredient: number; source: "manual" | "ai" }[],
  ) =>
    ingredientsForSteps(list, refs(ingredients), links).map((step) =>
      step.map((ref) => ref.ingredient.name),
    );

  it("put an ingredient only where it is linked, and leave the others to the matcher", () => {
    expect(
      steps(
        ["Fruit de ui.", "Bak de kip met de ui.", "Garneer."],
        ["ui", "kip", "koriander"],
        [
          { step: 0, ingredient: 0, source: "manual" },
          { step: 2, ingredient: 2, source: "ai" },
        ],
      ),
    ).toEqual([["ui"], ["kip"], ["koriander"]]);
  });

  it("go before a step about the other ingredients", () => {
    expect(
      steps(
        ["Fruit de ui.", "Voeg de andere ingrediënten toe.", "Strooi de munt erover."],
        ["ui", "bonen", "munt", "zout"],
        [{ step: 2, ingredient: 3, source: "manual" }],
      ),
    ).toEqual([["ui"], ["bonen"], ["munt", "zout"]]);
  });

  it("ignore a link to a step or ingredient that is not there", () => {
    expect(
      steps(
        ["Fruit de ui."],
        ["ui"],
        [
          { step: 4, ingredient: 0, source: "manual" },
          { step: 0, ingredient: 7, source: "manual" },
        ],
      ),
    ).toEqual([["ui"]]);
  });
});
