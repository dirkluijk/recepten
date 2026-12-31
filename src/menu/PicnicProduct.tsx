import { Check, ChevronRight, Search } from "lucide-react";
import { useCallback, useEffect, useId, useState } from "react";
import { Link } from "react-router";
import { pantryKey } from "../../shared/shopping.ts";
import type {
  PicnicChoice,
  PicnicProduct,
  PicnicSearch,
  ShoppingLine,
} from "../../shared/types.ts";
import { iconProps } from "../components/icons.ts";
import { useSheetExit } from "../lib/motion.ts";
import {
  chooseProduct,
  fetchPicnicStatus,
  formatPrice,
  PicnicError,
  searchPicnic,
} from "./picnic.ts";

export interface PicnicChoices {
  /** Picnic is on and linked; otherwise the list shows nothing of Picnic. */
  linked: boolean;
  choiceFor: (line: ShoppingLine) => PicnicChoice | null;
  remember: (name: string, choice: PicnicChoice | null) => void;
}

/**
 * Whether the household's Picnic is linked, and the choices made on this page. The list brings
 * each line's product; a choice made here counts for every line of that name until the list
 * loads again.
 */
export function usePicnicChoices(): PicnicChoices {
  const [linked, setLinked] = useState(false);
  const [made, setMade] = useState<Map<string, PicnicChoice | null>>(new Map());

  useEffect(() => {
    let active = true;
    fetchPicnicStatus()
      .then((status) => {
        if (active && status?.enabled === true && status.state === "linked") setLinked(true);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const choiceFor = useCallback(
    (line: ShoppingLine) => {
      const key = pantryKey(line.name);
      return made.has(key) ? (made.get(key) ?? null) : (line.product ?? null);
    },
    [made],
  );
  const remember = useCallback((name: string, choice: PicnicChoice | null) => {
    setMade((current) => new Map(current).set(pantryKey(name), choice));
  }, []);

  return { linked, choiceFor, remember };
}

/** The "Picnic-product" part of a line's sheet: the remembered product, or a way to choose one. */
export function PicnicPart({
  choice,
  onChoose,
}: {
  choice: PicnicChoice | null;
  onChoose: () => void;
}) {
  const id = useId();
  return (
    <section className="picnic-part" aria-labelledby={id}>
      <h3 id={id}>Picnic-product</h3>
      {choice ? (
        <button
          type="button"
          className="picnic-choice"
          aria-label="Wijzig product"
          onClick={onChoose}
        >
          <span className="picnic-choice-text">
            <span>{choice.name}</span>
            <small>{choice.quantity}</small>
          </span>
          <ChevronRight {...iconProps} size={18} aria-hidden="true" />
        </button>
      ) : (
        <button type="button" className="picnic-choose" onClick={onChoose}>
          Kies product
          <ChevronRight {...iconProps} size={18} aria-hidden="true" />
        </button>
      )}
    </section>
  );
}

type Found = "loading" | PicnicSearch | PicnicError;

/** Choosing the Picnic product of a name: what was bought before first, then the search. */
export function ProductSheet({
  name,
  choice,
  online,
  onChosen,
  onClose,
  step,
}: {
  name: string;
  choice: PicnicChoice | null;
  online: boolean;
  /** When the sheet walks through several lines: where it is, and how to skip this one. */
  step?: { index: number; total: number; onSkip: () => void } | undefined;
  /** The saved choice, and the product as the search showed it (with its price and photo). */
  onChosen: (choice: PicnicChoice | null, product: PicnicProduct | null) => void;
  onClose: () => void;
}) {
  const [layerRef, close] = useSheetExit(onClose);
  const titleId = useId();
  const [query, setQuery] = useState(
    name
      .replace(/\([^)]*\)/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  );
  const [found, setFound] = useState<Found>("loading");
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  useEffect(() => {
    const text = query.trim();
    if (!text) return;
    let active = true;
    setFound("loading");
    // Wait for a pause in typing before asking Picnic.
    const timer = setTimeout(() => {
      searchPicnic(text)
        .then((result) => active && setFound(result))
        .catch(
          (error: unknown) =>
            active &&
            setFound(
              error instanceof PicnicError ? error : new PicnicError("Picnic doet het nu niet."),
            ),
        );
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  const save = async (product: PicnicProduct | null) => {
    setSaving(true);
    setFailed(null);
    try {
      onChosen(await chooseProduct(name, product), product);
    } catch (error) {
      setFailed(error instanceof Error ? error.message : "Picnic doet het nu niet.");
      setSaving(false);
    }
  };

  const list = (title: string, products: PicnicProduct[]) =>
    products.length > 0 && (
      <ProductList
        title={title}
        products={products}
        chosen={choice?.productId ?? null}
        disabled={saving || !online}
        onPick={(product) => void save(product)}
      />
    );

  return (
    <div className="sheet-layer" ref={layerRef}>
      <button type="button" className="sheet-backdrop" aria-label="Sluit" onClick={close} />
      <div
        className="sheet product-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="product-sheet-head">
          <h2 id={titleId}>Kies product</h2>
          <p className="line-sheet-meta">
            {step && (
              <span className="product-step">
                {step.index + 1} van {step.total}
              </span>
            )}
            Voor {name}, elke week.
          </p>
          <label className="product-search">
            <Search {...iconProps} size={18} aria-hidden="true" />
            <input
              type="search"
              aria-label="Zoek bij Picnic"
              value={query}
              enterKeyHint="search"
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
        </div>
        <div className="product-sheet-body">
          {failed && <p className="picnic-note">{failed}</p>}
          {found === "loading" ? (
            <p className="picnic-wait">Zoeken bij Picnic…</p>
          ) : found instanceof PicnicError ? (
            <p className="picnic-note">
              {found.message}
              {found.unlinked && (
                <>
                  {" "}
                  <Link to="/beheer/boodschappen">Koppel opnieuw</Link>
                </>
              )}
            </p>
          ) : found.boughtBefore.length + found.results.length === 0 ? (
            <p className="picnic-wait">Niets gevonden. Probeer een ander woord.</p>
          ) : (
            <>
              {list("Eerder gekocht", found.boughtBefore)}
              {list("Zoekresultaten", found.results)}
            </>
          )}
        </div>
        {(choice || step) && (
          <div className="product-sheet-foot">
            {choice && (
              <button
                type="button"
                className="button small"
                disabled={saving || !online}
                onClick={() => void save(null)}
              >
                Wis keuze
              </button>
            )}
            {step && (
              <button type="button" className="button small" onClick={step.onSkip}>
                Overslaan
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function ProductList({
  title,
  products,
  chosen,
  disabled,
  onPick,
}: {
  title: string;
  products: PicnicProduct[];
  chosen: string | null;
  disabled: boolean;
  onPick: (product: PicnicProduct) => void;
}) {
  const id = useId();
  return (
    <section className="product-group" aria-labelledby={id}>
      <h3 id={id}>{title}</h3>
      <ul>
        {products.map((product) => (
          <li key={product.id}>
            <button
              type="button"
              className="product-row"
              aria-current={product.id === chosen || undefined}
              disabled={disabled || !product.available}
              onClick={() => onPick(product)}
            >
              <span className="product-image" aria-hidden="true">
                {product.imageUrl && <img src={product.imageUrl} alt="" loading="lazy" />}
              </span>
              <span className="product-text">
                <span className="product-name">{product.name}</span>
                <small>
                  {[product.quantity, product.available ? product.unitPrice : "Niet leverbaar"]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </span>
              <span className="product-price">{formatPrice(product.price)}</span>
              {product.id === chosen && (
                <Check {...iconProps} size={18} className="product-chosen" aria-label="Gekozen" />
              )}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
