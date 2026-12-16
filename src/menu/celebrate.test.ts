import { afterEach, describe, expect, it, vi } from "vitest";
import type { MenuDay, MenuWeek } from "../../shared/types.ts";
import { weekDates } from "../../shared/week.ts";
import {
  celebrateFilledWeek,
  weekJustFilled,
  withAddedDish,
  withDay,
  withSavedDay,
  withSavedWeek,
} from "./celebrate.ts";

const household = [
  { id: "a@example.test", name: "A" },
  { id: "b@example.test", name: "B" },
];
const dish = { recipe: null, text: "Soep", url: null, source: null };

function week(id: string, filled: number): MenuWeek {
  return {
    week: id,
    themes: [null, null, null, null, null, null, null],
    household,
    days: weekDates(id).map(
      (date, index): MenuDay => ({
        date,
        away: [],
        guests: 0,
        dishes: index < filled ? [dish] : [],
      }),
    ),
  };
}

const lastDate = (menu: MenuWeek) => menu.days[6]?.date ?? "";

afterEach(() => localStorage.clear());

describe("weekJustFilled", () => {
  it("is true when the last open day gets a dish", () => {
    const before = week("2026-W52", 6);
    expect(weekJustFilled(before, withDay(before, lastDate(before), { dishes: [dish] }))).toBe(
      true,
    );
  });

  it("counts a day with nobody home as planned", () => {
    const before = week("2026-W52", 6);
    const after = withDay(before, lastDate(before), {
      away: household.map((member) => member.id),
    });
    expect(weekJustFilled(before, after)).toBe(true);
  });

  it("is false while a day is still open", () => {
    const before = week("2026-W52", 5);
    expect(weekJustFilled(before, withDay(before, lastDate(before), { dishes: [dish] }))).toBe(
      false,
    );
  });

  it("sees the week fill through a saved day, a saved week and an added dish", () => {
    const before = week("2026-W52", 6);
    const body = {
      away: [],
      guests: 0,
      dishes: [{ recipe: null, text: "Soep", url: null, source: null }],
    };
    expect(weekJustFilled(before, withSavedDay(before, lastDate(before), body))).toBe(true);
    expect(
      weekJustFilled(
        before,
        withSavedWeek(
          before,
          before.days.map(() => body),
        ),
      ),
    ).toBe(true);
    expect(weekJustFilled(before, withAddedDish(before, lastDate(before)))).toBe(true);
  });

  it("is false for a week that was already full", () => {
    const full = week("2026-W52", 7);
    expect(weekJustFilled(full, withDay(full, lastDate(full), { dishes: [dish, dish] }))).toBe(
      false,
    );
  });
});

describe("celebrateFilledWeek", () => {
  const now = "2026-12-16";
  const play = () => vi.fn();

  it("plays once for this week or next week", () => {
    const before = week("2026-W52", 6);
    const after = withDay(before, lastDate(before), { dishes: [dish] });
    const confetti = play();
    expect(celebrateFilledWeek(before, after, { now, reduced: false, confetti })).toBe(true);
    expect(confetti).toHaveBeenCalledTimes(1);
    expect(celebrateFilledWeek(before, after, { now, reduced: false, confetti })).toBe(false);
    expect(confetti).toHaveBeenCalledTimes(1);
  });

  it("also plays for this week", () => {
    const before = week("2026-W51", 6);
    const after = withDay(before, lastDate(before), { dishes: [dish] });
    expect(celebrateFilledWeek(before, after, { now, reduced: false, confetti: play() })).toBe(
      true,
    );
  });

  it("stays quiet for other weeks", () => {
    const before = week("2027-W02", 6);
    const after = withDay(before, lastDate(before), { dishes: [dish] });
    expect(celebrateFilledWeek(before, after, { now, reduced: false, confetti: play() })).toBe(
      false,
    );
  });

  it("stays quiet with reduced motion, and does not use up the week", () => {
    const before = week("2026-W52", 6);
    const after = withDay(before, lastDate(before), { dishes: [dish] });
    const confetti = play();
    expect(celebrateFilledWeek(before, after, { now, reduced: true, confetti })).toBe(false);
    expect(confetti).not.toHaveBeenCalled();
    expect(celebrateFilledWeek(before, after, { now, reduced: false, confetti })).toBe(true);
  });

  it("stays quiet when nothing filled the week", () => {
    const full = week("2026-W52", 7);
    expect(celebrateFilledWeek(full, full, { now, reduced: false, confetti: play() })).toBe(false);
  });
});
