import { X } from "lucide-react";
import { useEffect, useState } from "react";
import type { FixedGrocery } from "../../shared/types.ts";
import { iconProps } from "../components/icons.ts";
import { addFixed, fetchFixed, fetchPantry, removeFixed, setPantry } from "../menu/api.ts";

type Run = (action: () => Promise<void>, done: string) => void;

/** Boodschappen in Mijn: the fixed groceries of every week and the pantry (TASK-72). */
export function ManageShopping({ online, run }: { online: boolean; run: Run }) {
  const [fixed, setFixed] = useState<FixedGrocery[] | null>(null);
  const [pantry, setPantryNames] = useState<string[] | null>(null);
  const [name, setName] = useState("");
  const [count, setCount] = useState("");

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
      const item = await addFixed({
        name: trimmed,
        count: Number.isInteger(amount) && amount > 0 ? amount : null,
      });
      setFixed((items) => [...(items ?? []), item]);
      setName("");
      setCount("");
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
              <span>
                {item.count !== null && <span className="amount">{item.count} </span>}
                {item.name}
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
          <input
            className="input"
            aria-label="Nieuwe vaste boodschap"
            placeholder="Bijvoorbeeld brood"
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
