import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderApp } from "../test/render.tsx";

const ingredientRows = () =>
  screen
    .getAllByRole("listitem")
    .filter((item) => item.querySelector(".amount"))
    .map((item) => item.textContent?.trim());

describe("RecipePage", () => {
  it("shows the recipe with groups, labels, steps and note", () => {
    renderApp("/recept/appeltaartje");

    expect(screen.getByRole("heading", { level: 1, name: "Appeltaartje" })).toBeDefined();
    expect(screen.getByText("Desserts")).toBeDefined();
    expect(screen.getByText("Nederland")).toBeDefined();
    expect(screen.getByRole("heading", { name: "Voor het deeg" })).toBeDefined();
    expect(screen.getByRole("heading", { name: "Voor de vulling" })).toBeDefined();
    expect(screen.getByText("Bak 45 minuten.")).toBeDefined();
    expect(screen.getByText("Kan een dag van tevoren gemaakt worden.")).toBeDefined();
    expect(ingredientRows()).toContain("2-4 el water ijskoud");
  });

  it("marks possible labels", () => {
    renderApp("/recept/linzencurry");

    expect(screen.getByText("Vegan").closest("li")?.textContent).toBe("Vegan mogelijk");
  });

  it("scales amounts and ranges, but not free text", async () => {
    renderApp("/recept/kip-uit-de-oven");
    expect(screen.getByText("3-4 personen")).toBeDefined();

    await userEvent.click(screen.getByRole("button", { name: "Meer personen" }));

    expect(screen.getByText("5 personen")).toBeDefined();
    expect(screen.getByText(/Omgerekend van 3-4 personen/)).toBeDefined();
    expect(ingredientRows()).toContain("855 g kippendijen");
    expect(ingredientRows()).toContain("715-1070 g krieltjes gehalveerd");
    expect(ingredientRows()).toContain("1,4 rode ui");

    await userEvent.click(screen.getByRole("button", { name: "Terug naar origineel" }));
    expect(ingredientRows()).toContain("600 g kippendijen");
  });

  it("reads the servings from the link", () => {
    renderApp("/recept/tomatenpasta-met-basilicum?p=4");

    expect(screen.getByText("4 personen")).toBeDefined();
    expect(ingredientRows()).toContain("400 g spaghetti");
    expect(ingredientRows()).toContain("zout en peper naar smaak");
  });

  it("does not go below one person", async () => {
    renderApp("/recept/kruidenyoghurtsaus");
    expect(screen.queryByRole("button", { name: "Minder personen" })).toBeNull();

    renderApp("/recept/tomatenpasta-met-basilicum?p=1");
    expect(screen.getByRole("button", { name: "Minder personen" })).toHaveProperty(
      "disabled",
      true,
    );
  });

  it("shows not found for an unknown recipe", () => {
    renderApp("/recept/bestaat-niet");

    expect(screen.getByRole("heading", { name: "Niet gevonden" })).toBeDefined();
  });
});
