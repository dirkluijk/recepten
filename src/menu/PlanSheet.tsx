import { type ReactNode, useEffect, useRef, useState } from "react";
import type { MenuWeek } from "../../shared/types.ts";
import { addWeeks, isoWeekOf, weekDates } from "../../shared/week.ts";
import { useBackClose } from "../lib/backClose.ts";
import { fetchWeek } from "./api.ts";
import { fullDate, nobodyHome, shortDay, today } from "./format.ts";

/**
 * Pick a day for a dish: starts on next week, with this week one tap away, and shows what is
 * already planned. Used by "Zet op het weekmenu" on a recipe and by "Plan" in Vriezer.
 */
export function PlanSheet({
  title,
  children,
  onClose,
  onConfirm,
}: {
  title: string;
  /** Extra controls above the days, such as how many portions. */
  children?: ReactNode;
  onClose: () => void;
  onConfirm: (date: string, menu: MenuWeek) => Promise<void>;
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

  useBackClose(onClose);
  useEffect(() => {
    const close = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);

  // The focus moves into the sheet and goes back to the button that opened it.
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.current?.focus();
    return () => opener?.focus();
  }, []);

  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    if (!date || !menu) return;
    setBusy(true);
    try {
      await onConfirm(date, menu);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Op het menu zetten lukt niet.");
      setBusy(false);
    }
  };

  const loading = menu === null && error === null;
  const weekday = date ? (fullDate(date).split(" ")[0] ?? "").toLowerCase() : null;

  return (
    <div className="sheet-layer">
      <button type="button" className="sheet-backdrop" aria-label="Sluiten" onClick={onClose} />
      <div
        ref={dialog}
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-menu-title"
        tabIndex={-1}
      >
        <h2 id="add-menu-title">{title}</h2>
        {children}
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
          <button
            type="button"
            className="button primary"
            disabled={!date || busy}
            onClick={confirm}
          >
            {weekday ? `Zet op ${weekday}` : "Kies een dag"}
          </button>
        </div>
      </div>
    </div>
  );
}
