import { Check, ExternalLink, Minus, Plus, RotateCcw, X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { BasketItem, BasketLine, BasketProduct, CartResult } from "../../shared/types.ts";
import { iconProps } from "../components/icons.ts";
import { formatAmount } from "../lib/amount.ts";
import { useBackClose } from "../lib/backClose.ts";
import { useSheetExit } from "../lib/motion.ts";
import { ProductSheet } from "./PicnicProduct.tsx";
import {
  addToCart,
  fetchBasket,
  fetchCartCount,
  formatPrice,
  picnicCartUrl,
  replaceAppItems,
  resolveBasket,
} from "./picnic.ts";

// The Picnic proposal (TASK-97): the week's open lines with a product each, to put in the
// household's Picnic basket with one button. Nothing is ordered; that stays in the Picnic app.

/**
 * One product to add: a line with one product, or one of the products of a line (TASK-101), whose
 * `line` then carries that product and its packs.
 */
interface Row {
  id: string;
  line: BasketLine;
  on: boolean;
  /** How many products its line has. */
  parts: number;
  /** Packs or the cross were changed by hand: a late answer keeps those (TASK-106). */
  edited?: boolean;
  /** Chosen anew with Wissel: only the answer asked for after the swap replaces it. */
  swapped?: boolean;
  /** TASK-113: the grams a line in grams needs, when its pieces of unknown weight need a look. */
  check?: number | null | undefined;
  /** The pieces were set by hand, which is the look. */
  counted?: boolean;
}

/** "vast + 4 voor Pannenkoeken": a fixed grocery that recipes need too (TASK-103). */
const needsLabel = (line: BasketLine) =>
  line.needs && line.needs.length > 0
    ? `vast + ${line.needs
        .map((need) =>
          [
            need.amount ? formatAmount(need.amount, need.unit) : null,
            need.unit,
            `voor ${need.recipes.map((recipe) => recipe.title).join(", ")}`,
          ]
            .filter(Boolean)
            .join(" "),
        )
        .join(" + ")}`
    : null;

const rowLabel = (row: Row) =>
  row.parts > 1 ? (row.line.product?.name ?? row.line.name) : row.line.name;

type CartPart = BasketItem["cart"];

/** The products of a line with where each stands with the basket. */
function itemsOf(line: BasketLine): BasketItem[] {
  if (line.items && line.items.length > 0) {
    return line.items.map((item) => ({ ...item, cart: item.cart ?? null }));
  }
  if (!line.product) return [];
  return [
    { product: line.product, count: line.count, cart: line.cart ?? (line.inCart ? "added" : null) },
  ];
}

/** The grams to show for pieces the app could not count (TASK-113), else undefined. */
const needsLook = (item: BasketItem | undefined) =>
  item?.needsCount ? (item.weight?.needGrams ?? null) : undefined;

/** Where a line without products stands, from the line itself. */
const lineState = (line: BasketLine): CartPart => line.cart ?? (line.inCart ? "added" : null);

/**
 * The rows of a line: one per product, or one for a line with one product or none. `which` picks
 * the products still to add, or the ones an earlier try may have put in the basket.
 */
function expand(line: BasketLine, on: boolean, which: "open" | "uncertain" = "open"): Row[] {
  const all = itemsOf(line);
  const wanted = (cart: CartPart) => (which === "open" ? cart === null : cart === "uncertain");
  if (all.length === 0) {
    return wanted(lineState(line)) && which === "open"
      ? [{ id: line.key, line, on: false, parts: 1 }]
      : [];
  }
  const items = all.filter((item) => wanted(item.cart));
  if (all.length === 1) {
    return items.length > 0 ? [{ id: line.key, line, on, parts: 1, check: needsLook(all[0]) }] : [];
  }
  return items.map((item) => ({
    id: `${line.key}|${item.product.id}`,
    line: { ...line, product: item.product, count: item.count },
    on,
    parts: all.length,
    check: needsLook(item),
  }));
}

/**
 * Replaces the rows of the given lines, in place. A late answer keeps what was changed by hand
 * (packs, the cross) and leaves a line chosen anew with Wissel alone; `fresh` replaces it all.
 */
function replaceLines(
  rows: Row[],
  lines: BasketLine[],
  on: (line: BasketLine) => boolean,
  fresh = false,
): Row[] {
  return rows.flatMap((row, index) => {
    const line = lines.find((other) => other.key === row.line.key);
    if (!line) return [row];
    // Only the first row of a line is replaced by all of the line's new rows.
    const first = rows.findIndex((other) => other.line.key === row.line.key) === index;
    if (!first) return [];
    const old = rows.filter((other) => other.line.key === line.key);
    if (!fresh && old.some((other) => other.swapped)) return old;
    return expand(line, on(line)).map((next) => {
      const before = old.find((other) => other.id === next.id);
      if (fresh || !before?.edited) return next;
      return {
        ...next,
        on: before.on,
        edited: true,
        ...(before.counted ? { counted: true } : {}),
        line: { ...next.line, count: before.line.count },
      };
    });
  });
}

type Stage =
  | { kind: "loading" }
  | { kind: "ready" }
  | { kind: "adding" }
  | { kind: "done"; added: number; failed: string[]; unsure: string[]; running: string[] }
  | { kind: "failed"; message: string; replacing?: boolean };

const plural = (count: number, one: string, more: string) => (count === 1 ? one : more);

/** "witte kool en bosui", "a, b en c" */
const together = (names: string[]) =>
  names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} en ${names.at(-1)}`;

const chunks = <T,>(items: T[], size: number) =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, index * size + size),
  );

export function BasketSheet({
  week,
  ticked,
  sources = new Map(),
  onCopy,
  onClose,
}: {
  week: string;
  /** "voor Gyros › Tzatziki" per line key, as on the list. */
  sources?: Map<string, string>;
  /** Lines ticked off on this phone: already bought, so off by default. */
  ticked: Set<string>;
  onCopy: () => void;
  /** Closes the sheet; `changed` when something went into the basket. */
  onClose: (changed: boolean) => void;
}) {
  const changed = useRef(false);
  const [layerRef, close] = useSheetExit(() => onClose(changed.current));
  useBackClose(close);
  const titleId = useId();
  const [rows, setRows] = useState<Row[]>([]);
  const [inCart, setInCart] = useState(0);
  const [busy, setBusy] = useState(0);
  // Lines an earlier try may have put in the basket: only added again on purpose.
  const [unsure, setUnsure] = useState<Row[]>([]);
  const [stage, setStage] = useState<Stage>({ kind: "loading" });
  const [choosing, setChoosing] = useState<string | null>(null);
  // TASK-110: a basket with products in it first asks: add to it, or replace what the app added.
  const [asking, setAsking] = useState<{ total: number; fromApp: number } | null>(null);
  // TASK-113: before adding, a short look at pieces the app could not count.
  const [checking, setChecking] = useState(false);
  useBackClose(() => setAsking(null), asking !== null);
  useBackClose(() => setChecking(false), checking);

  useEffect(() => {
    // Escape closes the open dialog first, then the sheet.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || choosing !== null) return;
      if (asking) setAsking(null);
      else if (checking) setChecking(false);
      else close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close, choosing, asking, checking]);

  const place = useCallback(
    (lines: BasketLine[], fresh = false) =>
      setRows((current) =>
        replaceLines(
          current,
          lines,
          (line) => line.product !== null && !ticked.has(line.key),
          fresh,
        ),
      ),
    [ticked],
  );

  const load = useCallback(async () => {
    setStage({ kind: "loading" });
    try {
      const { lines } = await fetchBasket(week);
      // Per product of a line: in the basket, being added, maybe added, or still to add.
      const parts = (line: BasketLine) => {
        const items = itemsOf(line);
        return items.length > 0 ? items.map((item) => item.cart) : [lineState(line)];
      };
      setInCart(lines.filter((line) => parts(line).every((cart) => cart === "added")).length);
      setBusy(lines.filter((line) => parts(line).some((cart) => cart === "adding")).length);
      setUnsure(lines.flatMap((line) => expand(line, true, "uncertain")));
      const rowsNow = lines.flatMap((line) => expand(line, !ticked.has(line.key)));
      setRows(rowsNow);
      const open = lines.filter((line) => rowsNow.some((row) => row.line.key === line.key));
      setStage({ kind: "ready" });
      // Picnic is asked a few lines at a time; the rest show 'Zoeken' meanwhile.
      // Lines ticked off on this phone are not looked up unless someone takes them along.
      const waiting = open
        .filter(
          (line) =>
            (line.source === "pending" || line.source === "chosen") && !ticked.has(line.key),
        )
        .map((line) => line.key);
      for (const keys of chunks(waiting, 3)) {
        try {
          place((await resolveBasket(week, keys)).lines);
        } catch {
          place(
            keys.map((key) => ({
              ...(open.find((line) => line.key === key) as BasketLine),
              source: "none",
            })),
          );
        }
      }
    } catch (error) {
      setStage({
        kind: "failed",
        message: error instanceof Error ? error.message : "Picnic doet het nu niet.",
      });
    }
  }, [week, ticked, place]);

  // Once on opening; a retry calls load itself.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    void load();
  }, [load]);

  const chosen = rows.filter((row) => row.on && row.line.product);
  const total = chosen.reduce(
    (sum, row) => sum + (row.line.product?.price ?? 0) * row.line.count,
    0,
  );
  const roughly = chosen.some((row) => row.line.product?.price === null);
  const uncounted = chosen.filter((row) => row.check !== undefined && !row.counted);
  // TASK-117: Picnic refuses an add with a product it cannot deliver; swap it or leave it out.
  const blocked = chosen.filter((row) => row.line.product?.available === false);

  const update = (id: string, patch: (row: Row) => Row) =>
    setRows((current) => current.map((row) => (row.id === id ? patch(row) : row)));

  const start = async () => {
    setStage({ kind: "adding" });
    const basket = await fetchCartCount().catch(() => null);
    if (!basket || !(basket.total > 0)) return add(chosen);
    setStage({ kind: "ready" });
    setAsking(basket);
  };

  const replace = async () => {
    setAsking(null);
    setStage({ kind: "adding" });
    try {
      const { results } = await replaceAppItems();
      if (results.some((result) => result.status !== "removed")) {
        setStage({
          kind: "failed",
          message:
            "Niet alles wat de app eerder toevoegde kon uit je mandje. Kijk in Picnic voor je verder gaat.",
          replacing: true,
        });
        return;
      }
    } catch (error) {
      setStage({
        kind: "failed",
        message: error instanceof Error ? error.message : "Picnic doet het nu niet.",
        replacing: true,
      });
      return;
    }
    await add(chosen);
  };

  const add = async (items: Row[], force = false) => {
    setStage({ kind: "adding" });
    const results: CartResult[] = [];
    let failure: string | null = null;
    for (const part of chunks(items, 10)) {
      try {
        const answer = await addToCart(
          week,
          part.map((row) => ({
            key: row.line.key,
            productId: row.line.product?.id ?? "",
            count: row.line.count,
            ...(force ? { force: true } : {}),
          })),
        );
        results.push(...answer.results);
      } catch (error) {
        failure = error instanceof Error ? error.message : "Picnic doet het nu niet.";
        break;
      }
    }
    const added = results.filter(
      (result) => result.status === "added" || result.status === "already",
    ).length;
    if (added === 0 && failure) {
      setStage({ kind: "failed", message: failure });
      return;
    }
    changed.current = changed.current || added > 0;
    // A result names its product when a line has more (TASK-101).
    const status = new Map(
      results.map((result) => [
        result.productId ? `${result.key}|${result.productId}` : result.key,
        result.status,
      ]),
    );
    const of = (row: Row) =>
      status.get(`${row.line.key}|${row.line.product?.id}`) ?? status.get(row.line.key);
    const unsure = items.filter((row) => of(row) === "uncertain");
    const running = items.filter((row) => of(row) === "adding");
    const failed = items.filter((row) => {
      const result = of(row);
      return result === undefined || result === "failed";
    });
    // What is left keeps its row on, for 'Probeer opnieuw' or 'Toch toevoegen'.
    const left = new Set([...unsure, ...failed].map((row) => row.id));
    setRows((current) => current.map((row) => ({ ...row, on: left.has(row.id) })));
    // What went in leaves the Onzeker block too.
    const done = new Set(
      items
        .filter((row) => {
          const result = of(row);
          return result === "added" || result === "already";
        })
        .map((row) => row.id),
    );
    setUnsure((current) => current.filter((row) => !done.has(row.id)));
    setStage({
      kind: "done",
      added,
      failed: failed.map(rowLabel),
      unsure: unsure.map(rowLabel),
      running: running.map(rowLabel),
    });
  };

  const lookUp = async (row: Row) => {
    update(row.id, (current) => ({ ...current, on: true }));
    try {
      const found = (await resolveBasket(week, [row.line.key])).lines;
      setRows((current) => replaceLines(current, found, (line) => line.product !== null, true));
    } catch {
      update(row.id, (current) => ({
        ...current,
        on: false,
        line: { ...current.line, source: "none" },
      }));
    }
  };

  const choosingRow = rows.find((row) => row.id === choosing);

  return (
    <div className="sheet-layer" ref={layerRef}>
      <button type="button" className="sheet-backdrop" aria-label="Sluit" onClick={close} />
      <div className="sheet basket-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        {stage.kind === "done" ? (
          <div className="basket-result">
            <span
              className="basket-ring"
              data-partial={
                stage.failed.length + stage.unsure.length + stage.running.length > 0 || undefined
              }
            >
              <Check {...iconProps} size={28} strokeWidth={2.6} aria-hidden="true" />
            </span>
            <h2 id={titleId}>
              {stage.failed.length + stage.unsure.length + stage.running.length === 0
                ? `${stage.added} ${plural(stage.added, "product", "producten")} in je mandje`
                : `${stage.added} van ${stage.added + stage.failed.length + stage.unsure.length + stage.running.length} in je mandje`}
            </h2>
            {stage.failed.length + stage.unsure.length + stage.running.length === 0 && (
              <p>Bestellen en betalen doe je in Picnic.</p>
            )}
            {stage.failed.length > 0 && (
              <p>{`${together(stage.failed)} ${plural(stage.failed.length, "lukte", "lukten")} niet.`}</p>
            )}
            {stage.running.length > 0 && (
              <p>
                {`${together(stage.running)} ${plural(stage.running.length, "wordt", "worden")} nu al toegevoegd. Kijk zo nog eens.`}
              </p>
            )}
            {stage.unsure.length > 0 && (
              <p>
                {`Misschien ${plural(stage.unsure.length, "staat", "staan")} ${together(stage.unsure)} al in je mandje. Kijk in Picnic of voeg het toch toe.`}
              </p>
            )}
            <a className="button primary" href={picnicCartUrl} target="_blank" rel="noreferrer">
              Open Picnic
              <ExternalLink {...iconProps} size={16} aria-hidden="true" />
            </a>
            {stage.failed.length > 0 && (
              <button
                type="button"
                className="button"
                onClick={() =>
                  void add(
                    rows.filter(
                      (row) => row.on && row.line.product && stage.failed.includes(rowLabel(row)),
                    ),
                  )
                }
              >
                Probeer opnieuw
              </button>
            )}
            {stage.unsure.length > 0 && (
              <button
                type="button"
                className="button"
                onClick={() =>
                  void add(
                    rows.filter(
                      (row) => row.on && row.line.product && stage.unsure.includes(rowLabel(row)),
                    ),
                    true,
                  )
                }
              >
                Toch toevoegen
              </button>
            )}
            <button type="button" className="button" onClick={close}>
              Klaar
            </button>
          </div>
        ) : stage.kind === "failed" ? (
          <div className="basket-result">
            <h2 id={titleId}>Picnic doet het nu niet</h2>
            <p className="picnic-note">
              {stage.message === "Picnic doet het nu niet." ? "" : `${stage.message} `}
              Er is niets aan je mandje toegevoegd.
            </p>
            <button
              type="button"
              className="button primary"
              onClick={() =>
                // After a half-done Vervang: look at the basket again instead of adding blindly.
                stage.replacing ? void start() : rows.length > 0 ? void add(chosen) : void load()
              }
            >
              Probeer opnieuw
            </button>
            <button type="button" className="button" onClick={onCopy}>
              Kopieer lijst
            </button>
          </div>
        ) : (
          <>
            <div className="basket-head">
              <h2 id={titleId}>
                {stage.kind === "loading"
                  ? "Naar Picnic"
                  : `Deze ${chosen.length} ${plural(chosen.length, "product", "producten")} toevoegen aan je volgende bestelling?`}
              </h2>
              <p className="line-sheet-meta">Haal weg wat niet hoeft.</p>
            </div>
            {unsure.length > 0 && (
              <section className="basket-unsure" aria-labelledby={`${titleId}-unsure`}>
                <h3 id={`${titleId}-unsure`}>Onzeker</h3>
                <p>
                  Misschien {plural(unsure.length, "staat", "staan")}{" "}
                  {together(unsure.map(rowLabel))} al in je mandje.
                </p>
                <div className="basket-unsure-actions">
                  <a className="button small" href={picnicCartUrl} target="_blank" rel="noreferrer">
                    Kijk in Picnic
                    <ExternalLink {...iconProps} size={14} aria-hidden="true" />
                  </a>
                  <button
                    type="button"
                    className="button small"
                    disabled={stage.kind !== "ready"}
                    onClick={() => void add(unsure, true)}
                  >
                    Toch toevoegen
                  </button>
                </div>
              </section>
            )}
            <ul className="basket-list">
              {stage.kind === "loading" && <li className="picnic-wait">Lijst ophalen…</li>}
              {rows.map((row) => (
                <BasketRow
                  key={row.id}
                  row={row}
                  onToggle={() =>
                    update(row.id, (current) => ({ ...current, on: !current.on, edited: true }))
                  }
                  onCount={(count) =>
                    update(row.id, (current) => ({
                      ...current,
                      edited: true,
                      counted: true,
                      line: { ...current.line, count },
                    }))
                  }
                  onSwap={() => setChoosing(row.id)}
                  ticked={ticked.has(row.line.key)}
                  source={sources.get(row.line.key) ?? null}
                  onLookUp={() => void lookUp(row)}
                />
              ))}
            </ul>
            <div className="basket-foot">
              {busy > 0 && (
                <p className="basket-note">
                  {busy} {plural(busy, "regel wordt", "regels worden")} nu toegevoegd.
                </p>
              )}
              {inCart > 0 && (
                <p className="basket-note">
                  {inCart} {plural(inCart, "regel staat", "regels staan")} al in je mandje.
                </p>
              )}
              {chosen.length > 0 && (
                <p className="basket-total">
                  {roughly ? "Ongeveer " : ""}
                  {formatPrice(total)}
                </p>
              )}
              {blocked.length > 0 && (
                <p className="basket-blocked" role="status">
                  Wissel of laat weg wat niet leverbaar is.
                </p>
              )}
              <button
                type="button"
                className="button primary"
                disabled={chosen.length === 0 || blocked.length > 0 || stage.kind !== "ready"}
                onClick={() => (uncounted.length > 0 ? setChecking(true) : void start())}
              >
                {stage.kind === "adding" ? "Toevoegen…" : `Voeg ${chosen.length} toe`}
              </button>
            </div>
          </>
        )}
      </div>
      {checking && (
        <div className="dialog-layer">
          <button
            type="button"
            className="sheet-backdrop"
            aria-label="Terug"
            onClick={() => setChecking(false)}
          />
          <div
            className="dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="basket-pieces"
          >
            <h2 id="basket-pieces">Klopt het aantal stuks?</h2>
            <p>
              Bij {together(uncounted.map((row) => row.line.name))} weet de app niet hoeveel stuks
              het is.
            </p>
            <div className="dialog-actions">
              <button type="button" className="button" onClick={() => setChecking(false)}>
                Terug
              </button>
              <button
                type="button"
                className="button primary"
                onClick={() => {
                  setChecking(false);
                  void start();
                }}
              >
                Voeg toe
              </button>
            </div>
          </div>
        </div>
      )}
      {asking && (
        <div className="dialog-layer">
          <button
            type="button"
            className="sheet-backdrop"
            aria-label="Annuleer"
            onClick={() => setAsking(null)}
          />
          <div
            className="dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="basket-full"
          >
            <h2 id="basket-full">
              Er {plural(asking.total, "ligt al 1 product", `liggen al ${asking.total} producten`)}{" "}
              in jullie mandje
            </h2>
            <p>
              {asking.fromApp > 0
                ? "Wat je zelf in Picnic toevoegde blijft altijd staan."
                : "Wat er al in het mandje lag, blijft staan."}
            </p>
            {asking.fromApp > 0 ? (
              // Three choices do not fit side by side on a phone: the main one on top.
              <div className="dialog-actions dialog-actions-stacked">
                <button
                  type="button"
                  className="button primary"
                  onClick={() => {
                    setAsking(null);
                    void add(chosen);
                  }}
                >
                  Voeg toe
                </button>
                <button type="button" className="button" onClick={() => void replace()}>
                  Vervang wat de app eerder toevoegde
                </button>
                <button type="button" className="text-button" onClick={() => setAsking(null)}>
                  Annuleer
                </button>
              </div>
            ) : (
              <div className="dialog-actions">
                <button type="button" className="button" onClick={() => setAsking(null)}>
                  Annuleer
                </button>
                <button
                  type="button"
                  className="button primary"
                  onClick={() => {
                    setAsking(null);
                    void add(chosen);
                  }}
                >
                  Voeg toe
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      {choosingRow && (
        <ProductSheet
          name={choosingRow.line.name}
          choice={null}
          online
          onChosen={(choice, product, seen) => {
            // The chosen products replace every row of that line, with prices from the search.
            const chosenProducts =
              choice?.products ?? (product ? [{ ...product, count: null }] : []);
            const items = chosenProducts.map((picked) => {
              const known = seen.get(picked.id);
              return {
                product: {
                  id: picked.id,
                  name: picked.name,
                  brand: picked.brand,
                  quantity: picked.quantity,
                  price: known?.price ?? null,
                  imageUrl: known?.imageUrl ?? null,
                  available: known?.available ?? null,
                },
                count: picked.count ?? (chosenProducts.length > 1 ? 1 : choosingRow.line.count),
                cart: null,
              };
            });
            const line: BasketLine = {
              ...choosingRow.line,
              source: items.length > 0 ? "chosen" : "none",
              product: items[0]?.product ?? null,
              count: items[0]?.count ?? choosingRow.line.count,
              items,
            };
            setRows((current) =>
              replaceLines(current, [line], () => items.length > 0, true).map((row) =>
                row.line.key === line.key ? { ...row, swapped: true } : row,
              ),
            );
            setChoosing(null);
            // The packs follow the new product's pack size: the server works them out again.
            if (items.length > 0) {
              void resolveBasket(week, [line.key])
                .then(({ lines }) => place(lines, true))
                .catch(() => undefined);
            }
          }}
          onClose={() => setChoosing(null)}
        />
      )}
    </div>
  );
}

function BasketRow({
  row,
  source,
  ticked,
  onToggle,
  onCount,
  onSwap,
  onLookUp,
}: {
  row: Row;
  source: string | null;
  ticked: boolean;
  onToggle: () => void;
  onCount: (count: number) => void;
  onSwap: () => void;
  onLookUp: () => void;
}) {
  const { line, on } = row;
  const product: BasketProduct | null = line.product;
  const pending = line.source === "pending";
  const check = on && row.check !== undefined && !row.counted;
  return (
    <li
      className="basket-row"
      aria-label={rowLabel(row)}
      data-off={(!on && product !== null) || undefined}
    >
      <span className="product-image" aria-hidden="true">
        {product?.imageUrl && <img src={product.imageUrl} alt="" loading="lazy" />}
      </span>
      <span className="basket-text">
        {pending && ticked && !on ? (
          <>
            <span className="product-name">{line.name}</span>
            <small>Al afgevinkt</small>
            <button
              type="button"
              className="basket-swap"
              aria-label={`Neem ${line.name} mee`}
              onClick={onLookUp}
            >
              Toch mee
            </button>
          </>
        ) : pending ? (
          <span className="basket-wait">{line.name} · zoeken…</span>
        ) : product ? (
          <>
            <span className="product-name">{product.name}</span>
            {product.available === false && (
              <span className="unavailable-badge">Niet leverbaar</span>
            )}
            <small>
              {line.source === "guess" && <span className="basket-guess">Gok</span>}
              {[
                line.source === "guess" || row.parts > 1 ? `voor ${line.name}` : null,
                source,
                needsLabel(line),
                product.quantity,
                product.price !== null ? formatPrice(product.price) : null,
                line.capped ? "max. 99" : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </small>
            {check && (
              <small className="basket-pieces">
                {typeof row.check === "number"
                  ? `${formatAmount({ min: row.check, max: null }, "g")} g`
                  : line.amount
                    ? `${formatAmount(line.amount, line.unit)} ${line.unit ?? ""}`.trim()
                    : line.name}{" "}
                → ? stuks · controleer aantal
              </small>
            )}
            <button
              type="button"
              className="basket-swap"
              aria-label={`Wissel ${line.name}`}
              onClick={onSwap}
            >
              Wissel
            </button>
          </>
        ) : (
          <>
            <span className="product-name">{line.name}</span>
            <button
              type="button"
              className="basket-swap"
              aria-label={`Kies product voor ${line.name}`}
              onClick={onSwap}
            >
              Kies product
            </button>
          </>
        )}
      </span>
      {product && on && (
        <span className="basket-count" data-check={check || undefined}>
          <button
            type="button"
            aria-label="Een minder"
            disabled={line.count <= 1}
            onClick={() => onCount(line.count - 1)}
          >
            <Minus {...iconProps} size={14} />
          </button>
          <span aria-live="polite">{line.count}</span>
          <button
            type="button"
            aria-label="Een meer"
            disabled={line.count >= 99}
            onClick={() => onCount(line.count + 1)}
          >
            <Plus {...iconProps} size={14} />
          </button>
        </span>
      )}
      {product && (
        <button
          type="button"
          className="icon-button basket-toggle"
          aria-label={on ? `Laat ${rowLabel(row)} weg` : `Neem ${rowLabel(row)} mee`}
          onClick={onToggle}
        >
          {on ? <X {...iconProps} size={16} /> : <RotateCcw {...iconProps} size={16} />}
        </button>
      )}
    </li>
  );
}
