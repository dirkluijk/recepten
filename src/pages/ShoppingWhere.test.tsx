import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MenuWeek, ShoppingList } from "../../shared/types.ts";
import { addWeeks, isoWeekOf, weekDates } from "../../shared/week.ts";
import { today } from "../menu/format.ts";
import { renderApp } from "../test/render.tsx";

const thisWeek = isoWeekOf(today());
const nextWeek = addWeeks(thisWeek, 1);
const thursday = weekDates(nextWeek)[3] as string;

const menu = (week: string): MenuWeek =>
  ({
    week,
    household: [],
    themes: {},
    days: weekDates(week).map((date) => ({
      date,
      away: [],
      guests: 0,
      dishes:
        date === thursday
          ? [
              {
                recipe: {
                  slug: "linzencurry",
                  title: "Linzencurry",
                  photoKey: null,
                  servings: { min: 4, max: null },
                },
                text: "Linzencurry",
                url: null,
                source: null,
                servings: null,
                effectiveServings: null,
              },
            ]
          : [],
    })),
  }) as unknown as MenuWeek;

function serve() {
  vi.stubGlobal("fetch", async (url: string) => {
    const week = /\/api\/menu\/weeks\/(.+)$/.exec(url)?.[1];
    if (week) return Response.json(menu(week));
    const list = /\/api\/menu\/shopping\/(\d{4}-W\d\d)$/.exec(url)?.[1];
    if (list) return Response.json({ week: list, lines: [], check: [] } satisfies ShoppingList);
    return Response.json([]);
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

async function open() {
  renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
  await userEvent.click(await screen.findByRole("button", { name: "Waar was dit voor?" }));
  return screen.getByRole("dialog", { name: "Waar was dit voor?" });
}

describe("Waar was dit voor? (TASK-122)", () => {
  it("shows the planned dish an ingredient is for, with its day, linking to the recipe", async () => {
    serve();
    const sheet = await open();
    await userEvent.type(within(sheet).getByRole("searchbox", { name: "Ingrediënt" }), "linzen");

    const planned = await within(sheet).findByRole("region", { name: "Gepland" });
    const link = within(planned).getByRole("link", { name: /Linzencurry/ });
    expect(link.getAttribute("href")).toBe("/recept/linzencurry");
    expect(link.textContent).toContain("Do");
    expect(within(sheet).queryByRole("region", { name: "In het boek" })).toBeNull();
  });

  it("says when nothing planned uses it, and offers the recipes in the book", async () => {
    serve();
    const sheet = await open();
    await userEvent.type(within(sheet).getByRole("searchbox", { name: "Ingrediënt" }), "boter");

    expect(
      await within(sheet).findByText("Niet gepland voor deze of volgende week."),
    ).toBeDefined();
    const book = within(sheet).getByRole("region", { name: "In het boek" });
    expect(within(book).getAllByRole("link").length).toBeGreaterThan(0);
  });
});
