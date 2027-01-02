import { z } from "zod";
import type { RecipeInput } from "./types.ts";

// Validation shared by the import, the API and the editor.

const amount = z
  .strictObject({ min: z.number().nonnegative(), max: z.number().nullable() })
  .refine((a) => a.max === null || a.max >= a.min, { error: "max is below min" });

export const ownLink = "Een ingrediënt kan niet naar zijn eigen recept linken.";

const stepLink = z.strictObject({
  step: z.number().int().nonnegative(),
  ingredient: z.number().int().nonnegative(),
  source: z.enum(["manual", "ai"]),
});

/** Links must point at a step and an ingredient row of the recipe, each pair once. */
function checkLinks(
  recipe: {
    steps: string[];
    ingredientGroups: { ingredients: unknown[] }[];
    stepLinks: z.infer<typeof stepLink>[];
  },
  context: z.RefinementCtx,
) {
  const rows = recipe.ingredientGroups.reduce(
    (count, group) => count + group.ingredients.length,
    0,
  );
  const seen = new Set<string>();
  for (const link of recipe.stepLinks) {
    const pair = `${link.step}-${link.ingredient}`;
    if (link.step >= recipe.steps.length || link.ingredient >= rows || seen.has(pair)) {
      context.addIssue({
        code: "custom",
        message: "Een koppeling past niet bij de stappen en ingrediënten.",
        path: ["stepLinks"],
      });
    }
    seen.add(pair);
  }
}

const recipeFields = z.strictObject({
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: z.string().min(1),
  chapter: z.string().min(1),
  number: z.number().int().positive().nullable(),
  countryCode: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .nullable(),
  // Optional: an app or import file of before the field leaves the stored link as it is.
  sourceUrl: z
    .string()
    .trim()
    .max(500, "De bronlink is te lang.")
    .regex(/^https?:\/\/[^\s/]+\.[^\s]*$/i, "De bron is een link die met https:// begint.")
    .nullable()
    .optional(),
  servings: z
    .strictObject({ min: z.number().int().positive(), max: z.number().int().nullable() })
    .refine((s) => s.max === null || s.max >= s.min, { error: "max is below min" })
    .nullable(),
  labels: z.array(z.strictObject({ slug: z.string().min(1), possible: z.boolean() })),
  ingredientGroups: z
    .array(
      z.strictObject({
        name: z.string().min(1).nullable(),
        ingredients: z.array(
          z.strictObject({
            amount: amount.nullable(),
            unit: z.string().min(1).nullable(),
            name: z.string().min(1),
            note: z.string().min(1).nullable(),
            recipe: z
              .string()
              .regex(
                /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
                "Een koppeling naar een recept is een recept-slug.",
              )
              .nullable()
              .optional(),
            recipeMode: z.enum(["make", "buy"]).optional(),
          }),
        ),
      }),
    )
    .min(1),
  steps: z.array(z.string().min(1)),
  stepLinks: z.array(stepLink).default([]),
  note: z.string().min(1).nullable(),
  photoKey: z.string().min(1).nullable(),
});

export const recipeInput = recipeFields.superRefine(checkLinks).superRefine((recipe, context) => {
  if (
    recipe.ingredientGroups.some((group) =>
      group.ingredients.some((ingredient) => ingredient.recipe === recipe.slug),
    )
  ) {
    context.addIssue({ code: "custom", message: ownLink, path: ["ingredientGroups"] });
  }
}) satisfies z.ZodType<RecipeInput>;

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const name = z.string().trim().min(1, "Vul een naam in.").max(80);

/** What the editor sends. The server picks the slug and the number within the chapter. */
// The editor always sends its links. An app from before the links would send none and so drop
// them on every save; it is asked to reload instead. Restore and import keep the default.
export const recipeBody = recipeFields
  .omit({ slug: true, number: true, photoKey: true })
  .extend({
    title: z.string().trim().min(1, "Geef het recept een naam.").max(120),
    stepLinks: z.array(stepLink, {
      error: (issue) =>
        issue.input === undefined
          ? "Ververs de app en bewaar opnieuw: deze versie kent de koppelingen nog niet."
          : undefined,
    }),
  })
  .superRefine(checkLinks);

export type RecipeBody = z.infer<typeof recipeBody>;

export const chapterColors = [
  "terracotta",
  "saffron",
  "herb",
  "plum",
  "teal",
  "indigo",
  "olive",
  "blue",
] as const;

