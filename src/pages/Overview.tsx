import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import type { Chapter } from "../../shared/types.ts";
import { FilterPanel } from "../components/FilterPanel.tsx";
import { Icon } from "../components/Icon.tsx";
import { RecipeCard } from "../components/RecipeCard.tsx";
import { SearchField } from "../components/SearchField.tsx";
import { BookStatus } from "../components/Status.tsx";
import { TopBar } from "../components/TopBar.tsx";
import { type Book, useBook } from "../data/book.tsx";
import { countryName } from "../lib/country.ts";
import {
  countActiveFilters,
  emptyFilters,
  type Filters,
  filterRecipes,
  filtersFromParams,
  filtersToParams,
} from "../lib/filter.ts";
import { OfflineReady } from "../offline/OfflineStatus.tsx";

export function Overview() {
  const state = useBook();
  if (state.status !== "ready") {
    return (
      <div className="page">
        <TopBar />
        <BookStatus state={state} />
      </div>
    );
  }
  return <OverviewContent book={state} />;
}

function OverviewContent({ book }: { book: Book }) {
  const [params, setParams] = useSearchParams();
  const [sheetOpen, setSheetOpen] = useState(false);
  const filters = filtersFromParams(params);

  useEffect(() => {
    if (!sheetOpen) return;
    const close = (event: KeyboardEvent) => event.key === "Escape" && setSheetOpen(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [sheetOpen]);
  const setFilters = (next: Filters) => setParams(filtersToParams(next), { replace: true });

  const results = filterRecipes(book.recipes, filters);
  const activeCount = countActiveFilters(filters);
  const colorOf = (slug: string) => book.chapters.find((c) => c.slug === slug)?.color;
  const sections = book.chapters
    .map((chapter) => ({
      chapter,
      recipes: results.filter((recipe) => recipe.chapter === chapter.slug),
    }))
    .filter((section) => section.recipes.length > 0);
  const selectedChapter = book.chapters.find((chapter) => chapter.slug === filters.chapter);

  const panel = (
    <FilterPanel
      filters={filters}
      onChange={setFilters}
      chapters={book.chapters}
      labels={book.labels}
      recipes={book.recipes}
    />
  );

  return (
    <div className="page overview">
      <TopBar className="overview-top">
        <div className="greeting">
          <p className="mark">Ons receptenboek</p>
          <h1 className="hello">Wat eten we vandaag?</h1>
        </div>
        <SearchField value={filters.query} onChange={(query) => setFilters({ ...filters, query })}>
          <button
            type="button"
            className="filter-button"
            onClick={() => setSheetOpen(true)}
            aria-haspopup="dialog"
          >
            <Icon name="sliders" />
            Filters
            {activeCount > 0 && <b>{activeCount}</b>}
          </button>
        </SearchField>
      </TopBar>

      <aside className="sidebar" aria-label="Filters">
        {panel}
      </aside>

      <main className="results">
        <nav className="rail" aria-label="Hoofdstukken">
          <ChapterChip
            label="Alles"
            count={book.recipes.length}
            active={!filters.chapter}
            onClick={() => setFilters({ ...filters, chapter: null })}
          />
          {book.chapters.map((chapter) => (
            <ChapterChip
              key={chapter.slug}
              chapter={chapter}
              label={chapter.name}
              count={chapter.recipeCount}
              active={filters.chapter === chapter.slug}
              onClick={() => setFilters({ ...filters, chapter: chapter.slug })}
            />
          ))}
        </nav>

        <div className="results-head">
          <h2>{selectedChapter?.name ?? "Alle recepten"}</h2>
          <p className="results-count" aria-live="polite">
            {describeResults(results.length, book.recipes.length, filters)}
          </p>
        </div>

        {activeCount > 0 && (
          <button
            type="button"
            className="link-button"
            onClick={() => setFilters({ ...emptyFilters, query: filters.query })}
          >
            Wis filters
          </button>
        )}

        {sections.length === 0 && (
          <p className="empty">
            Geen recepten gevonden. Probeer een ander woord of minder filters.
          </p>
        )}

        {sections.map(({ chapter, recipes }) => (
          <section key={chapter.slug} className="chapter" aria-labelledby={`h-${chapter.slug}`}>
            {!selectedChapter && (
              <h3 id={`h-${chapter.slug}`} className="chapter-title">
                <span className="chapter-no" data-color={chapter.color}>
                  {String(chapter.position).padStart(2, "0")}
                </span>
                {chapter.name}
              </h3>
            )}
            <ul className="grid" aria-label={chapter.name}>
              {recipes.map((recipe) => (
                <RecipeCard
                  key={recipe.slug}
                  recipe={recipe}
                  color={colorOf(recipe.chapter)}
                  labels={book.labels}
                />
              ))}
            </ul>
          </section>
        ))}

        <footer className="results-foot">
          <OfflineReady count={book.recipes.length} />
        </footer>
      </main>

      {sheetOpen && (
        <div className="sheet-layer">
          <button
            type="button"
            className="sheet-backdrop"
            aria-label="Sluit filters"
            onClick={() => setSheetOpen(false)}
          />
          <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
            <h2 id="sheet-title">Filters</h2>
            {panel}
            <div className="sheet-actions">
              <button
                type="button"
                className="button"
                onClick={() => setFilters({ ...emptyFilters, query: filters.query })}
              >
                Wis alles
              </button>
              <button type="button" className="button primary" onClick={() => setSheetOpen(false)}>
                Toon {results.length} {results.length === 1 ? "recept" : "recepten"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ChapterChip({
  chapter,
  label,
  count,
  active,
  onClick,
}: {
  chapter?: Chapter;
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className="chip" aria-pressed={active} onClick={onClick}>
      {chapter && <span className="dot" data-color={chapter.color} />}
      {label}
      <span className="count">{count}</span>
    </button>
  );
}

function describeResults(found: number, total: number, filters: Filters): string {
  const parts = [found === total ? `${total} recepten` : `${found} van ${total}`];
  if (filters.countries.length > 0) {
    parts.push(filters.countries.map(countryName).join(" of "));
  }
  if (filters.ingredients.length > 0) {
    parts.push(`met ${filters.ingredients.join(" en ")}`);
  }
  return parts.join(", ");
}
