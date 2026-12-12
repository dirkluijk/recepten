import { beforeEach, describe, expect, it } from "vitest";
import { clearProgress, loadProgress, saveProgress } from "./progress.ts";

beforeEach(() => localStorage.clear());

describe("cook progress", () => {
  it("starts at the ingredients", () => {
    expect(loadProgress("soep")).toEqual({ step: null, ticked: [] });
  });

  it("keeps the step and ticks for 12 hours per recipe", () => {
    const now = Date.parse("2026-12-12T18:00:00Z");
    saveProgress("soep", { step: 2, ticked: ["0-1"] }, now);

    expect(loadProgress("soep", now + 11 * 3600_000)).toEqual({ step: 2, ticked: ["0-1"] });
    expect(loadProgress("soep", now + 13 * 3600_000)).toEqual({ step: null, ticked: [] });
    expect(loadProgress("taart", now)).toEqual({ step: null, ticked: [] });
  });

  it("forgets on finishing", () => {
    saveProgress("soep", { step: 1, ticked: [] });
    clearProgress("soep");

    expect(loadProgress("soep").step).toBeNull();
  });
});
