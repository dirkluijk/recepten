import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import { useState } from "react";
import type { UnitBody } from "../../shared/schema.ts";
import type { Unit, UnitKind } from "../../shared/types.ts";
import { ConfirmDialog } from "../components/ConfirmDialog.tsx";
import { iconProps } from "../components/icons.ts";
import { useHoldUpdate } from "../offline/hold.ts";

const kinds: { value: UnitKind | ""; name: string }[] = [
  { value: "", name: "Geen soort" },
  { value: "gewicht", name: "Gewicht" },
  { value: "volume", name: "Volume" },
  { value: "stuk", name: "Stuk" },
];

type Send = (method: string, path: string, body?: unknown) => Promise<void>;
type Run = (action: () => Promise<void>, done: string) => void;

/** The units in Mijn: add, rename (also in every recipe), reorder and remove unused ones. */
export function ManageUnits({
  units,
  online,
  send,
  run,
}: {
  units: Unit[];
  online: boolean;
  send: Send;
  run: Run;
}) {
  const move = (index: number, by: -1 | 1) => {
    const ids = units.map((unit) => unit.id);
    const [moved] = ids.splice(index, 1);
    if (moved === undefined) return;
    ids.splice(index + by, 0, moved);
    run(() => send("PUT", "/api/edit/units/order", { ids }), "Volgorde bewaard.");
  };

  return (
    <section aria-labelledby="manage-units">
      <h2 className="visually-hidden" id="manage-units">
        Eenheden
      </h2>
      <p className="hint">
        In enkelvoud en meervoud. Het recept toont het meervoud als de hoeveelheid groter is dan 1.
      </p>
      <ul className="manage-list">
        {units.map((unit, index) => (
          <UnitRow
            key={unit.id}
            unit={unit}
            online={online}
            first={index === 0}
            last={index === units.length - 1}
            onMove={(by) => move(index, by)}
            onSave={(body) =>
              run(() => send("PUT", `/api/edit/units/${unit.id}`, body), "Eenheid bewaard.")
            }
            onDelete={() =>
              run(() => send("DELETE", `/api/edit/units/${unit.id}`), "Eenheid verwijderd.")
            }
          />
        ))}
      </ul>
      <NewUnit
        online={online}
        onAdd={(body) => run(() => send("POST", "/api/edit/units", body), "Eenheid toegevoegd.")}
      />
    </section>
  );
}

function KindSelect({
  value,
  onChange,
  label,
}: {
  value: UnitKind | null;
  onChange: (kind: UnitKind | null) => void;
  label: string;
}) {
  return (
    <select
      className="input"
      aria-label={label}
      value={value ?? ""}
      onChange={(event) => onChange((event.target.value || null) as UnitKind | null)}
    >
      {kinds.map((kind) => (
        <option key={kind.value} value={kind.value}>
          {kind.name}
        </option>
      ))}
    </select>
  );
}

function UnitRow({
  unit,
  online,
  first,
  last,
  onMove,
  onSave,
  onDelete,
}: {
  unit: Unit;
  online: boolean;
  first: boolean;
  last: boolean;
  onMove: (by: -1 | 1) => void;
  onSave: (body: UnitBody) => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(unit.name);
  const [plural, setPlural] = useState(unit.plural);
  const [kind, setKind] = useState(unit.kind);
  const [confirm, setConfirm] = useState(false);
  const changed = name !== unit.name || plural !== unit.plural || kind !== unit.kind;
  useHoldUpdate(changed);
  const used = unit.usage > 0;

  return (
    <li className="unit-row">
      <span className="unit-order">
        <button
          type="button"
          className="icon-button"
          aria-label={`${unit.name} omhoog`}
          disabled={!online || first}
          onClick={() => onMove(-1)}
        >
          <ArrowUp {...iconProps} size={16} />
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label={`${unit.name} omlaag`}
          disabled={!online || last}
          onClick={() => onMove(1)}
        >
          <ArrowDown {...iconProps} size={16} />
        </button>
      </span>
      <input
        className="input unit-name"
        aria-label={`Naam van ${unit.name}`}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <input
        className="input unit-name"
        aria-label={`Meervoud van ${unit.name}`}
        value={plural}
        onChange={(event) => setPlural(event.target.value)}
      />
      <KindSelect value={kind} onChange={setKind} label={`Soort van ${unit.name}`} />
      <span className="unit-usage">{used ? `${unit.usage}× gebruikt` : "Niet gebruikt"}</span>
      <button
        type="button"
        className="button small"
        disabled={!online || !changed || !name.trim() || !plural.trim()}
        onClick={() => onSave({ name: name.trim(), plural: plural.trim(), kind })}
      >
        Bewaar
      </button>
      <button
        type="button"
        className="link-button"
        disabled={!online || used}
        title={used ? "Deze eenheid staat nog in een recept." : undefined}
        onClick={() => setConfirm(true)}
      >
        Verwijder
      </button>
      {confirm && (
        <ConfirmDialog
          title={`${unit.name} verwijderen?`}
          body="Geen recept gebruikt deze eenheid."
          confirm="Verwijder"
          danger
          onConfirm={() => {
            setConfirm(false);
            onDelete();
          }}
          onCancel={() => setConfirm(false)}
        />
      )}
    </li>
  );
}

function NewUnit({ online, onAdd }: { online: boolean; onAdd: (body: UnitBody) => void }) {
  const [name, setName] = useState("");
  const [plural, setPlural] = useState("");
  const [kind, setKind] = useState<UnitKind | null>(null);
  useHoldUpdate(name.trim() !== "" || plural.trim() !== "");
  return (
    <form
      className="manage-new"
      onSubmit={(event) => {
        event.preventDefault();
        if (!name.trim()) return;
        onAdd({ name: name.trim(), plural: plural.trim() || name.trim(), kind });
        setName("");
        setPlural("");
        setKind(null);
      }}
    >
      <input
        className="input unit-name"
        aria-label="Nieuwe eenheid"
        placeholder="Nieuwe eenheid"
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <input
        className="input unit-name"
        aria-label="Meervoud van de nieuwe eenheid"
        placeholder="Meervoud"
        value={plural}
        onChange={(event) => setPlural(event.target.value)}
      />
      <KindSelect value={kind} onChange={setKind} label="Soort van de nieuwe eenheid" />
      <button type="submit" className="button small" disabled={!online || !name.trim()}>
        <Plus {...iconProps} size={16} />
        Eenheid
      </button>
    </form>
  );
}
