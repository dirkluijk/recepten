import { Ban, Check, ChevronLeft, ChevronRight, Copy, Minus, Plus, X } from "lucide-react";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Link, useSearchParams } from "react-router";
import { type ShoppingCategory, shoppingCategories } from "../../shared/schema.ts";
import { pantryKey } from "../../shared/shopping.ts";
import type {
  PicnicChoice,
  ShoppingLine,
  ShoppingLink,
  ShoppingList,
  ShoppingSource,
  StockState,
  Unit,
} from "../../shared/types.ts";
import { addWeeks, isoWeekOf, parseIsoWeek, weekDates, weekNumber } from "../../shared/week.ts";
import { iconProps } from "../components/icons.ts";
import { LoadFailed, RecipeSkeleton } from "../components/States.tsx";
import { Switch } from "../components/Switch.tsx";
import { Toast } from "../components/Toast.tsx";
import { useBook } from "../data/book.tsx";
import { formatAmount } from "../lib/amount.ts";
import { useSheetExit } from "../lib/motion.ts";
import { unitLabel } from "../lib/units.ts";
import { useMenuAccess } from "../menu/access.ts";
import { fetchShopping, MenuError, markShopping, setCategory, setStock } from "../menu/api.ts";
import { today, weekRange } from "../menu/format.ts";
import { ListPage } from "../menu/ListParts.tsx";
import { BasketSheet } from "../menu/PicnicBasket.tsx";
import {
  choiceDetail,
  choiceTitle,
  type PicnicChoices,
  PicnicPart,
  ProductSheet,
  ProductThumbs,
  usePicnicChoices,
} from "../menu/PicnicProduct.tsx";
import { backfillImages } from "../menu/picnic.ts";
import { useTicks } from "../menu/ticks.ts";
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

/** "4 voor Pannenkoeken · 2 el voor Wentelteefjes": what the recipes need of a fixed grocery. */
export function needsText(line: ShoppingLine, units: Unit[]): string | null {
  const needs = line.needs ?? [];
  if (needs.length === 0) return null;
  return needs
    .map((need) => {
      const amount = lineAmount({ ...line, amount: need.amount, unit: need.unit }, units);
      const titles = need.recipes.map((recipe) => recipe.title).join(", ");
      return [amount, `voor ${titles}`].filter(Boolean).join(" ");
    })
    .join(" · ");
}

const lineText = (line: ShoppingLine, units: Unit[]) => {
  const text = [lineAmount(line, units), line.name].filter(Boolean).join(" ");
  if (line.fixed) {
    const needs = needsText(line, units);
    return needs ? `${text} (+ ${needs})` : text;
  }
  return line.recipes.length > 0 ? `${text} (${lineSources(line)})` : text;
};

/** The headings of the kinds of product; the order is the one of shoppingCategories. */
const stockStates: [StockState, string][] = [
  ["list", "Op de lijst"],
  ["pantry", "Vaste voorraad"],
  ["never", "Nooit bestellen"],
];

const stockHints: Record<StockState, string> = {
  list: "Komt op de lijst als een recept het nodig heeft.",
  pantry: "Altijd in huis: je ziet het bij Even checken.",
  never: "Komt nooit op de lijst. Terugzetten kan onderaan of in Mijn.",
};

const stockOf = (line: ShoppingLine): StockState =>
  line.never ? "never" : line.pantry ? "pantry" : "list";

export const categoryLabels: Record<ShoppingCategory, string> = {
  produce: "Groente en fruit",
  dairy: "Zuivel, kaas en eieren",
  protein: "Vlees, vis en vega",
  pantry: "Houdbaar",
  frozen: "Diepvries",
  other: "Overig",
};

interface Group {
  title: string;
  lines: ShoppingLine[];
}

/** The fixed groceries first, then the other lines under their kind of product. */
export function groupLines(lines: ShoppingLine[]): Group[] {
  const fixed = lines.filter((line) => line.fixed);
  const groups: Group[] = fixed.length > 0 ? [{ title: "Vaste boodschappen", lines: fixed }] : [];
  for (const category of shoppingCategories) {
    const inGroup = lines.filter((line) => !line.fixed && line.category === category);
    if (inGroup.length > 0) groups.push({ title: categoryLabels[category], lines: inGroup });
  }
  return groups;
}

