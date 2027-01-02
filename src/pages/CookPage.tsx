import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ListChecks,
  Minus,
  Plus,
  Sun,
  X,
} from "lucide-react";
import {
  type PointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Link, useParams, useSearchParams } from "react-router";
import type { ChapterMode } from "../../shared/schema.ts";
import type { Recipe } from "../../shared/types.ts";
import { iconProps } from "../components/icons.ts";
import { RecipeSkeleton } from "../components/States.tsx";
import { type IngredientRef, ingredientRefs, ingredientsForSteps } from "../cook/match.ts";
import { type CookProgress, clearProgress, loadProgress, saveProgress } from "../cook/progress.ts";
import { useWakeLock } from "../cook/useWakeLock.ts";
import { useBook } from "../data/book.tsx";
import { formatAmount, formatServings, scaleAmount, servingsFactor } from "../lib/amount.ts";
import { useBack } from "../lib/back.ts";
import { useBackClose } from "../lib/backClose.ts";
import { modeOf, modeTexts } from "../lib/chapterMode.ts";
import { linkedRecipe } from "../lib/linkedRecipe.ts";
import { slideIn, useSheetExit } from "../lib/motion.ts";
import { unitLabel } from "../lib/units.ts";
import { OfflineIndicator } from "../offline/OfflineStatus.tsx";
import { NotFound } from "./NotFound.tsx";

export function CookPage() {
  const book = useBook();
  const { slug } = useParams();
  if (book.status === "loading") return <RecipeSkeleton />;
  const recipe =
    book.status === "ready" ? book.recipes.find((candidate) => candidate.slug === slug) : undefined;
  if (!recipe) return <NotFound />;
  const chapter =
    book.status === "ready" ? book.chapters.find((c) => c.slug === recipe.chapter) : undefined;
  return <Cook recipe={recipe} mode={modeOf(chapter)} />;
}

function parseServings(value: string | null): number | null {
  const number = Number(value);
  return value && Number.isInteger(number) && number > 0 && number <= 99 ? number : null;
}

const swipeDistance = 60;

