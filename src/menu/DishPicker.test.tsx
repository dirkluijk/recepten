import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { recipes } from "../test/render.tsx";
import { DishPicker, type PantryItem } from "./DishPicker.tsx";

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

  it("remembers where a picked dish came from", async () => {
    const onPick = vi.fn();
    render(<DishPicker recipes={recipes} pantry={pantry} label="Gerecht" onPick={onPick} />);

    await userEvent.type(screen.getByRole("combobox", { name: "Gerecht" }), "pho");
    await userEvent.click(within(screen.getByRole("listbox")).getByText("Pho"));

    expect(onPick).toHaveBeenCalledWith({
      recipe: null,
      text: "Pho",
      url: "https://example.test/pho",
      source: { kind: "idea", id: 3 },
    });
  });
});