export const chapterModes = ["koken", "bakken", "bereiden", "mixen"] as const;
export type ChapterMode = (typeof chapterModes)[number];

/** The moment of the day a chapter's recipes are for, for the dice in Inspiratie (TASK-79). */
export const chapterMoments = ["maaltijd", "toetje", "drankje", "erbij"] as const;
export type ChapterMoment = (typeof chapterMoments)[number];

// mode is optional so an app from before the modes can still save a chapter without resetting it.
export const chapterBody = z.strictObject({
  name,
  color: z.enum(chapterColors),
  mode: z.enum(chapterModes).optional(),
  moment: z.enum(chapterMoments).optional(),
});
export type ChapterBody = z.infer<typeof chapterBody>;

export const labelBody = z.strictObject({
  name,
  icon: z.string().min(1).max(40),
  allowsPossible: z.boolean(),
});
export type LabelBody = z.infer<typeof labelBody>;

const unitName = z
  .string()
  .trim()
  .min(1, "Vul een naam in.")
  .max(20)
  .regex(/^\S+$/, "Een eenheid is één woord.");

export const unitBody = z.strictObject({
  name: unitName,
  plural: unitName,
  kind: z.enum(["gewicht", "volume", "stuk"]).nullable(),
});
export type UnitBody = z.infer<typeof unitBody>;

export const unitOrder = z.strictObject({ ids: z.array(z.number().int().positive()).min(1) });

const menuDish = z
  .strictObject({
    recipe: slug.nullable(),
    /** The Inspiratie or Vriezer item it was picked from. */
    source: z
      .strictObject({
        kind: z.enum(["idea", "easy", "freezer"]),
        id: z.number().int().positive(),
        /** How many of a freezer item with a count the dish uses; null counts as one. */
        amount: z.number().int().min(1).max(999).nullable().default(null),
      })
      .nullable()
      .default(null),
    text: z.string().trim().max(200),
    /**
     * The eaters this dish is made for (TASK-114); null makes the whole recipe. Left out keeps what
     * the same recipe had on that day.
     */
    servings: z.number().int().min(1).max(50).nullable().optional(),
    url: z
      .string()
      .trim()
      .max(500)
      .regex(/^https?:\/\/\S+$/, "Een link begint met http:// of https://.")
      .nullable(),
  })
  .refine((dish) => dish.recipe !== null || dish.text.length > 0, {
    error: "Een gerecht heeft een recept of een tekst.",
  });

/** One day of the week menu, as the day sheet and the plan screen send it. */
export const menuDayBody = z.strictObject({
  away: z.array(z.string().min(1).max(200)).max(10),
  guests: z.number().int().min(0).max(20),
  dishes: z.array(menuDish).max(8),
});
export type MenuDayBody = z.infer<typeof menuDayBody>;

/** A day theme in /beheer; an empty name removes the theme. */
export const dayThemeBody = z.strictObject({
  emoji: z.string().trim().max(16).nullable(),
  name: z.string().trim().max(40),
});

export type DayThemeBody = z.infer<typeof dayThemeBody>;

/** "Zet op het weekmenu" from a recipe page. */
export const menuAddBody = z.strictObject({ recipe: slug });

/** A whole week from the plan screen, Monday to Sunday. */
export const menuWeekBody = z.strictObject({ days: z.array(menuDayBody).length(7) });

const menuLink = z
  .string()
  .trim()
  .max(500)
  .regex(/^https?:\/\/\S+$/, "Een link begint met http:// of https://.");

/** An idea to try or an easy dish, in Inspiratie. */
export const menuIdeaBody = z.strictObject({
  kind: z.enum(["idea", "easy"]),
  text: z.string().trim().min(1, "Vul een gerecht in.").max(200),
  url: menuLink.nullable().default(null),
});
export type MenuIdeaBody = z.infer<typeof menuIdeaBody>;

/** Pin an idea to the top of Inspiratie, or unpin it. */
export const menuIdeaPinBody = z.strictObject({ pinned: z.boolean() });

/** One or more pasted lines of the same kind, added at once. */
export const menuIdeasBody = z.strictObject({
  kind: menuIdeaBody.shape.kind,
  items: z
    .array(menuIdeaBody.omit({ kind: true }))
    .min(1)
    .max(100),
});

