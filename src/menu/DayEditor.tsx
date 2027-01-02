import { LayoutGrid, Link2, Minus, Plus, Snowflake, X } from "lucide-react";
import { eaters, effectiveServings } from "../../shared/plan.ts";
import type { MenuDayBody } from "../../shared/schema.ts";
import type { HouseholdMember, MenuDay, Recipe, Servings } from "../../shared/types.ts";
import { iconProps } from "../components/icons.ts";
import { formatServings } from "../lib/amount.ts";
import { DishPicker, type DishSource, type PantryItem } from "./DishPicker.tsx";
import { nobodyHome } from "./format.ts";
import { freeAmount, pickerPantry } from "./pantry.ts";

export interface DraftDish {
  key: string;
  /** The recipe's own servings come along when known, for "Voor 4 personen" (TASK-114). */
  recipe: { slug: string; title: string; servings?: Servings | null } | null;
  text: string;
  /** Null: no link field; a string (also empty) shows the field. */
  url: string | null;
  source: DishSource | null;
  /** The eaters it is made for; null the whole recipe; left out keeps what the server has. */
  servings?: number | null;
}

export interface DraftDay {
  away: string[];
  guests: number;
  dishes: DraftDish[];
}

let counter = 0;
export const newKey = () => `d${++counter}`;

export function dayToDraft(day: MenuDay): DraftDay {
  return {
    away: day.away,
    guests: day.guests,
    dishes: day.dishes.map((dish) => ({
      key: newKey(),
      recipe: dish.recipe
        ? { slug: dish.recipe.slug, title: dish.recipe.title, servings: dish.recipe.servings }
        : null,
      text: dish.text,
      url: dish.url,
      source: dish.source?.id
        ? { kind: dish.source.kind, id: dish.source.id, amount: dish.source.amount }
        : null,
      ...(dish.servings !== undefined ? { servings: dish.servings } : {}),
    })),
  };
}

/** What the API takes. Nobody home keeps the dishes in the draft but saves none. */
export function draftToBody(draft: DraftDay, household: HouseholdMember[]): MenuDayBody {
  const empty = nobodyHome(draft, household);
  return {
    away: draft.away,
    guests: draft.guests,
    dishes: empty
      ? []
      : draft.dishes.map((dish) => ({
          recipe: dish.recipe?.slug ?? null,
          text: dish.recipe ? dish.recipe.title : dish.text.trim(),
          url: dish.recipe ? null : dish.url?.trim() || null,
          source:
            dish.recipe || !dish.source
              ? null
              : { kind: dish.source.kind, id: dish.source.id, amount: dish.source.amount ?? null },
          ...(dish.recipe && dish.servings !== undefined ? { servings: dish.servings } : {}),
        })),
  };
}

