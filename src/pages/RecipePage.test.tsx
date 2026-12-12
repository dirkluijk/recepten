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

  it("scales amounts and ranges from a range recipe, but not free text", async () => {
    renderApp("/recept/kip-uit-de-oven");
    expect(screen.getByRole("button", { name: "Voor 3-4 personen" })).toHaveProperty(
      "ariaPressed",
      "true",
    );

    await userEvent.click(screen.getByRole("button", { name: "Voor 6 personen" }));

    expect(screen.getByText(/Omgerekend. Het recept is voor 3-4./)).toBeDefined();
    expect(ingredientRows()).toContain("1030 g kippendijen");
    expect(ingredientRows()).toContain("855-1285 g krieltjes gehalveerd");
    expect(ingredientRows()).toContain("1¾ rode ui");

    await userEvent.click(screen.getByRole("button", { name: "Terug naar origineel" }));
    expect(ingredientRows()).toContain("600 g kippendijen");
  });

  it("reads the servings from the link", () => {
    renderApp("/recept/tomatenpasta-met-basilicum?p=4");

    expect(screen.getByText("4 personen")).toBeDefined();
    expect(ingredientRows()).toContain("400 g spaghetti");
    expect(ingredientRows()).toContain("zout en peper naar smaak");
  });

  it("steps servings up and down for a single number", async () => {
    renderApp("/recept/tomatenpasta-met-basilicum");
    expect(screen.getByText("2 personen")).toBeDefined();

    await userEvent.click(screen.getByRole("button", { name: "Meer personen" }));
    expect(screen.getByText("3 personen")).toBeDefined();
    expect(ingredientRows()).toContain("300 g spaghetti");

    await userEvent.click(screen.getByRole("button", { name: "Minder personen" }));
    expect(screen.getByText("2 personen")).toBeDefined();
    expect(screen.queryByText(/Omgerekend/)).toBeNull();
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

    expect(screen.getByRole("heading", { name: "Recept niet gevonden" })).toBeDefined();
  });
});
