import { describe, expect, it } from "vitest";
import { createTrail } from "./back.ts";

describe("the way back", () => {
  it("knows nothing for a page opened directly", () => {
    const trail = createTrail();
    expect(trail.stepsBack("default", "/recept/a")).toBeNull();
  });

  it("goes one step back to the page before", () => {
    const trail = createTrail();
    trail.record("PUSH", { key: "a", pathname: "/" }, { key: "b", pathname: "/recept/x" });
    expect(trail.stepsBack("b", "/recept/x")).toBe(1);
  });

  it("skips earlier entries of the same page, such as the recipe before it was edited", () => {
    const trail = createTrail();
    trail.record("PUSH", { key: "a", pathname: "/weekmenu" }, { key: "b", pathname: "/recept/x" });
    trail.record(
      "PUSH",
      { key: "b", pathname: "/recept/x" },
      { key: "c", pathname: "/recept/x/bewerken" },
    );
    // Saving replaces the editor with the recipe.
    trail.record(
      "REPLACE",
      { key: "c", pathname: "/recept/x/bewerken" },
      { key: "d", pathname: "/recept/x" },
    );
    expect(trail.stepsBack("d", "/recept/x")).toBe(2);
  });

  it("knows no way back when everything before is the same page opened directly", () => {
    const trail = createTrail();
    trail.record(
      "REPLACE",
      { key: "default", pathname: "/recept/x" },
      { key: "b", pathname: "/recept/x" },
    );
    expect(trail.stepsBack("b", "/recept/x")).toBeNull();
  });

  it("leaves the trail as it is on back and forward", () => {
    const trail = createTrail();
    trail.record("PUSH", { key: "a", pathname: "/" }, { key: "b", pathname: "/recept/x" });
    trail.record("POP", { key: "b", pathname: "/recept/x" }, { key: "a", pathname: "/" });
    expect(trail.stepsBack("b", "/recept/x")).toBe(1);
  });
});
