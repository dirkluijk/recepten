import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderApp } from "../test/render.tsx";

const cardTitles = () =>
  [...document.querySelectorAll(".card-title")].map((title) => title.textContent);

const sidebar = () => screen.getByRole("complementary", { name: "Filters" });

describe("Overview", () => {
  it("groups recipes by chapter", () => {
    renderApp();

    expect(screen.getByRole("heading", { level: 1, name: "Wat eten we vandaag?" })).toBeDefined();
    const drinks = screen.getByRole("list", { name: "Dranken" });
    expect(
      within(drinks)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["Gemberlimonade", "Winterpunch"]);
  });

  it("shows a chapter through its 'Alle' link", async () => {
    renderApp();

    await userEvent.click(screen.getByRole("button", { name: "Alle 2" }));

    expect(screen.getByRole("heading", { level: 2, name: "Dranken" })).toBeDefined();
    expect(cardTitles()).toEqual(["Gemberlimonade", "Winterpunch"]);
  });

  it("searches on recipe name and ingredient", async () => {
    renderApp();

    await userEvent.type(screen.getByRole("searchbox"), "kaneel");

    expect(cardTitles()).toEqual(["Appeltaartje", "Winterpunch"]);
    expect(screen.getByText("2 van 8")).toBeDefined();
  });

  it("combines label filters and can leave out 'possible' labels", async () => {
    renderApp();

    await userEvent.click(within(sidebar()).getByRole("checkbox", { name: "Vegan" }));
    expect(cardTitles()).toEqual(["Tomatenpasta met basilicum", "Linzencurry", "Pompoensoep"]);

    await userEvent.click(within(sidebar()).getByRole("checkbox", { name: "Ook “mogelijk”" }));
    expect(cardTitles()).toEqual(["Tomatenpasta met basilicum", "Pompoensoep"]);

    await userEvent.click(within(sidebar()).getByRole("checkbox", { name: "Niet tijdrovend" }));
    expect(cardTitles()).toEqual(["Tomatenpasta met basilicum"]);

    await userEvent.click(screen.getByRole("button", { name: "Verwijder filter Vegan" }));
    expect(cardTitles()).toEqual([
      "Tomatenpasta met basilicum",
      "Linzencurry",
      "Kruidenyoghurtsaus",
      "Gemberlimonade",
      "Winterpunch",
    ]);
    expect(within(sidebar()).queryByRole("checkbox", { name: "Tijdrovend" })).toBeNull();
  });

  it("filters on country and ingredient", async () => {
    renderApp("/?land=IT&land=IN");
    expect(cardTitles()).toEqual(["Tomatenpasta met basilicum", "Linzencurry"]);

    await userEvent.type(
      within(sidebar()).getByRole("textbox", { name: "Ingrediënt toevoegen" }),
      "spinazie{enter}",
    );
    expect(cardTitles()).toEqual(["Linzencurry"]);
  });

  it("shows an empty state that clears the filters", async () => {
    renderApp("/?q=zuurkool&label=vlees");

    expect(screen.getByRole("heading", { name: "Niets gevonden" })).toBeDefined();
    expect(screen.getByText("Geen recept met “zuurkool” binnen je filters.")).toBeDefined();

    await userEvent.click(screen.getByRole("button", { name: "Wis filters" }));
    expect(cardTitles()).toHaveLength(8);
  });

  it("filters in the sheet on small screens", async () => {
    renderApp();

    await userEvent.click(screen.getByRole("button", { name: "Filters" }));
    const sheet = screen.getByRole("dialog", { name: "Filters" });
    await userEvent.click(within(sheet).getByRole("button", { name: "Soepen" }));
    expect(within(sheet).getByRole("switch", { name: /Telt ook als het kan/ })).toBeDefined();
    expect(within(sheet).getByRole("switch", { name: "Niet tijdrovend" })).toBeDefined();
    await userEvent.click(within(sheet).getByRole("button", { name: "Toon 1 recept" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(cardTitles()).toEqual(["Pompoensoep"]);
  });

  it("shows loading and error states", () => {
    const { unmount } = renderApp("/", { status: "loading" });
    expect(screen.getByLabelText("Recepten laden")).toBeDefined();
    unmount();

    renderApp("/", { status: "error", error: "offline" });
    expect(screen.getByRole("alert").textContent).toContain("Laden lukt niet.");
  });
});
