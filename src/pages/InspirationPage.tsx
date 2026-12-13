import { ExternalLink, Lightbulb, Link2, Smile } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { MenuIdea } from "../../shared/types.ts";
import { iconProps } from "../components/icons.ts";
import { ListSkeleton, LoadFailed } from "../components/States.tsx";
import { useMenuAccess } from "../menu/access.ts";
import { addIdeas, fetchIdeas, MenuError, removeIdea, saveIdea } from "../menu/api.ts";
import { domain } from "../menu/format.ts";
import {
  EditSheet,
  ListPage,
  ListSection,
  PasteSheet,
  type PasteTarget,
  PlannedChip,
  QuickAdd,
} from "../menu/ListParts.tsx";
import { parseIdeaLines } from "../menu/lists.ts";
import { useOffline } from "../offline/context.ts";
import { MenuLogin, MenuPage } from "./MenuPage.tsx";

/** Inspiratie: ideas to try once and easy dishes without a recipe. */
export function InspirationPage() {
  if (useMenuAccess() !== "yes") return <MenuPage />;
  return <Inspiration />;
}

type Load = "loading" | "error" | "unauthorized" | MenuIdea[];

function Inspiration() {
  const [ideas, setIdeas] = useState<Load>("loading");
  const [pasting, setPasting] = useState<PasteTarget | null>(null);
  const [editing, setEditing] = useState<MenuIdea | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { online } = useOffline();

  const reload = useCallback(async () => {
    try {
      setIdeas(await fetchIdeas());
    } catch (problem) {
      setIdeas(problem instanceof MenuError && problem.unauthorized ? "unauthorized" : "error");
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  if (ideas === "unauthorized") return <MenuLogin />;

  const add = async (kind: MenuIdea["kind"], text: string) => {
    setError(null);
    try {
      const added = await addIdeas(kind, parseIdeaLines(text));
      setIdeas((current) => (Array.isArray(current) ? [...current, ...added] : current));
      // Reading again also refreshes the offline copy in the service worker.
      void reload();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Toevoegen lukt niet.");
      throw problem;
    }
  };

  return (
    <ListPage>
      {ideas === "loading" && <ListSkeleton label="Inspiratie laden" />}
      {ideas === "error" && <LoadFailed />}
      {error && (
        <p role="alert" className="error-banner">
          {error}
        </p>
      )}
      {Array.isArray(ideas) &&
        (
          [
            ["idea", "Ideetjes", "Eén keer proberen. Na het eten verdwijnt het.", "Nieuw ideetje"],
            [
              "easy",
              "Makkelijk",
              "Vaste gerechten zonder recept. Blijven staan.",
              "Nieuw makkelijk gerecht",
            ],
          ] as const
        ).map(([kind, title, hint, addLabel]) => {
          const list = ideas.filter((idea) => idea.kind === kind);
          return (
            <ListSection
              key={kind}
              title={title}
              count={list.length}
              hint={hint}
              onPaste={online ? () => setPasting(kind) : undefined}
            >
              {list.length === 0 && kind === "idea" && (
                <p className="menu-empty">Nog geen ideetjes.</p>
              )}
              <ul className="list-rows">
                {list.map((idea) => (
                  <IdeaRow
                    key={idea.id}
                    idea={idea}
                    disabled={!online}
                    onEdit={() => setEditing(idea)}
                  />
                ))}
              </ul>
              <QuickAdd label={addLabel} disabled={!online} onAdd={(text) => add(kind, text)} />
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
        <IdeaSheet
          idea={editing}
          onClose={() => setEditing(null)}
          onDone={() => {
            setEditing(null);
            void reload();
          }}
        />
      )}
    </ListPage>
  );
}

function IdeaRow({
  idea,
  disabled,
  onEdit,
}: {
  idea: MenuIdea;
  disabled: boolean;
  onEdit: () => void;
}) {
  const Icon = idea.kind === "easy" ? Smile : idea.url ? Link2 : Lightbulb;
  return (
    <li className="list-row" data-planned={idea.planned ? true : undefined}>
      <div className="list-row-body">
        <button
          type="button"
          className="list-row-main"
          aria-label={`Pas ${idea.text} aan`}
          disabled={disabled}
          onClick={onEdit}
        >
          <span className="list-icon">
            <Icon {...iconProps} size={16} />
          </span>
          <span className="list-text">{idea.text}</span>
        </button>
        {idea.url && (
          <a className="list-domain" href={idea.url} target="_blank" rel="noreferrer">
            <ExternalLink {...iconProps} size={12} />
            {domain(idea.url)}
          </a>
        )}
      </div>
      <PlannedChip date={idea.planned} />
    </li>
  );
}

function IdeaSheet({
  idea,
  onClose,
  onDone,
}: {
  idea: MenuIdea;
  onClose: () => void;
  onDone: () => void;
}) {
  const [text, setText] = useState(idea.text);
  const [url, setUrl] = useState(idea.url ?? "");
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

  return (
    <EditSheet
      title={idea.kind === "idea" ? "Ideetje" : "Makkelijk gerecht"}
      error={error}
      saving={saving}
      onClose={onClose}
      onSave={() =>
        run(() =>
          saveIdea(idea.id, {
            kind: idea.kind,
            text: text.trim(),
            url: idea.kind === "idea" && url.trim() ? url.trim() : null,
          }),
        )
      }
      onRemove={() => run(() => removeIdea(idea.id))}
    >
      <div className="field">
        <label htmlFor="idea-text">Gerecht</label>
        <input
          id="idea-text"
          className="input"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </div>
      {idea.kind === "idea" && (
        <div className="field">
          <label htmlFor="idea-url">Link</label>
          <input
            id="idea-url"
            className="input"
            type="url"
            inputMode="url"
            placeholder="https://"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
          />
        </div>
      )}
    </EditSheet>
  );
}
