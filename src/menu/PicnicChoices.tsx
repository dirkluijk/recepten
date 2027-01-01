import { Search } from "lucide-react";
import { useEffect, useId, useState } from "react";
import type { PicnicChoice } from "../../shared/types.ts";
import { iconProps } from "../components/icons.ts";
import { ProductSheet } from "./PicnicProduct.tsx";
import { backfillImages, chooseProduct, fetchChoices, restoreChoice } from "./picnic.ts";

// Gekoppelde producten: every Picnic product the household remembered for an ingredient name,
// to check, change or forget in one place.

const byKey = (a: PicnicChoice, b: PicnicChoice) => a.key.localeCompare(b.key, "nl");

export function PicnicChoices({ online }: { online: boolean }) {
  const id = useId();
  const [choices, setChoices] = useState<PicnicChoice[] | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [choosing, setChoosing] = useState<PicnicChoice | null>(null);
  const [undo, setUndo] = useState<PicnicChoice | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const read = () =>
      fetchChoices().then((loaded) => {
        const list = Object.values(loaded ?? {}).sort(byKey);
        if (active) setChoices(list);
        return list;
      });
    read()
      .then((list) => {
        // TASK-109: photos for products chosen before they were kept, then read again.
        if (list.some((choice) => (choice.products ?? []).some((product) => !product.imageUrl))) {
          void backfillImages(() => void read().catch(() => undefined));
        }
      })
      .catch(() => active && setChoices([]));
    return () => {
      active = false;
    };
  }, []);

  if (!choices || (choices.length === 0 && !undo)) return null;

  const put = (choice: PicnicChoice) =>
    setChoices((current) =>
      [...(current ?? []).filter((other) => other.key !== choice.key), choice].sort(byKey),
    );

  const forget = async (choice: PicnicChoice) => {
    setError(null);
    setChoices((current) => (current ?? []).filter((other) => other.key !== choice.key));
    setUndo(choice);
    try {
      await chooseProduct(choice.key, null);
    } catch (failure) {
      put(choice);
      setUndo(null);
      setError(failure instanceof Error ? failure.message : "Dat lukt nu niet.");
    }
  };

  const bringBack = async (choice: PicnicChoice) => {
    setUndo(null);
    try {
      put((await restoreChoice(choice)) ?? choice);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Dat lukt nu niet.");
    }
  };

  const words = query.trim().toLowerCase();
  const shown = words
    ? choices.filter(
        (choice) => choice.key.includes(words) || choice.name.toLowerCase().includes(words),
      )
    : choices;

  return (
    <div className="picnic-choices">
      <button
        type="button"
        className="text-button picnic-choices-toggle"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? "Verberg" : "Toon"} {choices.length}{" "}
        {choices.length === 1 ? "gekoppeld product" : "gekoppelde producten"}
      </button>
      {open && (
        <section className="history-list" aria-labelledby={`${id}-title`}>
          <h4 id={`${id}-title`}>Gekoppelde producten</h4>
          {choices.length > 8 && (
            <label className="product-search">
              <Search {...iconProps} size={18} aria-hidden="true" />
              <input
                type="search"
                aria-label="Zoek"
                placeholder="Zoek op ingrediënt of product"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
          )}
          {undo && (
            <p className="choices-undo">
              <span>{undo.key} gewist.</span>
              <button
                type="button"
                className="text-button accent"
                onClick={() => void bringBack(undo)}
              >
                Ongedaan maken
              </button>
            </p>
          )}
          {error && <p className="picnic-note">{error}</p>}
          <ul>
            {shown.map((choice) => (
              <li key={choice.key} className="choice-row" aria-label={choice.key}>
                <div className="history-text">
                  <span className="history-name">{choice.key}</span>
                  <span className="history-product">
                    {choice.name} <small>{choice.quantity}</small>
                  </span>
                </div>
                {/* One photo per row, for a set the first product's; on the right like on the list,
                    so the text lines up with or without one. */}
                {choice.products?.[0]?.imageUrl && (
                  <span className="product-image" aria-hidden="true">
                    <img src={choice.products[0].imageUrl} alt="" loading="lazy" />
                  </span>
                )}
                <span className="choice-actions">
                  <button
                    type="button"
                    className="basket-swap"
                    aria-label={`Wissel ${choice.key}`}
                    disabled={!online}
                    onClick={() => setChoosing(choice)}
                  >
                    Wissel
                  </button>
                  <button
                    type="button"
                    className="basket-swap choice-forget"
                    aria-label={`Wis ${choice.key}`}
                    disabled={!online}
                    onClick={() => void forget(choice)}
                  >
                    Wis
                  </button>
                </span>
              </li>
            ))}
          </ul>
          {words && shown.length === 0 && <p className="hint">Niets gevonden.</p>}
        </section>
      )}
      {choosing && (
        <ProductSheet
          name={choosing.key}
          choice={choosing}
          online={online}
          onChosen={(saved) => {
            if (saved) put(saved);
            else
              setChoices((current) =>
                (current ?? []).filter((other) => other.key !== choosing.key),
              );
            setChoosing(null);
          }}
          onClose={() => setChoosing(null)}
        />
      )}
    </div>
  );
}
