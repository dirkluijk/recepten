import { Minus, Plus } from "lucide-react";
import { useEffect, useId, useState } from "react";
import type { FreezerItem } from "../../shared/types.ts";
import { isoWeekOf } from "../../shared/week.ts";
import { iconProps } from "../components/icons.ts";
import { useBackClose } from "../lib/backClose.ts";
import { useSheetExit } from "../lib/motion.ts";
import { freezeLeftover } from "./api.ts";
import { today } from "./format.ts";

// TASK-121: a leftover of a planned recipe dish into the freezer, from the week menu.

export interface LeftoverDish {
  date: string;
  slug: string;
  title: string;
}

/** A dish of today or earlier this week can leave something over; later ones cannot yet. */
export const canFreezeLeftover = (date: string, now = today()) =>
  date <= now && isoWeekOf(date) === isoWeekOf(now);

const portions = (count: number) => `${count} ${count === 1 ? "portie" : "porties"}`;

/** "In de vriezer: 2 porties Chicken casserole" */
export const leftoverSaved = (item: FreezerItem) =>
  `In de vriezer: ${item.count ? `${portions(item.count)} ` : ""}${item.recipe?.title ?? item.name}`;

export function LeftoverSheet({
  dish,
  onClose,
  onSaved,
}: {
  dish: LeftoverDish;
  onClose: () => void;
  onSaved: (item: FreezerItem) => void;
}) {
  const [layerRef, close] = useSheetExit(onClose);
  useBackClose(close);
  const titleId = useId();
  const [count, setCount] = useState(2);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      onSaved(await freezeLeftover(dish.date, dish.slug, count));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Invriezen lukt niet.");
      setSaving(false);
    }
  };

  return (
    <div className="sheet-layer" ref={layerRef}>
      <button type="button" className="sheet-backdrop" aria-label="Sluit" onClick={close} />
      <div
        className="sheet leftover-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <h2 id={titleId}>Restje invriezen</h2>
        <p className="line-sheet-meta">{dish.title}</p>
        <div className="leftover-count">
          <span>Porties</span>
          <span className="basket-count">
            <button
              type="button"
              aria-label="Minder porties"
              disabled={count <= 1}
              onClick={() => setCount(count - 1)}
            >
              <Minus {...iconProps} size={14} />
            </button>
            <span aria-live="polite">{portions(count)}</span>
            <button
              type="button"
              aria-label="Meer porties"
              disabled={count >= 20}
              onClick={() => setCount(count + 1)}
            >
              <Plus {...iconProps} size={14} />
            </button>
          </span>
        </div>
        {error && <p className="picnic-note">{error}</p>}
        <div className="sheet-actions">
          <button type="button" className="button" onClick={close}>
            Annuleer
          </button>
          <button
            type="button"
            className="button primary"
            disabled={saving}
            onClick={() => void save()}
          >
            Bewaar
          </button>
        </div>
      </div>
    </div>
  );
}
