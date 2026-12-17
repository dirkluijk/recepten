import {
  BookOpen,
  CalendarPlus,
  ExternalLink,
  Lightbulb,
  Link2,
  Pin,
  Smile,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import type { MenuIdea } from "../../shared/types.ts";
import { iconProps } from "../components/icons.ts";
import { ListSkeleton, LoadFailed } from "../components/States.tsx";
import { Toast } from "../components/Toast.tsx";
import { useMenuAccess } from "../menu/access.ts";
import {
  addIdeas,
  fetchIdeas,
  MenuError,
  pinIdea,
  removeIdea,
  removeRecipeIdea,
  saveIdea,
} from "../menu/api.ts";
import { domain } from "../menu/format.ts";
import { IdeaPlanSheet } from "../menu/IdeaPlanSheet.tsx";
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
import { Surprise } from "../menu/Surprise.tsx";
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
  const [planning, setPlanning] = useState<MenuIdea | null>(null);
  const [lifted, setLifted] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { online } = useOffline();

  // A recipe for later leaves the list at once and only goes on the server after the toast.
  const removal = useRef<{ idea: MenuIdea; timer: number } | null>(null);
  const [removed, setRemoved] = useState<{ idea: MenuIdea; id: number } | null>(null);

  const reload = useCallback(async () => {
    try {
      const loaded = await fetchIdeas();
      setIdeas(loaded.filter((idea) => idea.id !== removal.current?.idea.id));
    } catch (problem) {
      setIdeas(problem instanceof MenuError && problem.unauthorized ? "unauthorized" : "error");
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const sendRemoval = useCallback(
    (idea: MenuIdea) => {
      if (!idea.recipe) return;
      removeRecipeIdea(idea.recipe.slug)
        .catch((problem: unknown) =>
          setError(problem instanceof Error ? problem.message : "Van ideetjes halen lukt niet."),
        )
        .finally(() => {
          if (!removal.current) void reload();
        });
    },
    [reload],
  );

  // A pending removal still happens when the page closes.
  useEffect(
    () => () => {
      const pending = removal.current;
      if (!pending) return;
      window.clearTimeout(pending.timer);
      removal.current = null;
      if (pending.idea.recipe) void removeRecipeIdea(pending.idea.recipe.slug).catch(() => {});
    },
    [],
  );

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

  const removeLater = (idea: MenuIdea) => {
    const previous = removal.current;
    if (previous) {
      window.clearTimeout(previous.timer);
      sendRemoval(previous.idea);
    }
    setError(null);
    const timer = window.setTimeout(() => {
      removal.current = null;
      sendRemoval(idea);
    }, 4000);
    removal.current = { idea, timer };
    setIdeas((current) =>
      Array.isArray(current) ? current.filter((item) => item.id !== idea.id) : current,
    );
    setRemoved({ idea, id: Date.now() });
  };

  const undo = () => {
    const pending = removal.current;
    if (!pending) return;
    window.clearTimeout(pending.timer);
    removal.current = null;
    setRemoved(null);
    void reload();
  };

  const pin = async (idea: MenuIdea) => {
    const pinned = !idea.pinned;
    setError(null);
    setLifted(pinned ? idea.id : null);
    // At once on screen: a newly pinned idea goes to the top, an unpinned one below the pinned.
    setIdeas((current) => (Array.isArray(current) ? repin(current, idea.id, pinned) : current));
    try {
      await pinIdea(idea.id, pinned);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Vastpinnen lukt niet.");
    }
    void reload();
  };

  return (
    <ListPage>
      {Array.isArray(ideas) && <Surprise ideas={ideas} />}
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
                    lifted={lifted === idea.id}
                    onEdit={() => setEditing(idea)}
                    onPin={() => void pin(idea)}
                    onPlan={() => setPlanning(idea)}
                    onRemove={() => removeLater(idea)}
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
      {planning && <IdeaPlanSheet idea={planning} onClose={() => setPlanning(null)} />}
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
      <Toast
        message={removed ? "Van de lijst gehaald" : null}
        id={removed?.id ?? 0}
        duration={4000}
        action={{ label: "Ongedaan maken", onClick: undo }}
      />
    </ListPage>
  );
}

/** The list after pinning or unpinning one idea, in the order the server will send it. */
export function repin(ideas: MenuIdea[], id: number, pinned: boolean): MenuIdea[] {
  const idea = ideas.find((item) => item.id === id);
  if (!idea) return ideas;
  const others = ideas.filter((item) => item.id !== id);
  const changed = { ...idea, pinned };
  if (pinned)
    return [
      changed,
      ...others.filter((item) => item.pinned),
      ...others.filter((item) => !item.pinned),
    ];
  const rest = [...others.filter((item) => !item.pinned), changed].sort((a, b) => a.id - b.id);
  return [...others.filter((item) => item.pinned), ...rest];
}

function IdeaRow({
  idea,
  disabled,
  lifted,
  onEdit,
  onPin,
  onPlan,
  onRemove,
}: {
  idea: MenuIdea;
  disabled: boolean;
  lifted: boolean;
  onEdit: () => void;
  onPin: () => void;
  onPlan: () => void;
  /** Only for a recipe for later, which has no sheet of its own. */
  onRemove: () => void;
}) {
  const Icon = idea.recipe ? BookOpen : idea.kind === "easy" ? Smile : idea.url ? Link2 : Lightbulb;
  return (
    <li
      className={idea.recipe ? "list-row later-row" : "list-row"}
      data-planned={idea.planned ? true : undefined}
      data-pinned={idea.pinned || undefined}
      data-lifted={lifted || undefined}
    >
      <div className="list-row-body">
        {idea.recipe ? (
          // A recipe for later opens the recipe; it comes off the list from there or once eaten.
          <Link className="list-row-main" to={`/recept/${idea.recipe.slug}`}>
            <span className="list-icon">
              <Icon {...iconProps} size={16} />
            </span>
            <span className="list-text">{idea.text}</span>
          </Link>
        ) : (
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
        )}
        {idea.recipe && <span className="list-domain">Recept · {idea.recipe.chapter}</span>}
        {idea.url && (
          <a className="list-domain" href={idea.url} target="_blank" rel="noreferrer">
            <ExternalLink {...iconProps} size={12} />
            {domain(idea.url)}
          </a>
        )}
      </div>
      <PlannedChip date={idea.planned} />
      {/* An idea is tried once, so a planned one only shows its day; an easy dish can come back. */}
      {(idea.kind === "easy" || !idea.planned) && (
        <button
          type="button"
          className="text-button accent list-plan"
          aria-label={`Plan ${idea.text}`}
          disabled={disabled}
          onClick={onPlan}
        >
          <CalendarPlus {...iconProps} size={16} />
          Plan
        </button>
      )}
      <button
        type="button"
        className="pin-button"
        aria-pressed={idea.pinned}
        aria-label={idea.pinned ? `Maak ${idea.text} los` : `Pin ${idea.text} vast`}
        title={idea.pinned ? "Losmaken" : "Vastpinnen"}
        disabled={disabled}
        onClick={onPin}
      >
        <Pin {...iconProps} size={17} />
      </button>
      {idea.recipe && (
        <button
          type="button"
          className="pin-button"
          aria-label={`Haal ${idea.text} van de lijst`}
          title="Van de lijst"
          disabled={disabled}
          onClick={onRemove}
        >
          <X {...iconProps} size={17} />
        </button>
      )}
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
