import { z } from "zod";
import type { Ingredient, Servings, Unit } from "../shared/types.ts";
import { parseIngredientLine } from "../src/editor/parse.ts";
import { addUsage, aiUsage, dailyNeurons, looksLikeDailyLimit } from "./ai.ts";
import { InputError } from "./db/editing.ts";
import { listUnits } from "./db/units.ts";
import { linkModel } from "./links.ts";
import { fetchPage } from "./page-fetch.ts";
import { findRecipe, type PageRecipe, servingsFromYield } from "./recipe-jsonld.ts";

// "Van een link" (TASK-89): an editor gives the link of a recipe page; the app reads the page's
// structured recipe data, rewrites the texts in Dutch with the model, and returns a proposal that
// the editor checks and saves. Nothing is stored here, and images are never read.

/** What the editor gets: a draft for the recipe editor, unsaved. */
export interface ImportedRecipe {
  title: string;
  servings: Servings | null;
  /** The page gave no clear number of people: the editor fills it in. */
  servingsUnclear: boolean;
  ingredients: Ingredient[];
  steps: string[];
  sourceUrl: string;
}

export const importLinkBody = z.strictObject({ url: z.string().trim().min(1).max(2000) });

type Fetcher = (input: string, init: RequestInit) => Promise<Response>;
let pageFetcher: Fetcher | null = null;

/** For tests: answers in place of the web. */
export function setImportFetcher(fetcher: Fetcher | null) {
  pageFetcher = fetcher;
}

const noRecipe = () => new InputError("Op deze pagina vond ik geen recept.");
const failed = () =>
  new InputError("Het omzetten naar een recept lukte niet. Probeer het opnieuw.", 502);
const budgetGone = () =>
  new InputError(
    "Het gratis dagbudget voor AI is op. Morgen (na 01:00 Nederlandse tijd) kan het weer.",
    429,
  );

// English unit words as recipe sites write them, mapped to the book's units before the parser
// reads the line. Only the word changes; the amount is never converted.
const unitWords: Record<string, string> = {
  tbsp: "el",
  tbs: "el",
  tablespoon: "el",
  tablespoons: "el",
  tsp: "tl",
  teaspoon: "tl",
  teaspoons: "tl",
  grams: "g",
  gram: "g",
  kilograms: "kg",
  millilitres: "ml",
  milliliters: "ml",
  litres: "l",
  liters: "l",
  clove: "teen",
  cloves: "teen",
  pinch: "snuf",
};

function readIngredient(line: string, units: Unit[]): Ingredient {
  const text = line.replace(
    /^([\d\s/.,¼½¾⅓⅔–-]+?)\s*([a-z]+)\b/i,
    (whole, amount: string, word: string) => {
      const unit = unitWords[word.toLowerCase()];
      return unit ? `${amount.trim()} ${unit}` : whole;
    },
  );
  try {
    return parseIngredientLine(text, units) ?? { amount: null, unit: null, name: line, note: null };
  } catch {
    // An amount the parser cannot read (a range that runs back) stays in the text to check.
    return { amount: null, unit: null, name: line, note: null };
  }
}

/** Enough for a long recipe; the real use is counted. */
const reserveNeurons = 150;
let timeoutMs = 45_000;

/** For tests: how long to wait for the model. */
export function setImportTimeout(ms: number) {
  timeoutMs = ms;
}

const system = `You turn a recipe from a web page into a recipe for a Dutch home cookbook.
Rules:
- Write everything in Dutch, also when the source is Dutch already.
- title: the dish's usual Dutch name, short, without the site's name or marketing words.
- ingredients: for every id, the ingredient's Dutch name as a cook would write it in a list (lowercase, singular or plural as usual, no amount, no unit) and a short Dutch note for preparation or kind ("fijngesneden", "ongezouten") or null. Keep every id exactly once.
- steps: rewrite the method briefly in your own words, in the style of a Dutch cookbook: short instructions in the imperative ("Snijd de ui fijn.", "Bak 5 minuten op middelhoog vuur."), one stage of the cooking per step, at most 12 steps. Use the Dutch ingredient names from your list. Keep every time, temperature and quantity exactly as in the source. Leave out tips about the website, stories and serving suggestions that are no cooking step.
- Do not add or drop ingredients and do not invent steps.
- Answer only by calling dutch_recipe.`;

const tool = {
  type: "function",
  function: {
    name: "dutch_recipe",
    description: "The recipe in Dutch.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string" },
        ingredients: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string", description: "The id from the list, such as i3." },
              name: { type: "string" },
              note: { type: ["string", "null"] },
            },
            required: ["id", "name", "note"],
          },
        },
        steps: { type: "array", items: { type: "string" } },
      },
      required: ["title", "ingredients", "steps"],
    },
  },
};

