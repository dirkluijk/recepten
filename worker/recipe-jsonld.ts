import type { Servings } from "../shared/types.ts";

/** What a page says about its recipe, as plain text; images are never read. */
export interface PageRecipe {
  title: string;
  yield: string | null;
  ingredients: string[];
  steps: string[];
}

const entities: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  frac12: "½",
  frac14: "¼",
  frac34: "¾",
  deg: "°",
};

function decode(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (whole, code: string) => {
    if (code[0] === "#") {
      const value =
        code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : Number(code.slice(1));
      return Number.isFinite(value) && value > 0 && value <= 0x10ffff
        ? String.fromCodePoint(value)
        : "";
    }
    return entities[code.toLowerCase()] ?? whole;
  });
}

/** Text without tags and entities, on one line. */
function clean(value: unknown): string {
  if (typeof value !== "string" && typeof value !== "number") return "";
  return decode(String(value).replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function isRecipe(node: Record<string, unknown>): boolean {
  const type = node["@type"];
  return Array.isArray(type) ? type.includes("Recipe") : type === "Recipe";
}

/** The first Recipe object in a JSON-LD value: itself, in an array or in @graph. */
function recipeIn(value: unknown, depth = 0): Record<string, unknown> | null {
  if (depth > 6 || value === null || typeof value !== "object") return null;
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = recipeIn(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  const node = value as Record<string, unknown>;
  if (isRecipe(node)) return node;
  return recipeIn(node["@graph"], depth + 1) ?? recipeIn(node.mainEntity, depth + 1);
}

/** Steps as text, in order: strings, HowToStep, HowToSection and ItemList, nested or not. */
function stepsOf(value: unknown, depth = 0): string[] {
  if (depth > 6 || value === null || value === undefined) return [];
  if (typeof value === "string") {
    return value
      .split(/\n|<br\s*\/?>|<\/p>|<\/li>/i)
      .map(clean)
      .filter(Boolean);
  }
  if (Array.isArray(value)) return value.flatMap((item) => stepsOf(item, depth + 1));
  if (typeof value !== "object") return [];
  const node = value as Record<string, unknown>;
  if (node.itemListElement !== undefined) return stepsOf(node.itemListElement, depth + 1);
  const text = clean(node.text) || clean(node.name);
  return text ? [text] : [];
}

function firstText(value: unknown): string | null {
  const first = Array.isArray(value) ? value[0] : value;
  return clean(first) || null;
}

/**
 * The recipe in the page's JSON-LD, or null when there is none with both ingredients and steps.
 * Microdata and pages without structured data are not read.
 */
export function findRecipe(html: string): PageRecipe | null {
  const blocks = html.matchAll(
    /<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi,
  );
  for (const [, body = ""] of blocks) {
    let data: unknown;
    try {
      data = JSON.parse(body.trim().replace(/^<!--|-->$/g, ""));
    } catch {
      continue;
    }
    const node = recipeIn(data);
    if (!node) continue;
    const raw = node.recipeIngredient ?? node.ingredients;
    const ingredients = (Array.isArray(raw) ? raw : [raw]).map(clean).filter(Boolean);
    const steps = stepsOf(node.recipeInstructions);
    const title = clean(node.name);
    if (!title || ingredients.length === 0 || steps.length === 0) continue;
    return { title, yield: firstText(node.recipeYield), ingredients, steps };
  }
  return null;
}

/**
 * Servings when the yield clearly counts people or portions: "4", "6-8 personen", "Serves 2".
 * Anything else ("12 cookies", "1 loaf") is left for the editor.
 */
export function servingsFromYield(text: string | null): Servings | null {
  if (!text) return null;
  const match =
    /^(?:serves|voor|for)?\s*(\d+)(?:\s*(?:-|–|tot|to)\s*(\d+))?\s*(?:servings?|portions?|porties?|personen|persons?|people|pers\.?)?$/i.exec(
      text.trim(),
    );
  if (!match) return null;
  const min = Number(match[1]);
  const max = match[2] === undefined ? null : Number(match[2]);
  if (min < 1 || min > 100 || (max !== null && (max <= min || max > 100))) return null;
  return { min, max };
}
