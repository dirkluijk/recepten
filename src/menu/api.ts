import type { MenuDayBody } from "../../shared/schema.ts";
import type { MenuWeek } from "../../shared/types.ts";
import { menuCache } from "./cache.ts";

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

/** Whether this device read the menu as an editor before, so it may show the cached weeks offline. */
export function readMenuBefore(): boolean {
  return localStorage.getItem(readerKey) === "1";
}

/** Removes the cached week menu from this device, for example when logging out. */
export function forgetMenu(): void {
  localStorage.removeItem(readerKey);
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith("recepten-plan-")) localStorage.removeItem(key);
  }
  if (typeof caches !== "undefined") {
    void caches.delete(menuCache);
  }
}
