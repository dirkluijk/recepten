import { describe, expect, it } from "vitest";
import { presenceLabels } from "./searchMode.ts";

const household = [
  { id: "a", name: "Dirk" },
  { id: "b", name: "Mira" },
];

describe("presence labels for the folded day sheet", () => {
  it("names who eats at home and the guests", () => {
    expect(presenceLabels(household, [], 0)).toEqual(["Dirk, Mira", "Geen gasten"]);
    expect(presenceLabels(household, ["a"], 1)).toEqual(["Mira", "1 gast"]);
    expect(presenceLabels(household, ["a", "b"], 3)).toEqual(["Niemand thuis", "3 gasten"]);
  });
});
