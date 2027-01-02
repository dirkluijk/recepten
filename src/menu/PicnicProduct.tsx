import { Check, ChevronRight, Minus, Plus, Search, X } from "lucide-react";
import { useCallback, useEffect, useId, useState } from "react";
import { Link } from "react-router";
import { pantryKey } from "../../shared/shopping.ts";
import type {
  PicnicChoice,
  PicnicChoiceProduct,
  PicnicProduct,
  PicnicSearch,
  ShoppingLine,
} from "../../shared/types.ts";
import { iconProps } from "../components/icons.ts";
import { useBackClose } from "../lib/backClose.ts";
import { useSheetExit } from "../lib/motion.ts";
import {
  chooseProducts,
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
          <ProductThumbs choice={choice} size={46} />
          <span className="picnic-choice-text">
            <span>{choiceTitle(choice)}</span>
            <small>{withPiece(choice)}</small>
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

/**
 * A tiny photo of a chosen product, or of the first two of a set as a small stack (TASK-105);
 * nothing without photos. Picnic's photos are cut out on white, so they sit on a white tile.
 */
export function ProductThumbs({ choice, size }: { choice: PicnicChoice; size: number }) {
  const urls = (choice.products ?? [])
    .map((product) => product.imageUrl)
    .filter((url): url is string => Boolean(url))
    .slice(0, 2);
  if (urls.length === 0) return null;
  return (
    <span
      className="shopping-thumbs"
      data-stack={urls.length > 1 || undefined}
      data-size={size > 30 ? "large" : undefined}
      aria-hidden="true"
    >
      {urls.map((url) => (
        <img
          key={url}
          src={url}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
        />
      ))}
    </span>
  );
}

/** "Picnic kokosmelk", or "2 producten" when more than one was chosen. */
export function choiceTitle(choice: PicnicChoice) {
  const count = choice.products?.length ?? 1;
  return count > 1 ? `${count} producten` : choice.name;
}

/** The pack, or the names of the products when there are more. */
export function choiceDetail(choice: PicnicChoice) {
  const products = choice.products ?? [];
  return products.length > 1 ? products.map((product) => product.name).join(", ") : choice.quantity;
}

/** "ca. 450 g per stuk" for one product sold per piece whose weight is known (TASK-113). */
function withPiece(choice: PicnicChoice) {
  const detail = choiceDetail(choice);
  const products = choice.products ?? [];
  const grams = products.length === 1 ? products[0]?.pieceGrams : null;
  if (typeof grams !== "number") return detail;
  const piece = `ca. ${grams} g per stuk`;
  return perPiece(detail) ? piece : `${detail} · ${piece}`;
}

/** A pack text that only says it is one piece, which the weight per piece then says too. */
const perPiece = (quantity: string) => /^(per stuk|1 stuk)$/i.test(quantity.trim());

type Found = "loading" | PicnicSearch | PicnicError;

/** The products of a remembered choice, also for one saved before TASK-101. */
export function choiceProducts(choice: PicnicChoice | null): PicnicChoiceProduct[] {
  if (!choice) return [];
  if (choice.products && choice.products.length > 0) return choice.products;
  return [
    {
      id: choice.productId,
      name: choice.name,
      brand: choice.brand,
      quantity: choice.quantity,
      count: null,
    },
  ];
}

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
  /**
   * The saved choice, and its first product as the search showed it (with its price and photo);
   * `seen` holds every product of the search, to look the others up.
   */
  onChosen: (
    choice: PicnicChoice | null,
    product: PicnicProduct | null,
    seen: Map<string, PicnicProduct>,
  ) => void;
  onClose: () => void;
}) {
  const [layerRef, close] = useSheetExit(onClose);
  useBackClose(close);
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
  // TASK-101: one or more products, each with its packs (null: worked out from the line).
  const [picked, setPicked] = useState<PicnicChoiceProduct[]>(() => choiceProducts(choice));
  const [seen] = useState(() => new Map<string, PicnicProduct>());
  // A tap replaces the one product; after 'Nog een product' a tap adds to the set.
  const [adding, setAdding] = useState(() => choiceProducts(choice).length > 1);
  // TASK-113: only a weight per piece set here is sent; otherwise the stored one stays.
  const [weighed, setWeighed] = useState<Set<string>>(() => new Set());
  const changed = JSON.stringify(picked) !== JSON.stringify(choiceProducts(choice));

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

  const save = async (products: PicnicChoiceProduct[]) => {
    setSaving(true);
    setFailed(null);
    try {
      const first = products[0] ? (seen.get(products[0].id) ?? null) : null;
      const sent = products.map(({ pieceGrams, ...product }) =>
        weighed.has(product.id) && pieceGrams !== undefined
          ? {
              ...product,
              pieceGrams:
                pieceGrams !== null && pieceGrams >= 1 && pieceGrams <= 5000
                  ? Math.round(pieceGrams)
                  : null,
            }
          : product,
      );
      onChosen(await chooseProducts(name, sent), first, seen);
    } catch (error) {
      setFailed(error instanceof Error ? error.message : "Picnic doet het nu niet.");
      setSaving(false);
    }
  };

  const toggle = (product: PicnicProduct) => {
    seen.set(product.id, product);
    const item: PicnicChoiceProduct = {
      id: product.id,
      name: product.name,
      brand: product.brand,
      quantity: product.quantity,
      count: null,
      ...(product.imageUrl ? { imageUrl: product.imageUrl } : {}),
    };
    setPicked((current) => {
      if (current.some((other) => other.id === product.id)) {
        return current.filter((other) => other.id !== product.id);
      }
      return adding ? [...current, item].slice(0, 10) : [item];
    });
  };

  const remove = (id: string) => {
    const rest = picked.filter((other) => other.id !== id);
    setPicked(rest);
    if (rest.length <= 1) setAdding(false);
  };

  const setPiece = (id: string, text: string) => {
    setWeighed((current) => new Set(current).add(id));
    setPicked((current) =>
      current.map((other) =>
        other.id === id ? { ...other, pieceGrams: text === "" ? null : Number(text) } : other,
      ),
    );
  };

  const setCount = (id: string, count: number | null) =>
    setPicked((current) => current.map((other) => (other.id === id ? { ...other, count } : other)));

  const list = (title: string, products: PicnicProduct[]) => {
    for (const product of products) seen.set(product.id, product);
    return (
      products.length > 0 && (
        <ProductList
          title={title}
          products={products}
          chosen={picked.map((product) => product.id)}
          disabled={saving || !online}
          onPick={toggle}
        />
      )
    );
  };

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
          {picked.length > 0 && (
            <section className="product-picked" aria-label="Gekozen">
              <ul>
                {picked.map((product) => (
                  <li key={product.id}>
                    <span className="product-text">
                      <span className="product-name">{product.name}</span>
                      {!(product.pieceGrams !== undefined && perPiece(product.quantity)) && (
                        <small>{product.quantity}</small>
                      )}
                      {product.pieceGrams !== undefined && (
                        <label className="product-piece">
                          ca.
                          <input
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={5000}
                            placeholder="?"
                            aria-label={`Gewicht per stuk van ${product.name}, in gram`}
                            value={product.pieceGrams ?? ""}
                            onChange={(event) => setPiece(product.id, event.target.value)}
                          />
                          g per stuk
                        </label>
                      )}
                    </span>
                    <span className="basket-count">
                      <button
                        type="button"
                        aria-label={`Minder ${product.name}`}
                        disabled={product.count === null}
                        onClick={() =>
                          setCount(
                            product.id,
                            product.count === null || product.count <= 1 ? null : product.count - 1,
                          )
                        }
                      >
                        <Minus {...iconProps} size={14} />
                      </button>
                      <span aria-live="polite">{product.count ?? "auto"}</span>
                      <button
                        type="button"
                        aria-label={`Meer ${product.name}`}
                        disabled={(product.count ?? 0) >= 99}
                        onClick={() => setCount(product.id, (product.count ?? 0) + 1)}
                      >
                        <Plus {...iconProps} size={14} />
                      </button>
                    </span>
                    <button
                      type="button"
                      className="icon-button product-unpick"
                      aria-label={`Haal ${product.name} weg`}
                      title="Haal weg"
                      onClick={() => remove(product.id)}
                    >
                      <X {...iconProps} size={16} />
                    </button>
                  </li>
                ))}
              </ul>
              {adding ? (
                <p className="product-adding">Tik op een product om het toe te voegen.</p>
              ) : (
                picked.length < 10 && (
                  <button type="button" className="product-more" onClick={() => setAdding(true)}>
                    <Plus {...iconProps} size={14} />
                    <span>Nog een product</span>
                  </button>
                )
              )}
            </section>
          )}
          {found === "loading" ? (
            <ProductSkeleton />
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
        <div className="product-sheet-foot">
          {step && (
            <button type="button" className="button small" onClick={step.onSkip}>
              Overslaan
            </button>
          )}
          <button
            type="button"
            className="button small primary"
            disabled={saving || !online || (picked.length === 0 && !choice) || (!changed && !step)}
            onClick={() => void save(picked)}
          >
            {picked.length > 1 ? `Bewaar ${picked.length}` : "Bewaar"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Rows in the shape of the results while Picnic searches: tile, two lines and a price. */
function ProductSkeleton() {
  return (
    <div className="product-skeleton" role="status" aria-label="Zoeken bij Picnic">
      {[0.72, 0.56, 0.66, 0.48].map((width) => (
        <div key={width} className="product-skeleton-row" aria-hidden="true">
          <span className="product-skeleton-tile" />
          <span className="product-skeleton-text">
            <span style={{ width: `${width * 100}%` }} />
            <span />
          </span>
          <span className="product-skeleton-price" />
        </div>
      ))}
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
  chosen: string[];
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
              aria-pressed={chosen.includes(product.id)}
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
              {chosen.includes(product.id) && (
                <Check {...iconProps} size={18} className="product-chosen" aria-label="Gekozen" />
              )}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
