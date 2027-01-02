import type {
  FixedGroceryBody,
  FreezerItemBody,
  MenuDayBody,
  MenuIdeaBody,
  ShoppingCategory,
  ShoppingMarkBody,
} from "../../shared/schema.ts";
import type {
  FixedGrocery,
  FreezerItem,
  HouseholdMember,
  MenuDay,
  MenuIdea,
  MenuWeek,
  ShoppingList,
  StockName,
  StockState,
} from "../../shared/types.ts";
import { menuCache } from "./cache.ts";
import { today } from "./format.ts";

const readerKey = "recepten-menu-reader";

export class MenuError extends Error {
  unauthorized: boolean;

  constructor(message: string, unauthorized = false) {
    super(message);
    this.unauthorized = unauthorized;
  }
}

export async function fetchWeek(week: string): Promise<MenuWeek> {
  const response = await fetch(`/api/menu/weeks/${week}`, {
    headers: { accept: "application/json" },
  });
  if (response.status === 401) {
    forgetMenu();
    throw new MenuError("Log in om het weekmenu te zien.", true);
  }
  if (!response.ok) {
    throw new MenuError("Het weekmenu laden lukt niet.");
  }
  localStorage.setItem(readerKey, "1");
  return (await response.json()) as MenuWeek;
}

export async function saveDay(date: string, body: MenuDayBody): Promise<void> {
  const response = await fetch(`/api/menu/days/${date}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new MenuError(data?.error ?? "Opslaan lukt niet.");
  }
}

export async function saveWeek(week: string, days: MenuDayBody[]): Promise<void> {
  const response = await fetch(`/api/menu/weeks/${week}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ days }),
  });
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new MenuError(data?.error ?? "Opslaan lukt niet.");
  }
}

export interface MenuHistory {
  household: HouseholdMember[];
  weeks: { week: string; days: MenuDay[] }[];
  next: string | null;
}

export interface RecipeMenuInfo {
  lastEaten: string | null;
  timesThisYear: number;
  nextPlanned: string | null;
  /** The recipe's idea on Ideetjes, while it is on the list. */
  idea: number | null;
}

async function getJson<T>(path: string, headers: Record<string, string> = {}): Promise<T> {
  const response = await fetch(path, { headers: { accept: "application/json", ...headers } });
  if (response.status === 401) {
    forgetMenu();
    throw new MenuError("Log in om het weekmenu te zien.", true);
  }
  if (!response.ok) {
    throw new MenuError("Het weekmenu laden lukt niet.");
  }
  return (await response.json()) as T;
}

export const fetchHistory = (before: string, weeks = 8) =>
  getJson<MenuHistory>(`/api/menu/history?before=${before}&weeks=${weeks}`);

export const fetchMonth = (month: string) => getJson<string[]>(`/api/menu/months/${month}`);

/** The last day before today each recipe was eaten, by slug. */
export const fetchLastEaten = (now: string) =>
  getJson<Record<string, string>>(`/api/menu/eaten?today=${now}`);

export const fetchRecipeInfo = (slug: string, today: string) =>
  getJson<RecipeMenuInfo>(`/api/menu/recipes/${encodeURIComponent(slug)}?today=${today}`);

export async function addToMenu(date: string, recipe: string): Promise<void> {
  const response = await fetch(`/api/menu/days/${date}/recipes`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-today": today() },
    body: JSON.stringify({ recipe }),
  });
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new MenuError(data?.error ?? "Op het menu zetten lukt niet.");
  }
}

// Inspiratie and Vriezer. Reading them marks this device as a reader too, so they read offline.

// The local date goes in a header, so the URL and with it the offline copy stay the same.
async function readList<T>(path: string): Promise<T> {
  const list = await getJson<T>(path, { "x-today": today() });
  localStorage.setItem(readerKey, "1");
  return list;
}

async function send<T>(method: string, path: string, body: unknown, fallback: string): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (response.status === 401) {
    forgetMenu();
    throw new MenuError("Log in om het weekmenu te zien.", true);
  }
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new MenuError(data?.error ?? fallback);
  }
  return (await response.json()) as T;
}

export const fetchIdeas = () => readList<MenuIdea[]>("/api/menu/ideas");

/** Adds pasted lines of one kind in one request. */
export const addIdeas = (kind: MenuIdea["kind"], items: Omit<MenuIdeaBody, "kind">[]) =>
  send<MenuIdea[]>("POST", "/api/menu/ideas", { kind, items }, "Toevoegen lukt niet.");

export const saveIdea = (id: number, idea: MenuIdeaBody) =>
  send<unknown>("PUT", `/api/menu/ideas/${id}`, idea, "Opslaan lukt niet.");

