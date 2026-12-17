import { BookOpen, Lightbulb, Smile, Snowflake, Utensils } from "lucide-react";
import { type ReactNode, useCallback, useId, useLayoutEffect, useRef, useState } from "react";
import type { Recipe } from "../../shared/types.ts";
import { iconProps } from "../components/icons.ts";
import { eatenAgo, today } from "./format.ts";

export interface DishSource {
  kind: "idea" | "easy" | "freezer";
  id: number;
  /** How many of a freezer item with a count; null counts as one. */
  amount?: number | null;
}

/** An item from Inspiratie or Vriezer that the picker can suggest. */
export interface PantryItem extends DishSource {
  text: string;
  url: string | null;
  /** "2 porties" or "gepland 1 van 2" for a freezer item with a count. */
  detail: string | null;
  /** A recipe put on Ideetjes for later: picking it puts the recipe itself on the day. */
  recipe?: { slug: string; title: string } | null;
  /** Freezer items: the count and unit, and how many are on the menu from today on. */
  count?: number | null;
  unit?: string | null;
  plannedAmount?: number;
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
  if (item.recipe) return item.kind === "idea" ? "Ideetje · Recept" : "Makkelijk · Recept";
  return item.kind === "idea" ? "Ideetje" : "Makkelijk";
}

function pantryOption(item: PantryItem, group: string | null): Option {
  const Icon = item.recipe ? BookOpen : kindIcons[item.kind];
  return {
    key: `${item.kind}-${item.id}`,
    dish: {
      recipe: item.recipe ?? null,
      text: item.recipe?.title ?? item.text,
      url: item.recipe ? null : item.url,
      source: {
        kind: item.kind,
        id: item.id,
        amount: item.kind === "freezer" && item.count != null ? 1 : null,
      },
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
  lastEaten: Record<string, string>,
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
  // A recipe on Ideetjes is found like any recipe, also by an ingredient, but shows up once, as
  // the idea, so picking it marks the idea as planned.
  const onList = new Map(
    pantry.flatMap((item) => (item.recipe ? [[item.recipe.slug, item] as const] : [])),
  );
  const found = new Set<string>();
  matchRecipes(recipes, query).forEach((recipe) => {
    found.add(recipe.slug);
    const idea = onList.get(recipe.slug);
    if (idea) {
      scored.push({
        option: pantryOption(idea, null),
        quality: quality(recipe.title) ?? 2,
        rank: 0,
      });
      return;
    }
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
        kind: lastEaten[recipe.slug]
          ? `Recept · ${eatenAgo(lastEaten[recipe.slug] ?? "", today())}`
          : null,
        group: null,
      },
      quality: quality(recipe.title) ?? 2,
      rank: 0,
    });
  });
  for (const item of pantry) {
    if (item.recipe && found.has(item.recipe.slug)) continue;
    const score = quality(item.text);
    if (score === null) continue;
    scored.push({
      option: pantryOption(item, null),
      quality: score,
      rank: item.recipe ? 0 : order.indexOf(item.kind) + 1,
    });
  }
  return scored
    .sort((a, b) => a.quality - b.quality || a.rank - b.rank)
    .slice(0, 8)
    .map((entry) => entry.option);
}

export interface OptionsPlace {
  placement: "below" | "above";
  maxHeight: number;
}

/** Room between the list and the field, plus a margin to the edge of the visible area. */
const listGap = 4 + 8;

/**
 * Below the field when the list fits there, otherwise on the side with the most room. The list
 * never grows past the visible area, so it scrolls itself instead of the page.
 */
export function placeOptions(
  field: { top: number; bottom: number },
  visible: { top: number; bottom: number },
  listHeight: number,
): OptionsPlace {
  const below = Math.max(0, visible.bottom - field.bottom - listGap);
  const above = Math.max(0, field.top - visible.top - listGap);
  if (listHeight <= below || below >= above) return { placement: "below", maxHeight: below };
  return { placement: "above", maxHeight: above };
}

/**
 * The part of the screen where the list can be seen: the visual viewport (on iOS the part above
 * the keyboard), cut down by every scrolling ancestor such as the day sheet.
 */
function visibleArea(element: HTMLElement): { top: number; bottom: number } {
  const viewport = window.visualViewport;
  let top = viewport ? viewport.offsetTop : 0;
  let bottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (/(auto|scroll|hidden)/.test(getComputedStyle(parent).overflowY)) {
      const rect = parent.getBoundingClientRect();
      top = Math.max(top, rect.top);
      bottom = Math.min(bottom, rect.bottom);
    }
  }
  return { top, bottom };
}

/**
 * Combobox over the book, Inspiratie and Vriezer, plus "“…” als eigen gerecht" as the last
 * option. On an empty field it suggests list items. Picking empties the field and keeps the
 * focus, so the next dish can be typed straight away.
 */
export function DishPicker({
  recipes,
  pantry = [],
  lastEaten = {},
  easyFirst = false,
  label,
  blurOnPick = false,
  onFocusChange,
  onPick,
}: {
  recipes: Recipe[];
  pantry?: PantryItem[];
  /** Slug to the last day it was eaten. */
  lastEaten?: Record<string, string>;
  easyFirst?: boolean;
  label: string;
  /** Let go of the field after a pick, so a folded day sheet opens up again. */
  blurOnPick?: boolean | undefined;
  onFocusChange?: ((focused: boolean) => void) | undefined;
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
        ...matches(recipes, pantry, lastEaten, query, easyFirst),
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

  const fieldRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<OptionsPlace | null>(null);
  const measure = useCallback(() => {
    const field = fieldRef.current;
    const list = listRef.current;
    if (!field || !list) return;
    setPlace(placeOptions(field.getBoundingClientRect(), visibleArea(field), list.scrollHeight));
  }, []);
  const optionKeys = options.map((option) => option.key).join("|");
  // biome-ignore lint/correctness/useExhaustiveDependencies: measure again when the options change
  useLayoutEffect(() => {
    if (!open) {
      setPlace(null);
      return;
    }
    measure();
    const viewport = window.visualViewport;
    viewport?.addEventListener("resize", measure);
    viewport?.addEventListener("scroll", measure);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      viewport?.removeEventListener("resize", measure);
      viewport?.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, optionKeys, measure]);

  const pick = (dish: PickedDish) => {
    onPick(dish);
    setQuery("");
    setActive(0);
    setSuggesting(false);
    if (blurOnPick) fieldRef.current?.blur();
  };

  return (
    <div className="dish-picker">
      <input
        ref={fieldRef}
        className="input"
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={`${id}-options`}
        aria-autocomplete="list"
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        placeholder={label}
        value={query}
        onFocus={() => {
          setSuggesting(true);
          onFocusChange?.(true);
        }}
        onClick={() => setSuggesting(true)}
        onBlur={() => {
          setSuggesting(false);
          onFocusChange?.(false);
        }}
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
        <div
          ref={listRef}
          className="dish-options"
          role="listbox"
          id={`${id}-options`}
          aria-label={label}
          data-placement={place?.placement ?? "below"}
          style={place ? { maxHeight: place.maxHeight } : undefined}
        >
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
