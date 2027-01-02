import { Calendar, ChevronLeft, ChevronRight, NotebookPen } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import type { HouseholdMember, MenuDay } from "../../shared/types.ts";
import { addDays, isDate, isoWeekOf, weekDates, weekNumber } from "../../shared/week.ts";
import { BackLink } from "../components/BackLink.tsx";
import { iconProps } from "../components/icons.ts";
import { LoadFailed, RecipeSkeleton } from "../components/States.tsx";
import { TabBar } from "../components/TabBar.tsx";
import { TopBar } from "../components/TopBar.tsx";
import { useBackClose } from "../lib/backClose.ts";
import { useMenuAccess } from "../menu/access.ts";
import { fetchHistory, fetchMonth, MenuError } from "../menu/api.ts";
import {
  domain,
  nobodyHome,
  presenceLabel,
  recipeHref,
  shortDay,
  today,
  weekRange,
} from "../menu/format.ts";
import { MenuPage, toRecipeHref, useRecipeTitles } from "./MenuPage.tsx";

interface Loaded {
  household: HouseholdMember[];
  weeks: { week: string; days: MenuDay[] }[];
  next: string | null;
}

/** "Wat aten we?": earlier weeks, newest first, with a jump to a date. */
export function HistoryPage() {
  if (useMenuAccess() !== "yes") return <MenuPage />;
  return <History />;
}

function mondayAfter(date: string): string {
  return addDays(weekDates(isoWeekOf(date))[0] ?? date, 7);
}

function History() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const datum = params.get("datum");
  const jump = datum && isDate(datum) ? datum : null;
  const start = jump ? mondayAfter(jump) : (weekDates(isoWeekOf(today()))[0] ?? today());
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const titles = useRecipeTitles();
  const end = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let active = true;
    setLoaded(null);
    fetchHistory(start)
      .then((history) => active && setLoaded(history))
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [start]);

  const more = async () => {
    if (!loaded?.next || loadingMore) return;
    setLoadingMore(true);
    setMoreFailed(null);
    try {
      const history = await fetchHistory(loaded.next);
      setLoaded({
        household: history.household,
        weeks: [...loaded.weeks, ...history.weeks],
        next: history.next,
      });
    } catch (error) {
      setMoreFailed(
        error instanceof MenuError && error.unauthorized
          ? error.message
          : "Eerdere weken laden lukt niet. Probeer het zo nog eens.",
      );
    } finally {
      setLoadingMore(false);
    }
  };

  // Loads the next weeks when the end of the list scrolls into view.
  useEffect(() => {
    const button = end.current;
    if (!button || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) button.click();
    });
    observer.observe(button);
    return () => observer.disconnect();
  });

  return (
    <div className="page">
      <TopBar />
      <main className="menu history">
        <div className="history-head">
          <BackLink to="/weekmenu" className="round-button" label="Terug naar het weekmenu">
            <ChevronLeft {...iconProps} size={20} />
          </BackLink>
          <h1>Wat aten we?</h1>
          <button type="button" className="button small" onClick={() => setPicking(true)}>
            <Calendar {...iconProps} size={16} />
            Naar datum
          </button>
        </div>
        {jump && (
          <p className="history-jump">
            <Link to="/weekmenu/geschiedenis">Terug naar de laatste weken</Link>
          </p>
        )}
        {failed && <LoadFailed />}
        {!loaded && !failed && <RecipeSkeleton />}
        {loaded && loaded.weeks.length === 0 && (
          <p className="menu-empty">Nog geen eerdere weken.</p>
        )}
        {loaded?.weeks.map(({ week, days }) => (
          <section key={week} className="history-week" aria-labelledby={`history-${week}`}>
            <h2 id={`history-${week}`}>Week {weekNumber(week)}</h2>
            <p>{weekRange(weekDates(week))}</p>
            <ul>
              {days.map((day) => (
                <HistoryLine
                  key={day.date}
                  day={day}
                  household={loaded.household}
                  current={day.date === jump}
                  titles={titles}
                />
              ))}
            </ul>
          </section>
        ))}
        {moreFailed && (
          <p role="alert" className="error-banner">
            {moreFailed}
          </p>
        )}
        {loaded?.next && (
          <button
            ref={end}
            type="button"
            className="button history-more"
            disabled={loadingMore}
            onClick={more}
          >
            Eerdere weken
          </button>
        )}
      </main>
      {picking && (
        <MonthSheet
          initial={jump ?? today()}
          onClose={() => setPicking(false)}
          onPick={(date) => {
            setPicking(false);
            navigate(`/weekmenu/geschiedenis?datum=${date}`);
          }}
        />
      )}
      <TabBar />
    </div>
  );
}

