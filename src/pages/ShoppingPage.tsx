import { Check, ChevronDown, ChevronLeft, ChevronRight, Copy, X } from "lucide-react";
import { useCallback, useEffect, useId, useState } from "react";
import { useSearchParams } from "react-router";
import type { ShoppingLine, ShoppingList, Unit } from "../../shared/types.ts";
import { addWeeks, isoWeekOf, parseIsoWeek, weekDates, weekNumber } from "../../shared/week.ts";
import { iconProps } from "../components/icons.ts";
import { LoadFailed, RecipeSkeleton } from "../components/States.tsx";
import { Toast } from "../components/Toast.tsx";
import { useBook } from "../data/book.tsx";
import { formatAmount } from "../lib/amount.ts";
import { unitLabel } from "../lib/units.ts";
import { useMenuAccess } from "../menu/access.ts";
import { fetchShopping, MenuError, markShopping, setPantry } from "../menu/api.ts";
import { today, weekRange } from "../menu/format.ts";
import { ListPage } from "../menu/ListParts.tsx";
import { useOffline } from "../offline/context.ts";
import { MenuLogin, MenuPage } from "./MenuPage.tsx";

/** Boodschappen: the shopping list of a week, from the recipes on the week menu (TASK-72). */
export function ShoppingPage() {
  if (useMenuAccess() !== "yes") return <MenuPage />;
  return <Shopping />;
}

type Load = "loading" | "error" | "unauthorized" | ShoppingList;

/** "4 el yoghurt": the amount and unit as on the recipe page, then the name. */
export function lineAmount(line: ShoppingLine, units: Unit[]): string | null {
  if (!line.amount) return null;
  const amount = formatAmount(line.amount, line.unit);
  return line.unit ? `${amount} ${unitLabel(line.unit, line.amount, units)}` : amount;
}

const lineText = (line: ShoppingLine, units: Unit[]) =>
  [lineAmount(line, units), line.name].filter(Boolean).join(" ");

const byName = (a: ShoppingLine, b: ShoppingLine) =>
  a.name.localeCompare(b.name, "nl", { sensitivity: "base" });

function Shopping() {
  const [params, setParams] = useSearchParams();
  const thisWeek = isoWeekOf(today());
  const nextWeek = addWeeks(thisWeek, 1);
  const requested = params.get("week");
  const week = requested && parseIsoWeek(requested) ? requested : nextWeek;
  const [load, setLoad] = useState<Load>("loading");
  const [message, setMessage] = useState<{ text: string; id: number }>({ text: "", id: 0 });
  const { online } = useOffline();
  const book = useBook();
  const units = book.status === "ready" ? book.units : [];

  const reload = useCallback(async () => {
    try {
      setLoad(await fetchShopping(week));
    } catch (error) {
      setLoad(error instanceof MenuError && error.unauthorized ? "unauthorized" : "error");
    }
  }, [week]);

  useEffect(() => {
    setLoad("loading");
    void reload();
  }, [reload]);

  const show = (text: string) => setMessage((last) => ({ text, id: last.id + 1 }));
  const showWeek = (target: string) =>
    setParams(target === nextWeek ? {} : { week: target }, { replace: true });

  if (load === "unauthorized") return <MenuLogin />;

  /** Changes the list on screen at once and stores it; a failed save loads the list again. */
  const change = (next: ShoppingList, save: () => Promise<unknown>) => {
    setLoad(next);
    save().catch((error: unknown) => {
      show(error instanceof Error ? error.message : "Opslaan lukt niet.");
      void reload();
    });
  };

  const relative =
    week === thisWeek
      ? "Deze week"
      : week === nextWeek
        ? "Volgende week"
        : `Week ${weekNumber(week)}`;

  return (
    <ListPage>
      <div className="shopping-week">
        <button
          type="button"
          className="icon-button"
          aria-label="Vorige week"
          onClick={() => showWeek(addWeeks(week, -1))}
        >
          <ChevronLeft {...iconProps} size={20} />
        </button>
        <p className="menu-range">
          {relative} · {weekRange(weekDates(week))}
        </p>
        <button
          type="button"
          className="icon-button"
          aria-label="Volgende week"
          onClick={() => showWeek(addWeeks(week, 1))}
        >
          <ChevronRight {...iconProps} size={20} />
        </button>
      </div>
      {load === "loading" && <RecipeSkeleton />}
      {load === "error" && <LoadFailed />}
      {typeof load === "object" && (
        <ShoppingView list={load} units={units} online={online} onCopied={show} onChange={change} />
      )}
      <Toast message={message.text || null} id={message.id} />
    </ListPage>
  );
}

