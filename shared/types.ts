import type { ChapterMode, ChapterMoment, ShoppingCategory } from "./schema.ts";

export interface Chapter {
  id: number;
  slug: string;
  name: string;
  color: string;
  position: number;
  recipeCount: number;
  mode: ChapterMode;
  /** For the dice in Inspiratie; ideas and easy dishes from the lists count as maaltijd. */
  moment: ChapterMoment;
}

export interface Label {
  id: number;
  slug: string;
  name: string;
  icon: string;
  position: number;
  /** Whether recipes can have this label as "mogelijk" (vegan mogelijk). */
  allowsPossible: boolean;
}

export type UnitKind = "gewicht" | "volume" | "stuk";

/** A unit from the managed list. Ingredients store its singular `name`. */
export interface Unit {
  id: number;
  name: string;
  plural: string;
  kind: UnitKind | null;
  position: number;
  /** Number of ingredients that use the unit, for "most used first" in the editor. */
  usage: number;
}

export interface RecipeLabel {
  slug: string;
  possible: boolean;
}

/** A range when max is set, a single amount otherwise. */
export interface Amount {
  min: number;
  max: number | null;
}

export interface Ingredient {
  amount: Amount | null;
  unit: string | null;
  name: string;
  note: string | null;
  /** The slug of another recipe this row is, such as a sauce with its own recipe; absent for none. */
  recipe?: string | null | undefined;
  /** "buy" when that recipe is bought ready-made; absent means it is made (TASK-99). */
  recipeMode?: "make" | "buy" | undefined;
}

export interface IngredientGroup {
  name: string | null;
  ingredients: Ingredient[];
}

export interface Servings {
  min: number;
  max: number | null;
}

export interface Recipe {
  id: number;
  slug: string;
  title: string;
  chapter: string;
  number: number | null;
  /** Order within the chapter, from 1; editors set it. */
  position: number;
  countryCode: string | null;
  /** The page the recipe came from, shown as "Bron: <host>"; null when unknown. */
  sourceUrl: string | null;
  servings: Servings | null;
  labels: RecipeLabel[];
  ingredientGroups: IngredientGroup[];
  steps: string[];
  stepLinks: StepLink[];
  note: string | null;
  photoKey: string | null;
  /** "upload", or the id of the Workers AI model that made the image. */
  photoSource: string | null;
  updatedAt: string;
}

/**
 * An ingredient linked to a step by hand or by an AI suggestion. `ingredient` counts the rows of all
 * groups in order, from 0; `step` counts the steps from 0. Cook mode uses these links for an
 * ingredient that has any, and its matcher for the others.
 */
export interface StepLink {
  step: number;
  ingredient: number;
  source: "manual" | "ai";
}

/** A recipe as it is stored and imported; older snapshots and import files have no links. */
export type RecipeInput = Omit<
  Recipe,
  "id" | "updatedAt" | "photoSource" | "stepLinks" | "position" | "sourceUrl"
> & {
  stepLinks?: StepLink[];
  sourceUrl?: string | null | undefined;
};

/** An editor who eats at home by default. `id` is the editor's e-mail address. */
export interface HouseholdMember {
  id: string;
  name: string;
}

export interface MenuDish {
  /** Null for free text, or when the recipe has been deleted since. */
  recipe: {
    slug: string;
    title: string;
    photoKey: string | null;
    servings: Servings | null;
  } | null;
  /** The free text, or the recipe title when it was put on the menu. */
  text: string;
  url: string | null;
  /** The list item it was picked from; the id is null once that item is gone. */
  source: { kind: "idea" | "easy" | "freezer"; id: number | null; amount: number | null } | null;
  /** The eaters it is made for (TASK-114); null makes the whole recipe. Always sent by the API. */
  servings?: number | null;
  /**
   * What the dish is made for (TASK-120): servings when set, else the day's eaters when they are
   * more than the recipe's upper bound, else null (the recipe as written).
   */
  effectiveServings?: number | null;
}

