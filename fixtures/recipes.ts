import type { RecipeInput } from "../shared/types.ts";

// Made-up recipes for development and tests. Real recipes never go into this public repo.
export const fixtureRecipes: RecipeInput[] = [
  {
    slug: "tomatenpasta-met-basilicum",
    title: "Tomatenpasta met basilicum",
    chapter: "hoofdgerechten",
    number: 1,
    countryCode: "IT",
    servings: { min: 2, max: null },
    labels: [
      { slug: "groenten", possible: false },
      { slug: "vegan", possible: false },
    ],
    ingredientGroups: [
      {
        name: null,
        ingredients: [
          { amount: { min: 200, max: null }, unit: "g", name: "spaghetti", note: null },
          { amount: { min: 400, max: null }, unit: "g", name: "tomaten", note: "in blik" },
          { amount: { min: 2, max: null }, unit: "tenen", name: "knoflook", note: null },
          { amount: { min: 1, max: 2 }, unit: "el", name: "olijfolie", note: null },
          { amount: null, unit: null, name: "verse basilicum", note: null },
          { amount: null, unit: null, name: "zout en peper", note: "naar smaak" },
        ],
      },
    ],
    steps: [
      "Kook de spaghetti volgens de verpakking.",
      "Bak de knoflook kort in de olijfolie en voeg de tomaten toe.",
      "Laat de saus tien minuten zachtjes koken en breng op smaak.",
      "Meng de pasta door de saus en strooi de basilicum erover.",
    ],
    note: "Lekker met een groene salade.",
    photoKey: null,
  },
  {
    slug: "kip-uit-de-oven",
    title: "Kip uit de oven",
    chapter: "hoofdgerechten",
    number: 2,
    countryCode: null,
    servings: { min: 3, max: 4 },
    labels: [
      { slug: "vlees", possible: false },
      { slug: "mager", possible: false },
      { slug: "tijdrovend", possible: false },
    ],
    ingredientGroups: [
      {
        name: "Voor de marinade",
        ingredients: [
          { amount: { min: 2, max: null }, unit: "el", name: "yoghurt", note: null },
          { amount: { min: 1, max: null }, unit: "tl", name: "paprikapoeder", note: null },
          { amount: { min: 0.5, max: null }, unit: "tl", name: "komijn", note: null },
        ],
      },
      {
        name: "Voor de schotel",
        ingredients: [
          { amount: { min: 600, max: null }, unit: "g", name: "kippendijen", note: null },
          { amount: { min: 500, max: 750 }, unit: "g", name: "krieltjes", note: "gehalveerd" },
          { amount: { min: 1, max: null }, unit: null, name: "rode ui", note: null },
        ],
      },
    ],
    steps: [
      "Verwarm de oven voor op 200 graden.",
      "Meng de marinade en schep de kip erdoor.",
      "Leg kip, krieltjes en ui in een ovenschaal.",
      "Bak 40 tot 45 minuten tot de kip gaar is.",
    ],
    note: null,
    photoKey: null,
  },
  {
    slug: "linzencurry",
    title: "Linzencurry",
    chapter: "hoofdgerechten",
    number: 3,
    countryCode: "IN",
    servings: { min: 4, max: null },
    labels: [
      { slug: "groenten", possible: false },
      { slug: "vegan", possible: true },
    ],
    ingredientGroups: [
      {
        name: null,
        ingredients: [
          { amount: { min: 250, max: null }, unit: "g", name: "rode linzen", note: null },
          { amount: { min: 400, max: null }, unit: "ml", name: "kokosmelk", note: null },
          { amount: { min: 2, max: 3 }, unit: "el", name: "currypasta", note: null },
          { amount: { min: 150, max: null }, unit: "g", name: "spinazie", note: null },
          {
            amount: { min: 2, max: null },
            unit: "el",
            name: "yoghurt",
            note: "of plantaardige yoghurt",
          },
        ],
      },
    ],
    steps: [
      "Bak de currypasta kort aan in een ruime pan.",
      "Voeg linzen, kokosmelk en 300 ml water toe en kook 20 minuten.",
      "Roer de spinazie erdoor tot die geslonken is.",
      "Serveer met een schep yoghurt.",
    ],
    note: null,
    photoKey: null,
  },
  {
    slug: "pompoensoep",
    title: "Pompoensoep",
    chapter: "soepen",
    number: 1,
    countryCode: null,
    servings: { min: 4, max: 6 },
    labels: [
      { slug: "groenten", possible: false },
      { slug: "vegan", possible: false },
      { slug: "mager", possible: false },
      { slug: "tijdrovend", possible: false },
    ],
    ingredientGroups: [
      {
        name: null,
        ingredients: [
          { amount: { min: 1, max: null }, unit: null, name: "flespompoen", note: null },
          { amount: { min: 1, max: null }, unit: null, name: "ui", note: null },
          { amount: { min: 1, max: null }, unit: "l", name: "groentebouillon", note: null },
          { amount: null, unit: null, name: "nootmuskaat", note: null },
        ],
      },
    ],
    steps: [
      "Schil de pompoen en snijd hem in blokjes.",
      "Fruit de ui, voeg pompoen en bouillon toe en kook 25 minuten.",
      "Pureer de soep en maak af met nootmuskaat.",
    ],
    note: null,
    photoKey: null,
  },
  {
    slug: "kruidenyoghurtsaus",
    title: "Kruidenyoghurtsaus",
    chapter: "sauzen",
    number: 1,
    countryCode: "GR",
    servings: null,
    labels: [],
    ingredientGroups: [
      {
        name: null,
        ingredients: [
          { amount: { min: 250, max: null }, unit: "g", name: "Griekse yoghurt", note: null },
          { amount: { min: 0.5, max: null }, unit: null, name: "komkommer", note: "geraspt" },
          { amount: { min: 1, max: null }, unit: "teen", name: "knoflook", note: null },
          { amount: null, unit: null, name: "verse munt", note: null },
        ],
      },
    ],
    steps: ["Knijp het vocht uit de komkommer.", "Meng alles en laat even staan."],
    note: null,
    photoKey: null,
  },
  {
    slug: "appeltaartje",
    title: "Appeltaartje",
    chapter: "desserts",
    number: 1,
    countryCode: "NL",
    servings: { min: 6, max: 8 },
    labels: [{ slug: "tijdrovend", possible: false }],
    ingredientGroups: [
      {
        name: "Voor het deeg",
        ingredients: [
          { amount: { min: 200, max: null }, unit: "g", name: "bloem", note: null },
          { amount: { min: 125, max: null }, unit: "g", name: "boter", note: "koud, in blokjes" },
          { amount: { min: 75, max: null }, unit: "g", name: "suiker", note: null },
          { amount: { min: 0.25, max: null }, unit: "tl", name: "zout", note: null },
          { amount: { min: 2, max: 4 }, unit: "el", name: "water", note: "ijskoud" },
        ],
      },
      {
        name: "Voor de vulling",
        ingredients: [
          { amount: { min: 4, max: null }, unit: null, name: "appels", note: null },
          { amount: { min: 1, max: null }, unit: "tl", name: "kaneel", note: null },
        ],
      },
    ],
    steps: [
      "Kneed bloem, boter, suiker, zout en water tot een deeg en laat het 30 minuten rusten.",
      "Verwarm de oven voor op 180 graden.",
      "Bekleed een vorm met het deeg en vul met appel en kaneel.",
      "Bak 45 minuten.",
    ],
    note: "Kan een dag van tevoren gemaakt worden.",
    photoKey: null,
  },
  {
    slug: "gemberlimonade",
    title: "Gemberlimonade",
    chapter: "dranken",
    number: 1,
    countryCode: null,
    servings: { min: 4, max: null },
    labels: [{ slug: "alcoholvrij", possible: false }],
    ingredientGroups: [
      {
        name: null,
        ingredients: [
          { amount: { min: 5, max: null }, unit: "cm", name: "gember", note: null },
          { amount: { min: 2, max: null }, unit: null, name: "limoenen", note: null },
          { amount: { min: 1, max: null }, unit: "l", name: "bruiswater", note: null },
          { amount: null, unit: null, name: "honing", note: "naar smaak" },
        ],
      },
    ],
    steps: ["Rasp de gember en pers de limoenen.", "Meng met honing en vul aan met bruiswater."],
    note: null,
    photoKey: null,
  },
  {
    slug: "winterpunch",
    title: "Winterpunch",
    chapter: "dranken",
    number: 2,
    countryCode: "GB",
    servings: { min: 6, max: null },
    labels: [{ slug: "alcoholvrij", possible: true }],
    ingredientGroups: [
      {
        name: null,
        ingredients: [
          { amount: { min: 1, max: null }, unit: "l", name: "appelsap", note: null },
          { amount: { min: 1, max: null }, unit: null, name: "kaneelstokje", note: null },
          { amount: { min: 100, max: null }, unit: "ml", name: "rum", note: "of weglaten" },
        ],
      },
    ],
    steps: [
      "Verwarm het appelsap met het kaneelstokje.",
      "Voeg de rum toe vlak voor het serveren.",
    ],
    note: null,
    photoKey: null,
  },
];
