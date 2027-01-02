import { Link2, MessageCircle, Share } from "lucide-react";
import { useEffect, useState } from "react";
import type { Recipe } from "../../shared/types.ts";
import { useBackClose } from "../lib/backClose.ts";
import { useSheetExit } from "../lib/motion.ts";
import { copyText, displayUrl, recipeUrl, whatsappUrl } from "../lib/share.ts";
import { iconProps } from "./icons.ts";
import { Photo } from "./Photo.tsx";
import { Switch } from "./Switch.tsx";

export function ShareSheet({
  recipe,
  servings,
  onClose,
  onCopied,
}: {
  recipe: Recipe;
  /** Scaled servings on the page, or null when the recipe shows its own servings. */
  servings: number | null;
  onClose: () => void;
  onCopied: () => void;
}) {
  const [withServings, setWithServings] = useState(servings !== null);
  const url = recipeUrl(window.location.origin, recipe.slug, withServings ? servings : null);
  const canShare = typeof navigator.share === "function";
  const [layerRef, close] = useSheetExit(onClose);
  useBackClose(close);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  const copy = async () => {
    await copyText(url);
    onCopied();
  };

  const shareMore = async () => {
    try {
      await navigator.share({ title: recipe.title, url });
    } catch {
      // Cancelled by the user, or the system sheet is not available after all.
    }
  };

  return (
    <div className="sheet-layer" ref={layerRef}>
      <button type="button" className="sheet-backdrop" aria-label="Sluit delen" onClick={close} />
      <div
        className="sheet share-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-title"
      >
        <h2 id="share-title">Delen</h2>
        <div className="share-card">
          <Photo decorative photoKey={recipe.photoKey} source={recipe.photoSource} />
          <div>
            <p className="share-card-title">{recipe.title}</p>
            <p className="share-card-url">{displayUrl(url)}</p>
          </div>
        </div>
        <ul className="share-options">
          <li>
            <button type="button" className="share-option" onClick={copy}>
              <span className="share-icon">
                <Link2 {...iconProps} size={20} />
              </span>
              Kopieer link
            </button>
          </li>
          <li>
            <a
              className="share-option"
              href={whatsappUrl(recipe.title, url)}
              target="_blank"
              rel="noreferrer"
            >
              <span className="share-icon">
                <MessageCircle {...iconProps} size={20} />
              </span>
              Stuur via WhatsApp
            </a>
          </li>
          {canShare && (
            <li>
              <button type="button" className="share-option" onClick={shareMore}>
                <span className="share-icon">
                  <Share {...iconProps} size={20} />
                </span>
                Meer opties
              </button>
            </li>
          )}
        </ul>
        {servings !== null && (
          <div className="share-servings">
            <Switch
              label={`Voor ${servings} ${servings === 1 ? "persoon" : "personen"}`}
              checked={withServings}
              onChange={setWithServings}
            />
            <p>Hoeveelheden gaan mee in de link</p>
          </div>
        )}
      </div>
    </div>
  );
}