export interface MenuDay {
  date: string;
  /** Household members who do not eat at home. */
  away: string[];
  guests: number;
  dishes: MenuDish[];
}

export interface DayTheme {
  emoji: string | null;
  name: string;
}

export interface MenuWeek {
  week: string;
  household: HouseholdMember[];
  days: MenuDay[];
  /** Monday to Sunday; null for a weekday without a theme. */
  themes: (DayTheme | null)[];
}

/** An idea to try once, or an easy dish without a recipe (Inspiratie in the Weekmenu tab). */
export interface MenuIdea {
  id: number;
  kind: "idea" | "easy";
  text: string;
  url: string | null;
  /** The first day on the menu from today on, or null. */
  planned: string | null;
  /** Pinned ideas come first in Inspiratie and in the planner. */
  pinned: boolean;
  /** A recipe from the book put on the list for later; its title is the idea's text. */
  recipe: {
    slug: string;
    title: string;
    /** The chapter's name, for "Recept · Soepen". */
    chapter: string;
    moment: ChapterMoment;
    photoKey: string | null;
  } | null;
}

/** A recipe a shopping line came from. */
export interface ShoppingSource {
  slug: string;
  title: string;
  /** For an ingredient of a linked recipe that is made: that recipe ("voor Tzatziki"). */
  via?: { slug: string; title: string };
  /**
   * The dish's own number of eaters (TASK-114), only when it scales the recipe; for a recipe
   * planned twice, the first dish's.
   */
  servings?: number;
}

/** What the week's recipes need of a fixed grocery, in one unit. */
export interface ShoppingNeed {
  amount: Amount | null;
  unit: string | null;
  recipes: ShoppingSource[];
}

/** A row of a planned dish that links to another recipe (TASK-99), switchable per week. */
export interface ShoppingLink {
  /** "r:<dish slug>:<linked recipe slug>", the key to switch it for the week. */
  key: string;
  dish: { slug: string; title: string };
  recipe: { slug: string; title: string };
  /** This week: made (its ingredients are on the list) or bought (one line). */
  mode: "make" | "buy";
  /** The recipe's own choice, which the week falls back to. */
  standard: "make" | "buy";
}

/**
 * A line of a week's shopping list (TASK-72): plain data, so an export (such as a future Picnic
 * adapter) can work from it.
 */
export interface ShoppingLine {
  /** "n:<name>|<unit>" for an ingredient, "f:<id>" for a fixed grocery; stable within a week. */
  key: string;
  name: string;
  /** The sum of the recipes' amounts in one unit; null when none of them has an amount. */
  amount: Amount | null;
  unit: string | null;
  /** The planned recipes it came from, each once; empty for a fixed grocery. */
  recipes: ShoppingSource[];
  /** The links this line comes from: the made recipe's ingredients, or the bought row. */
  links: ShoppingLink[];
  /**
   * On a fixed grocery: what the week's recipes need of it too, per unit (TASK-103); the line's
   * amount stays the fixed part. Empty on other lines.
   */
  needs: ShoppingNeed[];
  /** On a fixed grocery: its count for this week, or null for the standard. */
  weekCount: number | null;
  /** On a fixed grocery: its standard count from Mijn (null: one pack). */
  fixedCount: number | null;
  fixed: boolean;
  /** The name carries the household's pantry flag. */
  pantry: boolean;
  /** The name is never ordered (TASK-116): the line is in ShoppingList.never. Always sent. */
  never?: boolean;
  /** Taken off the list for this week. */
  removed: boolean;
  /** The kind of product, for the headings of the list; "other" when not known. */
  category: ShoppingCategory;
  /** The Picnic product the household chose for this name (TASK-96), or null. */
  product: PicnicChoice | null;
  /** Added to the household's Picnic cart for this week (TASK-97). */
  inCart: boolean;
  /**
   * The line's Picnic cart state this week: "added"; "adding" while an add runs; "uncertain" when an
   * add may have reached Picnic without a known outcome (check Picnic, or add again with force).
   */
  cart: CartState;
  /** A product of its Picnic choice is known not to be deliverable (TASK-117); only sent when true. */
  unavailable?: boolean;
}

