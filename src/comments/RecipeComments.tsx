import { Pencil, Trash2 } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useLocation } from "react-router";
import { useEditor } from "../auth/editor.tsx";
import { AutoGrowTextarea } from "../components/AutoGrowTextarea.tsx";
import { ConfirmDialog } from "../components/ConfirmDialog.tsx";
import { iconProps } from "../components/icons.ts";
import { today } from "../menu/format.ts";
import { useOffline } from "../offline/context.ts";

const reactions = ["😋", "👍", "🤔"] as const;
type Reaction = (typeof reactions)[number];
const reactionNames: Record<Reaction, string> = { "😋": "Heerlijk", "👍": "Goed", "🤔": "Twijfel" };

type CommentBody = { eatenOn: string; reaction: Reaction | null; text: string };

interface RecipeComment {
  id: number;
  eatenOn: string;
  reaction: Reaction | null;
  text: string;
  author: string;
  mine: boolean;
}

const dayMonth = new Intl.DateTimeFormat("nl-NL", { day: "numeric", month: "long" });
const withYear = new Intl.DateTimeFormat("nl-NL", {
  day: "numeric",
  month: "long",
  year: "numeric",
});
/** "14 december", with the year only when it is not this year. */
const dateText = (date: string) =>
  (date.slice(0, 4) === today().slice(0, 4) ? dayMonth : withYear).format(
    new Date(`${date}T12:00:00`),
  );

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
  const [editing, setEditing] = useState<number | null>(null);
  const [edited, setEdited] = useState<number | null>(null);
  const stopEditing = () => {
    setEdited(editing);
    setEditing(null);
  };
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
    section.current?.focus({ preventScroll: true });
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
    <section
      ref={section}
      id="opmerkingen"
      className="comments"
      aria-labelledby={titleId}
      tabIndex={-1}
    >
      <h2 id={titleId}>Opmerkingen</h2>
      {comments && comments.length === 0 && (
        <p className="comment-empty">Nog geen opmerkingen. Schrijf op wat opviel na het eten.</p>
      )}
      {comments && comments.length > 0 && (
        <ul className="comment-list">
          {comments.map((comment) =>
            editing === comment.id ? (
              <li key={comment.id} className="comment editing">
                <CommentForm
                  initial={comment}
                  online={online}
                  submit="Bewaar"
                  onCancel={stopEditing}
                  onSave={async (body) => {
                    const saved = await act(() =>
                      request("PUT", `/api/edit/comments/${comment.id}`, body),
                    );
                    if (saved) stopEditing();
                    return saved;
                  }}
                />
              </li>
            ) : (
              <CommentItem
                key={comment.id}
                comment={comment}
                focus={edited === comment.id}
                online={online}
                onEdit={() => setEditing(comment.id)}
                onRemove={() => setRemoving(comment)}
              />
            ),
          )}
        </ul>
      )}
      {error && (
        <p role="alert" className="error-banner">
          {error}
        </p>
      )}
      <CommentForm
        online={online}
        submit="Voeg toe"
        onSave={(body) => act(() => request("POST", `/api/edit/recipes/${slug}/comments`, body))}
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

function CommentItem({
  comment,
  focus,
  online,
  onEdit,
  onRemove,
}: {
  comment: RecipeComment;
  online: boolean;
  onEdit: () => void;
  onRemove: () => void;
  /** Back from editing, saved or cancelled: the keyboard lands where it left. */
  focus: boolean;
}) {
  const edit = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (focus) edit.current?.focus();
  }, [focus]);

  return (
    <li className="comment">
      {comment.reaction ? (
        <span className="comment-reaction" role="img" aria-label={reactionNames[comment.reaction]}>
          {comment.reaction}
        </span>
      ) : (
        <span className="comment-reaction" aria-hidden="true" />
      )}
      <div className="comment-body">
        <p className="comment-meta">
          <b>{comment.author}</b> · {dateText(comment.eatenOn)}
        </p>
        <p className="comment-text">{comment.text}</p>
      </div>
      {comment.mine && (
        <div className="comment-actions">
          <button
            ref={edit}
            type="button"
            className="icon-button"
            aria-label="Bewerk opmerking"
            title="Bewerk"
            disabled={!online}
            onClick={onEdit}
          >
            <Pencil {...iconProps} size={16} />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label="Verwijder opmerking"
            title="Verwijder"
            disabled={!online}
            onClick={onRemove}
          >
            <Trash2 {...iconProps} size={16} />
          </button>
        </div>
      )}
    </li>
  );
}

function CommentForm({
  initial,
  online,
  submit,
  onSave,
  onCancel,
}: {
  initial?: CommentBody;
  online: boolean;
  submit: string;
  onSave: (body: CommentBody) => Promise<boolean>;
  onCancel?: () => void;
}) {
  const [eatenOn, setEatenOn] = useState(initial?.eatenOn ?? today);
  const [reaction, setReaction] = useState<Reaction | null>(initial?.reaction ?? null);
  const [text, setText] = useState(initial?.text ?? "");
  const [busy, setBusy] = useState(false);
  const dateId = useId();
  const textId = useId();
  const field = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!onCancel) return;
    const area = field.current;
    area?.focus();
    area?.setSelectionRange(area.value.length, area.value.length);
  }, [onCancel]);

  return (
    <form
      className={onCancel ? "comment-form editing" : "comment-form"}
      onKeyDown={(event) => {
        if (event.key === "Escape" && onCancel) {
          event.stopPropagation();
          onCancel();
        }
      }}
      onSubmit={async (event) => {
        event.preventDefault();
        if (!text.trim()) return;
        setBusy(true);
        const saved = await onSave({ eatenOn, reaction, text: text.trim() });
        setBusy(false);
        if (!saved || onCancel) return;
        setText("");
        setReaction(null);
      }}
    >
      <label htmlFor={textId} className="visually-hidden">
        Opmerking
      </label>
      <AutoGrowTextarea
        ref={field}
        id={textId}
        className="input"
        rows={2}
        placeholder="Wat viel op? Bijv. de volgende keer minder zout."
        value={text}
        maxLength={2000}
        onChange={(event) => setText(event.target.value)}
      />
      <div className="comment-form-row">
        <label htmlFor={dateId}>Gegeten op</label>
        <input
          id={dateId}
          className="input comment-date"
          type="date"
          value={eatenOn}
          max={today()}
          onChange={(event) => setEatenOn(event.target.value)}
        />
        <fieldset className="comment-reactions">
          <legend className="visually-hidden">Reactie</legend>
          {reactions.map((item) => (
            <button
              key={item}
              type="button"
              className="comment-reaction-choice"
              aria-label={reactionNames[item]}
              title={reactionNames[item]}
              aria-pressed={reaction === item}
              onClick={() => setReaction(reaction === item ? null : item)}
            >
              <span aria-hidden="true">{item}</span>
            </button>
          ))}
        </fieldset>
      </div>
      {/* Room for the public/private switch of TASK-83, on the left of the buttons. */}
      <div className="comment-form-foot">
        {onCancel && (
          <button type="button" className="button small" onClick={onCancel}>
            Annuleer
          </button>
        )}
        <button
          type="submit"
          className="button small primary"
          disabled={!online || busy || !text.trim()}
        >
          {submit}
        </button>
      </div>
    </form>
  );
}
