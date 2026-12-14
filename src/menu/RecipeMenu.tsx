import { CalendarDays, History, Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import type { MenuWeek, Recipe } from "../../shared/types.ts";
import { addWeeks, isoWeekOf, weekDates } from "../../shared/week.ts";
import { iconProps } from "../components/icons.ts";
import { Toast } from "../components/Toast.tsx";
import { useOffline } from "../offline/context.ts";
import { useMenuAccess } from "./access.ts";
import { addToMenu, fetchRecipeInfo, fetchWeek, MenuError, type RecipeMenuInfo } from "./api.ts";
import { dayMonth, fullDate, nobodyHome, shortDay, today } from "./format.ts";

/** "zo 29 nov" */
const shortDate = (date: string) => `${shortDay(date).toLowerCase()} ${dayMonth(date)}`;

/** For editors on a recipe page: when it was eaten, when it is planned, and put it on the menu. */
export function RecipeMenu({ recipe }: { recipe: Recipe }) {
  if (useMenuAccess() !== "yes") return null;
  return <RecipeMenuBlock recipe={recipe} />;
}

function RecipeMenuBlock({ recipe }: { recipe: Recipe }) {
  const [info, setInfo] = useState<RecipeMenuInfo | null>(null);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(0);
  const [denied, setDenied] = useState(false);
  const { online } = useOffline();

  const load = useCallback(async () => {
    try {
      setInfo(await fetchRecipeInfo(recipe.slug, today()));
    } catch (error) {
      setInfo(null);
      if (error instanceof MenuError && error.unauthorized) setDenied(true);
    }
  }, [recipe.slug]);

  useEffect(() => {
    void load();
  }, [load]);

  if (denied) return null;

  return (
    <>
      {info && (info.lastEaten || info.nextPlanned) && (
        <section className="eaten-info" aria-label="Weekmenu">
          {info.lastEaten && (
            <p>
              <History {...iconProps} size={16} />
              <span>
                Laatst gegeten {shortDate(info.lastEaten)} · dit jaar {info.timesThisYear} keer{" "}
                <Link to={`/weekmenu/geschiedenis?datum=${info.lastEaten}`}>Wat aten we?</Link>
              </span>
            </p>
          )}
          {info.nextPlanned && (
            <p>
              <CalendarDays {...iconProps} size={16} />
              <span>Op het menu {shortDate(info.nextPlanned)}</span>
            </p>
          )}
        </section>
      )}
      <button
        type="button"
        className="text-button accent add-to-menu"
        disabled={!online}
        onClick={() => setAdding(true)}
      >
        <Plus {...iconProps} size={16} />
        Zet op het weekmenu
      </button>
      {adding && (
        <AddToMenuSheet
          recipe={recipe}
          onClose={() => setAdding(false)}
          onAdded={() => {
            setAdding(false);
            setAdded((count) => count + 1);
            void load();
          }}
        />
      )}
      <Toast message="Op het menu gezet" id={added} />
    </>
  );
}

function AddToMenuSheet({
  recipe,
  onClose,
  onAdded,
}: {
  recipe: Recipe;
  onClose: () => void;
  onAdded: () => void;
}) {
  const thisWeek = isoWeekOf(today());
  // This week is nearly always planned already, so the sheet starts on next week.
  const [week, setWeek] = useState(() => addWeeks(thisWeek, 1));
  const [menu, setMenu] = useState<MenuWeek | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setMenu(null);
    setError(null);
    fetchWeek(week)
      .then((loaded) => active && setMenu(loaded))
      .catch(() => active && setError("Het weekmenu laden lukt niet."));
    return () => {
      active = false;
    };
  }, [week]);

  useEffect(() => {
    const close = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);

  const confirm = async () => {
    if (!date) return;
    try {
      await addToMenu(date, recipe.slug);
      onAdded();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Op het menu zetten lukt niet.");
    }
  };

  const loading = menu === null && error === null;
  const weekday = date ? (fullDate(date).split(" ")[0] ?? "").toLowerCase() : null;

  return (
    <div className="sheet-layer">
      <button type="button" className="sheet-backdrop" aria-label="Sluiten" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="add-menu-title">
        <h2 id="add-menu-title">{recipe.title} op het menu</h2>
        <fieldset className="segmented">
          <legend className="visually-hidden">Week</legend>
          {[
            [thisWeek, "Deze week"],
            [addWeeks(thisWeek, 1), "Volgende week"],
          ].map(([value = "", label]) => (
            <button
              key={value}
              type="button"
              className="segment"
              aria-pressed={week === value}
              onClick={() => {
                setWeek(value);
                setDate(null);
              }}
            >
              {label}
            </button>
          ))}
        </fieldset>
        <div className="add-menu-days" aria-busy={loading}>
          {loading &&
            weekDates(week).map((date) => (
              <div key={date} className="add-menu-day loading" aria-hidden="true">
                <span className="add-menu-day-name">
                  {shortDay(date)} {Number(date.slice(8))}
                </span>
                <span className="add-menu-day-plan">
                  <span className="skeleton-text" />
                </span>
              </div>
            ))}
          {menu?.days.map((day) => {
            const away = nobodyHome(day, menu.household);
            const past = day.date < today();
            return (
              <button
                key={day.date}
                type="button"
                className="add-menu-day"
                aria-pressed={day.date === date}
                disabled={away || past}
                onClick={() => setDate(day.date)}
              >
                <span className="add-menu-day-name">
                  {shortDay(day.date)} {Number(day.date.slice(8))}
                </span>
                <span className="add-menu-day-plan">
                  {away
                    ? "niemand thuis"
                    : day.dishes.length > 0
                      ? day.dishes.map((dish) => dish.text).join(", ")
                      : "nog niets"}
                </span>
              </button>
            );
          })}
        </div>
        {error && (
          <p role="alert" className="error-banner">
            {error}
          </p>
        )}
        <div className="sheet-actions">
          <button type="button" className="button" onClick={onClose}>
            Annuleer
          </button>
          <button type="button" className="button primary" disabled={!date} onClick={confirm}>
            {weekday ? `Zet op ${weekday}` : "Kies een dag"}
          </button>
        </div>
      </div>
    </div>
  );
}
