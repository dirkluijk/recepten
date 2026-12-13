import { Link2, Minus, Plus, X } from "lucide-react";
import type { MenuDayBody } from "../../shared/schema.ts";
import type { HouseholdMember, MenuDay, Recipe } from "../../shared/types.ts";
import { iconProps } from "../components/icons.ts";
import { DishPicker, type DishSource, type PantryItem } from "./DishPicker.tsx";
import { nobodyHome } from "./format.ts";

export interface DraftDish {
  key: string;
  recipe: { slug: string; title: string } | null;
  text: string;
  /** Null: no link field; a string (also empty) shows the field. */
  url: string | null;
  source: DishSource | null;
}

export interface DraftDay {
  away: string[];
  guests: number;
  dishes: DraftDish[];
}

let counter = 0;
const newKey = () => `d${++counter}`;

export function dayToDraft(day: MenuDay): DraftDay {
  return {
    away: day.away,
    guests: day.guests,
    dishes: day.dishes.map((dish) => ({
      key: newKey(),
      recipe: dish.recipe ? { slug: dish.recipe.slug, title: dish.recipe.title } : null,
      text: dish.text,
      url: dish.url,
      source: dish.source?.id ? { kind: dish.source.kind, id: dish.source.id } : null,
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
          source: dish.recipe ? null : dish.source,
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
  onChange,
}: {
  draft: DraftDay;
  household: HouseholdMember[];
  recipes: Recipe[];
  pantry: PantryItem[];
  lastEaten: Record<string, string>;
  /** The day's theme is the easy one, so easy dishes are suggested first. */
  easyFirst: boolean;
  onChange: (draft: DraftDay) => void;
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
          <DishPicker
            recipes={recipes}
            pantry={pantry}
            lastEaten={lastEaten}
            easyFirst={easyFirst}
            label={draft.dishes.length === 0 ? "Recept of eigen tekst" : "Nog een gerecht"}
            onPick={(picked) =>
              onChange({
                ...draft,
                dishes: [...draft.dishes, { key: newKey(), ...picked }],
              })
            }
          />
        </>
      )}
    </div>
  );
}
