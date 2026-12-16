import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import type { MenuWeek } from "../../shared/types.ts";
import { addWeeks, isoWeekOf, parseIsoWeek } from "../../shared/week.ts";
import { ConfirmDialog } from "../components/ConfirmDialog.tsx";
import { LoadFailed, RecipeSkeleton } from "../components/States.tsx";
import { useBook } from "../data/book.tsx";
import { useMenuAccess } from "../menu/access.ts";
import { fetchWeek, saveWeek } from "../menu/api.ts";
import { celebrateFilledWeek, withSavedWeek } from "../menu/celebrate.ts";
import { DayEditor, type DraftDay, dayToDraft, draftToBody } from "../menu/DayEditor.tsx";
import { dayMonth, fullDate, isEasyDay, themeLabel, today, weekRange } from "../menu/format.ts";
import { freezerChangeOfDays, useLastEaten, usePantry } from "../menu/pantry.ts";
import { rememberThaws, thawsOf } from "../menu/thaw.ts";
import { useOffline } from "../offline/context.ts";
import { OfflineBanner } from "../offline/OfflineStatus.tsx";
import { MenuPage } from "./MenuPage.tsx";

const draftKey = (week: string) => `recepten-plan-${week}`;

function loadDraft(week: string): DraftDay[] | null {
  try {
    const stored = JSON.parse(localStorage.getItem(draftKey(week)) ?? "null") as DraftDay[] | null;
    return Array.isArray(stored) && stored.length === 7 ? stored : null;
  } catch {
    return null;
  }
}

/** One screen to plan a whole week; the draft stays on this device until Bewaar week. */
export function PlanPage() {
  const access = useMenuAccess();
  if (access !== "yes") {
    // The week menu page shows the skeleton or the login prompt.
    return <MenuPage />;
  }
  return <PlanWeek />;
}

function PlanWeek() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const thisWeek = isoWeekOf(today());
  const requested = params.get("week");
  const week = requested && parseIsoWeek(requested) ? requested : addWeeks(thisWeek, 1);
  const book = useBook();
  const pantry = usePantry();
  const lastEaten = useLastEaten();
  const { online } = useOffline();
  const [menu, setMenu] = useState<MenuWeek | null>(null);
  const [failed, setFailed] = useState(false);
  const [days, setDays] = useState<DraftDay[] | null>(null);
  const [dirty, setDirty] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    fetchWeek(week)
      .then((loaded) => {
        if (!active) return;
        setMenu(loaded);
        const draft = loadDraft(week);
        setDays(draft ?? loaded.days.map(dayToDraft));
        setDirty(draft !== null);
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [week]);

  const back = () => navigate(week === thisWeek ? "/weekmenu" : `/weekmenu?week=${week}`);

  const change = (index: number, day: DraftDay) => {
    if (!days) return;
    const next = days.map((current, i) => (i === index ? day : current));
    setDays(next);
    setDirty(true);
    localStorage.setItem(draftKey(week), JSON.stringify(next));
  };

  const discard = () => {
    localStorage.removeItem(draftKey(week));
    back();
  };

  const save = async () => {
    if (!menu || !days) return;
    setSaving(true);
    setError(null);
    try {
      const bodies = days.map((day) => draftToBody(day, menu.household));
      await saveWeek(week, bodies);
      celebrateFilledWeek(menu, withSavedWeek(menu, bodies));
      localStorage.removeItem(draftKey(week));
      rememberThaws(
        thawsOf(
          menu.days.map((day, index) => ({ date: day.date, dishes: days[index]?.dishes ?? [] })),
          menu.days,
          pantry,
          today(),
        ),
      );
      navigate(week === thisWeek ? "/weekmenu" : `/weekmenu?week=${week}`, {
        state: { saved: true },
      });
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Opslaan lukt niet.");
      setSaving(false);
    }
  };

  if (failed) return <LoadFailed />;
  if (!menu || !days) return <RecipeSkeleton />;
  const weekChange = freezerChangeOfDays(
    menu.days.map((day, index) => ({ date: day.date, dishes: days[index]?.dishes ?? [] })),
    menu.days,
    today(),
  );

  return (
    <div className="page plan-page">
      <header className="editor-bar">
        <button
          type="button"
          className="text-button"
          onClick={() => (dirty ? setConfirm(true) : back())}
        >
          Annuleer
        </button>
        <div className="plan-title">
          <h1>{week === thisWeek ? "Plan deze week" : "Plan volgende week"}</h1>
          <p>{weekRange(menu.days.map((day) => day.date))}</p>
        </div>
        <button
          type="button"
          className="text-button accent"
          disabled={!online || saving}
          onClick={save}
        >
          Bewaar
        </button>
      </header>
      <OfflineBanner />
      <main className="plan">
        {menu.days.map((day, index) => {
          const draft = days[index];
          if (!draft) return null;
          return (
            <fieldset
              key={day.date}
              className="plan-day"
              aria-label={fullDate(day.date)}
              data-today={day.date === today() || undefined}
            >
              <legend>
                {fullDate(day.date).split(" ")[0]} <small>{dayMonth(day.date)}</small>
                {themeLabel(menu, day.date) && (
                  <span className="theme-hint">{themeLabel(menu, day.date)}</span>
                )}
              </legend>
              <DayEditor
                draft={draft}
                household={menu.household}
                recipes={book.status === "ready" ? book.recipes : []}
                pantry={pantry}
                lastEaten={lastEaten}
                easyFirst={isEasyDay(menu, day.date)}
                freezerChange={weekChange}
                onChange={(next) => change(index, next)}
              />
            </fieldset>
          );
        })}
        {error && (
          <p role="alert" className="error-banner">
            {error}
          </p>
        )}
        <div className="plan-save">
          <p>Concept staat op dit toestel tot je bewaart.</p>
          <button
            type="button"
            className="button primary"
            disabled={!online || saving}
            onClick={save}
          >
            Bewaar week
          </button>
        </div>
      </main>
      {confirm && (
        <ConfirmDialog
          title="Weggaan?"
          body="Je wijzigingen zijn nog niet bewaard. Toch weggaan?"
          confirm="Weggaan"
          cancel="Blijven"
          onConfirm={discard}
          onCancel={() => setConfirm(false)}
        />
      )}
    </div>
  );
}
