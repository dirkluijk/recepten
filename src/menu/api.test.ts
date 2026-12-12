import { afterEach, describe, expect, it, vi } from "vitest";
import { addFreezerItems, addIdeas, fetchFreezer, fetchIdeas, readMenuBefore } from "./api.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("Inspiratie and Vriezer API", () => {
  it("marks the device as a reader after reading a list", async () => {
    vi.stubGlobal("fetch", async () => Response.json([]));

    expect(await fetchIdeas()).toEqual([]);
    expect(readMenuBefore()).toBe(true);
    localStorage.clear();
    expect(await fetchFreezer()).toEqual([]);
    expect(readMenuBefore()).toBe(true);
  });

  it("forgets the menu on this device when the session is gone", async () => {
    localStorage.setItem("recepten-menu-reader", "1");
    localStorage.setItem("recepten-plan-2026-W51", "{}");
    vi.stubGlobal("fetch", async () => Response.json({ error: "Unauthorized" }, { status: 401 }));

    await expect(fetchFreezer()).rejects.toMatchObject({ unauthorized: true });
    expect(readMenuBefore()).toBe(false);
    expect(localStorage.getItem("recepten-plan-2026-W51")).toBeNull();
  });

  it("sends pasted lines in one request", async () => {
    const fetch = vi.fn(async (_url: string, _init?: RequestInit) =>
      Response.json([], { status: 201 }),
    );
    vi.stubGlobal("fetch", fetch);

    await addIdeas("easy", [
      { text: "Hamburgers", url: null },
      { text: "Shoarma pita", url: null },
    ]);
    await addFreezerItems([{ name: "Soep", count: 2, unit: "bakjes", forWhom: null }]);

    expect(fetch.mock.calls.map(([url, init]) => [url, init?.method, init?.body])).toEqual([
      [
        "/api/menu/ideas",
        "POST",
        JSON.stringify({
          kind: "easy",
          items: [
            { text: "Hamburgers", url: null },
            { text: "Shoarma pita", url: null },
          ],
        }),
      ],
      [
        "/api/menu/freezer",
        "POST",
        JSON.stringify({ items: [{ name: "Soep", count: 2, unit: "bakjes", forWhom: null }] }),
      ],
    ]);
  });

  it("passes the server's message on a refused write", async () => {
    vi.stubGlobal("fetch", async () =>
      Response.json({ error: "Een eenheid hoort bij een aantal." }, { status: 400 }),
    );

    await expect(
      addFreezerItems([{ name: "Soep", count: null, unit: "bakjes", forWhom: null }]),
    ).rejects.toThrow("Een eenheid hoort bij een aantal.");
  });
});