export interface ShoppingList {
  week: string;
  /** The fixed groceries first, then the ingredients in alphabetical order. */
  lines: ShoppingLine[];
  /** Pantry ingredients the week's recipes use, to check at home ("Even checken"). */
  check: ShoppingLine[];
  /** Ingredients the week's recipes use that are never ordered (TASK-116), off the list. Always sent. */
  never?: ShoppingLine[];
}

/** Where a name goes on the list (TASK-116). */
export type StockState = "list" | "pantry" | "never";

/** A name in the fixed stock or on Nooit bestellen, for Mijn (TASK-116). */
export interface StockName {
  name: string;
  category: ShoppingCategory;
}

/** A grocery on every week's list, set in Mijn. */
export interface FixedGrocery {
  id: number;
  name: string;
  count: number | null;
  /** The unit of the count (TASK-115), from the units list; null counts packs. Always sent. */
  unit?: string | null;
}

export interface FreezerItem {
  id: number;
  name: string;
  count: number | null;
  /** "zakken", only with a count. */
  unit: string | null;
  /** Set aside for one person and shown as its own group; null is for everyone. */
  forWhom: string | null;
  /** The first day on the menu from today on, or null. */
  planned: string | null;
  /** How many are on the menu from today on (a dish without an amount counts as one). */
  plannedAmount: number;
  /** The recipe a leftover is of (TASK-121), while that recipe exists. */
  recipe: { slug: string; title: string } | null;
  /** The menu day a leftover came from, or null. */
  fromDate: string | null;
}

/** A saved state of a recipe, in its history (editors only). */
export interface RecipeVersion {
  id: number;
  /** baseline: the state before the history began; create, edit or restore: a save. */
  kind: "baseline" | "create" | "edit" | "restore";
  createdAt: string;
  /** The editor's name; null for a baseline. */
  by: string | null;
  /** Why it was saved when it was not an edit of the recipe, such as a unit renamed in Beheer. */
  reason: string | null;
  recipe: RecipeInput;
}

/** "Van een link": a recipe read from a page and put in Dutch, for the editor to check and save. */
export interface ImportedRecipe {
  title: string;
  servings: Servings | null;
  /** The page gave no clear number of people: the editor fills it in. */
  servingsUnclear: boolean;
  ingredients: ImportedIngredient[];
  steps: string[];
  sourceUrl: string;
}

/**
 * A row as read from the page. `unit` may be a word the units list does not know ("cups"): it is
 * kept as written, never converted, and `check` then holds the page's line for the editor.
 */
export interface ImportedIngredient extends Ingredient {
  check: string | null;
}

/** The household's link to its Picnic account (TASK-95). */
export interface PicnicStatus {
  /** False when the kill switch PICNIC_ENABLED is off or PICNIC_KEY_SECRET is missing. */
  enabled: boolean;
  state: "unlinked" | "code" | "linked" | "expired";
  email: string | null;
  /** The name of the editor who linked it. */
  linkedBy: string | null;
  linkedAt: string | null;
}

/** A product in Picnic's search (TASK-96). */
export interface PicnicProduct {
  /** Picnic's selling unit id, such as "s1004201". */
  id: string;
  name: string;
  brand: string | null;
  /** The pack, such as "500 gram". */
  quantity: string;
  /** In cents, for one pack. */
  price: number;
  /** Such as "€3,78/kg". */
  unitPrice: string | null;
  available: boolean;
  /** Picnic's image, only to show; null when Picnic gives none. */
  imageUrl: string | null;
}

export interface PicnicSearch {
  query: string;
  /** Picnic's "bought before" section, on top. */
  boughtBefore: PicnicProduct[];
  /** The other products, without the ones bought before. */
  results: PicnicProduct[];
  /** The only available product bought before, or null. */
  proposal: PicnicProduct | null;
}

