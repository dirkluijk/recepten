import { Minus, Plus, Snowflake } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FreezerItem } from "../../shared/types.ts";
import { iconProps } from "../components/icons.ts";
import { LoadFailed, RecipeSkeleton } from "../components/States.tsx";
import { Toast } from "../components/Toast.tsx";
import { useMenuAccess } from "../menu/access.ts";
import {
  addFreezerItems,
  fetchFreezer,
  MenuError,
  removeFreezerItem,
  saveFreezerItem,
} from "../menu/api.ts";
import {
  EditSheet,
  ListPage,
  ListSection,
  PasteSheet,
  type PasteTarget,
  PlannedChip,
  QuickAdd,
} from "../menu/ListParts.tsx";
import { parseFreezerLines, setAsideEmoji, setAsideNames } from "../menu/lists.ts";
import { useOffline } from "../offline/context.ts";
import { MenuLogin, MenuPage } from "./MenuPage.tsx";

/** Vriezer: what is in the freezer, with a group set aside for one person. */
export function FreezerPage() {
  if (useMenuAccess() !== "yes") return <MenuPage />;
  return <Freezer />;
}

type Load = "loading" | "error" | "unauthorized" | FreezerItem[];

const toBody = ({ id: _, planned: __, plannedAmount: ___, ...item }: FreezerItem) => item;

export const countLabel = (item: Pick<FreezerItem, "count" | "unit">) =>
  item.count === null ? null : `${item.count}${item.unit ? ` ${item.unit}` : ""}`;

