import { Ban, Package, Undo2, X } from "lucide-react";
import { useEffect, useState } from "react";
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
        <ul className="manage-list">
          {(fixed ?? []).map((item) => (
            <li key={item.id} className="fixed-row">
              <span className="fixed-text">
                {item.count !== null && (
                  <>
                    <span className="amount">{item.count}</span>
                    <UnitSelect
                      units={units}
                      count={item.count}
                      value={item.unit ?? ""}
                      label={`Eenheid van ${item.name}`}
                      disabled={!online}
                      onChange={(next) =>
                        run(async () => {
                          const saved = await updateFixed(item.id, {
                            name: item.name,
                            count: item.count,
                            unit: next || null,
                          });
                          setFixed((items) =>
                            (items ?? []).map((other) =>
                              other.id === item.id
                                ? { ...other, ...saved, unit: next || null }
                                : other,
                            ),
                          );
                        }, "Eenheid bewaard.")
                      }
                    />
                  </>
                )}
                <span>{item.name}</span>
              </span>
              <button
                type="button"
                className="icon-button"
                aria-label={`Haal ${item.name} weg`}
                disabled={!online}
                onClick={() =>
                  run(async () => {
                    await removeFixed(item.id);
                    setFixed((items) => (items ?? []).filter((other) => other.id !== item.id));
                  }, "Vaste boodschap weggehaald.")
                }
              >
                <X {...iconProps} size={16} />
              </button>
            </li>
          ))}
        </ul>
        <form
          className="fixed-add"
          onSubmit={(event) => {
            event.preventDefault();
            add();
          }}
        >
          <input
            className="input"
            aria-label="Nieuwe vaste boodschap"
            placeholder="Bijv. brood"
            maxLength={100}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <input
            className="input fixed-count"
            inputMode="numeric"
            aria-label="Aantal"
            placeholder="Aantal"
            value={count}
            onChange={(event) => setCount(event.target.value.replace(/\D/g, "").slice(0, 2))}
          />
          <UnitSelect
            units={units}
            count={Number(count) || 1}
            value={unit}
            label="Eenheid"
            disabled={!count}
            onChange={setUnit}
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

/** The unit of a fixed grocery's count; empty is no unit, as '2 haverdrink'. */
function UnitSelect({
  units,
  count,
  value,
  label,
  disabled,
  onChange,
}: {
  units: Unit[];
  count: number;
  value: string;
  label: string;
  disabled: boolean;
  onChange: (unit: string) => void;
}) {
  return (
    <select
      className="input fixed-unit"
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">geen eenheid</option>
      {units.map((unit) => (
        <option key={unit.id} value={unit.name}>
          {count === 1 ? unit.name : unit.plural}
        </option>
      ))}
    </select>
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
