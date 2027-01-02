import { X } from "lucide-react";
import { useEffect, useState } from "react";
import type { FixedGrocery, Unit } from "../../shared/types.ts";
import { iconProps } from "../components/icons.ts";
import { useBook } from "../data/book.tsx";
import {
  addFixed,
  fetchFixed,
  fetchPantry,
  removeFixed,
  setPantry,
  updateFixed,
} from "../menu/api.ts";

type Run = (action: () => Promise<void>, done: string) => void;

/** Boodschappen in Mijn: the fixed groceries of every week and the pantry (TASK-72). */
export function ManageShopping({ online, run }: { online: boolean; run: Run }) {
  const [fixed, setFixed] = useState<FixedGrocery[] | null>(null);
  const [pantry, setPantryNames] = useState<string[] | null>(null);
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
          <input
            className="input"
            aria-label="Nieuwe vaste boodschap"
            placeholder="Bijv. brood"
            maxLength={100}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <button type="submit" className="button" disabled={!online || !name.trim()}>
            Voeg toe
          </button>
        </form>
      </section>
      <section className="manage-shopping" aria-labelledby="manage-pantry">
        <h2 id="manage-pantry">Vaste voorraad</h2>
        <p className="hint">
          Heb je altijd in huis. Staat het in een recept van de week, dan zie je het bij Even
          checken in plaats van op de lijst. Zet er iets bij vanuit de boodschappenlijst.
        </p>
        <div className="chips">
          {(pantry ?? []).map((key) => (
            <span key={key} className="chip pantry-chip">
              {key}
              <button
                type="button"
                className="icon-button"
                aria-label={`Haal ${key} uit de vaste voorraad`}
                disabled={!online}
                onClick={() =>
                  run(async () => {
                    await setPantry(key, false);
                    setPantryNames((names) => (names ?? []).filter((other) => other !== key));
                  }, "Uit de vaste voorraad gehaald.")
                }
              >
                <X {...iconProps} size={14} />
              </button>
            </span>
          ))}
        </div>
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
