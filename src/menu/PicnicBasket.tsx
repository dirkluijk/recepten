import { Check, ExternalLink, Minus, Plus, RotateCcw, X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { BasketLine, BasketProduct, CartResult } from "../../shared/types.ts";
import { iconProps } from "../components/icons.ts";
import { useSheetExit } from "../lib/motion.ts";
import { ProductSheet } from "./PicnicProduct.tsx";
import { addToCart, fetchBasket, formatPrice, picnicCartUrl, resolveBasket } from "./picnic.ts";

// The Picnic proposal (TASK-97): the week's open lines with a product each, to put in the
// household's Picnic basket with one button. Nothing is ordered; that stays in the Picnic app.

interface Row {
  line: BasketLine;
  on: boolean;
}

type Stage =
  | { kind: "loading" }
  | { kind: "ready" }
  | { kind: "adding" }
  | { kind: "done"; added: number; failed: string[]; unsure: string[]; running: string[] }
  | { kind: "failed"; message: string };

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
  onCopy,
  onClose,
}: {
  week: string;
  /** Lines ticked off on this phone: already bought, so off by default. */
  ticked: Set<string>;
  onCopy: () => void;
  /** Closes the sheet; `changed` when something went into the basket. */
  onClose: (changed: boolean) => void;
}) {
  const changed = useRef(false);
  const [layerRef, close] = useSheetExit(() => onClose(changed.current));
  const titleId = useId();
  const [rows, setRows] = useState<Row[]>([]);
  const [inCart, setInCart] = useState(0);
  const [busy, setBusy] = useState(0);
  // Lines an earlier try may have put in the basket: only added again on purpose.
  const [unsure, setUnsure] = useState<BasketLine[]>([]);
  const [stage, setStage] = useState<Stage>({ kind: "loading" });
  const [choosing, setChoosing] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && choosing === null && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close, choosing]);

  const place = useCallback(
    (lines: BasketLine[]) =>
      setRows((current) =>
        current.map((row) => {
          const line = lines.find((other) => other.key === row.line.key);
          if (!line) return row;
          return { line, on: line.product !== null && !ticked.has(line.key) };
        }),
      ),
    [ticked],
  );

  const load = useCallback(async () => {
    setStage({ kind: "loading" });
    try {
      const { lines } = await fetchBasket(week);
      const state = (line: BasketLine) => line.cart ?? (line.inCart ? "added" : null);
      const open = lines.filter((line) => state(line) === null);
      setInCart(lines.filter((line) => state(line) === "added").length);
      setBusy(lines.filter((line) => state(line) === "adding").length);
      setUnsure(lines.filter((line) => state(line) === "uncertain" && line.product));
      setRows(open.map((line) => ({ line, on: line.product !== null && !ticked.has(line.key) })));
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

  const update = (key: string, patch: (row: Row) => Row) =>
    setRows((current) => current.map((row) => (row.line.key === key ? patch(row) : row)));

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
    const status = new Map(results.map((result) => [result.key, result.status]));
    const unsure = items.filter((row) => status.get(row.line.key) === "uncertain");
    const running = items.filter((row) => status.get(row.line.key) === "adding");
    const failed = items.filter((row) => {
      const result = status.get(row.line.key);
      return result === undefined || result === "failed";
    });
    // What is left keeps its row on, for 'Probeer opnieuw' or 'Toch toevoegen'.
    const left = new Set([...unsure, ...failed].map((row) => row.line.key));
    setRows((current) => current.map((row) => ({ ...row, on: left.has(row.line.key) })));
    setStage({
      kind: "done",
      added,
      failed: failed.map((row) => row.line.name),
      unsure: unsure.map((row) => row.line.name),
      running: running.map((row) => row.line.name),
    });
  };

  const lookUp = async (line: BasketLine) => {
    update(line.key, (current) => ({ ...current, on: true }));
    try {
      const found = (await resolveBasket(week, [line.key])).lines;
      setRows((current) =>
        current.map((row) => {
          const next = found.find((other) => other.key === row.line.key);
          return next ? { line: next, on: next.product !== null } : row;
        }),
      );
    } catch {
      update(line.key, (current) => ({ on: false, line: { ...current.line, source: "none" } }));
    }
  };

  const choosingRow = rows.find((row) => row.line.key === choosing);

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
                      (row) => row.on && row.line.product && stage.failed.includes(row.line.name),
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
                      (row) => row.on && row.line.product && stage.unsure.includes(row.line.name),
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
              onClick={() => (rows.length > 0 ? void add(chosen) : void load())}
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
                  {together(unsure.map((line) => line.name))} al in je mandje.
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
                    onClick={() =>
                      void add(
                        unsure.map((line) => ({ line, on: true })),
                        true,
                      )
                    }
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
                  key={row.line.key}
                  row={row}
                  onToggle={() =>
                    update(row.line.key, (current) => ({ ...current, on: !current.on }))
                  }
                  onCount={(count) =>
                    update(row.line.key, (current) => ({
                      ...current,
                      line: { ...current.line, count },
                    }))
                  }
                  onSwap={() => setChoosing(row.line.key)}
                  ticked={ticked.has(row.line.key)}
                  onLookUp={() => void lookUp(row.line)}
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
              <button
                type="button"
                className="button primary"
                disabled={chosen.length === 0 || stage.kind !== "ready"}
                onClick={() => void add(chosen)}
              >
                {stage.kind === "adding" ? "Toevoegen…" : `Voeg ${chosen.length} toe`}
              </button>
            </div>
          </>
        )}
      </div>
      {choosingRow && (
        <ProductSheet
          name={choosingRow.line.name}
          choice={null}
          online
          onChosen={(_choice, product) => {
            update(choosingRow.line.key, (current) => ({
              on: product !== null,
              line: {
                ...current.line,
                source: product ? "chosen" : "none",
                product: product
                  ? {
                      id: product.id,
                      name: product.name,
                      brand: product.brand,
                      quantity: product.quantity,
                      price: product.price,
                      imageUrl: product.imageUrl,
                      available: product.available,
                    }
                  : null,
              },
            }));
            setChoosing(null);
          }}
          onClose={() => setChoosing(null)}
        />
      )}
    </div>
  );
}

function BasketRow({
  row,
  ticked,
  onToggle,
  onCount,
  onSwap,
  onLookUp,
}: {
  row: Row;
  ticked: boolean;
  onToggle: () => void;
  onCount: (count: number) => void;
  onSwap: () => void;
  onLookUp: () => void;
}) {
  const { line, on } = row;
  const product: BasketProduct | null = line.product;
  const pending = line.source === "pending";
  return (
    <li
      className="basket-row"
      aria-label={line.name}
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
            <small>
              {line.source === "guess" && <span className="basket-guess">Gok</span>}
              {[
                line.source === "guess" ? `voor ${line.name}` : null,
                product.quantity,
                product.price !== null ? formatPrice(product.price) : null,
                product.available === false ? "niet leverbaar" : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </small>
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
        <span className="basket-count">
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
          aria-label={on ? `Laat ${line.name} weg` : `Neem ${line.name} mee`}
          onClick={onToggle}
        >
          {on ? <X {...iconProps} size={16} /> : <RotateCcw {...iconProps} size={16} />}
        </button>
      )}
    </li>
  );
}