const answerSchema = z.object({
  title: z.string().trim().min(1).max(120),
  ingredients: z
    .array(
      z.object({
        id: z.string().trim(),
        name: z.string().trim().min(1).max(200),
        note: z.string().trim().max(200).nullable().optional(),
      }),
    )
    .min(1),
  steps: z.array(z.string().trim().min(1).max(1500)).min(1).max(40),
});

function prompt(recipe: PageRecipe, rows: Ingredient[]): string {
  const ingredients = rows
    .map((row, index) => `i${index + 1}: ${row.name}${row.note ? ` (${row.note})` : ""}`)
    .join("\n");
  const steps = recipe.steps.map((step, index) => `${index + 1}. ${step}`).join("\n");
  return `Title: ${recipe.title}\n\nIngredients:\n${ingredients}\n\nMethod:\n${steps}`;
}

/** The arguments of the dutch_recipe call, in either shape Workers AI returns. */
function toolArguments(result: unknown): unknown {
  const value = result as {
    choices?: { message?: { tool_calls?: { function?: { arguments?: unknown } }[] } }[];
    tool_calls?: { arguments?: unknown }[];
  };
  const raw =
    value.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments ??
    value.tool_calls?.[0]?.arguments;
  if (typeof raw !== "string") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** The model's texts on the parsed rows: names and notes from the model, amounts and units not. */
function inDutch(result: unknown, rows: Ingredient[]) {
  const parsed = answerSchema.safeParse(toolArguments(result));
  if (!parsed.success) throw failed();
  const byId = new Map(parsed.data.ingredients.map((row) => [row.id, row]));
  if (byId.size !== rows.length || parsed.data.ingredients.length !== rows.length) throw failed();
  const ingredients = rows.map((row, index) => {
    const text = byId.get(`i${index + 1}`);
    if (!text) throw failed();
    return { amount: row.amount, unit: row.unit, name: text.name, note: text.note || null };
  });
  return { title: parsed.data.title, ingredients, steps: parsed.data.steps };
}

async function rewrite(env: Env, recipe: PageRecipe, rows: Ingredient[]) {
  if ((await aiUsage(env.DB)).remaining < reserveNeurons) throw budgetGone();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new InputError("Het omzetten duurt te lang. Probeer het zo nog eens.", 504)),
      timeoutMs,
    );
  });
  let result: unknown;
  try {
    result = await Promise.race([
      env.AI.run(
        linkModel as Parameters<Ai["run"]>[0],
        {
          messages: [
            { role: "system", content: system },
            { role: "user", content: prompt(recipe, rows) },
          ],
          tools: [tool],
          tool_choice: { type: "function", function: { name: "dutch_recipe" } },
          chat_template_kwargs: { enable_thinking: false },
          temperature: 0.2,
          max_tokens: 4000,
        } as never,
      ),
      timeout,
    ]);
  } catch (error) {
    if (error instanceof InputError) throw error;
    if (looksLikeDailyLimit(error)) {
      await addUsage(env.DB, dailyNeurons);
      throw budgetGone();
    }
    console.error(error);
    throw failed();
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
  const neurons = (result as { usage?: { neurons?: number } }).usage?.neurons;
  await addUsage(env.DB, Math.ceil(typeof neurons === "number" ? neurons : reserveNeurons / 2));
  return inDutch(result, rows);
}

/** Reads the recipe behind a link and proposes it in Dutch; throws an InputError otherwise. */
export async function importFromLink(env: Env, link: string): Promise<ImportedRecipe> {
  const page = await fetchPage(link, pageFetcher ? { fetcher: pageFetcher } : {});
  const found = findRecipe(page.html);
  // A page without structured recipe data stops here. An AI reading of the page text itself
  // would go in this place, if Dirk wants it later.
  if (!found) throw noRecipe();
  const recipe: PageRecipe = {
    ...found,
    ingredients: found.ingredients.slice(0, 80).map((line) => line.slice(0, 300)),
    steps: found.steps.slice(0, 40).map((step) => step.slice(0, 2000)),
  };
  const units = await listUnits(env.DB);
  const rows = recipe.ingredients.map((line) => readIngredient(line, units));
  const dutch = await rewrite(env, recipe, rows);
  const servings = servingsFromYield(recipe.yield);
  return {
    title: dutch.title,
    servings,
    servingsUnclear: servings === null,
    ingredients: dutch.ingredients,
    steps: dutch.steps,
    sourceUrl: page.url,
  };
}
