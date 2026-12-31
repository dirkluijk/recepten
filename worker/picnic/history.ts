import { pantryKey } from "../../shared/shopping.ts";
import { addUsage, aiUsage, dailyNeurons, looksLikeDailyLimit } from "../ai.ts";
import { InputError } from "../db/editing.ts";
import { listFixed } from "../db/shopping.ts";
import { linkModel } from "../links.ts";
import { PicnicError } from "./client.ts";
import { linkedKey } from "./link.ts";
import { type BoughtProduct, type Match, matchBought } from "./match.ts";
import { budgetedClient, failure } from "./products.ts";

// Suggestions from the household's earlier Picnic deliveries (TASK-98): match what was bought to
// the ingredient names of the book and the fixed groceries. Returned, never stored; "Leg vast"
// saves the ones the editor kept, never over an existing choice.

/** The deliveries read per call: one summary request plus one per delivery, within the budget. */
const deliveriesMax = 8;
/** Doubtful names sent to the model in its one call. */
const aiNamesMax = 25;
const reserveNeurons = 20;
let aiTimeoutMs = 20_000;

/** For tests: how long to wait for the model. */
export function setHistoryAiTimeout(ms: number) {
  aiTimeoutMs = ms;
}

type Deliveries = {
  getDeliverySummaries(filter: string[]): Promise<{ id: string; status: string }[]>;
  getDelivery(id: string): Promise<{
    orders: { items: { productId: string; name: string; unitQuantity: string }[] }[];
  }>;
};

/** Where the deliveries come from; tests replace it, so they never reach Picnic. */
export const picnicHistory = {
  open(options: { countryCode: "NL"; authKey: string; deviceId: string }): Deliveries {
    return budgetedClient(options).delivery as unknown as Deliveries;
  },
};

export interface HistorySuggestion {
  key: string;
  /** The ingredient name as the book writes it. */
  name: string;
  product: { id: string; name: string; brand: null; quantity: string };
  /** In how many of the read deliveries it was. */
  timesBought: number;
  confidence: "sure" | "ai" | "doubt";
  alternatives: BoughtProduct[];
}

/** Every distinct product of the latest deliveries, with the number of deliveries it was in. */
async function boughtProducts(env: Env) {
  const link = await linkedKey(env);
  const deliveries = picnicHistory.open({
    countryCode: "NL",
    authKey: link.key,
    deviceId: link.deviceId,
  });
  try {
    const summaries = (await deliveries.getDeliverySummaries(["COMPLETED"])).slice(
      0,
      deliveriesMax,
    );
    const times = new Map<string, { product: BoughtProduct; times: number }>();
    for (const summary of summaries) {
      const delivery = await deliveries.getDelivery(summary.id);
      const seen = new Set<string>();
      for (const item of delivery.orders.flatMap((order) => order.items)) {
        if (seen.has(item.productId)) continue;
        seen.add(item.productId);
        const entry = times.get(item.productId) ?? {
          product: { id: item.productId, name: item.name, quantity: item.unitQuantity },
          times: 0,
        };
        entry.times += 1;
        times.set(item.productId, entry);
      }
    }
    return { count: summaries.length, bought: [...times.values()] };
  } catch (error) {
    throw error instanceof PicnicError ? error : await failure(env, error, link.stored);
  }
}

/** The book's ingredient names and the fixed groceries, by pantryKey, with a name to show. */
async function bookNames(env: Env): Promise<Map<string, string>> {
  const { results } = await env.DB.prepare(
    "SELECT DISTINCT name FROM ingredients ORDER BY name",
  ).all<{ name: string }>();
  const names = new Map<string, string>();
  for (const name of [
    ...results.map((row) => row.name),
    ...(await listFixed(env)).map((item) => item.name),
  ]) {
    const key = pantryKey(name);
    if (key && !names.has(key)) names.set(key, name.trim());
  }
  return names;
}

const system = `You match Dutch recipe ingredients to products a household bought at the Dutch supermarket Picnic.
For each ingredient pick the one candidate product that is that ingredient as a cook would buy it, or null when none is.
Prefer the plain product over flavoured, light or special variants unless the ingredient asks for them.
Only use product ids from the candidates of that ingredient. Answer only by calling pick_products.`;

const tool = {
  type: "function",
  function: {
    name: "pick_products",
    description: "The chosen product id per ingredient, or null.",
    parameters: {
      type: "object",
      properties: {
        picks: {
          type: "array",
          items: {
            type: "object",
            properties: {
              ingredient: { type: "string" },
              productId: { type: ["string", "null"] },
            },
            required: ["ingredient", "productId"],
          },
        },
      },
      required: ["picks"],
    },
  },
};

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

