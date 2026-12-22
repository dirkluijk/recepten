import { ChevronLeft, ExternalLink, History, Minus, Plus, Printer, Share } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import type { Ingredient, Recipe, Servings, Unit } from "../../shared/types.ts";
import { useEditor } from "../auth/editor.tsx";
import { RecipeComments } from "../comments/RecipeComments.tsx";
import { BackLink } from "../components/BackLink.tsx";
import { Country } from "../components/Country.tsx";
import { EditRecipeButton, SavedToast } from "../components/EditButtons.tsx";
import { iconProps } from "../components/icons.ts";
import { RecipeLabels } from "../components/Labels.tsx";
import { Photo } from "../components/Photo.tsx";
import { SearchField } from "../components/SearchField.tsx";
import { ShareSheet } from "../components/ShareSheet.tsx";
import { LoadFailed, RecipeSkeleton } from "../components/States.tsx";
import { Toast } from "../components/Toast.tsx";
import { TopBar } from "../components/TopBar.tsx";
import { type Book, useBook } from "../data/book.tsx";
import { formatAmount, formatServings, scaleAmount, servingsFactor } from "../lib/amount.ts";
import { modeOf, modeTexts } from "../lib/chapterMode.ts";
import { noteRecipeViewed } from "../lib/install.ts";
import { linkedRecipe } from "../lib/linkedRecipe.ts";
import { sourceHost } from "../lib/source.ts";
import { unitLabel } from "../lib/units.ts";
import { desktopQuery, useMediaQuery } from "../lib/useMediaQuery.ts";
import { RecipeMenu } from "../menu/RecipeMenu.tsx";
import { DownloadPdf } from "../print/DownloadPdf.tsx";
import { PrintButton } from "../print/PrintButton.tsx";
import { PrintRecipe } from "../print/PrintRecipe.tsx";
import { usePrinting } from "../print/usePrinting.ts";
import { NotFound } from "./NotFound.tsx";

/** For editors, at the bottom of the recipe: the versions of this recipe. */
function HistoryLink({ slug }: { slug: string }) {
  const { status } = useEditor();
  if (status !== "editor") return null;
  return (
    <Link to={`/recept/${slug}/geschiedenis`} className="text-button recipe-history-link">
      <History {...iconProps} size={16} />
      Geschiedenis
    </Link>
  );
}

export function RecipePage() {
  const state = useBook();
  const { slug } = useParams();
  if (state.status !== "ready") {
    return (
      <div className="page">
        <RecipeTopBar />
        {state.status === "loading" ? <RecipeSkeleton /> : <LoadFailed />}
      </div>
    );
  }
  const recipe = state.recipes.find((candidate) => candidate.slug === slug);
  if (!recipe) {
    return <NotFound />;
  }
  return <RecipeContent recipe={recipe} book={state} />;
}

function RecipeTopBar({ slug }: { slug?: string }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  return (
    <TopBar className="recipe-top" actions={slug && <EditRecipeButton slug={slug} />}>
      <SearchField
        value={query}
        onChange={setQuery}
        onSubmit={() => navigate(query.trim() ? `/?q=${encodeURIComponent(query.trim())}` : "/")}
      />
    </TopBar>
  );
}

function parseServings(value: string | null): number | null {
  const number = Number(value);
  return value && Number.isInteger(number) && number > 0 && number <= 99 ? number : null;
}

