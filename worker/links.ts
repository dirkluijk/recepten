import { z } from "zod";
import type { RecipeInput } from "../shared/types.ts";
import { addUsage, aiUsage, dailyNeurons, looksLikeDailyLimit } from "./ai.ts";
import { InputError } from "./db/editing.ts";
import { getRecipe, stepLinkStatement } from "./db/recipes.ts";
import { beheerStatements } from "./db/versions.ts";

// AI suggestions for ingredients that cook mode links to no step (TASK-60). Measured in the
// TASK-62 trial: GLM-4.7-flash without thinking gets the first step right for nearly every loose
// ingredient, for about 7 neurons a recipe; it also links ingredients to later steps that only
// bake or serve a mixture, which is why only the first step it names is kept.

export const linkModel = "@cf/zai-org/glm-4.7-flash";

/** Enough for one call in the trial (the most was about 9 neurons); the real use is counted. */
const reserveNeurons = 20;

let timeoutMs = 20_000;

/** For tests: how long to wait for the model. */
export function setSuggestTimeout(ms: number) {
  timeoutMs = ms;
}

const tooLong = "Dit recept is te lang om koppelingen voor te laten voorstellen.";

export const suggestBody = z
  .strictObject({
    ingredients: z
      .array(
        z.strictObject({
          name: z.string().min(1).max(200, tooLong),
          group: z.string().max(200, tooLong).nullable(),
        }),
      )
      .min(1, "Er zijn nog geen ingrediënten.")
      .max(80, tooLong),
    steps: z
      .array(z.string().min(1).max(2000, tooLong))
      .min(1, "Er zijn nog geen stappen.")
      .max(40, tooLong),
    loose: z.array(z.number().int().nonnegative()).max(80, tooLong),
  })
  .refine((body) => body.loose.every((index) => index < body.ingredients.length), {
    error: "Een los ingrediënt bestaat niet.",
    path: ["loose"],
  });

export type SuggestInput = z.infer<typeof suggestBody>;

export interface SuggestedLink {
  step: number;
  ingredient: number;
}

const system = `You link the ingredients of a Dutch recipe to the steps that use them.
Rules:
- Link an ingredient to the step in which it is added or handled itself, also when the step does not name it literally: a step may use a short or general word ("boter" for "ongezouten roomboter", "de kruiden" for the herbs and spices, "de groente" for the vegetables).
- A step that says "de andere ingrediënten", "de rest", "alles" or "alle ingrediënten" uses the ingredients that no other step uses, unless the step limits it.
- "behalve X" or "zonder X" means X is not used in that step.
- Do not link an ingredient again to later steps that only bake, stir, fill, pour, serve or garnish a mixture or dish it is already in.
- "de droge ingrediënten" are flour, sugar, baking powder, salt, cocoa and the like; "de natte ingrediënten" are milk, eggs, butter, oil and the like.
- Only use ingredient ids from the list. Leave an ingredient out when no step uses it.
- Answer only by calling link_steps, with every step number once.`;

const tool = {
  type: "function",
  function: {
    name: "link_steps",
    description: "The ingredient ids each step uses.",
    parameters: {
      type: "object",
      properties: {
        steps: {
          type: "array",
          items: {
            type: "object",
            properties: {
              step: { type: "integer", description: "Step number, starting at 1." },
              ingredients: {
                type: "array",
                items: { type: "string" },
                description: "Ingredient ids such as i3.",
              },
            },
            required: ["step", "ingredients"],
          },
        },
      },
      required: ["steps"],
    },
  },
};

function prompt(input: SuggestInput): string {
  const ingredients = input.ingredients
    .map((row, index) => `i${index + 1}: ${row.name}${row.group ? ` (${row.group})` : ""}`)
    .join("\n");
  const steps = input.steps.map((step, index) => `${index + 1}. ${step}`).join("\n");
  return `Ingredients:\n${ingredients}\n\nSteps:\n${steps}`;
}

/** The arguments of the link_steps call, in either shape Workers AI returns. */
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

/** Valid links for loose ingredients only, each at the first step the model names. */
function validLinks(args: unknown, input: SuggestInput): SuggestedLink[] {
  const loose = new Set(input.loose);
  const first = new Map<number, number>();
  const steps = (args as { steps?: unknown } | null)?.steps;
  if (!Array.isArray(steps)) return [];
  for (const entry of steps as { step?: unknown; ingredients?: unknown }[]) {
    const step = Number(entry?.step) - 1;
    if (!Number.isInteger(step) || step < 0 || step >= input.steps.length) continue;
    if (!Array.isArray(entry.ingredients)) continue;
    for (const id of entry.ingredients) {
      const match = /^i(\d+)$/.exec(String(id).trim());
      const ingredient = match ? Number(match[1]) - 1 : -1;
      if (!loose.has(ingredient)) continue;
      const known = first.get(ingredient);
      if (known === undefined || step < known) first.set(ingredient, step);
    }
  }
  return [...first]
    .map(([ingredient, step]) => ({ step, ingredient }))
    .sort((a, b) => a.step - b.step || a.ingredient - b.ingredient);
}