/** A freezer item; a unit ("zakken") only goes with a count. */
export const freezerItemBody = z
  .strictObject({
    name: z.string().trim().min(1, "Vul in wat er in de vriezer ligt.").max(100),
    count: z.number().int().min(1).max(999).nullable().default(null),
    unit: z.string().trim().max(30).nullable().default(null),
    forWhom: z.string().trim().max(40).nullable().default(null),
  })
  .refine((item) => item.count !== null || !item.unit, {
    error: "Een eenheid hoort bij een aantal.",
  });
export type FreezerItemBody = z.infer<typeof freezerItemBody>;

/** The kinds of product of a shopping line, in the order the list shows them (TASK-94). */
export const shoppingCategories = [
  "produce",
  "dairy",
  "protein",
  "pantry",
  "frozen",
  "other",
] as const;
export type ShoppingCategory = (typeof shoppingCategories)[number];

/** The kind of product of an ingredient name, set from the shopping list. */
export const shoppingCategoryBody = z.strictObject({
  name: z.string().trim().min(1).max(200),
  category: z.enum(shoppingCategories),
});
export type ShoppingCategoryBody = z.infer<typeof shoppingCategoryBody>;

/** A grocery on every week's list (TASK-72). */
export const fixedGroceryBody = z.strictObject({
  name: z.string().trim().min(1, "Vul een naam in.").max(100),
  count: z.number().int().min(1).max(99).nullable().default(null),
  /** A unit from the units list for the count (TASK-115); left out keeps the one stored. */
  unit: z.string().trim().min(1).max(40).nullable().optional(),
});
export type FixedGroceryBody = z.infer<typeof fixedGroceryBody>;

/** The pantry flag of an ingredient name, from the shopping list. */
export const pantryBody = z.union([
  z.strictObject({
    name: z.string().trim().min(1).max(200),
    pantry: z.boolean(),
  }),
  /** On the list, in the pantry, or never ordered (TASK-116). */
  z.strictObject({
    name: z.string().trim().min(1).max(200),
    state: z.enum(["list", "pantry", "never"]),
  }),
]);
export type PantryBody = z.infer<typeof pantryBody>;

/** What an editor did with one line of a week's list; only the given states change. */
export const shoppingMarkBody = z
  .strictObject({
    key: z.string().min(1).max(300),
    removed: z.boolean().optional(),
    added: z.boolean().optional(),
    /** For a link ("r:" key): make or buy this week; null goes back to the recipe's own. */
    mode: z.enum(["make", "buy"]).nullable().optional(),
    /** For a fixed grocery ("f:" key): its count this week; null goes back to the standard. */
    count: z.number().int().min(1).max(99).nullable().optional(),
  })
  .refine(
    (mark) =>
      mark.removed !== undefined ||
      mark.added !== undefined ||
      mark.mode !== undefined ||
      mark.count !== undefined,
    {
      error: "Geef aan wat er met de regel gebeurt.",
    },
  );
export type ShoppingMarkBody = z.infer<typeof shoppingMarkBody>;

/** One or more pasted freezer lines, added at once. */
export const freezerItemsBody = z.strictObject({
  items: z.array(freezerItemBody).min(1).max(100),
});

export const reminderModes = ["evening", "morning"] as const;
export type ReminderMode = (typeof reminderModes)[number];

// Only the push services of the browsers we support, so the Worker never posts to other hosts.
const pushHosts = [
  /^fcm\.googleapis\.com$/,
  /\.push\.apple\.com$/,
  /\.push\.services\.mozilla\.com$/,
  /\.notify\.windows\.com$/,
];

const pushEndpoint = z
  .url({ protocol: /^https$/ })
  .max(1000)
  .refine((url) => pushHosts.some((host) => host.test(new URL(url).hostname)), {
    error: "Onbekende pushdienst.",
  });

const base64Url = z
  .string()
  .regex(/^[A-Za-z0-9_-]+={0,2}$/)
  .max(200);

/** A device that wants freezer reminders: the browser's subscription and when to remind. */
export const pushDeviceBody = z.strictObject({
  subscription: z.strictObject({
    endpoint: pushEndpoint,
    keys: z.strictObject({ p256dh: base64Url, auth: base64Url }),
  }),
  mode: z.enum(reminderModes),
  hour: z.number().int().min(0).max(23),
  // Optional, so app versions from before the plan settings keep working; left out keeps the
  // stored value (or the default for a new device).
  freezerOn: z.boolean().optional(),
  planOn: z.boolean().optional(),
  planWeekday: z.number().int().min(1).max(7).optional(),
  planHour: z.number().int().min(0).max(23).optional(),
  commentsOn: z.boolean().optional(),
});
export type PushDeviceBody = z.infer<typeof pushDeviceBody>;

