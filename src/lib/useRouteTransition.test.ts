import { describe, expect, it } from "vitest";
import { navDirection, pageDepth } from "./useRouteTransition.ts";

describe("page transitions", () => {
  it("ranks the list, a recipe and cooking or editing", () => {
    expect(pageDepth("/")).toBe(0);
    expect(pageDepth("/recept/giouvetsi")).toBe(1);
    expect(pageDepth("/beheer")).toBe(1);
    expect(pageDepth("/recept/giouvetsi/koken")).toBe(2);
    expect(pageDepth("/recept/giouvetsi/bewerken")).toBe(2);
  });

  it("moves forward when going deeper and back when going up", () => {
    expect(navDirection("/", "/recept/giouvetsi")).toBe("forward");
    expect(navDirection("/recept/giouvetsi", "/recept/giouvetsi/koken")).toBe("forward");
    expect(navDirection("/recept/giouvetsi/koken", "/recept/giouvetsi")).toBe("back");
    expect(navDirection("/beheer", "/")).toBe("back");
    expect(navDirection("/recept/a", "/recept/b")).toBe("fade");
  });
});
