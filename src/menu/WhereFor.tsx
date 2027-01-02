import { ChevronRight, Search } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Link } from "react-router";
import type { MenuWeek } from "../../shared/types.ts";
import { addWeeks, isoWeekOf } from "../../shared/week.ts";
import { iconProps } from "../components/icons.ts";
import { useBook } from "../data/book.tsx";
import { useBackClose } from "../lib/backClose.ts";
import { useSheetExit } from "../lib/motion.ts";
import { fetchWeek } from "./api.ts";
import { dayMonth, shortDay, today } from "./format.ts";
import { whereFor } from "./whereFor.ts";

/**
 * TASK-122 'Waar was dit voor?': type an ingredient and see which planned dishes of this and next
 * week it is for; when none, the recipes in the book that use it.
 */
export function WhereForSheet({ onClose }: { onClose: () => void }) {
  const [layerRef, close] = useSheetExit(onClose);
  useBackClose(close);
  const titleId = useId();
  const book = useBook();
  const [query, setQuery] = useState("");
  const [weeks, setWeeks] = useState<MenuWeek[] | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  useEffect(() => {
    const thisWeek = isoWeekOf(today());
    let active = true;
    Promise.all(
      [thisWeek, addWeeks(thisWeek, 1)].map((week) => fetchWeek(week).catch(() => null)),
    ).then((found) => {
      if (active) setWeeks(found.filter((week): week is MenuWeek => Array.isArray(week?.days)));
    });
    return () => {
      active = false;
    };
  }, []);

  const recipes = book.status === "ready" ? book.recipes : [];
  const found = whereFor(query, weeks ?? [], recipes);
  const typed = query.trim().length >= 2;

  return (
    <div className="sheet-layer" ref={layerRef}>
      <button type="button" className="sheet-backdrop" aria-label="Sluit" onClick={close} />
      <div className="sheet where-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <h2 id={titleId}>Waar was dit voor?</h2>
        <label className="product-search">
          <Search {...iconProps} size={18} aria-hidden="true" />
          <input
            type="search"
            aria-label="Ingrediënt"
            placeholder="Bijvoorbeeld vega gehakt"
            value={query}
            enterKeyHint="search"
            // biome-ignore lint/a11y/noAutofocus: the sheet is only there to type in
            autoFocus
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        {typed && weeks === null && <p className="picnic-wait">Weekmenu ophalen…</p>}
        {typed && weeks !== null && found.planned.length > 0 && (
          <section className="where-group" aria-label="Gepland">
            <h3>Gepland</h3>
            <ul>
              {found.planned.map((use) => (
                <li key={`${use.date}|${use.slug}`}>
                  <Link to={use.href} className="where-row">
                    <span className="where-day">
                      {shortDay(use.date)} {dayMonth(use.date)}
                    </span>
                    <span className="where-title">
                      {use.title}
                      {use.via && <small>{` › ${use.via}`}</small>}
                    </span>
                    <ChevronRight {...iconProps} size={16} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        {typed && weeks !== null && found.planned.length === 0 && (
          <>
            <p className="where-note">Niet gepland voor deze of volgende week.</p>
            {found.book.length > 0 && (
              <section className="where-group" aria-label="In het boek">
                <h3>In het boek</h3>
                <ul>
                  {found.book.map((use) => (
                    <li key={use.slug}>
                      <Link to={`/recept/${use.slug}`} className="where-row">
                        <span className="where-title">{use.title}</span>
                        <ChevronRight {...iconProps} size={16} aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
