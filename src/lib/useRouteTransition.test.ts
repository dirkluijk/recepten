import { describe, expect, it } from "vitest";
import { navDirection, pageDepth, scrollTarget } from "./useRouteTransition.ts";

describe("page transitions", () => {
  it("ranks the list, a recipe and cooking or editing", () => {
    expect(pageDepth("/")).toBe(0);
    expect(pageDepth("/recept/giouvetsi")).toBe(1);
    expect(pageDepth("/beheer")).toBe(1);
    expect(pageDepth("/recept/giouvetsi/koken")).toBe(2);
    expect(pageDepth("/recept/giouvetsi/bewerken")).toBe(2);
    expect(pageDepth("/beheer/hoofdstukken")).toBe(2);
    expect(pageDepth("/account")).toBe(2);
  });

  it("moves forward when going deeper and back when going up", () => {
    expect(navDirection("/", "/recept/giouvetsi")).toBe("forward");
    expect(navDirection("/recept/giouvetsi", "/recept/giouvetsi/koken")).toBe("forward");
    expect(navDirection("/recept/giouvetsi/koken", "/recept/giouvetsi")).toBe("back");
    expect(navDirection("/beheer", "/")).toBe("back");
    expect(navDirection("/beheer", "/beheer/labels")).toBe("forward");
    expect(navDirection("/beheer/labels", "/beheer")).toBe("back");
    expect(navDirection("/recept/a", "/recept/b")).toBe("fade");
  });

  it("starts a new page at the top, restores it on back and keeps it within a page", () => {
    expect(scrollTarget("PUSH", false, 500)).toBe(0);
    expect(scrollTarget("REPLACE", false, undefined)).toBe(0);
    expect(scrollTarget("POP", false, 500)).toBe(500);
    expect(scrollTarget("POP", false, undefined)).toBe(0);
    expect(scrollTarget("PUSH", true, 500)).toBeNull();
  });
});