export const pushEndpointBody = z.strictObject({ endpoint: pushEndpoint });

export { slug as slugSchema };

/** The order of one chapter's recipes, by id, first to last. */
export const chapterOrderBody = z.strictObject({
  recipes: z.array(z.number().int().positive()).max(500),
});

/** Logging in to the household's Picnic account (TASK-95). The password is only passed on. */
export const picnicLoginBody = z.strictObject({
  email: z.string().trim().toLowerCase().max(200).pipe(z.email("Vul een geldig e-mailadres in.")),
  password: z.string().min(1, "Vul het wachtwoord in.").max(200),
});

/** The SMS code Picnic sends. */
export const picnicCodeBody = z.strictObject({
  code: z
    .string()
    .trim()
    .regex(/^\d{4,8}$/, "Vul de code uit de sms in."),
});

const picnicProductFields = {
  id: z.string().trim().min(1).max(100),
  name: z.string().trim().min(1).max(200),
  brand: z.string().trim().max(100).nullable(),
  quantity: z.string().trim().max(100),
  /** The product's image as the search showed it; only one on Picnic's host is kept (TASK-105). */
  imageUrl: z.string().max(300).nullable().optional(),
};

/**
 * The products chosen for an ingredient name: a set of one to ten (TASK-101), or as before one
 * product (TASK-96); a null product clears the choice.
 */
export const picnicChoiceBody = z.union([
  z.strictObject({
    name: z.string().trim().min(1).max(200),
    product: z.strictObject(picnicProductFields).nullable(),
  }),
  z.strictObject({
    name: z.string().trim().min(1).max(200),
    products: z
      .array(
        z.strictObject({
          ...picnicProductFields,
          count: z.number().int().min(1).max(99).nullable(),
          /** Grams per piece of a product sold per piece (TASK-113); left out keeps the stored one. */
          pieceGrams: z.number().int().min(1).max(5000).nullable().optional(),
        }),
      )
      .min(1)
      .max(10)
      .refine((items) => new Set(items.map((item) => item.id)).size === items.length, {
        error: "Kies elk product één keer.",
      }),
  }),
]);

/** Ingredient names to propose a product for; a few per call, as each is a Picnic search. */
export const picnicProposalsBody = z.strictObject({
  names: z.array(z.string().trim().min(1).max(200)).min(1).max(3),
});

/** The week of the "Naar Picnic" preview. */
export const basketBody = z.strictObject({ week: z.string().regex(/^\d{4}-W\d{2}$/) });

/** Lines of the preview to find a product for; a few per call, as each is a Picnic search. */
export const basketResolveBody = z.strictObject({
  week: z.string().regex(/^\d{4}-W\d{2}$/),
  keys: z.array(z.string().min(1).max(300)).min(1).max(3),
});

/** Products to add to the household's Picnic cart, a bounded number per call. */
export const cartAddBody = z.strictObject({
  week: z.string().regex(/^\d{4}-W\d{2}$/),
  items: z
    .array(
      z.strictObject({
        key: z.string().min(1).max(300),
        productId: z.string().trim().min(1).max(100),
        /** Up to 99, as a fixed grocery's count can be. */
        count: z.number().int().min(1).max(99),
        /** Add it anyway when an earlier add may have reached Picnic ("uncertain"). */
        force: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(10),
});

/** "Leg vast": the suggestions from earlier deliveries the editor kept (TASK-98). */
export const historyConfirmBody = z.strictObject({
  items: z
    .array(
      z.strictObject({
        name: z.string().trim().min(1).max(200),
        product: z.strictObject({
          id: z.string().trim().min(1).max(100),
          name: z.string().trim().min(1).max(200),
          brand: z.string().trim().max(100).nullable(),
          quantity: z.string().trim().max(100),
        }),
      }),
    )
    .max(100),
});

/** A leftover of a planned recipe dish into the freezer (TASK-121). */
export const freezerLeftoverBody = z.strictObject({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Kies een dag."),
  recipe: slug,
  count: z.number().int().min(1, "Vul 1 tot 20 porties in.").max(20, "Vul 1 tot 20 porties in."),
});
