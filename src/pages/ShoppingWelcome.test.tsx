import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PicnicStatus, ShoppingList } from "../../shared/types.ts";
import { addWeeks, isoWeekOf } from "../../shared/week.ts";
import { today } from "../menu/format.ts";
import { renderApp } from "../test/render.tsx";

const nextWeek = addWeeks(isoWeekOf(today()), 1);

const status = (state: PicnicStatus["state"]): PicnicStatus => ({
  enabled: true,
  state,
  email: state === "linked" ? "huis@example.test" : null,
  linkedBy: state === "linked" ? "Mira" : null,
  linkedAt: state === "linked" ? "2026-12-31T17:30:00Z" : null,
});

const list: ShoppingList = { week: nextWeek, lines: [], check: [] };

function serve(picnic: PicnicStatus) {
  vi.stubGlobal("fetch", async (url: string) => {
    if (url === "/api/menu/picnic") return Response.json(picnic);
    if (url.startsWith("/api/menu/shopping/")) return Response.json(list);
    return Response.json([]);
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const welcome = () =>
  screen.queryByRole("complementary", { name: "Zo werkt de boodschappenlijst" });

describe("the welcome card on the shopping list", () => {
  it("explains the list, Naar Picnic and Kies nu once, until Begrepen", async () => {
    serve(status("linked"));
    const first = renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });

    const card = await screen.findByRole("complementary", {
      name: "Zo werkt de boodschappenlijst",
    });
    expect(card.textContent).toContain("weekmenu");
    expect(card.textContent).toContain("vaste boodschappen");
    expect(card.textContent).toContain("vaste voorraad");
    expect(card.textContent).toContain(
      "Met het kruisje haal je weg wat je deze week niet nodig hebt.",
    );
    expect(await within(card).findByText(/Naar Picnic/)).toBeDefined();
    expect(card.textContent).toContain("Kies nu bovenaan");

    await userEvent.click(within(card).getByRole("button", { name: "Begrepen" }));
    expect(welcome()).toBeNull();
    first.unmount();

    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await screen.findByRole("button", { name: "Kopieer lijst" });
    expect(welcome()).toBeNull();
  });

  it("points to linking Picnic and leaves Kies nu out while Picnic is not linked", async () => {
    serve(status("unlinked"));
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });

    const card = await screen.findByRole("complementary", {
      name: "Zo werkt de boodschappenlijst",
    });
    expect(card.textContent).toContain("Koppel Picnic");
    expect(card.textContent).not.toContain("Kies nu");
  });
});
