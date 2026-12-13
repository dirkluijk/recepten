import { RefreshCw, Sparkles } from "lucide-react";
import { useId, useState } from "react";
import type { Recipe } from "../../shared/types.ts";
import { iconProps } from "../components/icons.ts";
import { useReloadBook } from "../data/book.tsx";
import { useHoldUpdate } from "../offline/hold.ts";

interface Usage {
  remaining: number;
  images: { "4b": number; "9b": number };
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error ?? "Het AI-beeld lukte niet. Probeer het opnieuw.");
  }
  return (response.status === 204 ? null : await response.json()) as T;
}

const strongerHint = "Volgt het recept beter, maar je kunt er maar een paar per dag maken.";

export function budgetText(usage: Usage | null): string {
  if (!usage) return "";
  if (usage.images["4b"] === 0) return "Het dagbudget voor AI-beelden is op.";
  return `Vandaag nog ongeveer ${usage.images["4b"]} AI-beelden (of ${usage.images["9b"]} met het sterkere model).`;
}

/**
 * An AI image for a recipe: make a candidate with 4B, look at it, then use it or try again,
 * also with the stronger, slower and more expensive 9B. Nothing is stored until the editor approves.
 */
export function AiPhoto({
  recipe,
  online,
  onDone,
}: {
  recipe: Recipe;
  online: boolean;
  onDone?: () => void;
}) {
  const reload = useReloadBook();
  const [candidate, setCandidate] = useState<string | null>(null);
  const [busy, setBusy] = useState<"4b" | "9b" | "approve" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [hint, setHint] = useState("");
  useHoldUpdate(candidate !== null || busy !== null);
  const hintId = useId();
  const strongerHintId = useId();

  const generate = async (model: "4b" | "9b") => {
    setBusy(model);
    setError(null);
    try {
      if (candidate) void request("DELETE", `/api/edit/ai/candidates/${candidate}`).catch(() => {});
      const result = await request<{ candidate: string; usage: Usage }>(
        "POST",
        `/api/edit/recipes/${recipe.slug}/photo/generate`,
        hint.trim() ? { model, hint: hint.trim() } : { model },
      );
      setCandidate(result.candidate);
      setUsage(result.usage);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem));
    } finally {
      setBusy(null);
    }
  };

  const approve = async () => {
    if (!candidate) return;
    setBusy("approve");
    setError(null);
    try {
      await request("POST", `/api/edit/recipes/${recipe.slug}/photo/approve`, { candidate });
      setCandidate(null);
      await reload();
      onDone?.();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem));
    } finally {
      setBusy(null);
    }
  };

  const discard = () => {
    if (candidate) void request("DELETE", `/api/edit/ai/candidates/${candidate}`).catch(() => {});
    setCandidate(null);
  };

  const noBudget = usage !== null && usage.images["4b"] === 0;
  const disabled = !online || busy !== null;

  return (
    <div className="ai-photo">
      {candidate && (
        <figure className="ai-candidate">
          <img
            src={`/api/edit/ai/candidates/${candidate}`}
            alt={`AI-voorstel voor ${recipe.title}`}
          />
          <figcaption>AI-beeld, nog niet bewaard</figcaption>
        </figure>
      )}
      <div className="field ai-hint">
        <label htmlFor={hintId}>Aanwijzing (optioneel)</label>
        <input
          id={hintId}
          className="input"
          maxLength={200}
          placeholder="bijv. meer saus, donker bord, van bovenaf"
          value={hint}
          onChange={(event) => setHint(event.target.value)}
        />
      </div>
      <div className="photo-actions">
        {candidate ? (
          <>
            <button
              type="button"
              className="button small primary"
              disabled={disabled}
              onClick={approve}
            >
              Gebruik deze
            </button>
            <button
              type="button"
              className="button small"
              disabled={disabled || noBudget}
              onClick={() => generate("4b")}
            >
              <RefreshCw {...iconProps} size={16} />
              Opnieuw
            </button>
            <button
              type="button"
              className="button small"
              disabled={disabled || (usage !== null && usage.images["9b"] === 0)}
              title={strongerHint}
              aria-describedby={strongerHintId}
              onClick={() => generate("9b")}
            >
              Opnieuw (sterker model)
            </button>
            <button type="button" className="link-button" disabled={disabled} onClick={discard}>
              Annuleer
            </button>
          </>
        ) : (
          <button
            type="button"
            className="button small"
            disabled={disabled || noBudget}
            onClick={() => generate("4b")}
          >
            <Sparkles {...iconProps} size={16} />
            Maak AI-beeld
          </button>
        )}
      </div>
      {candidate && (
        <p id={strongerHintId} className="ai-hint-text">
          {strongerHint}
        </p>
      )}
      {busy === "4b" || busy === "9b" ? (
        <p role="status">
          AI-beeld maken… {busy === "9b" ? "(het sterkere model duurt wat langer)" : ""}
        </p>
      ) : (
        usage && <p className="ai-budget">{budgetText(usage)}</p>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
