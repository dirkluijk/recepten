import { Ban, Package, Undo2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { shoppingCategories } from "../../shared/schema.ts";
import type { FixedGrocery, StockName, StockState, Unit } from "../../shared/types.ts";
import { iconProps } from "../components/icons.ts";
import { useBook } from "../data/book.tsx";
import {
  addFixed,
  fetchFixed,
  fetchNever,
  fetchPantry,
  removeFixed,
  setStock,
  updateFixed,
} from "../menu/api.ts";
import { categoryLabels } from "./ShoppingPage.tsx";

type Run = (action: () => Promise<void>, done: string) => void;

/** Boodschappen in Mijn: the fixed groceries of every week and the pantry (TASK-72). */
export function ManageShopping({ online, run }: { online: boolean; run: Run }) {
  const [fixed, setFixed] = useState<FixedGrocery[] | null>(null);
  const [pantry, setPantryNames] = useState<StockName[] | null>(null);
  const [never, setNever] = useState<StockName[] | null>(null);
  const [name, setName] = useState("");
  const [count, setCount] = useState("");
  const [unit, setUnit] = useState("");
  const book = useBook();
  const units = book.status === "ready" ? book.units : [];

  useEffect(() => {
    let active = true;
    fetchFixed()
      .then((items) => active && setFixed(items))
      .catch(() => active && setFixed([]));
    fetchPantry()
      .then((names) => active && setPantryNames(names))
      .catch(() => active && setPantryNames([]));
    fetchNever()
      .then((names) => active && setNever(names))
      .catch(() => active && setNever([]));
    return () => {
      active = false;
    };
  }, []);

  const add = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const amount = Number(count);
    run(async () => {
      const counted = Number.isInteger(amount) && amount > 0 ? amount : null;
      const item = await addFixed({
        name: trimmed,
        count: counted,
        unit: counted !== null && unit ? unit : null,
      });
      setFixed((items) => [...(items ?? []), item]);
      setName("");
      setCount("");
      setUnit("");
    }, "Vaste boodschap toegevoegd.");
  };

  const move = (item: StockName, state: StockState) =>
    run(
      async () => {
        await setStock(item.name, state);
        const without = (names: StockName[] | null) =>
          (names ?? []).filter((other) => other.name !== item.name);
        setPantryNames((names) =>
          state === "pantry" ? [...without(names), item] : without(names),
        );
        setNever((names) => (state === "never" ? [...without(names), item] : without(names)));
      },
      state === "list"
        ? "Komt weer op de lijst."
        : state === "never"
          ? "Wordt nooit meer besteld."
          : "In de vaste voorraad gezet.",
    );

  return (
    <>
      <section className="manage-shopping" aria-labelledby="manage-fixed">
        <h2 id="manage-fixed">Vaste boodschappen</h2>
        <p className="hint">Staan elke week bovenaan de boodschappenlijst.</p>
        <ul className="manage-list fixed-list">
          {(fixed ?? []).map((item) => (
            <FixedRow
              key={item.id}
              item={item}
              units={units}
              online={online}
              onSave={(body) =>
                new Promise<boolean>((resolve) =>
                  run(async () => {
                    try {
                      const saved = await updateFixed(item.id, body);
                      setFixed((items) =>
                        (items ?? []).map((other) =>
                          other.id === item.id ? { ...other, ...saved, ...body } : other,
                        ),
                      );
                      resolve(true);
                    } catch (error) {
                      resolve(false);
                      throw error;
                    }
                  }, "Vaste boodschap bewaard."),
                )
              }
              onRemove={() =>
                run(async () => {
                  await removeFixed(item.id);
                  setFixed((items) => (items ?? []).filter((other) => other.id !== item.id));
                }, "Vaste boodschap weggehaald.")
              }
            />
          ))}
        </ul>
        <form
          className="fixed-add"
          aria-label="Nieuwe vaste boodschap"
          onSubmit={(event) => {
            event.preventDefault();
            add();
          }}
        >
          <FixedFields
            units={units}
            count={count}
            unit={unit}
            name={name}
            nameLabel="Nieuwe vaste boodschap"
            onCount={setCount}
            onUnit={setUnit}
            onName={setName}
          />
          <button type="submit" className="button" disabled={!online || !name.trim()}>
            Voeg toe
          </button>
        </form>
      </section>
      <section className="manage-shopping" aria-labelledby="manage-pantry">
        <h2 id="manage-pantry">Vaste voorraad</h2>
        <p className="hint">
          Altijd in huis: staat het in een recept, dan zie je het bij Even checken. Nooit bestellen
          komt niet op de lijst.
        </p>
        {shoppingCategories.map((category) => {
          const names = (pantry ?? []).filter((item) => item.category === category);
          return (
            names.length > 0 && (
              <StockGroup
                key={category}
                title={categoryLabels[category]}
                names={names}
                state="pantry"
                online={online}
                onMove={move}
              />
            )
          );
        })}
        {(never ?? []).length > 0 && (
          <StockGroup
            title="Nooit bestellen"
            names={never ?? []}
            state="never"
            online={online}
            onMove={move}
          />
        )}
        {pantry?.length === 0 && never?.length === 0 && (
          <p className="hint">Zet er iets bij vanuit een regel op de boodschappenlijst.</p>
        )}
      </section>
    </>
  );
}

type FixedBody = { name: string; count: number | null; unit: string | null };

/** "6 eieren", "2 pakken haverdrink", "1 pak kwark": pieces need no word. */
export function fixedText(item: FixedGrocery, units: Unit[]): string {
  if (item.count === null) return item.name;
  const unit = item.unit && item.unit !== "stuk" ? item.unit : null;
  if (!unit) return `${item.count} ${item.name}`;
  const known = units.find((other) => other.name === unit);
  const word = item.count === 1 ? unit : (known?.plural ?? unit);
  return `${item.count} ${word} ${item.name}`;
}