/**
 * The model's pick per doubtful name, only ids from that name's candidates. Empty without budget
 * or when the model fails: the names then stay doubtful.
 */
async function askModel(env: Env, doubtful: Match[]): Promise<Map<string, BoughtProduct>> {
  const picked = new Map<string, BoughtProduct>();
  if (doubtful.length === 0 || (await aiUsage(env.DB)).remaining < reserveNeurons) return picked;
  const prompt = doubtful
    .map(
      (match) =>
        `Ingredient "${match.key}": ${match.alternatives
          .map((product) => `${product.id} = ${product.name} (${product.quantity})`)
          .join("; ")}`,
    )
    .join("\n");
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    const result = await Promise.race([
      env.AI.run(
        linkModel as Parameters<Ai["run"]>[0],
        {
          messages: [
            { role: "system", content: system },
            { role: "user", content: prompt },
          ],
          tools: [tool],
          tool_choice: { type: "function", function: { name: "pick_products" } },
          chat_template_kwargs: { enable_thinking: false },
          temperature: 0,
          max_tokens: 1200,
        } as never,
      ),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), aiTimeoutMs);
      }),
    ]);
    const neurons = (result as { usage?: { neurons?: number } }).usage?.neurons;
    await addUsage(env.DB, Math.ceil(typeof neurons === "number" ? neurons : reserveNeurons / 2));
    const picks = (toolArguments(result) as { picks?: unknown } | null)?.picks;
    for (const pick of Array.isArray(picks) ? picks : []) {
      const { ingredient, productId } = (pick ?? {}) as {
        ingredient?: unknown;
        productId?: unknown;
      };
      const match = doubtful.find((candidate) => candidate.key === ingredient);
      const product = match?.alternatives.find((candidate) => candidate.id === productId);
      if (match && product) picked.set(match.key, product);
    }
  } catch (error) {
    if (looksLikeDailyLimit(error)) await addUsage(env.DB, dailyNeurons);
    else console.error("Picnic history suggestions: the model failed");
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
  return picked;
}

export async function historySuggestions(
  env: Env,
): Promise<{ deliveries: number; suggestions: HistorySuggestion[] }> {
  const { count, bought } = await boughtProducts(env);
  const names = await bookNames(env);
  const { results } = await env.DB.prepare("SELECT key FROM picnic_products").all<{
    key: string;
  }>();
  const chosen = new Set(results.map((row) => row.key));
  const matches = matchBought(
    [...names.keys()].filter((key) => !chosen.has(key)),
    bought,
  );
  const picked = await askModel(
    env,
    matches.filter((match) => match.confidence === "doubt").slice(0, aiNamesMax),
  );
  const suggestions = matches.map((match): HistorySuggestion => {
    const ai = picked.get(match.key);
    const product = ai ?? match.product;
    return {
      key: match.key,
      name: names.get(match.key) ?? match.key,
      product: { id: product.id, name: product.name, brand: null, quantity: product.quantity },
      timesBought: bought.find((entry) => entry.product.id === product.id)?.times ?? match.times,
      confidence: match.confidence === "sure" ? "sure" : ai ? "ai" : "doubt",
      alternatives: match.confidence === "doubt" && !ai ? match.alternatives : [],
    };
  });
  return { deliveries: count, suggestions };
}

/** "Leg vast": saves the kept suggestions, skipping names that have a choice by now. */
export async function confirmSuggestions(
  env: Env,
  items: {
    name: string;
    product: { id: string; name: string; brand: string | null; quantity: string };
  }[],
  editor: string,
): Promise<{ saved: string[]; skipped: string[] }> {
  const saved: string[] = [];
  const skipped: string[] = [];
  for (const item of items) {
    const key = pantryKey(item.name);
    if (!key) throw new InputError("Vul een naam in.");
    // One batch: the product only goes in when this call made the choice, so never over one.
    const [head] = await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO picnic_products (key, chosen_by) VALUES (?, ?) ON CONFLICT (key) DO NOTHING",
      ).bind(key, editor),
      env.DB.prepare(
        `INSERT INTO picnic_product_items (key, position, product_id, name, brand, quantity, count)
         SELECT ?1, 0, ?2, ?3, ?4, ?5, NULL
         WHERE NOT EXISTS (SELECT 1 FROM picnic_product_items WHERE key = ?1)
           AND changes() > 0`,
      ).bind(key, item.product.id, item.product.name, item.product.brand, item.product.quantity),
    ]);
    ((head?.meta.changes ?? 0) > 0 ? saved : skipped).push(key);
  }
  return { saved, skipped };
}
