import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { DayEditor, type DraftDay, type DraftDish, draftToBody } from "./DayEditor.tsx";
import type { PantryItem } from "./DishPicker.tsx";
import { freezerChange } from "./pantry.ts";

const household = [{ id: "dirk@example.test", name: "Dirk" }];
const soup: PantryItem = {
  kind: "freezer",
  id: 1,
  text: "Erwtensoep",
  url: null,
  detail: null,
  count: 3,
  unit: "porties",
  plannedAmount: 1,
};

function editor(draft: DraftDay, onChange = vi.fn()) {
  render(
    <DayEditor
      draft={draft}
      household={household}
      recipes={[]}
      pantry={[soup]}
      lastEaten={{}}
      easyFirst={false}
      freezerChange={freezerChange(draft.dishes, [])}
      onChange={onChange}
    />,
  );
  return onChange;
}

const withSoup = (amount: number): DraftDay => ({
  away: [],
  guests: 0,
  dishes: [
    {
      key: "a",
      recipe: null,
      text: "Erwtensoep",
      url: null,
      source: { kind: "freezer", id: 1, amount },
    },
  ],
});

describe("a freezer dish with an amount", () => {
  it("picks one by default, labelled with what is still free", async () => {
    const onChange = editor({ away: [], guests: 0, dishes: [] });

    await userEvent.click(screen.getByRole("combobox"));
    expect(screen.getByRole("option").textContent).toBe("ErwtensoepVriezer · gepland 1 van 3");
    await userEvent.click(screen.getByRole("option"));

    expect(onChange.mock.calls[0]?.[0].dishes[0].source).toEqual({
      kind: "freezer",
      id: 1,
      amount: 1,
    });
  });

  it("steps the amount up to what is free", async () => {
    const onChange = editor(withSoup(1));

    expect(screen.getByText("1 van 3 porties")).toBeDefined();
    expect(screen.getByRole("button", { name: "Minder Erwtensoep" })).toHaveProperty(
      "disabled",
      true,
    );
    await userEvent.click(screen.getByRole("button", { name: "Meer Erwtensoep" }));
    expect(onChange.mock.calls[0]?.[0].dishes[0].source.amount).toBe(2);
  });

  it("stops at what is free and no longer suggests the item", async () => {
    editor(withSoup(2));

    expect(screen.getByRole("button", { name: "Meer Erwtensoep" })).toHaveProperty(
      "disabled",
      true,
    );
    await userEvent.click(screen.getByRole("combobox"));
    expect(screen.queryByRole("listbox")).toBeNull();
    await userEvent.type(screen.getByRole("combobox"), "erwt");
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
      "“erwt” als eigen gerecht",
    ]);
  });
});

function Host({ start, changes }: { start: DraftDay; changes: DraftDay[] }) {
  const [draft, setDraft] = useState(start);
  return (
    <DayEditor
      draft={draft}
      household={household}
      recipes={[]}
      pantry={[]}
      lastEaten={{}}
      easyFirst={false}
      onChange={(next) => {
        changes.push(next);
        setDraft(next);
      }}
    />
  );
}

describe("eaters per dish (TASK-114)", () => {
  const chili = (servings?: number | null): DraftDay => ({
    away: [],
    guests: 0,
    dishes: [
      {
        key: "c",
        recipe: { slug: "chili", title: "Chili", servings: { min: 4, max: null } },
        text: "Chili",
        url: null,
        source: null,
        ...(servings === undefined ? {} : { servings }),
      },
    ],
  });

  function stateful(start: DraftDay) {
    const changes: DraftDay[] = [];
    render(<Host start={start} changes={changes} />);
    return changes;
  }

  it("shows the eaters' stepper right away, quiet as in the recipe", async () => {
    const changes = stateful(chili(null));
    // Dogfood (2 Jan): no tap needed to find the stepper.
    const eaters = screen.getByRole("group", { name: "Personen voor Chili" });
    expect(eaters.hasAttribute("data-set")).toBe(false);
    expect(eaters.textContent).toContain("4 personen");
    expect(screen.queryByRole("button", { name: "Zoals in het recept" })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Minder personen voor Chili" }));
    await userEvent.click(screen.getByRole("button", { name: "Minder personen voor Chili" }));
    expect(changes.at(-1)?.dishes[0]?.servings).toBe(2);
    expect(eaters.textContent).toContain("2 personen");
    expect(eaters.hasAttribute("data-set")).toBe(true);
  });

  it("shows a set number more clearly, and goes back to the recipe", async () => {
    const changes = stateful(chili(2));
    const eaters = screen.getByRole("group", { name: "Personen voor Chili" });
    expect(eaters.hasAttribute("data-set")).toBe(true);

    await userEvent.click(screen.getByRole("button", { name: "Zoals in het recept" }));
    expect(changes.at(-1)?.dishes[0]?.servings).toBeNull();
    expect(eaters.textContent).toContain("4 personen");
    expect(screen.queryByRole("button", { name: "Zoals in het recept" })).toBeNull();
  });

  it("follows the day's eaters when they are more than the recipe (TASK-120)", async () => {
    const changes = stateful({ ...chili(null), guests: 4 });
    const eaters = screen.getByRole("group", { name: "Personen voor Chili" });
    // Dirk and four guests: five, more than the recipe's four, and still quiet.
    expect(eaters.textContent).toContain("5 personen");
    expect(eaters.hasAttribute("data-set")).toBe(false);

    await userEvent.click(screen.getByRole("button", { name: "Minder gasten" }));
    expect(eaters.textContent).toContain("4 personen");
    await userEvent.click(screen.getByRole("button", { name: "Minder gasten" }));
    // Fewer eaters do not scale the recipe down.
    expect(eaters.textContent).toContain("4 personen");

    await userEvent.click(screen.getByRole("button", { name: "Meer personen voor Chili" }));
    expect(changes.at(-1)?.dishes[0]?.servings).toBe(5);
  });

  it("sends the number only when the dish knows it", () => {
    const body = draftToBody(
      {
        away: [],
        guests: 0,
        dishes: [...chili(2).dishes, { ...(chili().dishes[0] as DraftDish), key: "d" }],
      },
      household,
    );
    expect(body.dishes[0]).toMatchObject({ recipe: "chili", servings: 2 });
    expect(body.dishes[1]).not.toHaveProperty("servings");
  });
});
