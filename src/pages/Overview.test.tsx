import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderApp } from "../test/render.tsx";

const cardTitles = () =>
  screen
    .queryAllByRole("link")
    .map((link) => link.textContent)
    .filter((text) => text !== "Receptenboek");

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

  it("searches on recipe name and ingredient", async () => {
    renderApp();

    await userEvent.type(screen.getByRole("searchbox"), "kaneel");

    expect(cardTitles()).toEqual(["Appeltaartje", "Winterpunch"]);
    expect(screen.getByText("2 van 8")).toBeDefined();
  });

  it("combines label filters and can leave out 'possible' labels", async () => {
    renderApp();
    const sidebar = screen.getByRole("complementary", { name: "Filters" });

    await userEvent.click(within(sidebar).getByRole("button", { name: "Vegan" }));
    expect(cardTitles()).toEqual(["Tomatenpasta met basilicum", "Linzencurry", "Pompoensoep"]);

    await userEvent.click(within(sidebar).getByRole("checkbox", { name: /mogelijk/ }));
    expect(cardTitles()).toEqual(["Tomatenpasta met basilicum", "Pompoensoep"]);

    await userEvent.click(within(sidebar).getByRole("button", { name: "Snel/makkelijk" }));
    expect(cardTitles()).toEqual(["Tomatenpasta met basilicum"]);
  });

  it("filters on chapter, country and ingredient", async () => {
    renderApp("/?land=IT&land=IN");
    expect(cardTitles()).toEqual(["Tomatenpasta met basilicum", "Linzencurry"]);

    const sidebar = screen.getByRole("complementary", { name: "Filters" });
    await userEvent.type(
      within(sidebar).getByRole("textbox", { name: "Ingrediënt toevoegen" }),
      "spinazie{enter}",
    );
    expect(cardTitles()).toEqual(["Linzencurry"]);
  });

  it("shows a message when nothing matches", async () => {
    renderApp("/?q=zuurkool");

    expect(screen.getByText(/Geen recepten gevonden/)).toBeDefined();
  });

  it("opens the filter sheet on mobile", async () => {
    renderApp();

    await userEvent.click(screen.getByRole("button", { name: "Filters" }));
    const sheet = screen.getByRole("dialog", { name: "Filters" });
    await userEvent.click(within(sheet).getByRole("button", { name: "Soepen" }));
    await userEvent.click(within(sheet).getByRole("button", { name: "Toon 1 recept" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(cardTitles()).toEqual(["Pompoensoep"]);
  });

  it("shows loading and error states", () => {
    const { unmount } = renderApp("/", { status: "loading" });
    expect(screen.getByText("Recepten laden…")).toBeDefined();
    unmount();

    renderApp("/", { status: "error", error: "offline" });
    expect(screen.getByRole("alert").textContent).toContain("niet geladen");
  });
});