function RecipeContent({ recipe, book }: { recipe: Recipe; book: Book }) {
  const [params, setParams] = useSearchParams();
  const target = recipe.servings ? parseServings(params.get("p")) : null;
  const factor = servingsFactor(recipe.servings, target);
  const chapter = book.chapters.find((candidate) => candidate.slug === recipe.chapter);
  const mode = modeTexts[modeOf(chapter)];
  const ModeIcon = mode.icon;

  const setTarget = (value: number | null) =>
    setParams(value === null ? {} : { p: String(value) }, { replace: true });

  const [sharing, setSharing] = useState(false);
  const [copied, setCopied] = useState(0);
  const [printing, print] = usePrinting();
  const closeShare = useCallback(() => setSharing(false), []);
  const pdf = {
    url: `/api/pdf/recept/${encodeURIComponent(recipe.slug)}${target ? `?p=${target}` : ""}`,
    name: recipe.title,
  };

  useEffect(() => {
    const previous = document.title;
    document.title = `${recipe.title} · Ons receptenboek`;
    return () => {
      document.title = previous;
    };
  }, [recipe.title]);

  useEffect(() => noteRecipeViewed(), []);

  return (
    <div className="page recipe-page">
      <RecipeTopBar slug={recipe.slug} />
      <SavedToast />
      <article className="recipe-layout screen-only">
        <div className="recipe-side">
          <div className="recipe-photo">
            <Photo
              photoKey={recipe.photoKey}
              source={recipe.photoSource}
              alt={`Foto van ${recipe.title}`}
              eager
            />
            <BackLink to="/" className="round-button back" label="Terug">
              <ChevronLeft {...iconProps} size={20} />
            </BackLink>
            <EditRecipeButton slug={recipe.slug} className="edit" />
          </div>

          <section className="recipe-ingredients" aria-labelledby="ingredients-title">
            {recipe.servings && (
              <ServingsControl servings={recipe.servings} target={target} onChange={setTarget} />
            )}
            <h2 id="ingredients-title">Ingrediënten</h2>
            <IngredientList recipe={recipe} factor={factor} units={book.units} />
          </section>
        </div>

        <div className="recipe-main">
          <header className="recipe-head">
            {chapter && (
              <p className="kicker" data-color={chapter.color}>
                <Link
                  to={`/?hoofdstuk=${encodeURIComponent(chapter.slug)}`}
                  className="chapter-link"
                >
                  {chapter.name}
                </Link>
                {recipe.number !== null && (
                  <span className="page-no">
                    {chapter.position}·{recipe.number}
                  </span>
                )}
              </p>
            )}
            <h1>{recipe.title}</h1>
            {recipe.countryCode && <Country code={recipe.countryCode} />}
            <RecipeLabels labels={recipe.labels} all={book.labels} />
            <RecipeMenu recipe={recipe} />
            <div className="recipe-actions">
              <Link
                to={`/recept/${recipe.slug}/koken${target ? `?p=${target}` : ""}`}
                className="button primary action-button"
              >
                <ModeIcon {...iconProps} size={18} />
                {mode.start}
              </Link>
              <button
                type="button"
                className="button action-button"
                aria-haspopup="dialog"
                onClick={() => setSharing(true)}
              >
                <Share {...iconProps} size={18} />
                Delen
              </button>
              <PrintButton className="button action-button" onPrint={print} pdf={pdf}>
                <Printer {...iconProps} size={18} />
                Afdrukken
              </PrintButton>
              <DownloadPdf className="button action-button" url={pdf.url} name={pdf.name} />
            </div>
          </header>

          <section className="recipe-steps" aria-labelledby="steps-title">
            <h2 id="steps-title">Bereiding</h2>
            <ol className="steps">
              {recipe.steps.map((step, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: steps are plain text without ids
                <li key={index}>{step}</li>
              ))}
            </ol>
            {recipe.note && <p className="note-block">{recipe.note}</p>}
            {recipe.sourceUrl && /^https?:\/\//i.test(recipe.sourceUrl) && (
              <p className="recipe-source">
                Bron:{" "}
                <a
                  href={recipe.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  title={recipe.sourceUrl}
                >
                  {sourceHost(recipe.sourceUrl)}
                  <ExternalLink {...iconProps} size={12} />
                </a>
              </p>
            )}
            <RecipeComments slug={recipe.slug} />
            <HistoryLink slug={recipe.slug} />
          </section>
        </div>
      </article>

      {sharing && (
        <ShareSheet
          recipe={recipe}
          servings={target}
          onClose={closeShare}
          onCopied={() => setCopied((count) => count + 1)}
        />
      )}
      <Toast message="Link gekopieerd" id={copied} />

      {printing && (
        <section className="print-only" aria-label="Afdrukversie">
          <PrintRecipe
            recipe={recipe}
            chapter={chapter}
            labels={book.labels}
            units={book.units}
            servings={target}
          />
        </section>
      )}
    </div>
  );
}

/** Servings to offer next to the original: the next few common table sizes above it. */
export function servingsOptions(servings: Servings): number[] {
  const top = servings.max ?? servings.min;
  const sizes = [1, 2, 3, 4, 6, 8, 10, 12, 16, 20, 24];
  const above = sizes.filter((size) => size > top).slice(0, 3);
  const below = sizes.filter((size) => size < servings.min).reverse();
  return [...above, ...below].slice(0, 3);
}

