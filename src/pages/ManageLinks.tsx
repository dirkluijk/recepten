import { Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import type { Recipe } from "../../shared/types.ts";
import { ConfirmDialog } from "../components/ConfirmDialog.tsx";
import { iconProps } from "../components/icons.ts";
import { ingredientRefs, ingredientsForSteps } from "../cook/match.ts";
import { useReloadBook } from "../data/book.tsx";

/** Rows of a recipe that cook mode links to no step, as indexes across its groups. */
export function looseRows(recipe: Recipe): number[] {
  const refs = ingredientRefs(recipe);
  const linked = new Set(
    ingredientsForSteps(recipe.steps, refs, recipe.stepLinks)
      .flat()
      .map((ref) => ref.key),
  );
  return refs.flatMap((ref, index) => (linked.has(ref.key) ? [] : [index]));
}

export const recipesWithLoose = (recipes: Recipe[]) =>
  recipes.filter((recipe) => recipe.steps.length > 0 && looseRows(recipe).length > 0);

const aiLinkCount = (recipes: Recipe[]) =>
  recipes.reduce(
    (total, recipe) => total + recipe.stepLinks.filter((link) => link.source === "ai").length,
    0,
  );

type Send = (method: string, path: string, body?: unknown) => Promise<unknown>;
type Run = (action: () => Promise<void>, done: string | (() => string)) => Promise<void>;

/**
 * Koppelingen in Mijn: let AI link the loose ingredients of every recipe at once (saved straight
 * away as AI links, each recipe with a version), or take all AI links out again.
 */
export function ManageLinks({
  recipes,
  online,
  send,
  run,
}: {
  recipes: Recipe[];
  online: boolean;
  send: Send;
  run: Run;
}) {
  const loose = recipesWithLoose(recipes);
  const aiLinks = aiLinkCount(recipes);
  const [confirm, setConfirm] = useState<"add" | "remove" | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const reload = useReloadBook();
  const addAll = () => {
    let added = 0;
    let recipesWithLinks = 0;
    let done = 0;
    return run(
      async () => {
        setProgress({ done: 0, total: loose.length });
        try {
          for (const [index, recipe] of loose.entries()) {
            const result = (await send("POST", `/api/edit/recipes/${recipe.slug}/links/ai`, {
              loose: looseRows(recipe),
            })) as { added: number };
            added += result.added;
            if (result.added > 0) recipesWithLinks++;
            done++;
            setProgress({ done: index + 1, total: loose.length });
          }
        } catch (problem) {
          const message = problem instanceof Error ? problem.message : String(problem);
          // What did get saved shows on the page, so a new run only asks for what is still loose.
          await reload().catch(() => {});
          throw new Error(
            `${message} Klaar: ${done} van ${loose.length} recepten, ${added} ${added === 1 ? "koppeling" : "koppelingen"} toegevoegd. Opnieuw starten gaat verder met de rest.`,
          );
        } finally {
          setProgress(null);
        }
      },
      () =>
        added === 0
          ? "AI vond geen koppelingen."
          : `${added} ${added === 1 ? "AI-koppeling" : "AI-koppelingen"} toegevoegd in ${recipesWithLinks} ${recipesWithLinks === 1 ? "recept" : "recepten"}.`,
    );
  };

  return (
    <section aria-label="Koppelingen" className="manage-links">
      <p>
        In de kookmodus horen ingrediënten bij de stap die ze noemt. Wat in geen stap staat, kan AI
        koppelen. Zo'n koppeling heeft in de editor een AI-labeltje en kun je daar weghalen.
      </p>
      <button
        type="button"
        className="button primary"
        disabled={!online || loose.length === 0 || progress !== null}
        onClick={() => setConfirm("add")}
      >
        <Sparkles {...iconProps} size={16} />
        {loose.length === 0
          ? "Alle ingrediënten horen bij een stap"
          : `AI-koppelingen voor ${loose.length} ${loose.length === 1 ? "recept" : "recepten"}`}
      </button>
      {progress && (
        <p role="status">
          Bezig: {progress.done} van {progress.total}
        </p>
      )}
      <button
        type="button"
        className="button"
        disabled={!online || aiLinks === 0 || progress !== null}
        onClick={() => setConfirm("remove")}
      >
        <Trash2 {...iconProps} size={16} />
        Alle AI-koppelingen verwijderen
      </button>
      {confirm === "add" && (
        <ConfirmDialog
          title={`AI-koppelingen voor ${loose.length} ${loose.length === 1 ? "recept" : "recepten"}?`}
          body={`AI koppelt de losse ingrediënten meteen. Dat kost ongeveer ${loose.length * 8} van de 10.000 AI-punten van vandaag. Elk recept krijgt een versie in zijn geschiedenis.`}
          confirm="Koppel"
          onConfirm={() => {
            setConfirm(null);
            void addAll();
          }}
          onCancel={() => setConfirm(null)}
        />
      )}
      {confirm === "remove" && (
        <ConfirmDialog
          title="Alle AI-koppelingen verwijderen?"
          body={`${aiLinks} ${aiLinks === 1 ? "koppeling" : "koppelingen"} van AI gaan weg. Koppelingen die je zelf hebt gemaakt blijven.`}
          confirm="Verwijder"
          danger
          onConfirm={() => {
            setConfirm(null);
            void run(async () => {
              await send("DELETE", "/api/edit/links/ai");
            }, "Alle AI-koppelingen zijn verwijderd.");
          }}
          onCancel={() => setConfirm(null)}
        />
      )}
    </section>
  );
}