function Cook({ recipe, mode }: { recipe: Recipe; mode: ChapterMode }) {
  const [params, setParams] = useSearchParams();
  const [progress, setProgress] = useState<CookProgress>(() => loadProgress(recipe.slug));
  const [showAll, setShowAll] = useState(false);
  const awake = useWakeLock(true);
  const swipeStart = useRef<number | null>(null);

  const target = recipe.servings ? parseServings(params.get("p")) : null;
  const servingsText =
    target !== null
      ? formatServings({ min: target, max: null })
      : recipe.servings
        ? formatServings(recipe.servings)
        : null;
  const factor = servingsFactor(recipe.servings, target);
  const refs = ingredientRefs(recipe);
  const total = recipe.steps.length;
  const step = progress.step;

  useEffect(() => saveProgress(recipe.slug, progress), [recipe.slug, progress]);

  const bodyRef = useRef<HTMLElement>(null);
  const shownStep = useRef(step);
  useLayoutEffect(() => {
    if (shownStep.current === step) return;
    const direction = (step ?? -1) > (shownStep.current ?? -1) ? "forward" : "back";
    shownStep.current = step;
    slideIn(bodyRef.current, direction);
  }, [step]);
  const [allRef, closeAll] = useSheetExit(useCallback(() => setShowAll(false), []));
  useBackClose(closeAll, showAll);

  const close = useBack(`/recept/${recipe.slug}${target ? `?p=${target}` : ""}`);
  const finish = () => {
    clearProgress(recipe.slug);
    close();
  };
  const goTo = (next: number | null) => setProgress((current) => ({ ...current, step: next }));
  const forward = () => {
    if (step === null) goTo(0);
    else if (step < total - 1) goTo(step + 1);
    else finish();
  };
  const back = () => {
    if (step !== null) goTo(step > 0 ? step - 1 : null);
  };
  const toggle = (key: string) =>
    setProgress((current) => ({
      ...current,
      ticked: current.ticked.includes(key)
        ? current.ticked.filter((item) => item !== key)
        : [...current.ticked, key],
    }));

  const keyboard = useRef({ forward, back, close });
  keyboard.current = { forward, back, close };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement) return;
      if (event.key === "ArrowRight") keyboard.current.forward();
      if (event.key === "ArrowLeft") keyboard.current.back();
      if (event.key === "Escape") keyboard.current.close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const onPointerDown = (event: PointerEvent) => {
    swipeStart.current = event.clientX;
  };
  const onPointerUp = (event: PointerEvent) => {
    if (swipeStart.current === null) return;
    const distance = event.clientX - swipeStart.current;
    swipeStart.current = null;
    if (distance <= -swipeDistance) forward();
    if (distance >= swipeDistance) back();
  };

  const setServings = (value: number) =>
    setParams(
      recipe.servings && value === recipe.servings.min && recipe.servings.max === null
        ? {}
        : { p: String(value) },
      { replace: true },
    );

  const needed =
    step === null ? [] : (ingredientsForSteps(recipe.steps, refs, recipe.stepLinks)[step] ?? []);

  return (
    <div className="cook" onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
      {step !== null && (
        <ol className="cook-progress" aria-label={`Stap ${step + 1} van ${total}`}>
          {recipe.steps.map((text, index) => (
            <li
              key={text + String(index)}
              data-state={index < step ? "done" : index === step ? "current" : undefined}
            />
          ))}
        </ol>
      )}

      <header className="cook-head">
        <button
          type="button"
          className="cook-icon"
          aria-label={`Stop met ${modeTexts[mode].verb}`}
          onClick={close}
        >
          <X {...iconProps} size={20} />
        </button>
        {step === null ? (
          <span className="cook-title-small">
            <OfflineIndicator />
          </span>
        ) : (
          <span className="cook-title-small">
            {recipe.title}
            {servingsText && ` · ${servingsText}`}
            {awake && (
              <span className="cook-awake-icon" title="Scherm blijft aan">
                <Sun {...iconProps} size={16} />
                <span className="visually-hidden">Scherm blijft aan</span>
              </span>
            )}
          </span>
        )}
        {step === null ? (
          awake && (
            <span className="cook-awake">
              <Sun {...iconProps} size={16} />
              Scherm blijft aan
            </span>
          )
        ) : (
          <>
            <OfflineIndicator />
            <button
              type="button"
              className="cook-icon"
              aria-label="Alle ingrediënten"
              onClick={() => setShowAll(true)}
            >
              <ListChecks {...iconProps} size={20} />
            </button>
          </>
        )}
      </header>

      <main className="cook-body" ref={bodyRef}>
        {step === null ? (
          <>
            <h1 className="cook-title">{recipe.title}</h1>
            <div className="cook-meta">
              {recipe.servings && (
                <span className="cook-stepper">
                  <button
                    type="button"
                    aria-label="Minder personen"
                    disabled={(target ?? recipe.servings.min) <= 1}
                    onClick={() => setServings((target ?? recipe.servings?.min ?? 2) - 1)}
                  >
                    <Minus {...iconProps} size={16} />
                  </button>
                  <span aria-live="polite">
                    {target ??
                      (recipe.servings.max === null
                        ? recipe.servings.min
                        : `${recipe.servings.min}-${recipe.servings.max}`)}
                  </span>
                  <button
                    type="button"
                    aria-label="Meer personen"
                    onClick={() =>
                      setServings((target ?? recipe.servings?.max ?? recipe.servings?.min ?? 0) + 1)
                    }
                  >
                    <Plus {...iconProps} size={16} />
                  </button>
                </span>
              )}
              <span>
                {recipe.servings ? "personen · " : ""}
                {total} {total === 1 ? "stap" : "stappen"}
              </span>
            </div>
            <h2 className="cook-label">Zet klaar</h2>
            <TickList refs={refs} factor={factor} ticked={progress.ticked} onToggle={toggle} />
          </>
        ) : (
          <>
            <p className="cook-number">
              <span>{step + 1}</span> van {total}
            </p>
            <p className="cook-step" aria-live="polite">
              {recipe.steps[step]}
            </p>
            {needed.length > 0 && (
              <>
                <h2 className="cook-label">Nodig in deze stap</h2>
                <TickList
                  refs={needed}
                  factor={factor}
                  ticked={progress.ticked}
                  onToggle={toggle}
                />
              </>
            )}
            {step === total - 1 && recipe.note && <p className="cook-note">{recipe.note}</p>}
          </>
        )}
      </main>

      <nav className="cook-nav">
        {step !== null && (
          <button type="button" className="cook-back" aria-label="Vorige stap" onClick={back}>
            <ChevronLeft {...iconProps} size={22} />
          </button>
        )}
        <button type="button" className="cook-next" onClick={forward}>
          {step === null ? (
            <>
              Begin bij stap 1 <ChevronRight {...iconProps} size={20} />
            </>
          ) : step === total - 1 ? (
            <>
              Klaar <Check {...iconProps} size={20} />
            </>
          ) : (
            <>
              Volgende <ChevronRight {...iconProps} size={20} />
            </>
          )}
        </button>
      </nav>

      {showAll && (
        <div className="cook-sheet-layer" ref={allRef}>
          <button
            type="button"
            className="sheet-backdrop"
            aria-label="Sluiten"
            onClick={closeAll}
          />
          <div
            className="cook-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cook-all-title"
          >
            <h2 id="cook-all-title" className="cook-label">
              Alle ingrediënten
            </h2>
            <TickList refs={refs} factor={factor} ticked={progress.ticked} onToggle={toggle} />
            <button type="button" className="cook-next" onClick={closeAll}>
              Terug naar de stap
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function TickList({
  refs,
  factor,
  ticked,
  onToggle,
}: {
  refs: IngredientRef[];
  factor: number;
  ticked: string[];
  onToggle: (key: string) => void;
}) {
  const book = useBook();
  const units = book.status === "ready" ? book.units : [];
  return (
    <ul className="cook-ticks">
      {refs.map(({ key, ingredient }) => {
        const amount = scaleAmount(ingredient.amount, factor);
        const done = ticked.includes(key);
        const target = book.status === "ready" ? linkedRecipe(ingredient, book.recipes) : null;
        return (
          <li key={key} data-linked={target ? true : undefined}>
            <button
              type="button"
              aria-pressed={done}
              onPointerDown={(event) => event.stopPropagation()}
              onPointerUp={(event) => event.stopPropagation()}
              onClick={() => onToggle(key)}
            >
              <span className="cook-amount">
                {amount && formatAmount(amount, ingredient.unit)}
                {amount && ingredient.unit && ` ${unitLabel(ingredient.unit, amount, units)}`}
              </span>
              <span className="cook-name">
                {ingredient.name}
                {ingredient.note && (
                  <span className="cook-ingredient-note"> {ingredient.note}</span>
                )}
              </span>
              <span className="cook-box" aria-hidden="true">
                {done && <Check {...iconProps} size={18} />}
              </span>
            </button>
            {target && (
              <Link
                className="cook-recipe-link"
                to={`/recept/${target.slug}`}
                aria-label={`Recept: ${target.title}`}
                title={`Recept: ${target.title}`}
              >
                <BookOpen {...iconProps} size={18} />
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
