import { Check, ClipboardPaste, Plus } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { iconProps } from "../components/icons.ts";
import { TabBar } from "../components/TabBar.tsx";
import { TopBar } from "../components/TopBar.tsx";
import { useBackClose } from "../lib/backClose.ts";
import { OfflineBanner } from "../offline/OfflineStatus.tsx";
import { addFreezerItems, addIdeas, fetchFreezer, fetchIdeas } from "./api.ts";
import { fullDate, shortDay } from "./format.ts";
import { parseFreezerLines, parseIdeaLines, setAsideEmoji, setAsideNames } from "./lists.ts";
import { MenuTabs } from "./MenuTabs.tsx";

/** The frame of Inspiratie and Vriezer: the Weekmenu title with its tabs. */
export function ListPage({ children }: { children: ReactNode }) {
  return (
    <div className="page menu-page">
      <TopBar />
      <OfflineBanner />
      <main className="menu menu-lists">
        <h1>Weekmenu</h1>
        <MenuTabs />
        {children}
      </main>
      <TabBar />
    </div>
  );
}

export function ListSection({
  title,
  emoji,
  count,
  hint,
  onPaste,
  children,
}: {
  title: string;
  emoji?: string | undefined;
  count: number;
  hint?: string;
  onPaste?: (() => void) | undefined;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className="list-section" aria-labelledby={id}>
      <div className="list-head">
        <h2 id={id}>
          {title}
          {emoji && <span aria-hidden="true"> {emoji}</span>}
        </h2>
        <span className="list-count">{count}</span>
        {onPaste && (
          <button type="button" className="text-button list-paste" onClick={onPaste}>
            <ClipboardPaste {...iconProps} size={15} />
            Plak een lijst
          </button>
        )}
      </div>
      {hint && <p className="list-hint">{hint}</p>}
      {children}
    </section>
  );
}

/** "wo 16" on an item that is on the menu from today on. */
export function PlannedChip({ date }: { date: string | null }) {
  if (!date) return null;
  return (
    <span
      className="planned-chip"
      role="img"
      aria-label={`Gepland op ${fullDate(date).toLowerCase()}`}
    >
      <Check {...iconProps} size={12} />
      {shortDay(date).toLowerCase()} {Number(date.slice(8))}
    </span>
  );
}

/** Enter adds the text, empties the field and keeps the focus for the next one. */
export function QuickAdd({
  label,
  placeholder,
  disabled,
  onAdd,
}: {
  label: string;
  placeholder?: string | undefined;
  disabled: boolean;
  onAdd: (text: string) => Promise<void>;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  const add = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    try {
      await onAdd(text.trim());
      setText("");
    } catch {
      // The page shows what went wrong; the text stays for another try.
    } finally {
      setBusy(false);
      field.current?.focus();
    }
  };

  return (
    <label className="quick-add">
      <Plus {...iconProps} size={16} />
      <span className="visually-hidden">{label}</span>
      <input
        ref={field}
        type="text"
        enterKeyHint="done"
        placeholder={placeholder ?? label}
        value={text}
        disabled={disabled}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            void add();
          }
        }}
      />
    </label>
  );
}

/** A list, a freezer group set aside for someone ("for:<name>"), or someone new ("other"). */
export type PasteTarget = "idea" | "easy" | "freezer" | `for:${string}` | "other";

function targets(names: string[]): [PasteTarget, string, string?][] {
  return [
    ["idea", "Ideetjes"],
    ["easy", "Makkelijk"],
    ["freezer", "Vriezer"],
    ...names.map((name): [PasteTarget, string, string] => [
      `for:${name}`,
      `Voor ${name}`,
      setAsideEmoji,
    ]),
    ["other", "Voor iemand anders…"],
  ];
}

function forWhomOf(target: PasteTarget, other: string): string | null {
  if (target === "other") return other.trim() || null;
  return target.startsWith("for:") ? target.slice(4) : null;
}

interface Existing {
  ideas: { kind: string; text: string }[];
  freezer: { name: string; forWhom: string | null }[];
}

const key = (text: string) => text.trim().toLowerCase();

function preview(target: PasteTarget, other: string, text: string, existing: Existing | null) {
  if (target === "idea" || target === "easy") {
    const known = new Set(
      existing?.ideas.filter((idea) => idea.kind === target).map((idea) => key(idea.text)),
    );
    return parseIdeaLines(text)
      .filter(
        (item, index, all) =>
          all.findIndex((other) => key(other.text) === key(item.text)) === index,
      )
      .filter((item) => !known.has(key(item.text)))
      .map((item) => ({ label: item.text, detail: null, idea: item, freezer: null }));
  }
  const forWhom = forWhomOf(target, other);
  const known = new Set(
    existing?.freezer.filter((item) => item.forWhom === forWhom).map((item) => key(item.name)),
  );
  return parseFreezerLines(text)
    .filter(
      (item, index, all) => all.findIndex((other) => key(other.name) === key(item.name)) === index,
    )
    .filter((item) => !known.has(key(item.name)))
    .map((item) => ({
      label: item.name,
      detail: item.count === null ? null : `${item.count}${item.unit ? ` ${item.unit}` : ""}`,
      idea: null,
      freezer: { ...item, forWhom },
    }));
}