function ServingsControl({
  servings,
  target,
  onChange,
}: {
  servings: Servings;
  target: number | null;
  onChange: (value: number | null) => void;
}) {
  const desktop = useMediaQuery(desktopQuery);
  const segmented = desktop || servings.max !== null;
  const original = servings.max === null ? String(servings.min) : `${servings.min}-${servings.max}`;
  const select = (value: number) => {
    const isOriginal = servings.max === null && value === servings.min;
    onChange(isOriginal ? null : value);
  };

  return (
    <div className="scaler">
      {segmented ? (
        <SegmentedServings
          servings={servings}
          original={original}
          target={target}
          onSelect={select}
          onReset={() => onChange(null)}
        />
      ) : (
        <ServingsStepper servings={servings} target={target} onSelect={select} />
      )}
      {target !== null && (
        <p className="scaled-note">
          Omgerekend. Het recept is voor {original}.{" "}
          <button type="button" className="link-button" onClick={() => onChange(null)}>
            Terug naar origineel
          </button>
        </p>
      )}
    </div>
  );
}

function ServingsStepper({
  servings,
  target,
  onSelect,
}: {
  servings: Servings;
  target: number | null;
  onSelect: (value: number) => void;
}) {
  const current = target ?? servings.min;
  return (
    <>
      <p className="scaler-label">
        Voor
        <b aria-live="polite">{formatServings({ min: current, max: null })}</b>
      </p>
      <div className="stepper">
        <button
          type="button"
          aria-label="Minder personen"
          disabled={current <= 1}
          onClick={() => onSelect(current - 1)}
        >
          <Minus {...iconProps} size={18} />
        </button>
        <span className="stepper-value" aria-hidden="true">
          {current}
        </span>
        <button type="button" aria-label="Meer personen" onClick={() => onSelect(current + 1)}>
          <Plus {...iconProps} size={18} />
        </button>
      </div>
    </>
  );
}

function SegmentedServings({
  servings,
  original,
  target,
  onSelect,
  onReset,
}: {
  servings: Servings;
  original: string;
  target: number | null;
  onSelect: (value: number) => void;
  onReset: () => void;
}) {
  const options = servingsOptions(servings);
  if (target !== null && target !== servings.min && !options.includes(target)) {
    options.push(target);
    options.sort((a, b) => a - b);
  }
  return (
    <>
      <p className="scaler-label" aria-hidden="true">
        Personen
      </p>
      <fieldset className="segmented">
        <legend className="visually-hidden">Personen</legend>
        <button
          type="button"
          className="segment"
          aria-pressed={target === null || (servings.max === null && target === servings.min)}
          aria-label={`Voor ${original} ${original === "1" ? "persoon" : "personen"}`}
          onClick={onReset}
        >
          {original}
        </button>
        {options.map((option) => (
          <button
            key={option}
            type="button"
            className="segment"
            aria-pressed={target === option}
            aria-label={`Voor ${option} ${option === 1 ? "persoon" : "personen"}`}
            onClick={() => onSelect(option)}
          >
            {option}
          </button>
        ))}
      </fieldset>
    </>
  );
}

function IngredientList({
  recipe,
  factor,
  units,
}: {
  recipe: Recipe;
  factor: number;
  units: Unit[];
}) {
  return (
    <div className="ingredients">
      {recipe.ingredientGroups.map((group, groupIndex) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: groups have no ids and never reorder here
        <div key={groupIndex} className="ingredient-group">
          {group.name && <h3>{group.name}</h3>}
          <ul>
            {group.ingredients.map((ingredient, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: ingredients have no ids
              <IngredientRow key={index} ingredient={ingredient} factor={factor} units={units} />
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function IngredientRow({
  ingredient,
  factor,
  units,
}: {
  ingredient: Ingredient;
  factor: number;
  units: Unit[];
}) {
  const amount = scaleAmount(ingredient.amount, factor);
  const book = useBook();
  const target = book.status === "ready" ? linkedRecipe(ingredient, book.recipes) : null;
  return (
    <li>
      <span className="amount">
        {amount && formatAmount(amount, ingredient.unit)}
        {amount && ingredient.unit && <small> {unitLabel(ingredient.unit, amount, units)}</small>}
      </span>{" "}
      <span className="name">
        {target ? (
          <Link className="ingredient-recipe" to={`/recept/${target.slug}`}>
            {ingredient.name}
          </Link>
        ) : (
          ingredient.name
        )}
        {ingredient.note && <span className="note"> {ingredient.note}</span>}
      </span>
    </li>
  );
}