export const pinIdea = (id: number, pinned: boolean) =>
  send<unknown>("PATCH", `/api/menu/ideas/${id}`, { pinned }, "Vastpinnen lukt niet.");

export const removeIdea = (id: number) =>
  send<unknown>("DELETE", `/api/menu/ideas/${id}`, undefined, "Verwijderen lukt niet.");

/** Puts a recipe on Ideetjes for later; a recipe already there comes back as it is. */
export const addRecipeIdea = (slug: string) =>
  send<MenuIdea>(
    "POST",
    `/api/menu/recipes/${encodeURIComponent(slug)}/idea`,
    undefined,
    "Bij ideetjes zetten lukt niet.",
  );

export const removeRecipeIdea = (slug: string) =>
  send<unknown>(
    "DELETE",
    `/api/menu/recipes/${encodeURIComponent(slug)}/idea`,
    undefined,
    "Van ideetjes halen lukt niet.",
  );

export const fetchFreezer = () => readList<FreezerItem[]>("/api/menu/freezer");

/** Adds pasted freezer lines in one request. */
export const addFreezerItems = (items: FreezerItemBody[]) =>
  send<FreezerItem[]>("POST", "/api/menu/freezer", { items }, "Toevoegen lukt niet.");

export const saveFreezerItem = (id: number, item: FreezerItemBody) =>
  send<unknown>("PUT", `/api/menu/freezer/${id}`, item, "Opslaan lukt niet.");

/** A leftover of a recipe dish planned on a day, into the freezer (TASK-121). */
export const freezeLeftover = (date: string, recipe: string, count: number) =>
  send<FreezerItem>(
    "POST",
    "/api/menu/freezer/leftover",
    { date, recipe, count },
    "Invriezen lukt niet.",
  );

export const removeFreezerItem = (id: number) =>
  send<unknown>("DELETE", `/api/menu/freezer/${id}`, undefined, "Verwijderen lukt niet.");

// Boodschappen (TASK-72).

export const fetchShopping = (week: string) => readList<ShoppingList>(`/api/menu/shopping/${week}`);

export const markShopping = (week: string, mark: ShoppingMarkBody) =>
  send<unknown>("PUT", `/api/menu/shopping/${week}/marks`, mark, "Opslaan lukt niet.");

export const setPantry = (name: string, pantry: boolean) =>
  send<unknown>("PUT", "/api/menu/shopping/pantry", { name, pantry }, "Opslaan lukt niet.");

export const setCategory = (name: string, category: ShoppingCategory) =>
  send<unknown>("PUT", "/api/menu/shopping/categories", { name, category }, "Opslaan lukt niet.");

export const fetchPantry = () => readList<StockName[]>("/api/menu/shopping/pantry");

export const fetchNever = () => readList<StockName[]>("/api/menu/shopping/never");

/** On the list, in the fixed stock or never ordered (TASK-116); every line of the name moves. */
export const setStock = (name: string, state: StockState) =>
  send<unknown>("PUT", "/api/menu/shopping/pantry", { name, state }, "Opslaan lukt niet.");

export const fetchFixed = () => readList<FixedGrocery[]>("/api/menu/shopping/fixed");

export const addFixed = (item: FixedGroceryBody) =>
  send<FixedGrocery>("POST", "/api/menu/shopping/fixed", item, "Toevoegen lukt niet.");

export const updateFixed = (id: number, item: FixedGroceryBody) =>
  send<FixedGrocery>("PUT", `/api/menu/shopping/fixed/${id}`, item, "Opslaan lukt niet.");

export const removeFixed = (id: number) =>
  send<unknown>("DELETE", `/api/menu/shopping/fixed/${id}`, undefined, "Verwijderen lukt niet.");

const themesKey = "recepten-menu-themes";

/** The day themes of the last loaded week, so the rows can show them while a week loads. */
export function rememberedThemes(): MenuWeek["themes"] | null {
  try {
    const themes = JSON.parse(localStorage.getItem(themesKey) ?? "null") as unknown;
    return Array.isArray(themes) && themes.length === 7 ? (themes as MenuWeek["themes"]) : null;
  } catch {
    return null;
  }
}

export function rememberThemes(themes: MenuWeek["themes"]): void {
  localStorage.setItem(themesKey, JSON.stringify(themes));
}

/** Whether this device read the menu as an editor before, so it may show the cached weeks offline. */
export function readMenuBefore(): boolean {
  return localStorage.getItem(readerKey) === "1";
}

/** Removes the cached week menu from this device, for example when logging out. */
export function forgetMenu(): void {
  localStorage.removeItem(readerKey);
  localStorage.removeItem(themesKey);
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith("recepten-plan-")) localStorage.removeItem(key);
  }
  if (typeof caches !== "undefined") {
    void caches.delete(menuCache);
  }
}
