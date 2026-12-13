import { Lightbulb, Smile, Snowflake, Utensils } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import type { Recipe } from "../../shared/types.ts";
import { iconProps } from "../components/icons.ts";

export interface DishSource {
  kind: "idea" | "easy" | "freezer";
  id: number;
}

/** An item from Inspiratie or Vriezer that the picker can suggest. */
export interface PantryItem extends DishSource {
  text: string;
  url: string | null;
  /** "2 porties" for a freezer item with a count. */
  detail: string | null;
}

export interface PickedDish {
  recipe: { slug: string; title: string } | null;
  text: string;
  url: string | null;
  source: DishSource | null;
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

interface Option {
  key: string;
  dish: PickedDish;
  icon: ReactNode;
  label: ReactNode;
  kind: string | null;
  group: string | null;
}

const kindIcons = { idea: Lightbulb, easy: Smile, freezer: Snowflake };
const groupNames = { freezer: "Uit de vriezer", idea: "Ideetjes", easy: "Makkelijk" };

function kindLabel(item: PantryItem): string {
  if (item.kind === "freezer") return item.detail ? `Vriezer · ${item.detail}` : "Vriezer";
  return item.kind === "idea" ? "Ideetje" : "Makkelijk";
}

function pantryOption(item: PantryItem, group: string | null): Option {
  const Icon = kindIcons[item.kind];
  return {
    key: `${item.kind}-${item.id}`,
    dish: {
      recipe: null,
      text: item.text,
      url: item.url,
      source: { kind: item.kind, id: item.id },
    },
    icon: <Icon {...iconProps} size={15} />,
    label: item.text,
    kind: kindLabel(item),
    group,
  };
}

function kindOrder(easyFirst: boolean): PantryItem["kind"][] {
  return easyFirst ? ["easy", "freezer", "idea"] : ["freezer", "idea", "easy"];
}

/** Empty field: up to three items per kind, grouped. */
function suggestions(pantry: PantryItem[], easyFirst: boolean): Option[] {
  return kindOrder(easyFirst).flatMap((kind) =>
    pantry
      .filter((item) => item.kind === kind)
      .slice(0, 3)
      .map((item) => pantryOption(item, groupNames[kind])),
  );
}

/** Typing: recipes and list items by how well they match; on a tie recipes first. */
function matches(
  recipes: Recipe[],
  pantry: PantryItem[],
  query: string,
  easyFirst: boolean,
): Option[] {
  const q = normalize(query.trim());
  const quality = (text: string) => {
    const value = normalize(text);
    if (value.startsWith(q)) return 0;
    return value.includes(q) ? 1 : null;
  };
  const order = kindOrder(easyFirst);
  const scored: { option: Option; quality: number; rank: number }[] = [];
  matchRecipes(recipes, query).forEach((recipe) => {
    scored.push({
      option: {
        key: `recipe-${recipe.slug}`,
        dish: {
          recipe: { slug: recipe.slug, title: recipe.title },
          text: recipe.title,
          url: null,
          source: null,
        },
        icon: null,
        label: recipe.title,
        kind: null,
        group: null,
      },
      quality: quality(recipe.title) ?? 2,
      rank: 0,
    });
  });
  for (const item of pantry) {
    const score = quality(item.text);
    if (score === null) continue;
    scored.push({
      option: pantryOption(item, null),
      quality: score,
      rank: order.indexOf(item.kind) + 1,
    });
  }
  return scored
    .sort((a, b) => a.quality - b.quality || a.rank - b.rank)
    .slice(0, 8)
    .map((entry) => entry.option);
}

/**
 * Combobox over the book, Inspiratie and Vriezer, plus "“…” als eigen gerecht" as the last
 * option. On an empty field it suggests list items. Picking empties the field and keeps the
 * focus, so the next dish can be typed straight away.
 */
export function DishPicker({
  recipes,
  pantry = [],
  easyFirst = false,
  label,
  onPick,
}: {
  recipes: Recipe[];
  pantry?: PantryItem[];
  easyFirst?: boolean;
  label: string;
  onPick: (dish: PickedDish) => void;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  // Suggestions on an empty field show on focus or a tap, not again right after a pick.
  const [suggesting, setSuggesting] = useState(false);
  const text = query.trim();
  const options: Option[] = text
    ? [
        ...matches(recipes, pantry, query, easyFirst),
        {
          key: `text-${text}`,
          dish: { recipe: null, text, url: null, source: null },
          icon: <Utensils {...iconProps} size={15} />,
          label: `“${text}” als eigen gerecht`,
          kind: null,
          group: null,
        },
      ]
    : suggesting
      ? suggestions(pantry, easyFirst)
      : [];
  const open = options.length > 0;

  const pick = (dish: PickedDish) => {
    onPick(dish);
    setQuery("");
    setActive(0);
    setSuggesting(false);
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
        onFocus={() => setSuggesting(true)}
        onClick={() => setSuggesting(true)}
        onBlur={() => setSuggesting(false)}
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
            if (option) pick(option.dish);
          } else if (event.key === "Escape") {
            setQuery("");
            setSuggesting(false);
          }
        }}
      />
      {open && (
        <div className="dish-options" role="listbox" id={`${id}-options`} aria-label={label}>
          {options.map((option, index) => (
            <OptionRow
              key={option.key}
              heading={option.group !== options[index - 1]?.group ? option.group : null}
            >
              <div
                id={`${id}-${index}`}
                role="option"
                tabIndex={-1}
                aria-selected={index === active}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(option.dish)}
                onKeyDown={() => {}}
              >
                {option.icon && <span className="dish-option-icon">{option.icon}</span>}
                <span className="dish-option-label">{option.label}</span>
                {option.kind && <span className="dish-option-kind">{option.kind}</span>}
              </div>
            </OptionRow>
          ))}
        </div>
      )}
    </div>
  );
}

function OptionRow({ heading, children }: { heading: string | null; children: ReactNode }) {
  return (
    <>
      {heading && (
        <div className="dish-options-heading" role="presentation">
          {heading}
        </div>
      )}
      {children}
    </>
  );
}
