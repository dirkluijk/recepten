import { Trash2 } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useLocation } from "react-router";
import { useEditor } from "../auth/editor.tsx";
import { ConfirmDialog } from "../components/ConfirmDialog.tsx";
import { iconProps } from "../components/icons.ts";
import { today } from "../menu/format.ts";
import { useOffline } from "../offline/context.ts";

const reactions = ["😋", "👍", "🤔"] as const;
type Reaction = (typeof reactions)[number];

interface RecipeComment {
  id: number;
  eatenOn: string;
  reaction: Reaction | null;
  text: string;
  author: string;
  mine: boolean;
}

const longDate = new Intl.DateTimeFormat("nl-NL", {
  day: "numeric",
  month: "long",
  year: "numeric",
});
const dateText = (date: string) => longDate.format(new Date(`${date}T12:00:00`));

async function request(method: string, path: string, body?: unknown): Promise<unknown> {
  const response = await fetch(path, {
    method,
    ...(body === undefined
      ? {}
      : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { error?: string } | null;
    throw Object.assign(new Error(data?.error ?? "Dat lukte niet."), { status: response.status });
  }
  return response.status === 204 ? null : response.json();
}

/** Comments on a recipe, for editors only: a small log of when it was eaten and what they thought. */
export function RecipeComments({ slug }: { slug: string }) {
  if (useEditor().status !== "editor") return null;
  return <CommentLog slug={slug} />;
}

function CommentLog({ slug }: { slug: string }) {
  const { online } = useOffline();
  const [comments, setComments] = useState<RecipeComment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<RecipeComment | null>(null);
  const [denied, setDenied] = useState(false);
  const titleId = useId();
  const { hash } = useLocation();
  const section = useRef<HTMLElement>(null);
  const scrolled = useRef(false);

  const load = useCallback(async () => {
    try {
      setComments((await request("GET", `/api/edit/recipes/${slug}/comments`)) as RecipeComment[]);
    } catch (problem) {
      setComments(null);
      // A session that ran out: the section goes, as the week menu block does.
      if ((problem as { status?: number }).status === 401) setDenied(true);
    }
  }, [slug]);

  useEffect(() => {
    void load();
  }, [load]);

  // A tap on a comment notification opens /recept/<slug>#opmerkingen. The section only appears
  // after the recipe and the log have loaded, too late for the browser's own jump to the hash.
  useEffect(() => {
    if (comments === null || scrolled.current || hash !== "#opmerkingen") return;
    scrolled.current = true;
    section.current?.scrollIntoView({ block: "start" });
  }, [comments, hash]);

  /** Runs an action and reloads the log; false when it failed, so a form keeps what was typed. */
  const act = async (action: () => Promise<unknown>): Promise<boolean> => {
    setError(null);
    try {
      await action();
      await load();
      return true;
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem));
      return false;
    }
  };

  if (denied) return null;

  return (
    <section ref={section} id="opmerkingen" className="comments" aria-labelledby={titleId}>
      <h2 id={titleId}>Opmerkingen</h2>
      {comments && comments.length > 0 && (
        <ul className="comment-list">
          {comments.map((comment) => (
            <li key={comment.id}>
              <p className="comment-meta">
                {comment.reaction && <span className="comment-reaction">{comment.reaction}</span>}
                <span>
                  {dateText(comment.eatenOn)} · {comment.author}
                </span>
                {comment.mine && (
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Verwijder opmerking"
                    disabled={!online}
                    onClick={() => setRemoving(comment)}
                  >
                    <Trash2 {...iconProps} size={14} />
                  </button>
                )}
              </p>
              <p className="comment-text">{comment.text}</p>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="error-banner">
          {error}
        </p>
      )}
      <CommentForm
        online={online}
        onAdd={(body) => act(() => request("POST", `/api/edit/recipes/${slug}/comments`, body))}
      />
      {removing && (
        <ConfirmDialog
          title="Opmerking verwijderen?"
          body={removing.text}
          confirm="Verwijder"
          danger
          onConfirm={() => {
            const id = removing.id;
            setRemoving(null);
            void act(() => request("DELETE", `/api/edit/comments/${id}`));
          }}
          onCancel={() => setRemoving(null)}
        />
      )}
    </section>
  );
}

function CommentForm({
  online,
  onAdd,
}: {
  online: boolean;
  onAdd: (body: { eatenOn: string; reaction: Reaction | null; text: string }) => Promise<boolean>;
}) {
  const [eatenOn, setEatenOn] = useState(today);
  const [reaction, setReaction] = useState<Reaction | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const dateId = useId();
  const textId = useId();

  return (
    <form
      className="comment-form"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!text.trim()) return;
        setBusy(true);
        const saved = await onAdd({ eatenOn, reaction, text: text.trim() });
        setBusy(false);
        if (!saved) return;
        setText("");
        setReaction(null);
      }}
    >
      <div className="comment-form-row">
        <label htmlFor={dateId}>Gegeten op</label>
        <input
          id={dateId}
          className="input"
          type="date"
          value={eatenOn}
          max={today()}
          onChange={(event) => setEatenOn(event.target.value)}
        />
        <fieldset className="chips comment-reactions">
          <legend className="visually-hidden">Reactie</legend>
          {reactions.map((item) => (
            <button
              key={item}
              type="button"
              className="chip"
              aria-pressed={reaction === item}
              onClick={() => setReaction(reaction === item ? null : item)}
            >
              {item}
            </button>
          ))}
        </fieldset>
      </div>
      <label htmlFor={textId} className="visually-hidden">
        Opmerking
      </label>
      <textarea
        id={textId}
        className="input"
        rows={2}
        placeholder="Wat viel op? Bijv. de volgende keer minder zout."
        value={text}
        maxLength={2000}
        onChange={(event) => setText(event.target.value)}
      />
      <button type="submit" className="button small" disabled={!online || busy || !text.trim()}>
        Voeg toe
      </button>
    </form>
  );
}