function HistoryLine({
  day,
  household,
  current,
  titles,
}: {
  day: MenuDay;
  household: HouseholdMember[];
  current: boolean;
  titles: Set<string>;
}) {
  const toRecipe = day.dishes.flatMap((dish) => {
    const href = toRecipeHref(dish, day.date, titles);
    return href ? [href] : [];
  });
  return (
    <li aria-current={current ? "date" : undefined} data-current={current || undefined}>
      <b>{shortDay(day.date)}</b>
      {nobodyHome(day, household) ? (
        <em>{presenceLabel(day, household)}</em>
      ) : (
        <span>
          {day.dishes.map((dish, index) => {
            const href = recipeHref(dish);
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: dishes have no ids
              <span key={index}>
                {index > 0 && ", "}
                {href ? (
                  <Link to={href} className="history-recipe">
                    {dish.text}
                  </Link>
                ) : dish.url ? (
                  <>
                    {dish.text}
                    {" · "}
                    <a href={dish.url} target="_blank" rel="noreferrer">
                      {domain(dish.url)}
                    </a>
                  </>
                ) : (
                  dish.text
                )}
              </span>
            );
          })}
          {toRecipe.map((href) => (
            <Link key={href} to={href} className="to-recipe">
              <NotebookPen {...iconProps} size={14} />
              Maak er een recept van
            </Link>
          ))}
        </span>
      )}
    </li>
  );
}

const monthName = (month: string) =>
  new Intl.DateTimeFormat("nl-NL", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${month}-15T12:00:00Z`),
  );

function shiftMonth(month: string, by: number): string {
  const [year = 0, number = 1] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, number - 1 + by, 1));
  return date.toISOString().slice(0, 7);
}

function MonthSheet({
  initial,
  onClose,
  onPick,
}: {
  initial: string;
  onClose: () => void;
  onPick: (date: string) => void;
}) {
  const [month, setMonth] = useState(initial.slice(0, 7));
  const [chosen, setChosen] = useState(initial);
  const [dots, setDots] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    fetchMonth(month)
      .then((dates) => active && setDots(dates))
      .catch(() => active && setDots([]));
    return () => {
      active = false;
    };
  }, [month]);

  useBackClose(onClose);
  useEffect(() => {
    const close = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);

  const first = `${month}-01`;
  const lead = (new Date(`${first}T12:00:00Z`).getUTCDay() + 6) % 7;
  const days: string[] = [];
  for (let date = first; date.startsWith(month); date = addDays(date, 1)) days.push(date);
  const title = monthName(month);
  const dayName = (date: string) =>
    new Intl.DateTimeFormat("nl-NL", { day: "numeric", month: "long", timeZone: "UTC" }).format(
      new Date(`${date}T12:00:00Z`),
    );

  return (
    <div className="sheet-layer">
      <button
        type="button"
        className="sheet-backdrop"
        aria-label="Sluit kalender"
        onClick={onClose}
      />
      <div
        className="sheet month-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="month-title"
      >
        <div className="month-head">
          <button
            type="button"
            className="icon-button"
            aria-label="Vorige maand"
            onClick={() => setMonth(shiftMonth(month, -1))}
          >
            <ChevronLeft {...iconProps} size={18} />
          </button>
          <h2 id="month-title">{title}</h2>
          <button
            type="button"
            className="icon-button"
            aria-label="Volgende maand"
            onClick={() => setMonth(shiftMonth(month, 1))}
          >
            <ChevronRight {...iconProps} size={18} />
          </button>
        </div>
        <div className="month-grid">
          {["Ma", "Di", "Wo", "Do", "Vr", "Za", "Zo"].map((name) => (
            <span key={name} className="month-weekday" aria-hidden="true">
              {name}
            </span>
          ))}
          {Array.from({ length: lead }, (_, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: empty cells before the first day
            <span key={`lead-${index}`} />
          ))}
          {days.map((date) => {
            const dot = dots.includes(date);
            return (
              <button
                key={date}
                type="button"
                className="month-day"
                aria-pressed={date === chosen}
                aria-label={`${dayName(date)}${dot ? ", dag met een gerecht" : ""}`}
                data-today={date === today() || undefined}
                onClick={() => setChosen(date)}
              >
                {Number(date.slice(8))}
                <span aria-hidden="true">{dot ? "•" : ""}</span>
              </button>
            );
          })}
        </div>
        <div className="sheet-actions">
          <button
            type="button"
            className="button"
            onClick={() => {
              setMonth(today().slice(0, 7));
              setChosen(today());
            }}
          >
            Vandaag
          </button>
          <button type="button" className="button primary" onClick={() => onPick(chosen)}>
            Toon week {weekNumber(isoWeekOf(chosen))}
          </button>
        </div>
      </div>
    </div>
  );
}
