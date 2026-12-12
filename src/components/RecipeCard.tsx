import { Link } from "react-router";
import type { Label, Recipe } from "../../shared/types.ts";
import { Country } from "./Country.tsx";
import { LabelIcon } from "./Labels.tsx";
import { Photo } from "./Photo.tsx";

export function RecipeCard({
  recipe,
  color,
  labels,
}: {
  recipe: Recipe;
  color: string | undefined;
  labels: Label[];
}) {
  return (
    <li className="card">
      <Link to={`/recept/${recipe.slug}`}>
        <Photo color={color} />
        <span className="card-title">{recipe.title}</span>
      </Link>
      <span className="card-meta">
        {recipe.countryCode && <Country code={recipe.countryCode} />}
        <span className="card-icons">
          {recipe.labels.map((recipeLabel) => {
            const label = labels.find((candidate) => candidate.slug === recipeLabel.slug);
            return label ? (
              <span key={label.slug} title={label.name}>
                <LabelIcon label={label} />
              </span>
            ) : null;
          })}
        </span>
      </span>
    </li>
  );
}
