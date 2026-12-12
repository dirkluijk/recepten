import { useId, useState } from "react";
import type { Recipe } from "../../shared/types.ts";

export interface PickedDish {
  recipe: { slug: string; title: string } | null;
  text: string;
}

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Up to five recipes: title matches first, then ingredient matches. */
export function matchRecipes(recipes: Recipe[], query: string): Recipe[] {
  const q = normalize(query.trim());
  if (!q) return [];
  const byTitle = recipes.filter((recipe) => normalize(recipe.title).includes(q));
  const byIngredient = recipes.filter(
    (recipe) =>
      !byTitle.includes(recipe) &&
      recipe.ingredientGroups.some((group) =>
        group.ingredients.some((ingredient) => normalize(ingredient.name).includes(q)),
      ),
  );
  return [...byTitle, ...byIngredient].slice(0, 5);
}

/**
 * Combobox over the book plus "“…” als eigen gerecht" as the last option. Picking empties the
 * field and keeps the focus, so the next dish can be typed straight away.
 */
export function DishPicker({
  recipes,
  label,
  onPick,
}: {
  recipes: Recipe[];
  label: string;
  onPick: (dish: PickedDish) => void;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const text = query.trim();
  const matches = matchRecipes(recipes, query);
  const options: PickedDish[] = text
    ? [
        ...matches.map((recipe) => ({
          recipe: { slug: recipe.slug, title: recipe.title },
          text: recipe.title,
        })),
        { recipe: null, text },
      ]
    : [];
  const open = options.length > 0;

  const pick = (dish: PickedDish) => {
    onPick(dish);
    setQuery("");
    setActive(0);
  };

  return (
    <div className="dish-picker">
      <input
        className="input"
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={`${id}-options`}
        aria-autocomplete="list"
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        placeholder={label}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
        }}
        onKeyDown={(event) => {
          if (!open) return;
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setActive((index) => Math.min(index + 1, options.length - 1));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((index) => Math.max(index - 1, 0));
          } else if (event.key === "Enter") {
            event.preventDefault();
            const option = options[active];
            if (option) pick(option);
          } else if (event.key === "Escape") {
            setQuery("");
          }
        }}
      />
      {open && (
        <div className="dish-options" role="listbox" id={`${id}-options`} aria-label={label}>
          {options.map((option, index) => (
            <div
              key={option.recipe?.slug ?? `text-${option.text}`}
              id={`${id}-${index}`}
              role="option"
              tabIndex={-1}
              aria-selected={index === active}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(option)}
              onKeyDown={() => {}}
            >
              {option.recipe ? option.recipe.title : `“${option.text}” als eigen gerecht`}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
