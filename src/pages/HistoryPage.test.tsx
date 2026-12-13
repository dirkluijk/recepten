import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderApp } from "../test/render.tsx";

const household = [
  { id: "dirk@example.test", name: "Dirk" },
  { id: "sam@example.test", name: "Sam" },
];

function serve() {
  const urls: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    urls.push(url);
    if (/^\/api\/menu\/history\?before=2026-12-(14|07)/.test(url)) {
      return Response.json({
        household,
        next: "2026-11-23",
        weeks: [
          {
            week: "2026-W49",
            days: [
              {
                date: "2026-12-01",
                away: [],
                guests: 0,
                dishes: [
                  {
                    recipe: {
                      slug: "linzencurry",
                      title: "Linzencurry",
                      photoKey: null,
                      servings: null,
                    },
                    text: "Linzencurry",
                    url: null,
                  },
                  {
                    recipe: null,
                    text: "Naan",
                    url: "https://example.test/naan",
                    source: { kind: "idea", id: 5 },
                  },
                ],
              },
              {
                date: "2026-12-03",
                away: ["dirk@example.test", "sam@example.test"],
                guests: 0,
                dishes: [],
              },
            ],
          },
        ],
      });
    }
    if (url.startsWith("/api/menu/history?before=2026-11-23")) {
      return Response.json({
        household,
        next: null,
        weeks: [
          {
            week: "2026-W47",
            days: [
              {
                date: "2026-11-17",
                away: [],
                guests: 0,
                dishes: [{ recipe: null, text: "Restjes", url: null }],
              },
            ],
          },
        ],
      });
    }
    if (url.startsWith("/api/menu/months/")) return Response.json(["2026-12-01"]);
    return Response.json({ household, next: null, weeks: [] });
  });
  return urls;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-16T10:00:00"));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("HistoryPage", () => {
  it("lists earlier weeks with a line per day and loads more", async () => {
    const urls = serve();
    renderApp("/weekmenu/geschiedenis", undefined, { editor: "editor" });

    const week = await screen.findByRole("region", { name: "Week 49" });
    expect(within(week).getByText("30 november t/m 6 december")).toBeDefined();
    const lines = within(week).getAllByRole("listitem");
    expect(lines[0]?.textContent).toBe("DiLinzencurry, Naan · example.testMaak er een recept van");
    expect(
      within(lines[0] as HTMLElement)
        .getByRole("link", { name: "Maak er een recept van" })
        .getAttribute("href"),
    ).toBe("/nieuw?titel=Naan&link=https%3A%2F%2Fexample.test%2Fnaan");
    expect(
      within(lines[0] as HTMLElement)
        .getByRole("link", { name: "Linzencurry" })
        .getAttribute("href"),
    ).toBe("/recept/linzencurry");
    expect(lines[1]?.textContent).toBe("DoBeiden weg");
    expect(urls[0]).toBe("/api/menu/history?before=2026-12-14&weeks=8");

    await userEvent.click(screen.getByRole("button", { name: "Eerdere weken" }));

    expect(await screen.findByRole("region", { name: "Week 47" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Eerdere weken" })).toBeNull();
  });

  it("says so when loading more weeks fails", async () => {
    serve();
    renderApp("/weekmenu/geschiedenis", undefined, { editor: "editor" });
    await screen.findByRole("region", { name: "Week 49" });
    vi.stubGlobal("fetch", async () => Response.json({}, { status: 500 }));

    await userEvent.click(screen.getByRole("button", { name: "Eerdere weken" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Eerdere weken laden lukt niet. Probeer het zo nog eens.",
    );
    expect(screen.getByRole("button", { name: "Eerdere weken" })).toHaveProperty("disabled", false);
  });

  it("jumps to a date and marks that day", async () => {
    const urls = serve();
    renderApp("/weekmenu/geschiedenis?datum=2026-12-01", undefined, { editor: "editor" });

    const week = await screen.findByRole("region", { name: "Week 49" });
    expect(urls[0]).toBe("/api/menu/history?before=2026-12-07&weeks=8");
    expect(within(week).getAllByRole("listitem")[0]?.getAttribute("aria-current")).toBe("date");
  });

  it("picks a date in the month sheet", async () => {
    serve();
    renderApp("/weekmenu/geschiedenis", undefined, { editor: "editor" });
    await screen.findByRole("region", { name: "Week 49" });

    await userEvent.click(screen.getByRole("button", { name: "Naar datum" }));
    const sheet = screen.getByRole("dialog", { name: "december 2026" });
    expect(within(sheet).getByRole("button", { name: /^1 december/ }).textContent).toContain("•");
    await userEvent.click(within(sheet).getByRole("button", { name: /^1 december/ }));
    await userEvent.click(within(sheet).getByRole("button", { name: "Toon week 49" }));

    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