/** One item per line, for moving a list over from a notes app. */
export function PasteSheet({
  initial,
  onClose,
  onAdded,
}: {
  initial: PasteTarget;
  onClose: () => void;
  onAdded: (target: PasteTarget) => void;
}) {
  const [target, setTarget] = useState(initial);
  const [other, setOther] = useState("");
  const [text, setText] = useState("");
  const [existing, setExisting] = useState<Existing | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([fetchIdeas(), fetchFreezer()])
      .then(([ideas, freezer]) => {
        if (active && Array.isArray(ideas) && Array.isArray(freezer)) {
          setExisting({ ideas, freezer });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useBackClose(onClose);
  useEffect(() => {
    const close = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);

  const items = preview(target, other, text, existing);
  const missingName = target === "other" && !other.trim();

  const add = async () => {
    setSaving(true);
    try {
      if (target === "idea" || target === "easy") {
        await addIdeas(
          target,
          items.flatMap((item) => (item.idea ? [item.idea] : [])),
        );
      } else {
        await addFreezerItems(items.flatMap((item) => (item.freezer ? [item.freezer] : [])));
      }
      onAdded(target);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Toevoegen lukt niet.");
      setSaving(false);
    }
  };

  return (
    <div className="sheet-layer">
      <button type="button" className="sheet-backdrop" aria-label="Sluiten" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="paste-title">
        <h2 id="paste-title">Plak een lijst</h2>
        <p className="sheet-hint">Eén gerecht per regel.</p>
        <fieldset className="segmented paste-target">
          <legend className="visually-hidden">Naar</legend>
          {targets(setAsideNames(existing?.freezer ?? [])).map(([value, label, emoji]) => (
            <button
              key={value}
              type="button"
              className="segment"
              aria-pressed={target === value}
              onClick={() => setTarget(value)}
            >
              {label}
              {emoji && <span aria-hidden="true"> {emoji}</span>}
            </button>
          ))}
        </fieldset>
        {target === "other" && (
          <input
            className="input paste-name"
            aria-label="Voor wie"
            placeholder="Naam"
            maxLength={40}
            value={other}
            onChange={(event) => setOther(event.target.value)}
          />
        )}
        <textarea
          className="input paste-field"
          aria-label="Lijst"
          rows={7}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        {items.length > 0 && (
          <div className="paste-preview">
            {items.length === 1 ? "1 regel wordt:" : `${items.length} regels worden:`}
            <ul>
              {items.map((item) => (
                <li key={item.label}>
                  {item.label}
                  {item.detail && <small> {item.detail}</small>}
                </li>
              ))}
            </ul>
          </div>
        )}
        {error && (
          <p role="alert" className="error-banner">
            {error}
          </p>
        )}
        <div className="sheet-actions">
          <button type="button" className="button" onClick={onClose}>
            Annuleer
          </button>
          <button
            type="button"
            className="button primary"
            disabled={items.length === 0 || missingName || saving}
            onClick={add}
          >
            {items.length === 0 ? "Voeg toe" : `Voeg ${items.length} toe`}
          </button>
        </div>
      </div>
    </div>
  );
}

/** A sheet with a form and Bewaar, Annuleer and a quiet Verwijder. */
export function EditSheet({
  title,
  error,
  saving,
  onClose,
  onSave,
  onRemove,
  children,
}: {
  title: string;
  error: string | null;
  saving: boolean;
  onClose: () => void;
  onSave: () => void;
  onRemove: () => void;
  children: ReactNode;
}) {
  const id = useId();
  useBackClose(onClose);

  useEffect(() => {
    const close = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);

  return (
    <div className="sheet-layer">
      <button type="button" className="sheet-backdrop" aria-label="Sluiten" onClick={onClose} />
      <form
        className="sheet list-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        onSubmit={(event) => {
          event.preventDefault();
          onSave();
        }}
      >
        <h2 id={id}>{title}</h2>
        {children}
        {error && (
          <p role="alert" className="error-banner">
            {error}
          </p>
        )}
        <button type="button" className="text-button list-remove" onClick={onRemove}>
          Verwijder
        </button>
        <div className="sheet-actions">
          <button type="button" className="button" onClick={onClose}>
            Annuleer
          </button>
          <button type="submit" className="button primary" disabled={saving}>
            Bewaar
          </button>
        </div>
      </form>
    </div>
  );
}