/** One product of a remembered choice (TASK-101). */
export interface PicnicChoiceProduct {
  id: string;
  name: string;
  brand: string | null;
  quantity: string;
  /** Packs to add; null rounds from the shopping line (one product) or is one pack. */
  count: number | null;
  /** A small photo on Picnic's host, when Picnic had one (TASK-105). */
  imageUrl?: string | undefined;
  /**
   * Only on a product sold per piece (TASK-113): grams per piece, as set or else guessed from the
   * pack text or the name; null when not known.
   */
  pieceGrams?: number | null;
  /** Known not to be deliverable, as the Naar Picnic resolve last read it (TASK-117); only sent when true. */
  unavailable?: boolean;
}

/** The products the household chose for an ingredient name; the first also in the old fields. */
export interface PicnicChoice {
  /** The ingredient name in lower case without brackets (pantryKey). */
  key: string;
  productId: string;
  name: string;
  brand: string | null;
  quantity: string;
  chosenAt: string;
  /** The name of the editor who chose it. */
  chosenBy: string;
  /** One to ten products, in order. */
  products: PicnicChoiceProduct[];
}

/** A product in the "Naar Picnic" preview (TASK-97); price, image and availability only from a search. */
export interface BasketProduct {
  id: string;
  name: string;
  brand: string | null;
  quantity: string;
  price: number | null;
  imageUrl: string | null;
  available: boolean | null;
}

/** An open line of the week in the "Naar Picnic" preview. */
export interface BasketLine {
  /** The shopping line's key. */
  key: string;
  name: string;
  amount: Amount | null;
  unit: string | null;
  fixed: boolean;
  product: BasketProduct | null;
  /** Where the product comes from; "pending" until the line is resolved, "none" when nothing fits. */
  source: "chosen" | "bought-before" | "guess" | "none" | "pending";
  /** Packs to add, at least one; the first item's. */
  count: number;
  /** The first item's count was cut to 99 (always sent by the API). */
  capped?: boolean;
  inCart: boolean;
  cart: CartState;
  /** Every product of the line with its count and cart state; product and count are the first. */
  items: BasketItem[];
  /** On a fixed grocery: the recipes' needs counted on top of the fixed part. */
  needs: ShoppingNeed[];
  /** One of its items is known not to be deliverable; swap it or take the line off. */
  unavailable?: boolean;
}

/** See ShoppingLine.cart. */
export type CartState = "added" | "adding" | "uncertain" | null;

/** One product of a line in the "Naar Picnic" preview (TASK-101). */
export interface BasketItem {
  product: BasketProduct;
  /** At most 99, the most one add takes. */
  count: number;
  /** The count it needs is more than 99, so it was cut to 99 (always sent by the API). */
  capped?: boolean;
  cart: CartState;
  /**
   * Grams against a product sold per piece without a known weight (TASK-113): the count (1, or a
   * fixed grocery's own packs) does not cover them and is to be checked before adding.
   */
  needsCount?: true;
  /**
   * The line (or a fixed grocery's recipe needs) is in grams and the product sold per piece
   * (TASK-113): the grams needed, the grams per piece the count came from (null: not known) and
   * the pieces in one pack. Absent otherwise.
   */
  weight?: { needGrams: number; pieceGrams: number | null; piecesPerPack: number };
  /** The product is known not to be deliverable; adding is refused (TASK-117). */
  unavailable?: boolean;
}

/** What adding one product of a line to the cart did. */
export interface CartResult {
  key: string;
  productId: string;
  /**
   * "already": in the cart this week; "adding": another add of the line is running now;
   * "uncertain": an earlier add may have reached Picnic, adding again needs force.
   */
  status: "added" | "already" | "adding" | "failed" | "uncertain";
  /** A plain message when it failed. */
  error?: string;
}

/** A product suggested for an ingredient name from earlier Picnic deliveries (TASK-98). */
export interface HistorySuggestion {
  key: string;
  name: string;
  product: { id: string; name: string; brand: null; quantity: string };
  timesBought: number;
  confidence: "sure" | "ai" | "doubt";
  alternatives: { id: string; name: string; quantity: string }[];
}
