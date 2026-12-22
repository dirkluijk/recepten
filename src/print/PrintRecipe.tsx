import type { Chapter, Ingredient, Label, Recipe, Unit } from "../../shared/types.ts";
import { Country } from "../components/Country.tsx";
import { RecipeLabels } from "../components/Labels.tsx";
import { useBook } from "../data/book.tsx";
import { formatAmount, formatServings, scaleAmount, servingsFactor } from "../lib/amount.ts";
import { linkedRecipe, pageCode } from "../lib/linkedRecipe.ts";
import { displayUrl, recipeUrl } from "../lib/share.ts";
import { unitLabel } from "../lib/units.ts";
import { photoUrl } from "../offline/caches.ts";

/** One recipe on one A4 page, see "Print" in the design spec. */
export function PrintRecipe({
  recipe,
  chapter,
  labels,
  units,
  servings = null,
  id,
}: {
  recipe: Recipe;
  chapter: Chapter | undefined;
  labels: Label[];
  units: Unit[];
  /** Scaled servings, or null for the recipe's own. */
  servings?: number | null;
  id?: string;
}) {
  const book = useBook();
  // "zie 3·1" after a row that has its own recipe in the book (TASK-90).
  const reference = (ingredient: Ingredient) => {
    if (book.status !== "ready") return null;
    const target = linkedRecipe(ingredient, book.recipes);
    return target ? pageCode(target, book.chapters) : null;
  };
  const factor = servingsFactor(recipe.servings, servings);
  const code = chapter && recipe.number !== null ? `${chapter.position}·${recipe.number}` : null;
  const shown = servings !== null ? { min: servings, max: null } : recipe.servings;

  return (
    <article className="paper print-recipe" data-color={chapter?.color} id={id}>
      <div className="paper-band" aria-hidden="true" />
      <p className="paper-kicker">
        {chapter?.name}
        {code && <span>{code}</span>}
      </p>
      <h2 className="paper-title">{recipe.title}</h2>
      <div className="paper-meta">
        {recipe.countryCode && <Country code={recipe.countryCode} />}
        {shown && <span>{formatServings(shown)}</span>}
        <RecipeLabels labels={recipe.labels} all={labels} />
      </div>
      <div className="paper-grid">
        <section>
          {recipe.photoKey && (
            <img className="paper-photo" src={photoUrl(recipe.photoKey)} alt="" loading="lazy" />
          )}
          <h3>Ingrediënten</h3>
          {recipe.ingredientGroups.map((group, groupIndex) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: groups have no ids
            <div key={groupIndex} className="paper-group">
              {group.name && <h4>{group.name}</h4>}
              <ul>
                {group.ingredients.map((ingredient, index) => {
                  const amount = scaleAmount(ingredient.amount, factor);
                  return (
                    // biome-ignore lint/suspicious/noArrayIndexKey: ingredients have no ids
                    <li key={index}>
                      <b>
                        {amount &&
                          [
                            formatAmount(amount, ingredient.unit),
                            ingredient.unit && unitLabel(ingredient.unit, amount, units),
                          ]
                            .filter(Boolean)
                            .join(" ")}
                      </b>
                      <span>
                        {ingredient.name}
                        {ingredient.note && <small> {ingredient.note}</small>}
                        {reference(ingredient) && (
                          <small className="paper-ref"> zie {reference(ingredient)}</small>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </section>
        <section>
          <h3>Bereiding</h3>
          <ol>
            {recipe.steps.map((step, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: steps are plain text
              <li key={index}>{step}</li>
            ))}
          </ol>
          {recipe.note && <p className="paper-note">{recipe.note}</p>}
        </section>
      </div>
      <footer className="paper-foot">
        <span>{displayUrl(recipeUrl(window.location.origin, recipe.slug, servings))}</span>
        {code && <span className="paper-code">{code}</span>}
      </footer>
    </article>
  );
}
