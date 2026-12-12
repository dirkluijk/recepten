import { describe, expect, it } from "vitest";
import { displayUrl, recipeUrl, whatsappUrl } from "./share.ts";

describe("recipeUrl", () => {
  it("links to the recipe page", () => {
    expect(recipeUrl("https://recepten.example.test", "giouvetsi")).toBe(
      "https://recepten.example.test/recept/giouvetsi",
    );
  });

  it("adds the servings when given", () => {
    expect(recipeUrl("https://recepten.example.test", "giouvetsi", 4)).toBe(
      "https://recepten.example.test/recept/giouvetsi?p=4",
    );
  });

  it("encodes the slug", () => {
    expect(recipeUrl("https://x.test", "a b")).toBe("https://x.test/recept/a%20b");
  });
});

describe("displayUrl", () => {
  it("drops the protocol", () => {
    expect(displayUrl("https://recepten.example.test/recept/giouvetsi?p=4")).toBe(
      "recepten.example.test/recept/giouvetsi?p=4",
    );
  });
});

describe("whatsappUrl", () => {
  it("puts the title and link in the message", () => {
    expect(whatsappUrl("Giouvetsi", "https://x.test/recept/giouvetsi")).toBe(
      "https://wa.me/?text=Giouvetsi%20https%3A%2F%2Fx.test%2Frecept%2Fgiouvetsi",
    );
  });
});