function Freezer() {
  const [items, setItems] = useState<Load>("loading");
  const [pasting, setPasting] = useState<PasteTarget | null>(null);
  const [editing, setEditing] = useState<FreezerItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [emptied, setEmptied] = useState<{ item: FreezerItem; id: number } | null>(null);
  const removal = useRef<{ item: FreezerItem; timer: number } | null>(null);
  const { online } = useOffline();

  // Counts are saved one after the other per item; while any is underway, a reload only
  // refreshes the offline copy and leaves the counts on screen alone.
  const saving = useRef(new Map<number, Promise<void>>());
  const pending = useRef(0);

  const reload = useCallback(async () => {
    try {
      const loaded = await fetchFreezer();
      if (pending.current > 0) return;
      // An item that is "op" stays away until its removal went through or was undone.
      setItems(loaded.filter((item) => item.id !== removal.current?.item.id));
    } catch (problem) {
      setItems(problem instanceof MenuError && problem.unauthorized ? "unauthorized" : "error");
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const remove = useCallback(
    async (item: FreezerItem) => {
      try {
        await removeFreezerItem(item.id);
        // Reading again also refreshes the offline copy in the service worker.
        void reload();
      } catch (problem) {
        setError(problem instanceof Error ? problem.message : "Verwijderen lukt niet.");
        setItems((current) => (Array.isArray(current) ? [...current, item] : current));
      }
    },
    [reload],
  );

  // A pending removal still happens when the page closes.
  useEffect(
    () => () => {
      const pending = removal.current;
      if (pending) {
        window.clearTimeout(pending.timer);
        void removeFreezerItem(pending.item.id).catch(() => {});
      }
    },
    [],
  );

  if (items === "unauthorized") return <MenuLogin />;

  const replace = (item: FreezerItem) =>
    setItems((current) =>
      Array.isArray(current)
        ? current.map((other) => (other.id === item.id ? item : other))
        : current,
    );

  const change = async (item: FreezerItem, count: number) => {
    setError(null);
    if (count === 0) {
      const pending = removal.current;
      if (pending) {
        window.clearTimeout(pending.timer);
        void remove(pending.item);
      }
      setItems((current) =>
        Array.isArray(current) ? current.filter((other) => other.id !== item.id) : current,
      );
      const timer = window.setTimeout(() => {
        removal.current = null;
        setEmptied(null);
        void remove(item);
      }, 4000);
      removal.current = { item, timer };
      setEmptied({ item, id: Date.now() });
      return;
    }
    const updated = { ...item, count };
    replace(updated);
    pending.current += 1;
    const previous = saving.current.get(item.id) ?? Promise.resolve();
    const next = previous
      .then(() => saveFreezerItem(item.id, toBody(updated)))
      .then(
        () => {},
        (problem: unknown) => {
          setError(problem instanceof Error ? problem.message : "Opslaan lukt niet.");
        },
      );
    saving.current.set(item.id, next);
    await next;
    pending.current -= 1;
    if (saving.current.get(item.id) === next) saving.current.delete(item.id);
    if (pending.current === 0) void reload();
  };

  const undo = () => {
    const pending = removal.current;
    if (!pending) return;
    window.clearTimeout(pending.timer);
    removal.current = null;
    setEmptied(null);
    setItems((current) =>
      Array.isArray(current) ? [...current, pending.item].sort((a, b) => a.id - b.id) : current,
    );
  };

  const add = async (forWhom: string | null, text: string) => {
    setError(null);
    try {
      const added = await addFreezerItems(
        parseFreezerLines(text).map((item) => ({ ...item, forWhom })),
      );
      setItems((current) => (Array.isArray(current) ? [...current, ...added] : current));
      void reload();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Toevoegen lukt niet.");
      throw problem;
    }
  };

  return (
    <ListPage>
      {items === "loading" && <RecipeSkeleton />}
      {items === "error" && <LoadFailed />}
      {error && (
        <p role="alert" className="error-banner">
          {error}
        </p>
      )}
      {Array.isArray(items) &&
        groups(items).map(({ forWhom, title, emoji, target, addLabel, placeholder }) => {
          const list = items.filter((item) => item.forWhom === forWhom);
          return (
            <ListSection
              key={target}
              title={title}
              emoji={emoji ?? undefined}
              count={list.length}
              onPaste={online ? () => setPasting(target) : undefined}
            >
              {list.length === 0 && forWhom === null && (
                <p className="menu-empty">De vriezer is leeg.</p>
              )}
              <ul className="list-rows">
                {list.map((item) => (
                  <FreezerRow
                    key={item.id}
                    item={item}
                    disabled={!online}
                    onEdit={() => setEditing(item)}
                    onCount={(count) => change(item, count)}
                  />
                ))}
              </ul>
              <QuickAdd
                label={addLabel}
                placeholder={placeholder ?? undefined}
                disabled={!online}
                onAdd={(text) => add(forWhom, text)}
              />
            </ListSection>
          );
        })}

      {pasting && (
        <PasteSheet
          initial={pasting}
          onClose={() => setPasting(null)}
          onAdded={() => {
            setPasting(null);
            void reload();
          }}
        />
      )}
      {editing && (
        <FreezerSheet
          item={editing}
          names={Array.isArray(items) ? setAsideNames(items) : []}
          onClose={() => setEditing(null)}
          onDone={() => {
            setEditing(null);
            void reload();
          }}
        />
      )}
      <Toast
        message={emptied ? `${emptied.item.name} is op` : null}
        id={emptied?.id ?? 0}
        duration={4000}
        action={{ label: "Ongedaan maken", onClick: undo }}
      />
    </ListPage>
  );
}

/** Some of an item with a count is on the menu, but not all of it. */
const partlyPlanned = (item: FreezerItem) =>
  item.count !== null && item.plannedAmount > 0 && item.plannedAmount < item.count;

function FreezerRow({
  item,
  disabled,
  onEdit,
  onCount,
}: {
  item: FreezerItem;
  disabled: boolean;
  onEdit: () => void;
  onCount: (count: number) => void;
}) {
  return (
    <li className="list-row" data-planned={item.planned ? true : undefined}>
      <button
        type="button"
        className="list-row-main"
        aria-label={`Pas ${item.name} aan`}
        disabled={disabled}
        onClick={onEdit}
      >
        <span className="list-icon" aria-hidden="true">
          {item.forWhom ? setAsideEmoji : <Snowflake {...iconProps} size={16} />}
        </span>
        <span className="list-text">
          <span>{item.name}</span>
          {partlyPlanned(item) && (
            <small className="list-sub">
              gepland {item.plannedAmount} van {item.count}
            </small>
          )}
        </span>
      </button>
      {!partlyPlanned(item) && <PlannedChip date={item.planned} />}
      {item.count !== null && (
        <span className="freezer-count">
          <button
            type="button"
            className="freezer-step"
            aria-label={`Minder ${item.name}`}
            disabled={disabled}
            onClick={() => onCount((item.count ?? 1) - 1)}
          >
            <Minus {...iconProps} size={14} />
          </button>
          <span className="freezer-count-label">{countLabel(item)}</span>
          <button
            type="button"
            className="freezer-step"
            aria-label={`Meer ${item.name}`}
            disabled={disabled || item.count >= 999}
            onClick={() => onCount((item.count ?? 0) + 1)}
          >
            <Plus {...iconProps} size={14} />
          </button>
        </span>
      )}
    </li>
  );
}

interface Group {
  forWhom: string | null;
  title: string;
  emoji: string | undefined;
  target: PasteTarget;
  addLabel: string;
  placeholder: string | undefined;
}

/** Vriezer, then a group per person items are set aside for. */
function groups(items: FreezerItem[]): Group[] {
  return [
    {
      forWhom: null,
      title: "Vriezer",
      emoji: undefined,
      target: "freezer",
      addLabel: "Nieuw in de vriezer",
      placeholder: "Bijv. boontjes 2 zakken",
    },
    ...setAsideNames(items).map(
      (name): Group => ({
        forWhom: name,
        title: `Voor ${name}`,
        emoji: setAsideEmoji,
        target: `for:${name}`,
        addLabel: `Nieuw voor ${name}`,
        placeholder: undefined,
      }),
    ),
  ];
}

const other = "\u0000other";

function FreezerSheet({
  item,
  names,
  onClose,
  onDone,
}: {
  item: FreezerItem;
  names: string[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [name, setName] = useState(item.name);
  const [count, setCount] = useState(item.count === null ? "" : String(item.count));
  const [unit, setUnit] = useState(item.unit ?? "");
  const [group, setGroup] = useState(item.forWhom ?? "");
  const [otherName, setOtherName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const run = async (action: () => Promise<unknown>) => {
    setSaving(true);
    setError(null);
    try {
      await action();
      onDone();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Opslaan lukt niet.");
      setSaving(false);
    }
  };

  const save = () => {
    const amount = count.trim() ? Number(count) : null;
    run(() =>
      saveFreezerItem(item.id, {
        name: name.trim(),
        count: amount,
        unit: amount === null ? null : unit.trim() || null,
        forWhom: (group === other ? otherName.trim() : group) || null,
      }),
    );
  };

  return (
    <EditSheet
      title={item.name}
      error={error}
      saving={saving}
      onClose={onClose}
      onSave={save}
      onRemove={() => run(() => removeFreezerItem(item.id))}
    >
      <div className="field">
        <label htmlFor="freezer-name">Naam</label>
        <input
          id="freezer-name"
          className="input"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <div className="field-row">
        <div className="field">
          <label htmlFor="freezer-count">Aantal</label>
          <input
            id="freezer-count"
            className="input"
            type="number"
            inputMode="numeric"
            min={1}
            max={999}
            value={count}
            onChange={(event) => setCount(event.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="freezer-unit">Eenheid</label>
          <input
            id="freezer-unit"
            className="input"
            placeholder="zakken"
            value={unit}
            onChange={(event) => setUnit(event.target.value)}
          />
        </div>
      </div>
      <div className="field">
        <label htmlFor="freezer-group">Voor wie</label>
        <select
          id="freezer-group"
          className="input"
          value={group}
          onChange={(event) => setGroup(event.target.value)}
        >
          <option value="">Vriezer</option>
          {names.map((name) => (
            <option key={name} value={name}>
              Voor {name}
            </option>
          ))}
          <option value={other}>Voor iemand anders…</option>
        </select>
      </div>
      {group === other && (
        <div className="field">
          <label htmlFor="freezer-other">Wie is het voor?</label>
          <input
            id="freezer-other"
            className="input"
            maxLength={40}
            value={otherName}
            onChange={(event) => setOtherName(event.target.value)}
          />
        </div>
      )}
    </EditSheet>
  );
}
