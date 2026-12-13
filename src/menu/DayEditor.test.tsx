import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DayEditor, type DraftDay } from "./DayEditor.tsx";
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
