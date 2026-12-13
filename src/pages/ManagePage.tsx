import { Plus } from "lucide-react";
import { useState } from "react";
import { type ChapterMode, chapterColors, chapterModes } from "../../shared/schema.ts";
import type { Chapter, Label } from "../../shared/types.ts";
import { useEditor } from "../auth/editor.tsx";
import { AccountRow } from "../components/AccountLink.tsx";
import { ConfirmDialog } from "../components/ConfirmDialog.tsx";
import { iconProps, labelIcons } from "../components/icons.ts";
import { LabelIcon } from "../components/Labels.tsx";
import { RecipeSkeleton } from "../components/States.tsx";
import { Switch } from "../components/Switch.tsx";
import { TabBar } from "../components/TabBar.tsx";
import { ThemeSwitch } from "../components/ThemeSwitch.tsx";
import { TopBar } from "../components/TopBar.tsx";
import { useBook, useReloadBook } from "../data/book.tsx";
import { modeOf, modeTexts } from "../lib/chapterMode.ts";
import { useOffline } from "../offline/context.ts";
import { useHoldUpdate } from "../offline/hold.ts";
import { OfflineBanner } from "../offline/OfflineStatus.tsx";
import { VersionLine } from "../offline/VersionLine.tsx";
import { WhatsNewRow } from "../whatsnew/WhatsNew.tsx";
import { ManagePhotos } from "./ManagePhotos.tsx";
import { ManageReminders } from "./ManageReminders.tsx";
import { ManageThemes } from "./ManageThemes.tsx";
import { ManageUnits } from "./ManageUnits.tsx";

const colorNames: Record<(typeof chapterColors)[number], string> = {
  terracotta: "Terracotta",
  saffron: "Saffraan",
  herb: "Kruidengroen",
  plum: "Pruim",
  teal: "Petrol",
  indigo: "Indigo",
  olive: "Olijf",
  blue: "Blauw",
};

async function send(method: string, path: string, body?: unknown) {
  const response = await fetch(path, {
    method,
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error ?? "Opslaan lukt niet.");
  }
}

/** Chapters, labels and units: add, rename, recolour, reorder or remove. */
export function ManagePage() {
  const book = useBook();
  const { status, requestEdit, firstName } = useEditor();
  const reload = useReloadBook();
  const { online } = useOffline();
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  if (book.status !== "ready" || status === "unknown") {
    return <RecipeSkeleton />;
  }
  if (status === "anonymous") {
    return (
      <main className="auth-page">
        <h1>Inloggen</h1>
        <p>Alleen nodig om te bewerken.</p>
        <button type="button" className="button primary" onClick={() => requestEdit("/beheer")}>
          Log in
        </button>
        <ThemeSwitch />
      </main>
    );
  }

  const run = async (action: () => Promise<void>, done: string) => {
    setMessage(null);
    try {
      await action();
      await reload();
      setMessage({ text: done, error: false });
    } catch (problem) {
      setMessage({
        text: problem instanceof Error ? problem.message : String(problem),
        error: true,
      });
    }
  };

  return (
    <div className="page">
      <TopBar />
      <OfflineBanner />
      <main className="manage">
        <h1>{firstName ?? "Mijn"}</h1>
        <ThemeSwitch />
        <AccountRow />
        <WhatsNewRow />
        {message && (
          <p
            role={message.error ? "alert" : "status"}
            className={message.error ? "error-banner" : "saved"}
          >
            {message.text}
          </p>
        )}

        <ManageReminders online={online} />

        <section aria-labelledby="manage-chapters">
          <h2 id="manage-chapters">Hoofdstukken</h2>
          <ul className="manage-list">
            {book.chapters.map((chapter) => (
              <ChapterRow
                key={chapter.slug}
                chapter={chapter}
                online={online}
                onSave={(body) =>
                  run(
                    () => send("PUT", `/api/edit/chapters/${chapter.slug}`, body),
                    "Hoofdstuk bewaard.",
                  )
                }
                onDelete={() =>
                  run(
                    () => send("DELETE", `/api/edit/chapters/${chapter.slug}`),
                    "Hoofdstuk verwijderd.",
                  )
                }
              />
            ))}
          </ul>
          <NewChapter
            online={online}
            onAdd={(body) =>
              run(() => send("POST", "/api/edit/chapters", body), "Hoofdstuk toegevoegd.")
            }
          />
        </section>

        <section aria-labelledby="manage-labels">
          <h2 id="manage-labels">Labels</h2>
          <ul className="manage-list">
            {book.labels.map((label) => (
              <LabelRow
                key={label.slug}
                label={label}
                online={online}
                onSave={(body) =>
                  run(() => send("PUT", `/api/edit/labels/${label.slug}`, body), "Label bewaard.")
                }
                onDelete={() =>
                  run(() => send("DELETE", `/api/edit/labels/${label.slug}`), "Label verwijderd.")
                }
              />
            ))}
          </ul>
          <NewLabel
            online={online}
            onAdd={(body) => run(() => send("POST", "/api/edit/labels", body), "Label toegevoegd.")}
          />
        </section>

        <ManageUnits units={book.units} online={online} send={send} run={run} />

        <ManageThemes online={online} send={send} run={run} />
        <ManagePhotos recipes={book.recipes} online={online} />
        <VersionLine />
      </main>
      <TabBar />
    </div>
  );
}

