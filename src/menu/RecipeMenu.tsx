import { CalendarDays, History, Plus, Star } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import type { Recipe } from "../../shared/types.ts";
import { iconProps } from "../components/icons.ts";
import { Toast } from "../components/Toast.tsx";
import { useBook } from "../data/book.tsx";
import { momentOf } from "../lib/chapterMoment.ts";
import { momentText } from "../lib/momentText.ts";
import { useOffline } from "../offline/context.ts";
import { useMenuAccess } from "./access.ts";
import {
  addRecipeIdea,
  addToMenu,
  fetchRecipeInfo,
  MenuError,
  type RecipeMenuInfo,
  removeRecipeIdea,
} from "./api.ts";
import { celebrateFilledWeek, withAddedDish } from "./celebrate.ts";
import { dayMonth, shortDay, today } from "./format.ts";
import { PlanSheet } from "./PlanSheet.tsx";

/** "zo 29 nov" */
const shortDate = (date: string) => `${shortDay(date).toLowerCase()} ${dayMonth(date)}`;

/** For editors on a recipe page: when it was eaten, when it is planned, and put it on the menu. */
export function RecipeMenu({ recipe }: { recipe: Recipe }) {
  if (useMenuAccess() !== "yes") return null;
  return <RecipeMenuBlock recipe={recipe} />;
}

function RecipeMenuBlock({ recipe }: { recipe: Recipe }) {
  const [info, setInfo] = useState<RecipeMenuInfo | null>(null);
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useState<{ text: string; id: number; undo?: (() => void) | undefined }>(
    {
      text: "",
      id: 0,
    },
  );
  const [denied, setDenied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { online } = useOffline();
  const book = useBook();
  const moment =
    book.status === "ready"
      ? momentOf(book.chapters.find((chapter) => chapter.slug === recipe.chapter))
      : "maaltijd";

  const load = useCallback(async () => {
    try {
      setInfo(await fetchRecipeInfo(recipe.slug, today()));
    } catch (error) {
      setInfo(null);
      if (error instanceof MenuError && error.unauthorized) setDenied(true);
    }
  }, [recipe.slug]);

  useEffect(() => {
    void load();
  }, [load]);

  const show = (text: string, undo?: () => void) =>
    setToast((previous) => ({ text, id: previous.id + 1, undo }));

  /** Puts the recipe on Ideetjes or takes it off; the button follows only what the server did. */
  const later = async (on: boolean, undoable: boolean) => {
    setBusy(true);
    setError(null);
    try {
      if (on) {
        const idea = await addRecipeIdea(recipe.slug);
        setInfo((current) => current && { ...current, idea: idea.id });
        if (undoable) show("Bij ideetjes gezet", () => void later(false, false));
        else setToast((previous) => ({ ...previous, text: "" }));
      } else {
        await removeRecipeIdea(recipe.slug);
        setInfo((current) => current && { ...current, idea: null });
        if (undoable) show("Van ideetjes gehaald", () => void later(true, false));
        else setToast((previous) => ({ ...previous, text: "" }));
      }
    } catch (problem) {
      if (problem instanceof MenuError && problem.unauthorized) setDenied(true);
      setError(problem instanceof Error ? problem.message : String(problem));
    } finally {
      setBusy(false);
    }
  };

  if (denied) return null;
  const onList = info?.idea != null;

  return (
    <>
      {info && (info.lastEaten || info.nextPlanned) && (
        <section className="eaten-info" aria-label="Weekmenu">
          {info.lastEaten && (
            <p>
              <History {...iconProps} size={16} />
              <span>
                Laatst {momentText[moment].had} {shortDate(info.lastEaten)} · dit jaar{" "}
                {info.timesThisYear} keer{" "}
                <Link to={`/weekmenu/geschiedenis?datum=${info.lastEaten}`}>
                  {moment === "drankje" ? "Bekijk die dag" : "Wat aten we?"}
                </Link>
              </span>
            </p>
          )}
          {info.nextPlanned && (
            <p>
              <CalendarDays {...iconProps} size={16} />
              <span>Op het menu {shortDate(info.nextPlanned)}</span>
            </p>
          )}
        </section>
      )}
      <div className="recipe-menu-actions">
        <button
          type="button"
          className="text-button accent add-to-menu"
          disabled={!online}
          onClick={() => setAdding(true)}
        >
          <Plus {...iconProps} size={16} />
          Zet op het weekmenu
        </button>
        <button
          type="button"
          className="text-button add-to-menu later"
          aria-pressed={onList}
          disabled={!online || !info || busy}
          onClick={() => void later(!onList, true)}
        >
          <Star {...iconProps} size={16} fill={onList ? "currentColor" : "none"} />
          {onList ? "In ideetjes" : "Voor later"}
        </button>
      </div>
      {error && (
        <p role="alert" className="error-banner">
          {error}
        </p>
      )}
      {adding && (
        <AddToMenuSheet
          recipe={recipe}
          onClose={() => setAdding(false)}
          onAdded={() => {
            setAdding(false);
            show("Op het menu gezet");
            void load();
          }}
        />
      )}
      <Toast
        message={toast.text || null}
        id={toast.id}
        {...(toast.undo
          ? { duration: 4000, action: { label: "Ongedaan maken", onClick: toast.undo } }
          : {})}
      />
    </>
  );
}

function AddToMenuSheet({
  recipe,
  onClose,
  onAdded,
}: {
  recipe: Recipe;
  onClose: () => void;
  onAdded: () => void;
}) {
  return (
    <PlanSheet
      title={`${recipe.title} op het menu`}
      onClose={onClose}
      onConfirm={async (date, menu) => {
        await addToMenu(date, recipe.slug);
        celebrateFilledWeek(menu, withAddedDish(menu, date));
        onAdded();
      }}
    />
  );
}
