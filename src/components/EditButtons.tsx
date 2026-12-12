import { Pencil, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocation } from "react-router";
import { useEditor } from "../auth/editor.tsx";
import { useOffline } from "../offline/context.ts";
import { iconProps } from "./icons.ts";

const offlineHint = "Bewerken kan weer zodra je online bent.";

export function NewRecipeButton() {
  const { requestEdit } = useEditor();
  const { online } = useOffline();
  return (
    <button
      type="button"
      className="button primary new-recipe"
      disabled={!online}
      title={online ? undefined : offlineHint}
      onClick={() => requestEdit("/nieuw")}
    >
      <Plus {...iconProps} size={18} />
      Nieuw recept
    </button>
  );
}

export function EditRecipeButton({ slug, className }: { slug: string; className?: string }) {
  const { requestEdit } = useEditor();
  const { online } = useOffline();
  return (
    <button
      type="button"
      className={className ? `round-button ${className}` : "round-button"}
      aria-label="Bewerken"
      disabled={!online}
      title={online ? "Bewerken" : offlineHint}
      onClick={() => requestEdit(`/recept/${slug}/bewerken`)}
    >
      <Pencil {...iconProps} size={18} />
    </button>
  );
}

/** "Opgeslagen" for a moment after the editor saved and came back here. */
export function SavedToast() {
  const location = useLocation();
  const saved = (location.state as { saved?: boolean } | null)?.saved === true;
  const [visible, setVisible] = useState(saved);

  useEffect(() => {
    if (!saved) return;
    setVisible(true);
    const timer = setTimeout(() => setVisible(false), 2500);
    return () => clearTimeout(timer);
  }, [saved]);

  return visible ? (
    <p className="toast" role="status">
      Opgeslagen
    </p>
  ) : null;
}
