import {
  ExternalLink,
  History,
  Lightbulb,
  Link2,
  NotebookPen,
  Pencil,
  Smile,
  Snowflake,
  Utensils,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { plannedDays } from "../../shared/plan.ts";
import type { MenuDay, MenuDish, MenuWeek, Recipe } from "../../shared/types.ts";
import { addWeeks, isoWeekOf, parseIsoWeek, weekDates } from "../../shared/week.ts";
import { useEditor } from "../auth/editor.tsx";
import { iconProps } from "../components/icons.ts";
import { LoadFailed } from "../components/States.tsx";
import { TabBar } from "../components/TabBar.tsx";
import { Toast } from "../components/Toast.tsx";
import { TopBar } from "../components/TopBar.tsx";
import { useBook } from "../data/book.tsx";
import { useBackClose } from "../lib/backClose.ts";
import { useMenuAccess } from "../menu/access.ts";
import { fetchWeek, MenuError, rememberedThemes, rememberThemes, saveDay } from "../menu/api.ts";
import { Browse } from "../menu/Browse.tsx";
import { celebrateFilledWeek, withSavedDay } from "../menu/celebrate.ts";
import { DayEditor, type DraftDay, dayToDraft, draftToBody, newKey } from "../menu/DayEditor.tsx";
import {
  dayMonth,
  domain,
  fullDate,
  isEasyDay,
  nobodyHome,
  presenceLabel,
  recipeHref,
  shortDay,
  themeLabel,
  today,
} from "../menu/format.ts";
import {
  canFreezeLeftover,
  type LeftoverDish,
  LeftoverSheet,
  leftoverSaved,
} from "../menu/Leftover.tsx";
import { MenuTabs } from "../menu/MenuTabs.tsx";
import { freezerChangeOfDays, pickerPantry, useLastEaten, usePantry } from "../menu/pantry.ts";
import { fetchPicnicStatus } from "../menu/picnic.ts";
import { isNarrow, presenceLabels, useVisibleViewport } from "../menu/searchMode.ts";
import { plannedRecipes } from "../menu/surprise.ts";
import { type Thaw, takeThaws, thawsOf } from "../menu/thaw.ts";
import { WeekSwitch } from "../menu/WeekSwitch.tsx";
import { useOffline } from "../offline/context.ts";
import { OfflineBanner } from "../offline/OfflineStatus.tsx";
import { clearReminderBadge } from "../push/badge.ts";
import { NewsCard } from "../whatsnew/WhatsNew.tsx";

type Load =
  | { status: "loading" }
  | { status: "error" }
  | { status: "unauthorized" }
  | { status: "ready"; menu: MenuWeek };

/** The private week menu of the editors: this week and next, one row per day. */
export function MenuPage() {
  const access = useMenuAccess();
  const [denied, setDenied] = useState(false);
  const deny = useCallback(() => setDenied(true), []);
  useEffect(() => {
    if (access === "yes") clearReminderBadge();
  }, [access]);

  if (access === "unknown") {
    return (
      <div className="page menu-page">
        <TopBar />
        <main className="menu">
          <h1>Weekmenu</h1>
          <MenuTabs />
          {/* The same switch as the week view, so nothing moves once the session is known. */}
          <WeekSwitch week={isoWeekOf(today())} disabled onWeek={() => {}} />
          <WeekSkeleton week={isoWeekOf(today())} themes={rememberedThemes()} />
        </main>
        <TabBar />
      </div>
    );
  }
  if (access === "no" || denied) return <MenuLogin />;
  return <MenuWeekView onUnauthorized={deny} />;
}

/** One placeholder row per day while a week loads, as tall as a loaded row, so nothing moves. */
function WeekSkeleton({
  week,
  themes = null,
}: {
  week: string;
  themes?: MenuWeek["themes"] | null;
}) {
  return (
    <div role="status" aria-busy="true" aria-label="Weekmenu laden">
      <ol className="menu-days" aria-hidden="true">
        {weekDates(week).map((date) => (
          <li
            key={date}
            className="menu-day loading"
            data-today={date === today() || undefined}
            data-past={date < today() || undefined}
          >
            <div className="menu-day-name">
              <b>{shortDay(date)}</b>
              <small>{dayMonth(date)}</small>
            </div>
            <div className="menu-day-body">
              {themes && themeLabel({ themes }, date) && (
                <span className="theme-hint">{themeLabel({ themes }, date)}</span>
              )}
              <p className="menu-empty">
                <span className="skeleton-text" />
                {/* A zero-width space gives the line its text height, as "Nog niets" has. */}
                {"\u200b"}
              </p>
            </div>
            <span className="icon-button" />
          </li>
        ))}
      </ol>
    </div>
  );
}

export function MenuLogin() {
  const { requestEdit } = useEditor();
  const location = useLocation();
  return (
    <div className="page">
      <TopBar />
      <main className="auth-page">
        <h1>Weekmenu</h1>
        <p>Het weekmenu is alleen voor ons tweeën. Log in om het te zien.</p>
        <button
          type="button"
          className="button primary"
          onClick={() => requestEdit(`${location.pathname}${location.search}`)}
        >
          Log in
        </button>
      </main>
      <TabBar />
    </div>
  );
}

function MenuWeekView({ onUnauthorized }: { onUnauthorized: () => void }) {
  const [params, setParams] = useSearchParams();
  const thisWeek = isoWeekOf(today());
  const nextWeek = addWeeks(thisWeek, 1);
  const requested = params.get("week");
  const week = requested && parseIsoWeek(requested) ? requested : thisWeek;
  const [load, setLoad] = useState<Load>({ status: "loading" });
  // The day themes are the same every week, so the rows of the next week can show them while it loads.
  const [themes, setThemes] = useState<MenuWeek["themes"] | null>(rememberedThemes);
  const [editing, setEditing] = useState<MenuDay | null>(null);
  const [leftover, setLeftover] = useState<LeftoverDish | null>(null);
  const [frozen, setFrozen] = useState({ text: "", id: 0 });
  const navigate = useNavigate();
  const [thaws, setThaws] = useState<Thaw[]>(takeThaws);

  // The thaw shows once, right after planning; then the week is just the week again.
  useEffect(() => {
    if (thaws.length === 0) return;
    const timer = setTimeout(() => setThaws([]), 6000);
    return () => clearTimeout(timer);
  }, [thaws]);
  const location = useLocation();
  const [saved, setSaved] = useState(
    (location.state as { saved?: boolean } | null)?.saved === true ? 1 : 0,
  );
  const weekday = (new Date().getDay() + 6) % 7;
  const [next, setNext] = useState<MenuWeek | null>(null);
  const { online } = useOffline();
  const book = useBook();
  const titles = useRecipeTitles();

  const reload = useCallback(async () => {
    try {
      const menu = await fetchWeek(week);
      setLoad({ status: "ready", menu });
      setThemes(menu.themes);
      rememberThemes(menu.themes);
      // Also fetch next week: the service worker keeps it for reading offline, and from
      // Wednesday this week's view shows how far next week is planned.
      if (week === thisWeek && navigator.onLine) {
        fetchWeek(nextWeek)
          .then(setNext)
          .catch(() => {});
      }
    } catch (error) {
      if (error instanceof MenuError && error.unauthorized) {
        onUnauthorized();
      } else {
        setLoad({ status: "error" });
      }
    }
  }, [week, thisWeek, nextWeek, onUnauthorized]);

  useEffect(() => {
    setLoad({ status: "loading" });
    void reload();
  }, [reload]);

  const showWeek = (target: string) =>
    setParams(target === thisWeek ? {} : { week: target }, { replace: true });

  return (
    <div className="page menu-page">
      <TopBar />
      <OfflineBanner />
      <main className="menu">
        <NewsCard />
        <h1>Weekmenu</h1>
        <MenuTabs />
        <WeekSwitch week={week} onWeek={showWeek} />

        {load.status === "loading" && <WeekSkeleton week={week} themes={themes} />}
        {load.status === "error" && <LoadFailed />}
        {load.status === "ready" && (
          <ol className="menu-days">
            {load.menu.days.map((day) => (
              <DayRow
                key={day.date}
                day={day}
                menu={load.menu}
                canEdit={online}
                titles={titles}
                thaws={thaws.filter((thaw) => thaw.date === day.date)}
                onEdit={() => setEditing(day)}
                onLeftover={setLeftover}
              />
            ))}
          </ol>
        )}
        {/* Below the days: it only shows once the week has loaded, and above them it pushed the rows down. */}
        {load.status === "ready" && (
          <PlanBars
            week={week}
            thisWeek={thisWeek}
            nextWeek={nextWeek}
            menu={load.menu}
            next={weekday >= 2 ? next : null}
            online={online}
          />
        )}
        <Link to="/weekmenu/geschiedenis" className="history-link">
          <History {...iconProps} size={16} />
          Wat aten we?
        </Link>
      </main>

      {editing && load.status === "ready" && (
        <DaySheet
          day={editing}
          menu={load.menu}
          recipes={book.status === "ready" ? book.recipes : []}
          onClose={() => setEditing(null)}
          onLeftover={setLeftover}
          onSaved={async (planned) => {
            setEditing(null);
            setThaws(planned);
            setSaved((count) => count + 1);
            await reload();
          }}
        />
      )}
      {leftover && (
        <LeftoverSheet
          dish={leftover}
          onClose={() => setLeftover(null)}
          onSaved={(item) => {
            setLeftover(null);
            setFrozen((last) => ({ text: leftoverSaved(item), id: last.id + 1 }));
          }}
        />
      )}
      <Toast message="Opgeslagen" id={saved} />
      <Toast
        message={frozen.text || null}
        id={frozen.id}
        duration={5000}
        action={{ label: "Bekijk", onClick: () => navigate("/weekmenu/vriezer") }}
      />
      <TabBar />
    </div>
  );
}

const sourceIcons = { idea: Lightbulb, easy: Smile, freezer: Snowflake };

/** The kind icon of a dish picked from Inspiratie or Vriezer, else the given one. */
function dishIcon(dish: MenuDish, fallback: typeof Utensils) {
  const Icon = dish.source ? sourceIcons[dish.source.kind] : fallback;
  return <Icon {...iconProps} size={15} />;
}

/** The book's recipe titles in lower case, to know whether an idea became a recipe. */
export function useRecipeTitles(): Set<string> {
  const book = useBook();
  return useMemo(
    () =>
      new Set(
        (book.status === "ready" ? book.recipes : []).map((recipe) =>
          recipe.title.trim().toLowerCase(),
        ),
      ),
    [book],
  );
}

/** "Maak er een recept van" under an eaten idea, until the book has a recipe with that title. */
export function toRecipeHref(dish: MenuDish, date: string, titles: Set<string>): string | null {
  if (dish.source?.kind !== "idea" || dish.recipe || date >= today()) return null;
  if (titles.has(dish.text.trim().toLowerCase())) return null;
  const params = new URLSearchParams({ titel: dish.text });
  if (dish.url) params.set("link", dish.url);
  return `/nieuw?${params}`;
}

function DayRow({
  day,
  menu,
  canEdit,
  titles,
  thaws = [],
  onEdit,
  onLeftover,
}: {
  day: MenuDay;
  menu: MenuWeek;
  canEdit: boolean;
  titles: Set<string>;
  thaws?: Thaw[];
  /** TASK-121: freeze a leftover of a recipe dish of today or earlier this week. */
  onLeftover?: (dish: LeftoverDish) => void;
  onEdit: () => void;
}) {
  const now = today();
  const isToday = day.date === now;
  const past = day.date < now;
  const presence = presenceLabel(day, menu.household);
  const empty = nobodyHome(day, menu.household);
  const theme = themeLabel(menu, day.date);

  return (
    <li
      className="menu-day"
      aria-current={isToday ? "date" : undefined}
      data-today={isToday || undefined}
      data-past={past || undefined}
    >
      <div className="menu-day-name">
        <b>{shortDay(day.date)}</b>
        <small>{dayMonth(day.date)}</small>
      </div>
      <div className="menu-day-body">
        {!empty && theme && <span className="theme-hint">{theme}</span>}
        {!empty &&
          (day.dishes.length === 0 ? (
            <p className="menu-empty">Nog niets</p>
          ) : (
            <ul className="menu-dishes">
              {day.dishes.map((dish, index) => {
                const href = recipeHref(dish);
                const thaw =
                  dish.source?.kind === "freezer"
                    ? thaws.find((item) => item.id === dish.source?.id)
                    : undefined;
                return (
                  // biome-ignore lint/suspicious/noArrayIndexKey: dishes have no ids
                  <li key={index} data-thaw={thaw ? true : undefined}>
                    {href ? (
                      <Link to={href} className="menu-dish recipe">
                        {dish.text}
                      </Link>
                    ) : dish.url ? (
                      <a className="menu-dish" href={dish.url} target="_blank" rel="noreferrer">
                        {dishIcon(dish, Link2)}
                        <span>
                          {dish.text}
                          <small>
                            {domain(dish.url)} <ExternalLink {...iconProps} size={12} />
                          </small>
                        </span>
                      </a>
                    ) : (
                      <span className="menu-dish">
                        {dishIcon(dish, Utensils)}
                        {dish.text}
                      </span>
                    )}
                    {href && typeof dish.servings === "number" && (
                      <small className="menu-dish-eaters">{dish.servings} p</small>
                    )}
                    {thaw && <ThawLeft thaw={thaw} />}
                    {dish.recipe && onLeftover && canEdit && canFreezeLeftover(day.date) && (
                      <button
                        type="button"
                        className="icon-button menu-leftover"
                        aria-label={`Restje van ${dish.recipe.title} invriezen`}
                        title="Restje invriezen"
                        onClick={() =>
                          dish.recipe &&
                          onLeftover({
                            date: day.date,
                            slug: dish.recipe.slug,
                            title: dish.recipe.title,
                          })
                        }
                      >
                        <Snowflake {...iconProps} size={15} />
                      </button>
                    )}
                    {toRecipeHref(dish, day.date, titles) && (
                      <Link to={toRecipeHref(dish, day.date, titles) ?? ""} className="to-recipe">
                        <NotebookPen {...iconProps} size={14} />
                        Maak er een recept van
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          ))}
        {presence && <span className="presence-chip">{presence}</span>}
      </div>
      <button
        type="button"
        className="icon-button"
        aria-label={`${fullDate(day.date)} aanpassen`}
        disabled={!canEdit}
        onClick={onEdit}
      >
        <Pencil {...iconProps} size={16} />
      </button>
    </li>
  );
}

function DaySheet({
  day,
  menu,
  recipes,
  onClose,
  onLeftover,
  onSaved,
}: {
  day: MenuDay;
  menu: MenuWeek;
  recipes: Recipe[];
  onClose: () => void;
  onLeftover: (dish: LeftoverDish) => void;
  onSaved: (thaws: Thaw[]) => void;
}) {
  const [draft, setDraft] = useState<DraftDay>(() => dayToDraft(day));
  const pantry = usePantry();
  const lastEaten = useLastEaten();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const title = fullDate(day.date);
  // On a phone the sheet folds up while you search for a dish, so the suggestions get the room
  // above the keyboard. On wider screens nothing changes.
  const [searching, setSearching] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const folded = searching && isNarrow() && !browsing;
  const visible = useVisibleViewport(folded);
  const [who, visitors] = presenceLabels(menu.household, draft.away, draft.guests);

  useBackClose(onClose);
  useBackClose(() => setBrowsing(false), browsing);
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (browsing) setBrowsing(false);
      else onClose();
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose, browsing]);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const body = draftToBody(draft, menu.household);
      await saveDay(day.date, body);
      celebrateFilledWeek(menu, withSavedDay(menu, day.date, body));
      onSaved(thawsOf([{ date: day.date, dishes: draft.dishes }], [day], pantry, today()));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Opslaan lukt niet.");
      setSaving(false);
    }
  };

  return (
    <div className="sheet-layer">
      <button type="button" className="sheet-backdrop" aria-label="Sluit dag" onClick={onClose} />
      <div
        className="sheet day-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={browsing ? "day-sheet-browse" : "day-sheet-title"}
        data-searching={folded || undefined}
        data-browsing={browsing || undefined}
        style={browsing ? undefined : visible}
      >
        {browsing ? (
          <Browse
            titleId="day-sheet-browse"
            dayLabel={`${shortDay(day.date).toLowerCase()} ${dayMonth(day.date)}`}
            recipes={recipes}
            pantry={pickerPantry(
              pantry,
              freezerChangeOfDays([{ date: day.date, dishes: draft.dishes }], [day], today()),
            )}
            lastEaten={lastEaten}
            planned={
              new Set([
                ...plannedRecipes([menu]),
                ...draft.dishes.flatMap((dish) => (dish.recipe ? [dish.recipe.slug] : [])),
              ])
            }
            onDone={(dishes) => {
              setBrowsing(false);
              if (dishes.length > 0) {
                setDraft({
                  ...draft,
                  dishes: [...draft.dishes, ...dishes.map((dish) => ({ key: newKey(), ...dish }))],
                });
              }
            }}
          />
        ) : (
          <>
            {folded && (
              <div className="search-head">
                <b>
                  {shortDay(day.date)} {dayMonth(day.date)}
                </b>
                <span className="search-label">{who}</span>
                <span className="search-label">{visitors}</span>
                <button
                  type="button"
                  className="text-button accent"
                  onClick={() =>
                    document.activeElement instanceof HTMLElement && document.activeElement.blur()
                  }
                >
                  Klaar
                </button>
              </div>
            )}
            <h2 id="day-sheet-title">{title}</h2>
            {themeLabel(menu, day.date) && (
              <p className="theme-hint">{themeLabel(menu, day.date)}</p>
            )}
            <DayEditor
              draft={draft}
              household={menu.household}
              recipes={recipes}
              pantry={pantry}
              lastEaten={lastEaten}
              easyFirst={isEasyDay(menu, day.date)}
              freezerChange={freezerChangeOfDays(
                [{ date: day.date, dishes: draft.dishes }],
                [day],
                today(),
              )}
              blurOnPick={isNarrow()}
              onSearchChange={setSearching}
              onBrowse={() => setBrowsing(true)}
              onChange={setDraft}
              onLeftover={
                canFreezeLeftover(day.date)
                  ? (dish) => {
                      // Only a dish saved on this day: the server looks it up there.
                      const saved = day.dishes.find(
                        (one) => one.recipe?.slug === dish.recipe?.slug,
                      );
                      if (saved?.recipe) {
                        onLeftover({
                          date: day.date,
                          slug: saved.recipe.slug,
                          title: saved.recipe.title,
                        });
                      }
                    }
                  : undefined
              }
              canLeftover={(dish) =>
                day.dishes.some((one) => one.recipe && one.recipe.slug === dish.recipe?.slug)
              }
            />
            {error && (
              <p role="alert" className="error-banner">
                {error}
              </p>
            )}
            <div className="sheet-actions">
              <button type="button" className="button" onClick={onClose}>
                Annuleer
              </button>
              <button type="button" className="button primary" disabled={saving} onClick={save}>
                Bewaar
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function PlanBars({
  week,
  thisWeek,
  nextWeek,
  menu,
  next,
  online,
}: {
  week: string;
  thisWeek: string;
  nextWeek: string;
  menu: MenuWeek;
  next: MenuWeek | null;
  online: boolean;
}) {
  const planned = plannedDays(menu);
  if (week === thisWeek && planned === 0) {
    return (
      <PlanBar
        title="Plan deze week"
        week={week}
        planned={0}
        action="Plan deze week"
        online={online}
      />
    );
  }
  if (week === nextWeek && planned < 7) {
    return (
      <PlanBar
        title="Plan volgende week"
        week={week}
        planned={planned}
        action="Plan"
        online={online}
      />
    );
  }
  if (week === thisWeek && next && plannedDays(next) < 7) {
    return (
      <PlanBar
        title="Plan volgende week"
        week={nextWeek}
        planned={plannedDays(next)}
        action="Plan"
        online={online}
        prominent
      />
    );
  }
  // Next week is full: the next step is its shopping list (and later the Picnic proposal).
  if (week === nextWeek && planned >= 7) return <ShoppingBar week={nextWeek} />;
  if (week === thisWeek && next && plannedDays(next) >= 7) return <ShoppingBar week={nextWeek} />;
  return null;
}

function ShoppingBar({ week }: { week: string }) {
  const id = `shopping-bar-${week}`;
  const [picnic, setPicnic] = useState(false);
  useEffect(() => {
    let active = true;
    fetchPicnicStatus()
      .then((status) => active && setPicnic(status?.enabled === true && status.state === "linked"))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);
  return (
    <section className="plan-bar shopping-bar" aria-labelledby={id}>
      <div>
        <h2 id={id}>Klaar met plannen</h2>
        <p>Volgende week staat.</p>
      </div>
      {/* Boodschappen opens on next week by itself. */}
      <span className="shopping-bar-actions">
        <Link className="button small" to="/weekmenu/boodschappen">
          Naar de boodschappen
        </Link>
        {picnic && (
          <Link className="button small primary" to="/weekmenu/boodschappen?picnic=1">
            Naar Picnic
          </Link>
        )}
      </span>
    </section>
  );
}

function PlanBar({
  title,
  week,
  planned,
  action,
  online,
  prominent = false,
}: {
  title: string;
  week: string;
  planned: number;
  action: string;
  online: boolean;
  prominent?: boolean;
}) {
  const id = `plan-bar-${week}`;
  return (
    <section className="plan-bar" aria-labelledby={id} data-prominent={prominent || undefined}>
      <div>
        <h2 id={id}>{title}</h2>
        <p>{planned === 0 ? "Vul de week in één keer in." : `${planned} van 7 dagen gepland`}</p>
      </div>
      {online ? (
        <Link className="button primary" to={`/weekmenu/plannen?week=${week}`}>
          {action}
        </Link>
      ) : (
        <span className="button primary" aria-disabled="true">
          {action}
        </span>
      )}
    </section>
  );
}

/** Under a dish that just came out of the freezer: what is left, with the count ticking down. */
function ThawLeft({ thaw }: { thaw: Thaw }) {
  if (thaw.left === null) return <small className="thaw-left">Uit de vriezer</small>;
  return (
    <small className="thaw-left">
      Nog <span className="thaw-count">{thaw.left}</span>
      {thaw.unit ? ` ${thaw.unit}` : ""} in de vriezer
    </small>
  );
}
