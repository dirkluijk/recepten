import { Link } from "react-router";
import type { Label, Recipe } from "../../shared/types.ts";
import { Country } from "./Country.tsx";
import { LabelIcon } from "./Labels.tsx";
import { Photo } from "./Photo.tsx";

const cardLabels = ["vegan", "tijdrovend"];

export function RecipeCard({ recipe, labels }: { recipe: Recipe; labels: Label[] }) {
  const shown = cardLabels.flatMap((slug) => {
    const recipeLabel = recipe.labels.find((candidate) => candidate.slug === slug);
    const label = labels.find((candidate) => candidate.slug === slug);
    return recipeLabel && label ? [{ label, possible: recipeLabel.possible }] : [];
  });

  return (
    <li className="card">
      <Link to={`/recept/${recipe.slug}`}>
        <Photo decorative photoKey={recipe.photoKey} source={recipe.photoSource} />
        <span className="card-title">{recipe.title}</span>
      </Link>
      <span className="card-meta">
        {recipe.countryCode && <Country code={recipe.countryCode} />}
        <span className="card-icons">
          {shown.map(({ label, possible }) => (
            <span
              key={label.slug}
              title={possible ? `${label.name} mogelijk` : label.name}
              data-label={label.slug}
              data-possible={possible || undefined}
            >
              <LabelIcon label={label} size={14} />
            </span>
          ))}
        </span>
      </span>
    </li>
  );
}
