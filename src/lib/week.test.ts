import { describe, expect, it } from "vitest";
import { addWeeks, isoWeekOf, parseIsoWeek, weekDates, weekNumber } from "../../shared/week.ts";

describe("ISO weeks", () => {
  it.each([
    ["2026-12-12", "2026-W50"],
    ["2026-12-14", "2026-W51"],
    ["2026-12-28", "2026-W53"],
    ["2027-01-03", "2026-W53"],
    ["2027-01-04", "2027-W01"],
    ["2025-12-29", "2026-W01"],
  ])("%s is in %s", (date, week) => {
    expect(isoWeekOf(date)).toBe(week);
  });

  it("lists Monday to Sunday", () => {
    expect(weekDates("2026-W51")).toEqual([
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
    ]);
    expect(weekDates("2026-W53")[6]).toBe("2027-01-03");
  });

  it("moves across years", () => {
    expect(addWeeks("2026-W53", 1)).toBe("2027-W01");
    expect(addWeeks("2027-W01", -1)).toBe("2026-W53");
    expect(addWeeks("2026-W50", 1)).toBe("2026-W51");
  });

  it("refuses weeks that do not exist", () => {
    expect(parseIsoWeek("2026-W54")).toBeNull();
    expect(parseIsoWeek("2027-W53")).toBeNull();
    expect(parseIsoWeek("2026-51")).toBeNull();
    expect(parseIsoWeek("2026-W51")).toBe("2026-12-14");
  });

  it("gives the week number", () => {
    expect(weekNumber("2026-W05")).toBe(5);
  });
});
