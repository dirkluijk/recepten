import { useState } from "react";
import { Link } from "react-router";
import type { Recipe } from "../../shared/types.ts";
import { Photo } from "../components/Photo.tsx";
import { AiPhoto } from "../editor/AiPhoto.tsx";

/**
 * Recipes without a photo, one at a time: make an AI image, upload one in the editor, or skip.
 * There is no bulk run, so the daily AI budget is spent on purpose.
 */
export function ManagePhotos({ recipes, online }: { recipes: Recipe[]; online: boolean }) {
  const [skipped, setSkipped] = useState<string[]>([]);
  const without = recipes.filter((recipe) => !recipe.photoKey);
  const current = without.find((recipe) => !skipped.includes(recipe.slug)) ?? null;

  return (
    <section aria-labelledby="manage-photos" className="manage-photos">
      <h2 id="manage-photos">Recepten zonder foto</h2>
      {without.length === 0 ? (
        <p>Alle recepten hebben een foto.</p>
      ) : (
        <p>
          Nog {without.length} {without.length === 1 ? "recept" : "recepten"} zonder foto.
        </p>
      )}
      {current && (
        <div className="photo-queue">
          <Photo decorative photoKey={null} />
          <div>
            <h3>{current.title}</h3>
            <p className="photo-queue-links">
              <Link to={`/recept/${current.slug}`}>Bekijk recept</Link>
              <Link to={`/recept/${current.slug}/bewerken`}>Eigen foto uploaden</Link>
            </p>
            <AiPhoto key={current.slug} recipe={current} online={online} />
            <button
              type="button"
              className="link-button"
              onClick={() => setSkipped([...skipped, current.slug])}
            >
              Sla over
            </button>
          </div>
        </div>
      )}
      {without.length > 0 && !current && (
        <button type="button" className="link-button" onClick={() => setSkipped([])}>
          Begin weer bij het eerste recept zonder foto
        </button>
      )}
    </section>
  );
}