/**
 * "voor Chili · voor Gyros › Tzatziki": the dishes a line is for, with the path through a linked
 * recipe when it comes from one.
 */
export const lineSources = (line: ShoppingLine) =>
  [
    ...new Set(
      line.recipes.map(
        (recipe) =>
          `voor ${recipe.title}${eatersText(recipe)}${recipe.via ? ` › ${recipe.via.title}` : ""}`,
      ),
    ),
  ].join(" · ");

/** " (2 p)" when the dish is made for its own number of eaters (TASK-114). */
const eatersText = (recipe: ShoppingSource) =>
  recipe.servings !== undefined ? ` (${recipe.servings} p)` : "";

/** The sources as on the list: when room runs out the dish shortens, the linked recipe stays. */
function LineSources({ line }: { line: ShoppingLine }) {
  const seen = new Set<string>();
  const sources = line.recipes.filter((recipe) => {
    const key = `${recipe.slug}|${recipe.via?.slug ?? ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const boxRef = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(sources.length);
  const texts = sources.map(
    (recipe, index) =>
      `${index > 0 ? " · " : ""}voor ${recipe.title}${eatersText(recipe)}${recipe.via ? ` › ${recipe.via.title}` : ""}`,
  );
  const key = texts.join("|");

  // A source after the first is shown whole or folded into "+1", never cut to a letter or two.
  useLayoutEffect(() => {
    const box = boxRef.current;
    const parts = key.split("|");
    if (!box || parts.length < 2 || typeof ResizeObserver === "undefined") return;
    const context = document.createElement("canvas").getContext("2d");
    if (!context) return;
    const fit = () => {
      const room = box.clientWidth;
      const style = getComputedStyle(box);
      context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const widths = parts.map((text) => context.measureText(text).width + 1);
      const [first = 0, ...rest] = widths;
      const plus = 32;
      // The first source may shorten, down to a few words.
      let used = Math.min(first, 96);
      let count = 1;
      for (const [index, width] of rest.entries()) {
        const more = index < rest.length - 1 ? plus : 0;
        if (used + width + more > room) break;
        used += width;
        count += 1;
      }
      setShown(room === 0 ? widths.length : count);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    return () => observer.disconnect();
  }, [key]);

  const source = (recipe: ShoppingSource, index: number) => (
    <span key={`${recipe.slug}|${recipe.via?.slug ?? ""}`} className="shopping-source">
      {index > 0 && <span className="shopping-sep"> · </span>}
      <span className="shopping-dish">voor {recipe.title}</span>
      {recipe.servings !== undefined && (
        <span className="shopping-eaters">{eatersText(recipe)}</span>
      )}
      {recipe.via && <span className="shopping-via">{` › ${recipe.via.title}`}</span>}
    </span>
  );
  const folded = sources.length - shown;
  return (
    <small className="shopping-from" title={lineSources(line)} ref={boxRef}>
      {sources.slice(0, shown).map(source)}
      {folded > 0 && <span className="shopping-more">{` +${folded}`}</span>}
    </small>
  );
}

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
  const [ticked, toggleTick] = useTicks(week);
  const picnic = usePicnicChoices();
  // Klaar met plannen links here with ?picnic=1 to open the proposal at once.
  const [basket, setBasket] = useState(() => params.get("picnic") === "1");
  const latest = useRef(0);
  const { online } = useOffline();
  const book = useBook();
  const units = book.status === "ready" ? book.units : [];

  const reload = useCallback(async () => {
    // A quick double switch of week can answer out of order; only the last request counts.
    const request = ++latest.current;
    try {
      const list = await fetchShopping(week);
      if (request === latest.current) setLoad(list);
    } catch (error) {
      if (request !== latest.current) return;
      setLoad(error instanceof MenuError && error.unauthorized ? "unauthorized" : "error");
    }
  }, [week]);

  // TASK-109: once per visit, photos for products chosen before they were kept; the list is read
  // again when some came in.
  const askedPhotos = useRef(false);
  useEffect(() => {
    if (!picnic.linked || askedPhotos.current || typeof load !== "object") return;
    const missing = load.lines.some((line) =>
      (line.product?.products ?? []).some((product) => !product.imageUrl),
    );
    if (!missing) return;
    askedPhotos.current = true;
    void backfillImages(() => void reload());
  }, [picnic.linked, load, reload]);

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

  const copy = async (list: ShoppingList) => {
    const lines = list.lines.filter((line) => !line.removed && !ticked.has(line.key));
    const text = groupLines(lines)
      .map((group) => [group.title, ...group.lines.map((line) => lineText(line, units))].join("\n"))
      .join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      show(`Lijst gekopieerd · ${lines.length} ${lines.length === 1 ? "regel" : "regels"}`);
    } catch {
      show("Kopiëren lukt niet op dit apparaat.");
    }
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
        <p className="shopping-range">
          <strong>{relative}</strong>
          <span>{weekRange(weekDates(week))}</span>
        </p>
        <button
          type="button"
          className="icon-button"
          aria-label="Volgende week"
          onClick={() => showWeek(addWeeks(week, 1))}
        >
          <ChevronRight {...iconProps} size={20} />
        </button>
        <button
          type="button"
          className="shopping-copy"
          disabled={typeof load !== "object"}
          aria-label="Kopieer lijst"
          onClick={() => typeof load === "object" && void copy(load)}
        >
          <Copy {...iconProps} size={15} />
          Kopieer
        </button>
      </div>
      {typeof load === "object" && <ShoppingWelcome picnic={picnic.linked} />}
      {load === "loading" && <RecipeSkeleton />}
      {load === "error" && <LoadFailed />}
      {typeof load === "object" && (
        <ShoppingView
          list={load}
          units={units}
          online={online}
          ticked={ticked}
          onTick={toggleTick}
          picnic={picnic}
          onPicnic={() => setBasket(true)}
          onReload={reload}
          onChange={change}
        />
      )}
      {basket && (
        <BasketSheet
          week={week}
          ticked={ticked}
          sources={
            new Map(
              typeof load === "object"
                ? load.lines
                    .filter((line) => !line.fixed && line.recipes.length > 0)
                    .map((line) => [line.key, lineSources(line)])
                : [],
            )
          }
          onCopy={() => typeof load === "object" && void copy(load)}
          onClose={(changed) => {
            setBasket(false);
            if (changed) void reload();
          }}
        />
      )}
      <Toast message={message.text || null} id={message.id} />
    </ListPage>
  );
}

function ShoppingView({
  list,
  units,
  online,
  ticked,
  onTick,
  picnic,
  onPicnic,
  onReload,
  onChange,
}: {
  list: ShoppingList;
  units: Unit[];
  online: boolean;
  ticked: Set<string>;
  onTick: (key: string) => void;
  picnic: PicnicChoices;
  onPicnic: () => void;
  onReload: () => Promise<void>;
  onChange: (next: ShoppingList, save: () => Promise<unknown>) => void;
}) {
  const [showRemoved, setShowRemoved] = useState(false);
  const [showNever, setShowNever] = useState(false);
  const [sheet, setSheet] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const headingId = useId();
  const open = list.lines.filter((line) => !line.removed);
  const fixed = open.filter((line) => line.fixed);
  const rest = open.filter((line) => !line.fixed);
  const removed = list.lines.filter((line) => line.removed);
  const toPicnic = open.filter((line) => !line.inCart && !ticked.has(line.key)).length;
  // TASK-100: lines that still need a Picnic product. Pantry lines are checked at home, and
  // ticked ones are bought already.
  const wantsProduct = (line: ShoppingLine) =>
    picnic.linked && !line.pantry && !line.removed && !ticked.has(line.key);
  const missing = open.filter((line) => wantsProduct(line) && !picnic.choiceFor(line));
  // A walk (Kies nu, Naar Picnic) can skip a line, also when it is the only one; a line's own
  // 'Kies product' opens the chooser on its own.
  const [queue, setQueue] = useState<{
    keys: string[];
    index: number;
    walk?: boolean;
    after?: () => void;
  } | null>(null);
  const queueLine = queue
    ? list.lines.find((line) => line.key === queue.keys[queue.index])
    : undefined;
  const advance = () =>
    setQueue((current) => {
      if (!current) return null;
      if (current.index + 1 < current.keys.length) return { ...current, index: current.index + 1 };
      current.after?.();
      return null;
    });
  const goToPicnic = () => {
    if (missing.length > 0) {
      setQueue({ keys: missing.map((line) => line.key), index: 0, walk: true, after: onPicnic });
    } else onPicnic();
  };
  // The pantry ingredients of the week; the ones put on this week's list get a check mark.
  const chips = [...list.check, ...list.lines.filter((line) => line.pantry && !line.fixed)].sort(
    byName,
  );
  const sheetLine = sheet ? list.lines.find((line) => line.key === sheet) : undefined;

  const update = (key: string, patch: Partial<ShoppingLine>): ShoppingList => ({
    ...list,
    lines: list.lines.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    check: list.check.map((line) => (line.key === key ? { ...line, ...patch } : line)),
  });
  const mark = (
    line: ShoppingLine,
    state: { removed?: boolean; added?: boolean },
    next: ShoppingList,
  ) => onChange(next, () => markShopping(list.week, { key: line.key, ...state }));

  const withLines = (lines: ShoppingLine[]) => [
    ...lines.filter((other) => other.fixed),
    ...lines.filter((other) => !other.fixed).sort(byName),
  ];

  const toggleChip = (line: ShoppingLine) => {
    const added = !list.lines.some((other) => other.key === line.key);
    const next: ShoppingList = added
      ? {
          ...list,
          check: list.check.filter((other) => other.key !== line.key),
          lines: withLines([...list.lines, line]),
        }
      : {
          ...list,
          lines: list.lines.filter((other) => other.key !== line.key),
          check: [...list.check, { ...line, removed: false }].sort(byName),
        };
    mark(line, { added }, next);
  };

  /** A pantry line put on the list goes back to its chip; any other line is taken off this week. */
  const takeOff = (line: ShoppingLine) => {
    if (line.pantry && !line.fixed) toggleChip(line);
    else mark(line, { removed: true }, update(line.key, { removed: true }));
  };

  // The state belongs to the name without brackets, so every line of that name moves with it.
  const changeStock = (line: ShoppingLine, state: StockState) => {
    const key = pantryKey(line.name);
    const same = (other: ShoppingLine) => !other.fixed && pantryKey(other.name) === key;
    const never = list.never ?? [];
    const all = [...list.lines, ...list.check, ...never].filter(same);
    const rest = {
      lines: list.lines.filter((other) => !same(other)),
      check: list.check.filter((other) => !same(other)),
      never: never.filter((other) => !same(other)),
    };
    const moved = all.map((other) => ({
      ...other,
      pantry: state === "pantry",
      never: state === "never",
      removed: false,
    }));
    const next: ShoppingList =
      state === "pantry"
        ? { ...list, ...rest, check: [...rest.check, ...moved].sort(byName) }
        : state === "never"
          ? { ...list, ...rest, never: [...rest.never, ...moved].sort(byName) }
          : { ...list, ...rest, lines: withLines([...rest.lines, ...moved]) };
    if (state !== "list") setSheet(null);
    onChange(next, () => setStock(line.name, state));
  };

  // Made at home or bought, for this week: the list changes shape, so it is read again.
  const changeLink = (link: ShoppingLink, mode: "make" | "buy") => {
    setSheet(null);
    onChange(list, async () => {
      await markShopping(list.week, { key: link.key, mode: mode === link.standard ? null : mode });
      await onReload();
    });
  };

  // A fixed grocery's packs for this week; null goes back to the number set in Mijn.
  const changeCount = (line: ShoppingLine, count: number | null) => {
    const packs = count ?? line.fixedCount ?? null;
    onChange(
      update(line.key, {
        weekCount: count,
        amount: packs === null ? null : { min: packs, max: null },
      }),
      () => markShopping(list.week, { key: line.key, count }),
    );
  };

  // The kind belongs to the name without brackets, like the pantry flag.
  const changeCategory = (line: ShoppingLine, category: ShoppingCategory) => {
    const key = pantryKey(line.name);
    const set = (other: ShoppingLine) =>
      pantryKey(other.name) === key ? { ...other, category } : other;
    onChange({ ...list, lines: list.lines.map(set), check: list.check.map(set) }, () =>
      setCategory(line.name, category),
    );
  };

  const row = (line: ShoppingLine) => (
    <ShoppingRow
      key={line.key}
      line={line}
      units={units}
      online={online}
      ticked={ticked.has(line.key)}
      onTick={() => onTick(line.key)}
      onOpen={() => setSheet(line.key)}
      product={
        wantsProduct(line)
          ? picnic.choiceFor(line)
          : // A pantry line put on the list shows its product too, but does not ask for one.
            (wantsProduct({ ...line, pantry: false }) && picnic.choiceFor(line)) || undefined
      }
      onChoose={() => setQueue({ keys: [line.key], index: 0 })}
      onRemove={() => takeOff(line)}
    />
  );

  return (
    <div className="shopping-layout">
      {missing.length > 0 && (
        <section className="shopping-missing" aria-labelledby={`${headingId}-missing`}>
          <h2 id={`${headingId}-missing`}>
            {missing.length} {missing.length === 1 ? "regel" : "regels"} zonder product
          </h2>
          <button
            type="button"
            className="button small"
            disabled={!online}
            onClick={() =>
              setQueue({ keys: missing.map((line) => line.key), index: 0, walk: true })
            }
          >
            Kies nu
          </button>
        </section>
      )}
      {fixed.length > 0 && (
        <section className="shopping-group shopping-fixed" aria-labelledby={`${headingId}-fixed`}>
          <div className="shopping-head">
            <h2 id={`${headingId}-fixed`}>Vaste boodschappen</h2>
            <Link to="/beheer/boodschappen" className="shopping-edit">
              Wijzig
            </Link>
          </div>
          <ul className="shopping-list">{fixed.map(row)}</ul>
        </section>
      )}
      <div className="shopping-side">
        {chips.length > 0 && (
          <section className="shopping-check" aria-labelledby={`${headingId}-check`}>
            <h2 id={`${headingId}-check`}>Even checken</h2>
            <p>Uit de vaste voorraad. Bijna op? Tik erop, dan komt het op de lijst.</p>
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
        {picnic.linked && (
          <div className="shopping-picnic">
            <button
              type="button"
              className="button primary"
              disabled={!online}
              onClick={goToPicnic}
            >
              Naar Picnic · {toPicnic}
            </button>
          </div>
        )}
      </div>
      {rest.length === 0 && (
        <section className="shopping-empty" aria-labelledby={`${headingId}-empty`}>
          <h2 id={`${headingId}-empty`}>Nog geen recepten op het menu voor deze week.</h2>
          <Link
            className="button"
            to={list.week === isoWeekOf(today()) ? "/weekmenu" : `/weekmenu?week=${list.week}`}
          >
            Naar het weekmenu
          </Link>
        </section>
      )}
      <div className="shopping-groups">
        {groupLines(rest).map((group, index) => {
          const id = `${headingId}-${index}`;
          const done = group.lines.filter((line) => ticked.has(line.key)).length;
          return (
            <section key={group.title} className="shopping-group" aria-labelledby={id}>
              <div className="shopping-head">
                <h2 id={id}>{group.title}</h2>
                {done > 0 && (
                  <span className="shopping-count">
                    {done} van {group.lines.length}
                  </span>
                )}
              </div>
              <ul className="shopping-list">{group.lines.map(row)}</ul>
            </section>
          );
        })}
      </div>
      <div className="shopping-rest">
        {(list.never ?? []).length > 0 && (
          <div className="shopping-removed shopping-never">
            <button
              type="button"
              className="shopping-removed-toggle"
              aria-expanded={showNever}
              onClick={() => setShowNever(!showNever)}
            >
              <Ban {...iconProps} size={14} aria-hidden="true" />
              Nooit bestellen · {(list.never ?? []).length}
            </button>
            {showNever && (
              <ul>
                {(list.never ?? []).map((line) => (
                  <li key={line.key}>
                    <span>{lineText(line, units)}</span>
                    <button
                      type="button"
                      className="text-button"
                      aria-label={`Zet ${line.name} terug op de lijst`}
                      disabled={!online}
                      onClick={() => changeStock(line, "list")}
                    >
                      Terugzetten
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {removed.length > 0 && (
          <div className="shopping-removed">
            <button
              type="button"
              className="shopping-removed-toggle"
              aria-expanded={showRemoved}
              onClick={() => setShowRemoved(!showRemoved)}
            >
              <X {...iconProps} size={14} aria-hidden="true" />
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
      </div>
      {queue && queueLine && (
        <ProductSheet
          key={queueLine.key}
          name={queueLine.name}
          choice={picnic.choiceFor(queueLine)}
          online={online}
          step={
            queue.walk
              ? { index: queue.index, total: queue.keys.length, onSkip: advance }
              : undefined
          }
          onChosen={(choice) => {
            picnic.remember(queueLine.name, choice);
            advance();
          }}
          onClose={() => setQueue(null)}
        />
      )}
      {sheetLine && choosing && (
        <ProductSheet
          name={sheetLine.name}
          choice={picnic.choiceFor(sheetLine)}
          online={online}
          onChosen={(choice) => {
            picnic.remember(sheetLine.name, choice);
            setChoosing(false);
          }}
          onClose={() => setChoosing(false)}
        />
      )}
      {sheetLine && !choosing && (
        <LineSheet
          line={sheetLine}
          units={units}
          online={online}
          picnic={
            picnic.linked ? (
              <PicnicPart choice={picnic.choiceFor(sheetLine)} onChoose={() => setChoosing(true)} />
            ) : null
          }
          onStock={(state) => changeStock(sheetLine, state)}
          onCategory={(category) => changeCategory(sheetLine, category)}
          onCount={(count) => changeCount(sheetLine, count)}
          onLink={changeLink}
          onRemove={() => {
            setSheet(null);
            takeOff(sheetLine);
          }}
          onClose={() => setSheet(null)}
        />
      )}
    </div>
  );
}

function ShoppingRow({
  line,
  units,
  online,
  ticked,
  onTick,
  onOpen,
  onRemove,
  product,
  onChoose,
}: {
  line: ShoppingLine;
  units: Unit[];
  online: boolean;
  ticked: boolean;
  onTick: () => void;
  onOpen: () => void;
  onRemove: () => void;
  /** The Picnic product, null when it still needs one, undefined when Picnic is not in play. */
  product: PicnicChoice | null | undefined;
  onChoose: () => void;
}) {
  const amount = lineAmount(line, units);
  const text = (
    <>
      <span className="shopping-text">
        {amount && <span className="amount">{amount}</span>}
        {amount && " "}
        <span className="name">{line.name}</span>
      </span>
      {line.fixed
        ? needsText(line, units) && (
            <small className="shopping-from">vast · {needsText(line, units)}</small>
          )
        : line.recipes.length > 0 && <LineSources line={line} />}
      {product && line.unavailable && <span className="unavailable-badge">Niet leverbaar</span>}
      <CartTag line={line} />
    </>
  );
  return (
    <li
      className="shopping-line"
      data-ticked={ticked || undefined}
      data-unavailable={(product && line.unavailable) || undefined}
    >
      <button
        type="button"
        className="shopping-tick"
        aria-label={`Vink ${line.name} af`}
        aria-pressed={ticked}
        onClick={onTick}
      >
        <Check {...iconProps} size={15} strokeWidth={2.6} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="shopping-body"
        aria-label={`Meer over ${line.name}`}
        aria-haspopup="dialog"
        onClick={onOpen}
      >
        {/* The whole line up to the cross opens its sheet, the product part too. */}
        <span className="shopping-main">{text}</span>
        {product && (
          <>
            <span className="shopping-product" data-photo={hasPhoto(product) || undefined}>
              <span>{choiceTitle(product)}</span>
              <small>{choiceDetail(product)}</small>
            </span>
            <ProductThumbs choice={product} size={30} />
          </>
        )}
      </button>
      {product && line.unavailable && (
        <button
          type="button"
          className="shopping-choose shopping-swap"
          aria-label={`Wissel ${line.name}`}
          disabled={!online}
          onClick={onChoose}
        >
          Wissel
        </button>
      )}
      {product === null && (
        <button
          type="button"
          className="shopping-choose"
          aria-label={`Kies product voor ${line.name}`}
          disabled={!online}
          onClick={onChoose}
        >
          Kies product
        </button>
      )}
      <button
        type="button"
        className="icon-button shopping-remove"
        aria-label={`Haal ${line.name} weg voor deze week`}
        disabled={!online}
        onClick={onRemove}
      >
        <X {...iconProps} size={16} />
      </button>
    </li>
  );
}

function LineSheet({
  line,
  units,
  online,
  picnic,
  onStock,
  onCategory,
  onCount,
  onLink,
  onRemove,
  onClose,
}: {
  line: ShoppingLine;
  units: Unit[];
  online: boolean;
  picnic: ReactNode;
  onStock: (state: StockState) => void;
  onCategory: (category: ShoppingCategory) => void;
  onCount: (count: number | null) => void;
  onLink: (link: ShoppingLink, mode: "make" | "buy") => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const [layerRef, close] = useSheetExit(onClose);
  const titleId = useId();
  const [kindsOpen, setKindsOpen] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  // One switch per linked recipe in a dish, even when two rows of that dish point to it.
  const links = [...new Map((line.links ?? []).map((link) => [link.key, link])).values()];
  const meta = [
    lineAmount(line, units),
    line.fixed
      ? needsText(line, units)
        ? `vast · ${needsText(line, units)}`
        : null
      : lineSources(line),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="sheet-layer" ref={layerRef}>
      <button type="button" className="sheet-backdrop" aria-label="Sluit" onClick={close} />
      <div className="sheet line-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <h2 id={titleId}>{line.name}</h2>
        {meta && <p className="line-sheet-meta">{meta}</p>}
        {picnic}
        {line.fixed && <WeekCount line={line} online={online} onCount={onCount} />}
        {!line.fixed && (
          <div className="line-sheet-kind">
            <button
              type="button"
              className="line-sheet-kind-row"
              aria-expanded={kindsOpen}
              aria-controls={`${titleId}-kinds`}
              aria-label={`Soort: ${categoryLabels[line.category]}`}
              onClick={() => setKindsOpen((open) => !open)}
            >
              <span>Soort</span>
              <span className="line-sheet-kind-value">
                {categoryLabels[line.category]}
                <ChevronRight {...iconProps} size={16} aria-hidden="true" />
              </span>
            </button>
            {kindsOpen && (
              <fieldset id={`${titleId}-kinds`} className="line-sheet-kinds">
                <legend className="visually-hidden">Soort product</legend>
                {shoppingCategories.map((category) => (
                  <label key={category} className="chip" data-checked={line.category === category}>
                    <input
                      type="radio"
                      className="visually-hidden"
                      name={`${titleId}-kind`}
                      checked={line.category === category}
                      disabled={!online}
                      onChange={() => {
                        onCategory(category);
                        setKindsOpen(false);
                      }}
                    />
                    {line.category === category && (
                      <Check {...iconProps} size={14} aria-hidden="true" />
                    )}
                    {categoryLabels[category]}
                  </label>
                ))}
              </fieldset>
            )}
          </div>
        )}
        {links.map((link) => (
          <div key={link.key} className="line-sheet-option">
            <Switch
              label={`${link.recipe.title} zelf maken${links.length > 1 ? ` (${link.dish.title})` : ""}`}
              checked={link.mode === "make"}
              disabled={!online}
              onChange={(make) => onLink(link, make ? "make" : "buy")}
            />
            <p>
              {link.mode === "make"
                ? `Alleen deze week. Uit zet één regel ${link.recipe.title.toLowerCase()} op de lijst.`
                : "Alleen deze week. Aan zet de ingrediënten op de lijst."}
            </p>
          </div>
        ))}
        {!line.fixed && (
          <fieldset className="line-sheet-option line-sheet-stock">
            <legend>Bestellen</legend>
            <div className="segmented">
              {stockStates.map(([state, label]) => (
                <label key={state} className="segment" data-checked={stockOf(line) === state}>
                  <input
                    type="radio"
                    className="visually-hidden"
                    name={`${titleId}-stock`}
                    checked={stockOf(line) === state}
                    disabled={!online}
                    onChange={() => onStock(state)}
                  />
                  {label}
                </label>
              ))}
            </div>
            <p>{stockHints[stockOf(line)]}</p>
          </fieldset>
        )}
        <button
          type="button"
          className="line-sheet-option line-sheet-remove"
          disabled={!online}
          onClick={onRemove}
        >
          <X {...iconProps} size={18} aria-hidden="true" />
          Weghalen
        </button>
      </div>
    </div>
  );
}

/** The packs of a fixed grocery for this week, against the number set in Mijn (TASK-103). */
function WeekCount({
  line,
  online,
  onCount,
}: {
  line: ShoppingLine;
  online: boolean;
  onCount: (count: number | null) => void;
}) {
  // The number set in Mijn; without one a fixed grocery is one pack.
  const standard = line.fixedCount ?? 1;
  const count = line.weekCount ?? standard ?? 1;
  return (
    <fieldset className="line-sheet-option week-count">
      <legend className="week-count-label">Deze week</legend>
      <span className="basket-count">
        <button
          type="button"
          aria-label="Een minder"
          disabled={!online || count <= 1}
          onClick={() => onCount(count - 1 === standard ? null : count - 1)}
        >
          <Minus {...iconProps} size={14} />
        </button>
        <span aria-live="polite">{count}</span>
        <button
          type="button"
          aria-label="Een meer"
          disabled={!online || count >= 99}
          onClick={() => onCount(count + 1 === standard ? null : count + 1)}
        >
          <Plus {...iconProps} size={14} />
        </button>
      </span>
      <small>standaard {standard}</small>
      {line.weekCount != null && (
        <button
          type="button"
          className="basket-swap"
          disabled={!online}
          onClick={() => onCount(null)}
        >
          Terug naar standaard
        </button>
      )}
    </fieldset>
  );
}

/**
 * TASK-105: a tiny photo of the Picnic product, or of the first two of a set as a small stack.
 * Without photos nothing shows, so there is no empty frame.
 */
const hasPhoto = (choice: PicnicChoice) =>
  (choice.products ?? []).some((product) => Boolean(product.imageUrl));

/** Where a line stands with this week's Picnic basket (TASK-97). */
function CartTag({ line }: { line: ShoppingLine }) {
  const state = line.cart ?? (line.inCart ? "added" : null);
  if (state === "added") return <small className="shopping-cart">In je Picnic-mandje</small>;
  if (state === "adding") return <small className="shopping-cart">Wordt toegevoegd</small>;
  if (state === "uncertain") {
    return <small className="shopping-cart shopping-cart-unsure">Onzeker in Picnic</small>;
  }
  return null;
}

const welcomeKey = "recepten.shopping.welcome";

/** Once per device, the first time the list opens: how it comes about, in three short lines. */
function ShoppingWelcome({ picnic }: { picnic: boolean }) {
  const [shown, setShown] = useState(() => {
    try {
      return localStorage.getItem(welcomeKey) === null;
    } catch {
      return false;
    }
  });
  if (!shown) return null;
  return (
    <aside className="shopping-welcome" aria-label="Zo werkt de boodschappenlijst">
      <p>
        De lijst maakt zichzelf uit het weekmenu, met de vaste boodschappen erbij. Wat in de vaste
        voorraad staat, check je bij Even checken. Met het kruisje haal je weg wat je deze week niet
        nodig hebt.
      </p>
      {picnic ? (
        <p>
          <b>Naar Picnic</b> zet alles in één keer in jullie mandje. Heeft een regel nog geen
          product, dan kies je het met <b>Kies nu</b> bovenaan.
        </p>
      ) : (
        <p>
          Koppel Picnic in Mijn › Boodschappen, dan zet <b>Naar Picnic</b> alles in één keer in
          jullie mandje.
        </p>
      )}
      <button
        type="button"
        className="button small"
        onClick={() => {
          try {
            localStorage.setItem(welcomeKey, "1");
          } catch {
            // Without storage the card comes back next time.
          }
          setShown(false);
        }}
      >
        Begrepen
      </button>
    </aside>
  );
}