/** Presence and dishes of one day; used by the day sheet and the plan screen. */
export function DayEditor({
  draft,
  household,
  recipes,
  pantry,
  lastEaten,
  easyFirst,
  freezerChange = new Map(),
  blurOnPick,
  onSearchChange,
  onBrowse,
  onChange,
  onLeftover,
  canLeftover = () => false,
}: {
  draft: DraftDay;
  household: HouseholdMember[];
  recipes: Recipe[];
  pantry: PantryItem[];
  lastEaten: Record<string, string>;
  /** The day's theme is the easy one, so easy dishes are suggested first. */
  easyFirst: boolean;
  /** Freezer items this editor uses on top of the saved menu, so the free amounts stay right. */
  freezerChange?: Map<number, number>;
  /** For the folded day sheet on a phone: report focus on the dish field, let go after a pick. */
  blurOnPick?: boolean;
  onSearchChange?: (searching: boolean) => void;
  /** Opens Blader next to the dish field. */
  onBrowse?: () => void;
  onChange: (draft: DraftDay) => void;
  /** TASK-121: freeze a leftover of a saved recipe dish; absent for days later than today. */
  onLeftover?: ((dish: DraftDish) => void) | undefined;
  canLeftover?: (dish: DraftDish) => boolean;
}) {
  const empty = nobodyHome(draft, household);
  const toggle = (id: string) =>
    onChange({
      ...draft,
      away: draft.away.includes(id) ? draft.away.filter((a) => a !== id) : [...draft.away, id],
    });
  const setDish = (dish: DraftDish) =>
    onChange({ ...draft, dishes: draft.dishes.map((d) => (d.key === dish.key ? dish : d)) });

  return (
    <div className="day-editor">
      <div className="presence">
        {household.map((member) => {
          const home = !draft.away.includes(member.id);
          return (
            <button
              key={member.id}
              type="button"
              className="chip presence-toggle"
              aria-pressed={home}
              onClick={() => toggle(member.id)}
            >
              <span className="presence-dot" aria-hidden="true" />
              {member.name}
            </button>
          );
        })}
        <span className="guest-stepper">
          <button
            type="button"
            className="icon-button"
            aria-label="Minder gasten"
            disabled={draft.guests === 0}
            onClick={() => onChange({ ...draft, guests: draft.guests - 1 })}
          >
            <Minus {...iconProps} size={16} />
          </button>
          <span aria-live="polite">
            {draft.guests === 0
              ? "Geen gasten"
              : `${draft.guests} ${draft.guests === 1 ? "gast" : "gasten"}`}
          </span>
          <button
            type="button"
            className="icon-button"
            aria-label="Meer gasten"
            disabled={draft.guests >= 20}
            onClick={() => onChange({ ...draft, guests: draft.guests + 1 })}
          >
            <Plus {...iconProps} size={16} />
          </button>
        </span>
      </div>

      {empty ? (
        <p className="nobody-home">Niemand thuis.</p>
      ) : (
        <>
          {draft.dishes.length > 0 && (
            <ul className="dish-list">
              {draft.dishes.map((dish) => (
                <li key={dish.key}>
                  <div className="dish-row">
                    <span className={dish.recipe ? "dish-title recipe" : "dish-title"}>
                      {dish.recipe ? dish.recipe.title : dish.text}
                    </span>
                    {dish.source?.kind === "freezer" && (
                      <FreezerAmount
                        dish={dish}
                        item={pantry.find(
                          (item) => item.kind === "freezer" && item.id === dish.source?.id,
                        )}
                        free={(item) => freeAmount(item, freezerChange)}
                        onChange={(amount) =>
                          dish.source && setDish({ ...dish, source: { ...dish.source, amount } })
                        }
                      />
                    )}
                    {!dish.recipe && dish.url === null && (
                      <button
                        type="button"
                        className="link-button"
                        onClick={() => setDish({ ...dish, url: "" })}
                      >
                        <Link2 {...iconProps} size={14} /> Link
                      </button>
                    )}
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Verwijder ${dish.recipe?.title ?? dish.text}`}
                      onClick={() =>
                        onChange({
                          ...draft,
                          dishes: draft.dishes.filter((d) => d.key !== dish.key),
                        })
                      }
                    >
                      <X {...iconProps} size={16} />
                    </button>
                  </div>
                  {dish.recipe && (
                    <DishEaters
                      dish={dish}
                      eaters={eaters(draft, household)}
                      servings={
                        dish.recipe.servings !== undefined
                          ? dish.recipe.servings
                          : (recipes.find((recipe) => recipe.slug === dish.recipe?.slug)
                              ?.servings ?? null)
                      }
                      onChange={(servings) => setDish({ ...dish, servings })}
                    />
                  )}
                  {dish.recipe && onLeftover && canLeftover(dish) && (
                    <button
                      type="button"
                      className="text-button dish-leftover"
                      onClick={() => onLeftover(dish)}
                    >
                      <Snowflake {...iconProps} size={14} aria-hidden="true" />
                      Restje invriezen
                    </button>
                  )}
                  {!dish.recipe && dish.url !== null && (
                    <input
                      className="input"
                      type="url"
                      inputMode="url"
                      aria-label={`Link bij ${dish.text}`}
                      placeholder="https://"
                      value={dish.url}
                      onChange={(event) => setDish({ ...dish, url: event.target.value })}
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className="dish-search">
            <DishPicker
              recipes={recipes}
              pantry={pickerPantry(pantry, freezerChange)}
              lastEaten={lastEaten}
              easyFirst={easyFirst}
              label={draft.dishes.length === 0 ? "Recept of eigen tekst" : "Nog een gerecht"}
              blurOnPick={blurOnPick}
              onFocusChange={onSearchChange}
              onPick={(picked) =>
                onChange({
                  ...draft,
                  dishes: [...draft.dishes, { key: newKey(), ...picked }],
                })
              }
            />
            {onBrowse && (
              <button type="button" className="button browse-open" onClick={onBrowse}>
                <LayoutGrid {...iconProps} size={16} />
                Blader
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

const people = (count: number) => `${count} ${count === 1 ? "persoon" : "personen"}`;

/**
 * The eaters of a recipe dish (TASK-114): a small stepper that is always there (dogfood, 2 Jan),
 * quiet as in the recipe and a little clearer when set, with the way back to the recipe.
 */
function DishEaters({
  dish,
  eaters: dayEaters,
  servings,
  onChange,
}: {
  dish: DraftDish;
  /** Who eats that day as the sheet has it now, so a guest added before Bewaar counts too. */
  eaters: number;
  servings: Servings | null;
  onChange: (servings: number | null) => void;
}) {
  const set = typeof dish.servings === "number" ? dish.servings : null;
  // Without its own number: the day's eaters when they are more than the recipe (TASK-120).
  const auto = set === null ? effectiveServings(servings, null, dayEaters) : null;
  const count = set ?? auto ?? servings?.min ?? 2;
  const title = dish.recipe?.title ?? dish.text;
  const shown =
    set !== null
      ? people(set)
      : auto !== null
        ? people(auto)
        : servings
          ? formatServings(servings)
          : "? personen";
  return (
    <fieldset
      className="dish-eaters"
      aria-label={`Personen voor ${title}`}
      data-set={set !== null || undefined}
    >
      <span className="dish-eaters-label" aria-hidden="true">
        Voor
      </span>
      <span className="basket-count">
        <button
          type="button"
          aria-label={`Minder personen voor ${title}`}
          disabled={count <= 1}
          onClick={() => onChange(count - 1)}
        >
          <Minus {...iconProps} size={14} />
        </button>
        <span aria-live="polite">{shown}</span>
        <button
          type="button"
          aria-label={`Meer personen voor ${title}`}
          disabled={count >= 50}
          onClick={() => onChange(count + 1)}
        >
          <Plus {...iconProps} size={14} />
        </button>
      </span>
      {set !== null && (
        <button
          type="button"
          className="text-button dish-eaters-reset"
          onClick={() => onChange(null)}
        >
          Zoals in het recept
        </button>
      )}
    </fieldset>
  );
}

/** "1 van 2 porties" with a stepper, for a dish from a freezer item with a count. */
function FreezerAmount({
  dish,
  item,
  free,
  onChange,
}: {
  dish: DraftDish;
  item: PantryItem | undefined;
  free: (item: PantryItem) => number | null;
  onChange: (amount: number) => void;
}) {
  if (!item || item.count == null) return null;
  const amount = dish.source?.amount ?? 1;
  const left = free(item) ?? 0;
  return (
    <span className="dish-amount">
      <button
        type="button"
        className="dish-amount-step"
        aria-label={`Minder ${dish.text}`}
        disabled={amount <= 1}
        onClick={() => onChange(amount - 1)}
      >
        <Minus {...iconProps} size={14} />
      </button>
      <span className="dish-amount-label" aria-live="polite">
        {amount} van {item.count}
        {item.unit ? ` ${item.unit}` : ""}
      </span>
      <button
        type="button"
        className="dish-amount-step"
        aria-label={`Meer ${dish.text}`}
        disabled={left <= 0}
        onClick={() => onChange(amount + 1)}
      >
        <Plus {...iconProps} size={14} />
      </button>
    </span>
  );
}
