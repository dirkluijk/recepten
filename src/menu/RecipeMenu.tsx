import { CalendarDays, History, Plus } from "lucide-react";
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
import { addToMenu, fetchRecipeInfo, MenuError, type RecipeMenuInfo } from "./api.ts";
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
  const [added, setAdded] = useState(0);
  const [denied, setDenied] = useState(false);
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

  if (denied) return null;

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
      <button
        type="button"
        className="text-button accent add-to-menu"
        disabled={!online}
        onClick={() => setAdding(true)}
      >
        <Plus {...iconProps} size={16} />
        Zet op het weekmenu
      </button>
      {adding && (
        <AddToMenuSheet
          recipe={recipe}
          onClose={() => setAdding(false)}
          onAdded={() => {
            setAdding(false);
            setAdded((count) => count + 1);
            void load();
          }}
        />
      )}
      <Toast message="Op het menu gezet" id={added} />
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
