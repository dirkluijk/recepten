import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { recipes } from "../test/render.tsx";
import { DishPicker, type PantryItem, placeOptions } from "./DishPicker.tsx";

const pantry: PantryItem[] = [
  { kind: "freezer", id: 1, text: "Erwtensoep", url: null, detail: "2 porties" },
  { kind: "freezer", id: 2, text: "Linzensoep", url: null, detail: null },
  { kind: "idea", id: 3, text: "Pho", url: "https://example.test/pho", detail: null },
  { kind: "easy", id: 4, text: "Hamburgers", url: null, detail: null },
];

const names = () => screen.getAllByRole("option").map((option) => option.textContent);

describe("DishPicker with Inspiratie and Vriezer", () => {
  it("suggests list items by kind on an empty field", async () => {
    render(<DishPicker recipes={recipes} pantry={pantry} label="Gerecht" onPick={() => {}} />);

    await userEvent.click(screen.getByRole("combobox", { name: "Gerecht" }));

    const list = screen.getByRole("listbox");
    expect(list.textContent).toMatch(/^Uit de vriezer.*Ideetjes.*Makkelijk/);
    expect(names()).toEqual([
      "ErwtensoepVriezer · 2 porties",
      "LinzensoepVriezer",
      "PhoIdeetje",
      "HamburgersMakkelijk",
    ]);
  });

  it("puts easy dishes first on the easy day", async () => {
    render(
      <DishPicker recipes={recipes} pantry={pantry} easyFirst label="Gerecht" onPick={() => {}} />,
    );
    await userEvent.click(screen.getByRole("combobox", { name: "Gerecht" }));

    expect(names()[0]).toBe("HamburgersMakkelijk");
  });

  it("mixes recipes and list items while typing, recipes first on a tie", async () => {
    render(<DishPicker recipes={recipes} pantry={pantry} label="Gerecht" onPick={() => {}} />);

    await userEvent.type(screen.getByRole("combobox", { name: "Gerecht" }), "linzen");

    expect(names()).toEqual(["Linzencurry", "LinzensoepVriezer", "“linzen” als eigen gerecht"]);
  });

  it("closes the suggestions after a pick until the field is tapped again", async () => {
    render(<DishPicker recipes={recipes} pantry={pantry} label="Gerecht" onPick={() => {}} />);
    const field = screen.getByRole("combobox", { name: "Gerecht" });

    await userEvent.click(field);
    await userEvent.click(screen.getByText("Erwtensoep"));
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(field);
    await userEvent.click(field);
    expect(screen.getByRole("listbox")).toBeDefined();
  });

  it("says when a recipe was last eaten", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-16T10:00:00"));
    render(
      <DishPicker
        recipes={recipes}
        pantry={pantry}
        lastEaten={{ linzencurry: "2026-11-04" }}
        label="Gerecht"
        onPick={() => {}}
      />,
    );

    await userEvent.type(screen.getByRole("combobox", { name: "Gerecht" }), "linzen");

    expect(names()[0]).toBe("LinzencurryRecept · 6 weken geleden");
    vi.useRealTimers();
  });

  it("remembers where a picked dish came from", async () => {
    const onPick = vi.fn();
    render(<DishPicker recipes={recipes} pantry={pantry} label="Gerecht" onPick={onPick} />);

    await userEvent.type(screen.getByRole("combobox", { name: "Gerecht" }), "pho");
    await userEvent.click(within(screen.getByRole("listbox")).getByText("Pho"));

    expect(onPick).toHaveBeenCalledWith({
      recipe: null,
      text: "Pho",
      url: "https://example.test/pho",
      source: { kind: "idea", id: 3, amount: null },
    });
  });

  it("puts a recipe from Ideetjes on the day as the recipe itself, and only once", async () => {
    const onPick = vi.fn();
    const later: PantryItem = {
      kind: "idea",
      id: 5,
      text: "Linzencurry",
      url: null,
      detail: null,
      recipe: { slug: "linzencurry", title: "Linzencurry" },
    };
    render(
      <DishPicker recipes={recipes} pantry={[...pantry, later]} label="Gerecht" onPick={onPick} />,
    );

    await userEvent.type(screen.getByRole("combobox", { name: "Gerecht" }), "linzen");
    expect(names()).toEqual([
      "LinzencurryIdeetje · Recept",
      "LinzensoepVriezer",
      "“linzen” als eigen gerecht",
    ]);
    await userEvent.click(within(screen.getByRole("listbox")).getByText("Linzencurry"));

    expect(onPick).toHaveBeenCalledWith({
      recipe: { slug: "linzencurry", title: "Linzencurry" },
      text: "Linzencurry",
      url: null,
      source: { kind: "idea", id: 5, amount: null },
    });
  });

  it("finds a recipe from Ideetjes by an ingredient too, as the idea", async () => {
    const later: PantryItem = {
      kind: "idea",
      id: 5,
      text: "Linzencurry",
      url: null,
      detail: null,
      recipe: { slug: "linzencurry", title: "Linzencurry" },
    };
    render(
      <DishPicker
        recipes={recipes}
        pantry={[...pantry, later]}
        label="Gerecht"
        onPick={() => {}}
      />,
    );

    await userEvent.type(screen.getByRole("combobox", { name: "Gerecht" }), "kokosmelk");
    expect(names()).toEqual(["LinzencurryIdeetje · Recept", "“kokosmelk” als eigen gerecht"]);
  });
});

describe("placeOptions", () => {
  const field = { top: 500, bottom: 540 };

  it("opens below when the list fits there", () => {
    expect(placeOptions(field, { top: 0, bottom: 900 }, 300)).toEqual({
      placement: "below",
      maxHeight: 348,
    });
  });

  it("flips above when there is not enough room below and more room above", () => {
    expect(placeOptions(field, { top: 0, bottom: 700 }, 300)).toEqual({
      placement: "above",
      maxHeight: 488,
    });
  });

  it("stays below and scrolls when below still has the most room", () => {
    expect(placeOptions({ top: 100, bottom: 140 }, { top: 60, bottom: 400 }, 600)).toEqual({
      placement: "below",
      maxHeight: 248,
    });
  });

  it("uses the visible area, such as the part above the iOS keyboard", () => {
    // Keyboard open: only 0..560 is visible, the field sits just above the keyboard.
    expect(placeOptions(field, { top: 0, bottom: 560 }, 200).placement).toBe("above");
  });
});

describe("DishPicker placement", () => {
  it("flips the list above the field when the room below is too small", async () => {
    render(<DishPicker recipes={recipes} pantry={pantry} label="Gerecht" onPick={() => {}} />);
    const field = screen.getByRole("combobox", { name: "Gerecht" });
    vi.spyOn(field, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ x: 0, y: window.innerHeight - 60, width: 300, height: 40 }),
    );
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(240);

    await userEvent.click(field);

    const list = screen.getByRole("listbox");
    expect(list.dataset.placement).toBe("above");
    expect(list.style.maxHeight).not.toBe("");
    vi.restoreAllMocks();
  });
});
