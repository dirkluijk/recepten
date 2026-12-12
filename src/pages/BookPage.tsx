import { Printer } from "lucide-react";
import { useEffect } from "react";
import type { Chapter, Recipe } from "../../shared/types.ts";
import { iconProps } from "../components/icons.ts";
import { LoadFailed, RecipeSkeleton } from "../components/States.tsx";
import { TopBar } from "../components/TopBar.tsx";
import { useBook } from "../data/book.tsx";
import { PrintButton } from "../print/PrintButton.tsx";
import { PrintRecipe } from "../print/PrintRecipe.tsx";

const twoDigits = (value: number) => String(value).padStart(2, "0");

function byNumber(a: Recipe, b: Recipe) {
  return (
    (a.number ?? Number.MAX_SAFE_INTEGER) - (b.number ?? Number.MAX_SAFE_INTEGER) ||
    a.title.localeCompare(b.title, "nl")
  );
}

/** The whole book as A4 pages: cover, table of contents, a title page per chapter, recipes. */
export function BookPage() {
  const state = useBook();

  useEffect(() => {
    const previous = document.title;
    document.title = "Ons receptenboek";
    return () => {
      document.title = previous;
    };
  }, []);

  if (state.status !== "ready") {
    return (
      <div className="page">
        <TopBar />
        {state.status === "loading" ? <RecipeSkeleton /> : <LoadFailed />}
      </div>
    );
  }

  const chapters = [...state.chapters]
    .sort((a, b) => a.position - b.position)
    .map((chapter) => ({
      chapter,
      recipes: state.recipes.filter((recipe) => recipe.chapter === chapter.slug).sort(byNumber),
    }))
    .filter(({ recipes }) => recipes.length > 0);

  return (
    <div className="page book-page">
      <TopBar />
      <div className="book-toolbar screen-only">
        <p>{state.recipes.length} recepten op A4, met inhoud en een titelpagina per hoofdstuk.</p>
        <PrintButton className="button primary" onPrint={() => window.print()}>
          <Printer {...iconProps} size={18} />
          Hele boek afdrukken
        </PrintButton>
      </div>

      <div className="book">
        <section className="paper book-cover">
          <h1>Ons receptenboek</h1>
          <p>{state.recipes.length} recepten</p>
        </section>

        <nav className="paper book-toc" aria-label="Inhoud">
          <h2 className="toc-title">Inhoud</h2>
          {chapters.map(({ chapter, recipes }) => (
            <TocChapter key={chapter.slug} chapter={chapter} recipes={recipes} />
          ))}
        </nav>

        {chapters.map(({ chapter, recipes }) => (
          <section key={chapter.slug} className="book-chapter" data-color={chapter.color}>
            <div className="paper chapter-page">
              <div className="paper-band" aria-hidden="true" />
              <h2>
                <span className="chapter-page-no">{twoDigits(chapter.position)}</span>{" "}
                {chapter.name}
              </h2>
              <p>{recipes.length === 1 ? "1 recept" : `${recipes.length} recepten`}</p>
            </div>
            {recipes.map((recipe) => (
              <PrintRecipe
                key={recipe.slug}
                id={`recept-${recipe.slug}`}
                recipe={recipe}
                chapter={chapter}
                labels={state.labels}
                units={state.units}
              />
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}

function TocChapter({ chapter, recipes }: { chapter: Chapter; recipes: Recipe[] }) {
  return (
    <div className="toc-chapter" data-color={chapter.color}>
      <h3>
        <span className="toc-no">{twoDigits(chapter.position)}</span> {chapter.name}
      </h3>
      <ol>
        {recipes.map((recipe) => (
          <li key={recipe.slug} className="toc-entry">
            <a href={`#recept-${recipe.slug}`}>
              <span>{recipe.title}</span>
              {recipe.number !== null && (
                <span className="toc-code">
                  {chapter.position}·{recipe.number}
                </span>
              )}
            </a>
          </li>
        ))}
      </ol>
    </div>
  );
}