function ShoppingView({
  list,
  units,
  online,
  onCopied,
  onChange,
}: {
  list: ShoppingList;
  units: Unit[];
  online: boolean;
  onCopied: (text: string) => void;
  onChange: (next: ShoppingList, save: () => Promise<unknown>) => void;
}) {
  const [showRemoved, setShowRemoved] = useState(false);
  const headingId = useId();
  const open = list.lines.filter((line) => !line.removed);
  const removed = list.lines.filter((line) => line.removed);
  // The pantry ingredients of the week; the ones put on this week's list are ticked.
  const chips = [...list.check, ...list.lines.filter((line) => line.pantry && !line.fixed)].sort(
    byName,
  );

  const update = (key: string, patch: Partial<ShoppingLine>): ShoppingList => ({
    ...list,
    lines: list.lines.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    check: list.check.map((line) => (line.key === key ? { ...line, ...patch } : line)),
  });
  const mark = (
    line: ShoppingLine,
    state: { removed?: boolean; ticked?: boolean; added?: boolean },
    next: ShoppingList,
  ) => onChange(next, () => markShopping(list.week, { key: line.key, ...state }));

  const toggleChip = (line: ShoppingLine) => {
    const added = !list.lines.some((other) => other.key === line.key);
    const next: ShoppingList = added
      ? {
          ...list,
          check: list.check.filter((other) => other.key !== line.key),
          lines: [
            ...list.lines.filter((other) => other.fixed),
            ...[...list.lines.filter((other) => !other.fixed), line].sort(byName),
          ],
        }
      : {
          ...list,
          lines: list.lines.filter((other) => other.key !== line.key),
          check: [...list.check, line].sort(byName),
        };
    mark(line, { added }, next);
  };

  const togglePantry = (line: ShoppingLine, pantry: boolean) => {
    const next: ShoppingList = pantry
      ? {
          ...list,
          lines: list.lines.filter((other) => other.key !== line.key),
          check: [...list.check, { ...line, pantry: true }].sort(byName),
        }
      : update(line.key, { pantry: false });
    onChange(next, () => setPantry(line.name, pantry));
  };

  const copy = async () => {
    const lines = open.filter((line) => !line.ticked);
    try {
      await navigator.clipboard.writeText(lines.map((line) => lineText(line, units)).join("\n"));
      onCopied(`Lijst gekopieerd · ${lines.length} ${lines.length === 1 ? "regel" : "regels"}`);
    } catch {
      onCopied("Kopiëren lukt niet op dit apparaat.");
    }
  };

  return (
    <>
      <div className="shopping-actions">
        <button type="button" className="text-button" onClick={() => void copy()}>
          <Copy {...iconProps} size={16} />
          Kopieer lijst
        </button>
      </div>
      {chips.length > 0 && (
        <section className="list-section shopping-check" aria-labelledby={`${headingId}-check`}>
          <div className="list-head">
            <h2 id={`${headingId}-check`}>Even checken</h2>
          </div>
          <p className="list-hint">
            Uit de voorraadkast. Bijna op? Tik erop, dan komt het op de lijst.
          </p>
          <div className="chips">
            {chips.map((line) => {
              const added = list.lines.some((other) => other.key === line.key);
              return (
                <button
                  key={line.key}
                  type="button"
                  className="chip"
                  aria-pressed={added}
                  disabled={!online}
                  onClick={() => toggleChip(line)}
                >
                  {added && <Check {...iconProps} size={14} aria-hidden="true" />}
                  {line.name}
                </button>
              );
            })}
          </div>
        </section>
      )}
      <section className="list-section" aria-labelledby={headingId}>
        <div className="list-head">
          <h2 id={headingId}>Boodschappen</h2>
          <span className="list-count">{open.length}</span>
        </div>
        {open.length === 0 ? (
          <p className="list-hint">Nog niets voor deze week. Zet recepten op het weekmenu.</p>
        ) : (
          <ul className="shopping-list">
            {open.map((line) => (
              <ShoppingRow
                key={line.key}
                line={line}
                units={units}
                online={online}
                onTick={() =>
                  mark(line, { ticked: !line.ticked }, update(line.key, { ticked: !line.ticked }))
                }
                onRemove={() => mark(line, { removed: true }, update(line.key, { removed: true }))}
                onPantry={(pantry) => togglePantry(line, pantry)}
              />
            ))}
          </ul>
        )}
        {removed.length > 0 && (
          <div className="shopping-removed">
            <button
              type="button"
              className="text-button"
              aria-expanded={showRemoved}
              onClick={() => setShowRemoved(!showRemoved)}
            >
              {removed.length} weggehaald voor deze week
            </button>
            {showRemoved && (
              <ul>
                {removed.map((line) => (
                  <li key={line.key}>
                    <span>{lineText(line, units)}</span>
                    <button
                      type="button"
                      className="text-button"
                      aria-label={`Zet ${line.name} terug`}
                      disabled={!online}
                      onClick={() =>
                        mark(line, { removed: false }, update(line.key, { removed: false }))
                      }
                    >
                      Terugzetten
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>
    </>
  );
}

function ShoppingRow({
  line,
  units,
  online,
  onTick,
  onRemove,
  onPantry,
}: {
  line: ShoppingLine;
  units: Unit[];
  online: boolean;
  onTick: () => void;
  onRemove: () => void;
  onPantry: (pantry: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const amount = lineAmount(line, units);
  return (
    <li className="shopping-line" data-ticked={line.ticked || undefined}>
      <button
        type="button"
        className="shopping-tick"
        aria-label={`Vink ${line.name} af`}
        aria-pressed={line.ticked}
        disabled={!online}
        onClick={onTick}
      >
        <Check {...iconProps} size={16} />
      </button>
      <div className="shopping-body">
        <span className="shopping-text">
          {amount && <span className="amount">{amount}</span>}
          {amount && " "}
          <span className="name">{line.name}</span>
        </span>
        {line.recipes.length > 0 && (
          <small className="shopping-from">
            {line.recipes.map((recipe) => recipe.title).join(" · ")}
          </small>
        )}
        {open && (
          <label className="shopping-pantry">
            <input
              type="checkbox"
              checked={line.pantry}
              disabled={!online}
              onChange={(event) => onPantry(event.target.checked)}
            />
            In de voorraadkast
          </label>
        )}
      </div>
      {!line.fixed && (
        <button
          type="button"
          className="icon-button"
          aria-label={`Meer over ${line.name}`}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <ChevronDown {...iconProps} size={16} />
        </button>
      )}
      <button
        type="button"
        className="icon-button"
        aria-label={`Haal ${line.name} weg voor deze week`}
        disabled={!online}
        onClick={onRemove}
      >
        <X {...iconProps} size={16} />
      </button>
    </li>
  );
}