const parseCount = (text: string) => {
  const amount = Number(text);
  return Number.isInteger(amount) && amount > 0 ? amount : null;
};

/** Count, unit and name, in the order a row reads; the same fields add and edit. */
function FixedFields({
  units,
  count,
  unit,
  name,
  nameLabel,
  onCount,
  onUnit,
  onName,
}: {
  units: Unit[];
  count: string;
  unit: string;
  name: string;
  nameLabel: string;
  onCount: (count: string) => void;
  onUnit: (unit: string) => void;
  onName: (name: string) => void;
}) {
  const plural = (parseCount(count) ?? 1) !== 1;
  return (
    <>
      <input
        className="input fixed-count"
        inputMode="numeric"
        aria-label="Aantal"
        placeholder="Aantal"
        value={count}
        onChange={(event) => onCount(event.target.value.replace(/\D/g, "").slice(0, 2))}
      />
      <select
        className="fixed-unit"
        aria-label="Eenheid"
        value={unit}
        data-empty={!unit || undefined}
        disabled={!count}
        onChange={(event) => onUnit(event.target.value)}
      >
        <option value="">eenheid</option>
        {units.map((option) => (
          <option key={option.id} value={option.name}>
            {plural ? option.plural : option.name}
          </option>
        ))}
      </select>
      <input
        className="input fixed-name"
        aria-label={nameLabel}
        placeholder="Bijv. brood"
        maxLength={100}
        value={name}
        onChange={(event) => onName(event.target.value)}
      />
    </>
  );
}

/** A fixed grocery as plain text; a tap opens its fields in place. */
function FixedRow({
  item,
  units,
  online,
  onSave,
  onRemove,
}: {
  item: FixedGrocery;
  units: Unit[];
  online: boolean;
  onSave: (body: FixedBody) => Promise<boolean>;
  onRemove: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [count, setCount] = useState("");
  const [unit, setUnit] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const open = useRef<HTMLButtonElement>(null);
  const back = useRef(false);

  const first = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (editing) first.current?.querySelector("input")?.focus();
    else if (back.current) {
      back.current = false;
      open.current?.focus();
    }
  }, [editing]);

  const start = () => {
    setCount(item.count === null ? "" : String(item.count));
    setUnit(item.unit ?? "");
    setName(item.name);
    setEditing(true);
  };
  const stop = () => {
    back.current = true;
    setEditing(false);
  };

  if (editing) {
    return (
      <li className="fixed-row editing">
        <form
          ref={first}
          className="fixed-add fixed-edit"
          aria-label={`Wijzig ${item.name}`}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              stop();
            }
          }}
          onSubmit={async (event) => {
            event.preventDefault();
            if (!name.trim()) return;
            const counted = parseCount(count);
            setBusy(true);
            const saved = await onSave({
              name: name.trim(),
              count: counted,
              unit: counted !== null && unit ? unit : null,
            });
            setBusy(false);
            if (saved) stop();
          }}
        >
          <FixedFields
            units={units}
            count={count}
            unit={unit}
            name={name}
            nameLabel="Naam"
            onCount={setCount}
            onUnit={setUnit}
            onName={setName}
          />
          <div className="fixed-edit-actions">
            <button type="button" className="button small" onClick={stop}>
              Annuleer
            </button>
            <button
              type="submit"
              className="button small primary"
              disabled={!online || busy || !name.trim()}
            >
              Bewaar
            </button>
          </div>
        </form>
      </li>
    );
  }

  return (
    <li className="fixed-row">
      <button
        ref={open}
        type="button"
        className="fixed-open"
        aria-label={`Wijzig ${item.name}`}
        disabled={!online}
        onClick={start}
      >
        {fixedText(item, units)}
      </button>
      <button
        type="button"
        className="icon-button"
        aria-label={`Haal ${item.name} weg`}
        disabled={!online}
        onClick={onRemove}
      >
        <X {...iconProps} size={16} />
      </button>
    </li>
  );
}

/** One kind of the fixed stock, or Nooit bestellen: a name per row with two quiet actions. */
function StockGroup({
  title,
  names,
  state,
  online,
  onMove,
}: {
  title: string;
  names: StockName[];
  state: "pantry" | "never";
  online: boolean;
  onMove: (item: StockName, state: StockState) => void;
}) {
  const sorted = [...names].sort((a, b) => a.name.localeCompare(b.name, "nl"));
  return (
    <div className="stock-group">
      <h3>{title}</h3>
      <ul className="manage-list" aria-label={title}>
        {sorted.map((item) => (
          <li key={item.name} className="stock-row">
            <span>{item.name}</span>
            {state === "pantry" ? (
              <button
                type="button"
                className="icon-button"
                aria-label={`Nooit ${item.name} bestellen`}
                title="Nooit bestellen"
                disabled={!online}
                onClick={() => onMove(item, "never")}
              >
                <Ban {...iconProps} size={16} />
              </button>
            ) : (
              <button
                type="button"
                className="icon-button"
                aria-label={`Zet ${item.name} in de vaste voorraad`}
                title="Vaste voorraad"
                disabled={!online}
                onClick={() => onMove(item, "pantry")}
              >
                <Package {...iconProps} size={16} />
              </button>
            )}
            <button
              type="button"
              className="icon-button"
              aria-label={`Zet ${item.name} terug op de lijst`}
              title="Terug op de lijst"
              disabled={!online}
              onClick={() => onMove(item, "list")}
            >
              <Undo2 {...iconProps} size={16} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
