import { Link, useParams, useSearchParams } from "react-router";
import type { Ingredient, Recipe, Servings } from "../../shared/types.ts";
import { Country } from "../components/Country.tsx";
import { Icon } from "../components/Icon.tsx";
import { RecipeLabels } from "../components/Labels.tsx";
import { Photo } from "../components/Photo.tsx";
import { BookStatus } from "../components/Status.tsx";
import { TopBar } from "../components/TopBar.tsx";
import { type Book, useBook } from "../data/book.tsx";
import { formatAmount, formatServings, scaleAmount, servingsFactor } from "../lib/amount.ts";
import { NotFound } from "./NotFound.tsx";

export function RecipePage() {
  const state = useBook();
  const { slug } = useParams();
  if (state.status !== "ready") {
    return (
      <div className="page">
        <TopBar />
        <BookStatus state={state} />
      </div>
    );
  }
  const recipe = state.recipes.find((candidate) => candidate.slug === slug);
  if (!recipe) {
    return <NotFound />;
  }
  return <RecipeContent recipe={recipe} book={state} />;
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

  const setTarget = (value: number | null) =>
    setParams(value === null ? {} : { p: String(value) }, { replace: true });

  return (
    <div className="page recipe-page">
      <TopBar className="recipe-top" />
      <article className="recipe">
        <div className="recipe-side">
          <div className="recipe-photo">
            <Photo color={chapter?.color} />
            <Link to="/" className="round-button back" aria-label="Terug naar het overzicht">
              <Icon name="back" />
            </Link>
          </div>

          <section className="recipe-ingredients" aria-labelledby="ingredients-title">
            {recipe.servings && (
              <ServingsScaler servings={recipe.servings} target={target} onChange={setTarget} />
            )}
            <h2 id="ingredients-title">Ingrediënten</h2>
            <IngredientList recipe={recipe} factor={factor} />
          </section>
        </div>

        <div className="recipe-main">
          <header className="recipe-head">
            {chapter && (
              <p className="kicker" data-color={chapter.color}>
                {chapter.name}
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
          </header>

          <section className="recipe-steps" aria-labelledby="steps-title">
            <h2 id="steps-title">Bereiding</h2>
            <ol className="steps">
              {recipe.steps.map((step, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: steps are plain text without ids
                <li key={index}>{step}</li>
              ))}
            </ol>
            {recipe.note && <p className="tip">{recipe.note}</p>}
          </section>
        </div>
      </article>
    </div>
  );
}

function ServingsScaler({
  servings,
  target,
  onChange,
}: {
  servings: Servings;
  target: number | null;
  onChange: (value: number | null) => void;
}) {
  const shown = target === null ? servings : { min: target, max: null };
  const lower = target === null ? servings.min - 1 : target - 1;
  const higher = target === null ? (servings.max ?? servings.min) + 1 : target + 1;
  const select = (value: number) => {
    const isOriginal = servings.max === null && value === servings.min;
    onChange(isOriginal ? null : value);
  };

  return (
    <div className="scaler">
      <p className="scaler-label">
        Voor
        <b aria-live="polite">{formatServings(shown)}</b>
      </p>
      <div className="stepper">
        <button
          type="button"
          aria-label="Minder personen"
          disabled={lower < 1}
          onClick={() => select(lower)}
        >
          <Icon name="minus" />
        </button>
        <button type="button" aria-label="Meer personen" onClick={() => select(higher)}>
          <Icon name="plus" />
        </button>
      </div>
      {target !== null && (
        <p className="scaled-note">
          Omgerekend van {formatServings(servings)}.{" "}
          <button type="button" className="link-button" onClick={() => onChange(null)}>
            Terug naar origineel
          </button>
        </p>
      )}
    </div>
  );
}

function IngredientList({ recipe, factor }: { recipe: Recipe; factor: number }) {
  return (
    <div className="ingredients">
      {recipe.ingredientGroups.map((group, groupIndex) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: groups have no ids and never reorder here
        <div key={groupIndex} className="ingredient-group">
          {group.name && <h3>{group.name}</h3>}
          <ul>
            {group.ingredients.map((ingredient, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: ingredients have no ids
              <IngredientRow key={index} ingredient={ingredient} factor={factor} />
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function IngredientRow({ ingredient, factor }: { ingredient: Ingredient; factor: number }) {
  const amount = scaleAmount(ingredient.amount, factor);
  return (
    <li>
      <span className="amount">
        {amount && formatAmount(amount)}
        {amount && ingredient.unit && <small> {ingredient.unit}</small>}
      </span>{" "}
      <span className="name">
        {ingredient.name}
        {ingredient.note && <span className="note"> {ingredient.note}</span>}
      </span>
    </li>
  );
}