/**
 * Asks the model which step uses each loose ingredient. One call per recipe; the day's AI
 * budget is shared with the recipe photos. Throws an InputError with a Dutch message.
 */
export async function suggestLinks(env: Env, input: SuggestInput) {
  if (input.loose.length === 0) {
    return { links: [] as SuggestedLink[], usage: await aiUsage(env.DB) };
  }
  if ((await aiUsage(env.DB)).remaining < reserveNeurons) {
    throw new InputError(
      "Het gratis dagbudget voor AI is op. Morgen (na 01:00 Nederlandse tijd) kan het weer.",
      429,
    );
  }
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new InputError("Het voorstel duurt te lang. Probeer het zo nog eens.", 504)),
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
            { role: "user", content: prompt(input) },
          ],
          tools: [tool],
          tool_choice: { type: "function", function: { name: "link_steps" } },
          chat_template_kwargs: { enable_thinking: false },
          temperature: 0,
          max_tokens: 1200,
        } as never,
      ),
      timeout,
    ]);
  } catch (error) {
    if (error instanceof InputError) throw error;
    if (looksLikeDailyLimit(error)) {
      // As for the photos: the account's allocation is gone, so the app stops asking today.
      await addUsage(env.DB, dailyNeurons);
      throw new InputError(
        "Het gratis dagbudget voor AI is op. Morgen (na 01:00 Nederlandse tijd) kan het weer.",
        429,
      );
    }
    console.error(error);
    throw new InputError("Het voorstel lukte niet. Probeer het opnieuw.", 502);
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
  const neurons = (result as { usage?: { neurons?: number } }).usage?.neurons;
  await addUsage(env.DB, Math.ceil(typeof neurons === "number" ? neurons : reserveNeurons / 2));
  return { links: validLinks(toolArguments(result), input), usage: await aiUsage(env.DB) };
}

const applyBody = z.strictObject({ loose: z.array(z.number().int().nonnegative()).max(80) });

/**
 * The backfill: asks for links for the loose rows of a stored recipe and saves them at once as AI
 * links, for rows that have no link of their own. The recipe gets a version, as a Beheer change.
 */
export async function addAiLinks(env: Env, slug: string, body: unknown, editor: string) {
  const { loose } = parseInput(applyBody, body);
  const recipe = await getRecipe(env.DB, slug);
  if (!recipe) throw new InputError("Dit recept bestaat niet (meer).", 404);
  const ingredients = recipe.ingredientGroups.flatMap((group) =>
    group.ingredients.map((row) => ({ name: row.name, group: group.name })),
  );
  const input = parseInput(suggestBody, { ingredients, steps: recipe.steps, loose });
  const { links, usage } = await suggestLinks(env, input);
  const own = new Set(recipe.stepLinks.map((link) => link.ingredient));
  const added = links
    .filter((link) => !own.has(link.ingredient))
    .map((link) => ({ ...link, source: "ai" as const }));
  if (added.length === 0) return { added: 0, usage };

  const withLinks = (current: RecipeInput): RecipeInput => ({
    ...current,
    stepLinks: [...(current.stepLinks ?? []), ...added].sort(
      (a, b) => a.step - b.step || a.ingredient - b.ingredient,
    ),
  });
  const versions = await beheerStatements(
    env.DB,
    [slug],
    withLinks,
    `AI-koppelingen toegevoegd (${added.length})`,
    editor,
  );
  const insert = stepLinkStatement(env.DB, slug, { ...recipe, stepLinks: added });
  await env.DB.batch([...versions.before, ...(insert ? [insert] : []), ...versions.after]);
  return { added: added.length, usage };
}

/** Takes every AI link out of the book; each recipe that had one gets a version. */
export async function removeAiLinks(env: Env, editor: string) {
  const { results } = await env.DB.prepare(
    `SELECT r.slug, count(*) AS links FROM step_ingredients si
     JOIN steps s ON s.id = si.step_id JOIN recipes r ON r.id = s.recipe_id
     WHERE si.source = 'ai' GROUP BY r.slug`,
  ).all<{ slug: string; links: number }>();
  if (results.length === 0) return { recipes: 0, links: 0 };
  const versions = await beheerStatements(
    env.DB,
    results.map((row) => row.slug),
    (recipe) => ({
      ...recipe,
      stepLinks: (recipe.stepLinks ?? []).filter((link) => link.source !== "ai"),
    }),
    "AI-koppelingen verwijderd",
    editor,
  );
  await env.DB.batch([
    ...versions.before,
    env.DB.prepare("DELETE FROM step_ingredients WHERE source = 'ai'"),
    ...versions.after,
  ]);
  return {
    recipes: results.length,
    links: results.reduce((total, row) => total + row.links, 0),
  };
}

function parseInput<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new InputError(result.error.issues[0]?.message ?? "Ongeldige invoer");
  }
  return result.data;
}
