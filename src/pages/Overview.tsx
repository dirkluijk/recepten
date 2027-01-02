import { Printer, SlidersHorizontal, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import type { Chapter, Recipe } from "../../shared/types.ts";
import { useEditor } from "../auth/editor.tsx";
import { FilterPanel } from "../components/FilterPanel.tsx";
import { iconProps } from "../components/icons.ts";
import { RecipeCard } from "../components/RecipeCard.tsx";
import { SearchField } from "../components/SearchField.tsx";
import { SiteNav } from "../components/SiteNav.tsx";
import { EmptyState, LoadFailed, OverviewSkeleton } from "../components/States.tsx";
import { TabBar } from "../components/TabBar.tsx";
import { TopBar } from "../components/TopBar.tsx";
import { type Book, useBook } from "../data/book.tsx";
import { useBackClose } from "../lib/backClose.ts";
import { momentOf } from "../lib/chapterMoment.ts";
import { countryFlag, countryName } from "../lib/country.ts";
import {
  countActiveFilters,
  emptyFilters,
  type Filters,
  filterRecipes,
  filtersFromParams,
  filtersToParams,
} from "../lib/filter.ts";
import { focusAndRelease } from "../lib/keyboardProxy.ts";
import { momentText } from "../lib/momentText.ts";
import { useSheetExit } from "../lib/motion.ts";
import { OfflineIndicator } from "../offline/OfflineStatus.tsx";
import { NewsCard, WhatsNewLink } from "../whatsnew/WhatsNew.tsx";

export function Overview() {
  const state = useBook();
  if (state.status !== "ready") {
    return (
      <div className="page">
        <TopBar />
        <main className="results">
          {state.status === "loading" ? <OverviewSkeleton /> : <LoadFailed />}
        </main>
        <TabBar />
      </div>
    );
  }
  return <OverviewContent book={state} />;
}

function OverviewContent({ book }: { book: Book }) {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const searchRef = useRef<HTMLInputElement>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetRef, closeSheet] = useSheetExit(useCallback(() => setSheetOpen(false), []));
  useBackClose(closeSheet, sheetOpen);
  const filters = filtersFromParams(params);
  const setFilters = (next: Filters) => setParams(filtersToParams(next), { replace: true });
  const clearFilters = () => setFilters(emptyFilters);

  useEffect(() => {
    if ((location.state as { focusSearch?: boolean } | null)?.focusSearch) {
      focusAndRelease(searchRef.current);
    }
  }, [location.state]);

  useEffect(() => {
    if (!sheetOpen) return;
    const close = (event: KeyboardEvent) => event.key === "Escape" && closeSheet();
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [sheetOpen, closeSheet]);

  const results = filterRecipes(book.recipes, filters);
  const activeCount = countActiveFilters(filters);
  const searching = activeCount > 0 || filters.query.trim() !== "";
  const sections = book.chapters
    .map((chapter) => ({
      chapter,
      recipes: results.filter((recipe) => recipe.chapter === chapter.slug),
    }))
    .filter((section) => section.recipes.length > 0);
  const selectedChapter = book.chapters.find((chapter) => chapter.slug === filters.chapter);
  const question = momentText[selectedChapter ? momentOf(selectedChapter) : "maaltijd"].question;

  const panel = (variant: "sheet" | "sidebar") => (
    <FilterPanel
      variant={variant}
      filters={filters}
      onChange={setFilters}
      chapters={book.chapters}
      labels={book.labels}
      recipes={book.recipes}
    />
  );

  return (
    <div className="page overview">
      <SiteNav />
      <header className="topbar overview-top">
        <p className="mark">
          Ons receptenboek <span aria-hidden="true">♡</span>
        </p>
        <Greeting question={question} />
        <div className="topbar-search">
          <SearchField
            inputRef={searchRef}
            value={filters.query}
            onChange={(query) => setFilters({ ...filters, query })}
            onSubmit={() => searchRef.current?.blur()}
          >
            <button
              type="button"
              className="filter-button"
              onClick={() => setSheetOpen(true)}
              aria-haspopup="dialog"
            >
              <SlidersHorizontal {...iconProps} size={16} />
              Filters
              {activeCount > 0 && <b>{activeCount}</b>}
            </button>
          </SearchField>
        </div>
        <OfflineIndicator />
      </header>

      <aside className="sidebar" aria-label="Filters">
        {panel("sidebar")}
      </aside>

      <main className="results">
        <NewsCard />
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

        <WideGreeting question={question} />
        <div className="results-head" data-searching={searching || undefined}>
          <h2>{selectedChapter?.name ?? "Alle recepten"}</h2>
          <p className="results-count" aria-live="polite">
            {describeResults(results.length, book.recipes.length)}
          </p>
        </div>

        <ActiveFilters book={book} filters={filters} onChange={setFilters} />

        {sections.length === 0 && (
          <EmptyState
            title="Niets gevonden"
            body={
              filters.query.trim()
                ? `Geen recept met “${filters.query.trim()}” binnen je filters.`
                : "Geen recept binnen je filters."
            }
            action={
              <button type="button" className="button" onClick={clearFilters}>
                Wis filters
              </button>
            }
          />
        )}

        {sections.map(({ chapter, recipes }) => (
          <ChapterSection
            key={chapter.slug}
            chapter={chapter}
            recipes={recipes}
            book={book}
            showHeading={!selectedChapter}
            onShowAll={() => setFilters({ ...filters, chapter: chapter.slug })}
          />
        ))}

        <p className="book-link">
          <Link to="/boek">
            <Printer {...iconProps} size={16} />
            Hele boek afdrukken
          </Link>
        </p>
        <EditorLinks />
      </main>

      <TabBar />

      {sheetOpen && (
        <div className="sheet-layer" ref={sheetRef}>
          <button
            type="button"
            className="sheet-backdrop"
            aria-label="Sluit filters"
            onClick={closeSheet}
          />
          <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
            <h2 id="sheet-title">Filters</h2>
            {panel("sheet")}
            <div className="sheet-actions">
              <button
                type="button"
                className="button"
                onClick={() => setFilters({ ...emptyFilters, query: filters.query })}
              >
                Wis alles
              </button>
              <button type="button" className="button primary" onClick={closeSheet}>
                {showLabel(results.length)}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ChapterSection({
  chapter,
  recipes,
  book,
  showHeading,
  onShowAll,
}: {
  chapter: Chapter;
  recipes: Recipe[];
  book: Book;
  showHeading: boolean;
  onShowAll: () => void;
}) {
  return (
    <section className="chapter" aria-labelledby={showHeading ? `h-${chapter.slug}` : undefined}>
      {showHeading && (
        <div className="chapter-head">
          <h3 id={`h-${chapter.slug}`}>
            <span className="chapter-no" data-color={chapter.color}>
              {String(chapter.position).padStart(2, "0")}
            </span>
            {chapter.name}
          </h3>
          <button type="button" className="see-all" onClick={onShowAll}>
            Alle {chapter.recipeCount}
          </button>
        </div>
      )}
      <ul className="grid" aria-label={chapter.name}>
        {recipes.map((recipe) => (
          <RecipeCard key={recipe.slug} recipe={recipe} labels={book.labels} />
        ))}
      </ul>
    </section>
  );
}

function ActiveFilters({
  book,
  filters,
  onChange,
}: {
  book: Book;
  filters: Filters;
  onChange: (filters: Filters) => void;
}) {
  const tokens = [
    ...(filters.notSlow
      ? [
          {
            key: "niet-tijdrovend",
            name: "Niet tijdrovend",
            remove: () => onChange({ ...filters, notSlow: false }),
          },
        ]
      : []),
    ...filters.labels.map((slug) => ({
      key: `label-${slug}`,
      name: book.labels.find((label) => label.slug === slug)?.name ?? slug,
      remove: () => onChange({ ...filters, labels: filters.labels.filter((s) => s !== slug) }),
    })),
    ...filters.countries.map((code) => ({
      key: `land-${code}`,
      name: `${countryFlag(code)} ${countryName(code)}`,
      remove: () =>
        onChange({ ...filters, countries: filters.countries.filter((c) => c !== code) }),
    })),
    ...filters.ingredients.map((ingredient) => ({
      key: `met-${ingredient}`,
      name: `met ${ingredient}`,
      remove: () =>
        onChange({
          ...filters,
          ingredients: filters.ingredients.filter((item) => item !== ingredient),
        }),
    })),
  ];
  if (tokens.length === 0) return null;
  return (
    <ul className="active-filters">
      {tokens.map((token) => (
        <li key={token.key} className="token">
          {token.name}
          <button
            type="button"
            aria-label={`Verwijder filter ${token.name}`}
            onClick={token.remove}
          >
            <X {...iconProps} size={14} />
          </button>
        </li>
      ))}
    </ul>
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

function showLabel(count: number): string {
  if (count === 0) return "Geen recepten";
  return count === 1 ? "Toon 1 recept" : `Toon ${count} recepten`;
}

function describeResults(found: number, total: number): string {
  return found === total ? `${total} recepten` : `${found} van ${total}`;
}

function EditorLinks() {
  const { status } = useEditor();
  return (
    <p className="editor-links">
      {status === "editor" && <Link to="/account">Account</Link>}
      {status === "editor" && <Link to="/beheer">Mijn</Link>}
      <WhatsNewLink />
    </p>
  );
}

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function Greeting({ question }: { question: string }) {
  const { status, firstName } = useEditor();
  if (status !== "editor" || !firstName) {
    return <h1 className="hello">{capitalized(question)}</h1>;
  }
  return (
    <h1 className="hello">
      <span className="hello-name">Hoi {firstName} 💛</span> {question}
    </h1>
  );
}

/** The h1 is hidden from tablet width up, so the greeting gets a small line above the results there. */
function WideGreeting({ question }: { question: string }) {
  const { status, firstName } = useEditor();
  if (status !== "editor" || !firstName) return null;
  return (
    <p className="wide-greeting" aria-hidden="true">
      Hoi {firstName} 💛 {question}
    </p>
  );
}
