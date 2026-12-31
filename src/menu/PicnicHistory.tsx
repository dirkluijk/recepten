import { useId, useState } from "react";
import type { HistorySuggestion, PicnicChoice, PicnicProduct } from "../../shared/types.ts";
import { ProductSheet } from "./PicnicProduct.tsx";
import { confirmSuggestions, fetchSuggestions } from "./picnic.ts";

// Slim koppelen (TASK-98): products for ingredient names from the household's last Picnic
// deliveries, to check and save at once. Saving never replaces a choice made before.

type Product = HistorySuggestion["product"];

interface Row {
  suggestion: HistorySuggestion;
  product: Product;
  on: boolean;
  /** Chosen in the chooser, which saved it already. */
  saved: boolean;
}

type State =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "list"; deliveries: number }
  | { kind: "error"; message: string };

const labels: Record<HistorySuggestion["confidence"], string> = {
  sure: "Zeker",
  ai: "Gok",
  doubt: "Twijfel",
};

const plural = (count: number, one: string, more: string) => (count === 1 ? one : more);

export function PicnicHistory({ online }: { online: boolean }) {
  const id = useId();
  const [state, setState] = useState<State>({ kind: "idle" });
  const [rows, setRows] = useState<Row[]>([]);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [choosing, setChoosing] = useState<string | null>(null);

  const load = async () => {
    setState({ kind: "loading" });
    setDone(null);
    try {
      const answer = await fetchSuggestions();
      setRows(
        answer.suggestions.map((suggestion) => ({
          suggestion,
          product: suggestion.product,
          on: suggestion.confidence !== "doubt",
          saved: false,
        })),
      );
      setState({ kind: "list", deliveries: answer.deliveries });
    } catch (error) {
      setState({
        kind: "error",
        message: error instanceof Error ? error.message : "Picnic doet het nu niet.",
      });
    }
  };

  const update = (key: string, patch: Partial<Row>) =>
    setRows((current) =>
      current.map((row) => (row.suggestion.key === key ? { ...row, ...patch } : row)),
    );

  const ticked = rows.filter((row) => row.on && !row.saved);

  const save = async () => {
    setSaving(true);
    try {
      const { saved } = await confirmSuggestions(
        ticked.map((row) => ({
          name: row.suggestion.name,
          product: { ...row.product, brand: null },
        })),
      );
      const kept = new Set(ticked.map((row) => row.suggestion.key));
      setRows((current) => current.filter((row) => !kept.has(row.suggestion.key) && !row.saved));
      setDone(`${saved.length} ${plural(saved.length, "product", "producten")} onthouden.`);
    } catch (error) {
      setDone(error instanceof Error ? error.message : "Picnic doet het nu niet.");
    } finally {
      setSaving(false);
    }
  };

  const choosingRow = rows.find((row) => row.suggestion.key === choosing);
  const open = rows.filter((row) => !row.saved);

  return (
    <div className="picnic-history">
      <p className="hint">Zet producten uit jullie eerdere bestellingen bij de ingrediënten.</p>
      {state.kind !== "loading" && (
        <button
          type="button"
          className="button small"
          disabled={!online}
          onClick={() => void load()}
        >
          Slim koppelen
        </button>
      )}
      {state.kind === "loading" && (
        <p className="picnic-wait">Ik kijk in jullie laatste 8 bestellingen…</p>
      )}
      {state.kind === "error" && <p className="picnic-note">{state.message}</p>}
      {done && <p className="picnic-done">{done}</p>}
      {state.kind === "list" && open.length === 0 && !done && (
        <p className="picnic-note">
          {state.deliveries === 0 ? "Geen bestellingen gevonden." : "Alles is al gekoppeld."}
        </p>
      )}
      {state.kind === "list" && open.length > 0 && (
        <section className="history-list" aria-labelledby={`${id}-list`}>
          <h4 id={`${id}-list`}>
            {open.length} {plural(open.length, "voorstel", "voorstellen")}
          </h4>
          <ul>
            {open.map((row) => (
              <HistoryRow
                key={row.suggestion.key}
                row={row}
                onToggle={(on) => update(row.suggestion.key, { on })}
                onPick={(product) => update(row.suggestion.key, { product, on: true })}
                onSwap={() => setChoosing(row.suggestion.key)}
              />
            ))}
          </ul>
          <button
            type="button"
            className="button primary"
            disabled={saving || !online || ticked.length === 0}
            onClick={() => void save()}
          >
            Leg {ticked.length} vast
          </button>
        </section>
      )}
      {choosingRow && (
        <ProductSheet
          name={choosingRow.suggestion.name}
          choice={null}
          online={online}
          onChosen={(choice: PicnicChoice | null, product: PicnicProduct | null) => {
            if (choice && product) {
              update(choosingRow.suggestion.key, {
                saved: true,
                product: {
                  id: product.id,
                  name: product.name,
                  brand: null,
                  quantity: product.quantity,
                },
              });
              setDone(`${choosingRow.suggestion.name}: ${product.name} onthouden.`);
            }
            setChoosing(null);
          }}
          onClose={() => setChoosing(null)}
        />
      )}
    </div>
  );
}

function HistoryRow({
  row,
  onToggle,
  onPick,
  onSwap,
}: {
  row: Row;
  onToggle: (on: boolean) => void;
  onPick: (product: Product) => void;
  onSwap: () => void;
}) {
  const { suggestion, product, on } = row;
  const group = useId();
  return (
    <li className="history-row" aria-label={suggestion.name} data-off={!on || undefined}>
      <input
        type="checkbox"
        className="history-check"
        aria-label={`Neem ${suggestion.name} mee`}
        checked={on}
        onChange={(event) => onToggle(event.target.checked)}
      />
      <div className="history-text">
        <span className="history-name">
          {suggestion.name}
          <span className="history-label" data-confidence={suggestion.confidence}>
            {labels[suggestion.confidence]}
          </span>
        </span>
        {suggestion.alternatives.length > 1 ? (
          <fieldset className="history-options">
            <legend className="visually-hidden">Product voor {suggestion.name}</legend>
            {suggestion.alternatives.map((option) => (
              <label key={option.id}>
                <input
                  type="radio"
                  name={group}
                  checked={product.id === option.id}
                  onChange={() => onPick({ ...option, brand: null })}
                />
                <span>
                  {option.name} <small>{option.quantity}</small>
                </span>
              </label>
            ))}
          </fieldset>
        ) : (
          <span className="history-product">
            {product.name} <small>{product.quantity}</small>
          </span>
        )}
        <small className="history-meta">
          {suggestion.timesBought}× gekocht ·{" "}
          <button type="button" className="basket-swap" onClick={onSwap}>
            Wissel
          </button>
        </small>
      </div>
    </li>
  );
}