type ChapterInput = { name: string; color: (typeof chapterColors)[number]; mode: ChapterMode };

function ModeSelect({
  value,
  onChange,
  label,
}: {
  value: ChapterMode;
  onChange: (mode: ChapterMode) => void;
  label: string;
}) {
  return (
    <select
      className="input"
      aria-label={label}
      title="Knop op de receptpagina"
      value={value}
      onChange={(event) => onChange(event.target.value as ChapterMode)}
    >
      {chapterModes.map((mode) => (
        <option key={mode} value={mode}>
          {modeTexts[mode].name} ({modeTexts[mode].start})
        </option>
      ))}
    </select>
  );
}

function ColorSelect({
  value,
  onChange,
  label,
}: {
  value: ChapterInput["color"];
  onChange: (color: ChapterInput["color"]) => void;
  label: string;
}) {
  return (
    <select
      className="input"
      aria-label={label}
      value={value}
      data-color={value}
      onChange={(event) => onChange(event.target.value as ChapterInput["color"])}
    >
      {chapterColors.map((color) => (
        <option key={color} value={color}>
          {colorNames[color]}
        </option>
      ))}
    </select>
  );
}

function ChapterRow({
  chapter,
  online,
  onSave,
  onDelete,
}: {
  chapter: Chapter;
  online: boolean;
  onSave: (body: ChapterInput) => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(chapter.name);
  const [color, setColor] = useState(
    (chapterColors as readonly string[]).includes(chapter.color)
      ? (chapter.color as ChapterInput["color"])
      : "terracotta",
  );
  const [mode, setMode] = useState(modeOf(chapter));
  const [confirm, setConfirm] = useState(false);
  const changed = name !== chapter.name || color !== chapter.color || mode !== modeOf(chapter);
  useHoldUpdate(changed);

  return (
    <li>
      <span className="dot" data-color={color} />
      <input
        className="input"
        aria-label={`Naam van ${chapter.name}`}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <ColorSelect value={color} onChange={setColor} label={`Kleur van ${chapter.name}`} />
      <ModeSelect value={mode} onChange={setMode} label={`Modus van ${chapter.name}`} />
      <button
        type="button"
        className="button small"
        disabled={!online || !changed}
        onClick={() => onSave({ name, color, mode })}
      >
        Bewaar
      </button>
      <button
        type="button"
        className="link-button"
        disabled={!online || chapter.recipeCount > 0}
        title={chapter.recipeCount > 0 ? "Er staan nog recepten in dit hoofdstuk." : undefined}
        onClick={() => setConfirm(true)}
      >
        Verwijder
      </button>
      {confirm && (
        <ConfirmDialog
          title={`${chapter.name} verwijderen?`}
          body="Het hoofdstuk is leeg en gaat weg."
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

function NewChapter({ online, onAdd }: { online: boolean; onAdd: (body: ChapterInput) => void }) {
  const [name, setName] = useState("");
  const [color, setColor] = useState<ChapterInput["color"]>("indigo");
  const [mode, setMode] = useState<ChapterMode>("bereiden");
  useHoldUpdate(name.trim() !== "");
  return (
    <form
      className="manage-new"
      onSubmit={(event) => {
        event.preventDefault();
        if (!name.trim()) return;
        onAdd({ name: name.trim(), color, mode });
        setName("");
      }}
    >
      <input
        className="input"
        aria-label="Nieuw hoofdstuk"
        placeholder="Nieuw hoofdstuk"
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <ColorSelect value={color} onChange={setColor} label="Kleur van het nieuwe hoofdstuk" />
      <ModeSelect value={mode} onChange={setMode} label="Modus van het nieuwe hoofdstuk" />
      <button type="submit" className="button small" disabled={!online || !name.trim()}>
        <Plus {...iconProps} size={16} />
        Hoofdstuk
      </button>
    </form>
  );
}

type LabelInput = { name: string; icon: string; allowsPossible: boolean };

function IconSelect({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (icon: string) => void;
  label: string;
}) {
  return (
    <select
      className="input"
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      {Object.keys(labelIcons).map((icon) => (
        <option key={icon} value={icon}>
          {icon}
        </option>
      ))}
    </select>
  );
}

function LabelRow({
  label,
  online,
  onSave,
  onDelete,
}: {
  label: Label;
  online: boolean;
  onSave: (body: LabelInput) => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(label.name);
  const [icon, setIcon] = useState(label.icon);
  const [allowsPossible, setAllowsPossible] = useState(label.allowsPossible);
  const [confirm, setConfirm] = useState(false);
  const changed =
    name !== label.name || icon !== label.icon || allowsPossible !== label.allowsPossible;
  useHoldUpdate(changed);

  return (
    <li>
      <LabelIcon label={{ ...label, icon }} size={18} />
      <input
        className="input"
        aria-label={`Naam van ${label.name}`}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <IconSelect value={icon} onChange={setIcon} label={`Icoon van ${label.name}`} />
      <Switch label="Kan ook “mogelijk”" checked={allowsPossible} onChange={setAllowsPossible} />
      <button
        type="button"
        className="button small"
        disabled={!online || !changed}
        onClick={() => onSave({ name, icon, allowsPossible })}
      >
        Bewaar
      </button>
      <button
        type="button"
        className="link-button"
        disabled={!online}
        onClick={() => setConfirm(true)}
      >
        Verwijder
      </button>
      {confirm && (
        <ConfirmDialog
          title={`${label.name} verwijderen?`}
          body="Het label verdwijnt ook bij alle recepten die het hebben."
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

function NewLabel({ online, onAdd }: { online: boolean; onAdd: (body: LabelInput) => void }) {
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("leaf");
  useHoldUpdate(name.trim() !== "");
  return (
    <form
      className="manage-new"
      onSubmit={(event) => {
        event.preventDefault();
        if (!name.trim()) return;
        onAdd({ name: name.trim(), icon, allowsPossible: false });
        setName("");
      }}
    >
      <input
        className="input"
        aria-label="Nieuw label"
        placeholder="Nieuw label"
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <IconSelect value={icon} onChange={setIcon} label="Icoon van het nieuwe label" />
      <button type="submit" className="button small" disabled={!online || !name.trim()}>
        <Plus {...iconProps} size={16} />
        Label
      </button>
    </form>
  );
}
