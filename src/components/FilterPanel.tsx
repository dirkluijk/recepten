import { X } from "lucide-react";
import { type FormEvent, useState } from "react";
import type { Chapter, Label, Recipe } from "../../shared/types.ts";
import { countryFlag, countryName } from "../lib/country.ts";
import { type Filters, slowLabel } from "../lib/filter.ts";
import { iconProps } from "./icons.ts";
import { LabelIcon } from "./Labels.tsx";
import { Switch } from "./Switch.tsx";

interface Props {
  variant: "sheet" | "sidebar";
  filters: Filters;
  onChange: (filters: Filters) => void;
  chapters: Chapter[];
  labels: Label[];
  recipes: Recipe[];
}

const topCountries = 5;

function toggle(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

/** Countries in the book, the most used first. */
export function countriesIn(recipes: Recipe[]): string[] {
  const counts = new Map<string, number>();
  for (const recipe of recipes) {
    if (recipe.countryCode) {
      counts.set(recipe.countryCode, (counts.get(recipe.countryCode) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort(
      ([a, countA], [b, countB]) =>
        countB - countA || countryName(a).localeCompare(countryName(b), "nl"),
    )
    .map(([code]) => code);
}

export function FilterPanel({ variant, filters, onChange, chapters, labels, recipes }: Props) {
  const [allCountries, setAllCountries] = useState(false);
  const countries = countriesIn(recipes);
  const shownCountries = allCountries
    ? countries
    : countries.filter((code, index) => index < topCountries || filters.countries.includes(code));
  const hiddenCountries = countries.length - shownCountries.length;
  const sheet = variant === "sheet";
  const lookFor = labels.filter((label) => label.slug !== slowLabel);
  const slow = labels.find((label) => label.slug === slowLabel);

  return (
    <div className={`filters filters-${variant}`}>
      <fieldset className="filter-group">
        <legend>Hoofdstuk</legend>
        {sheet ? (
          <div className="chips">
            {chapters.map((chapter) => (
              <button
                key={chapter.slug}
                type="button"
                className="chip"
                aria-pressed={filters.chapter === chapter.slug}
                onClick={() =>
                  onChange({
                    ...filters,
                    chapter: filters.chapter === chapter.slug ? null : chapter.slug,
                  })
                }
              >
                <span className="dot" data-color={chapter.color} />
                {chapter.name}
              </button>
            ))}
          </div>
        ) : (
          <ul className="chapter-nav">
            <li>
              <button
                type="button"
                aria-pressed={!filters.chapter}
                onClick={() => onChange({ ...filters, chapter: null })}
              >
                Alles
                <span className="nav-count">{recipes.length}</span>
              </button>
            </li>
            {chapters.map((chapter) => (
              <li key={chapter.slug}>
                <button
                  type="button"
                  aria-pressed={filters.chapter === chapter.slug}
                  onClick={() => onChange({ ...filters, chapter: chapter.slug })}
                >
                  <span className="dot" data-color={chapter.color} />
                  {chapter.name}
                  <span className="nav-count">{chapter.recipeCount}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </fieldset>

      <fieldset className="filter-group">
        <legend>Label</legend>
        {sheet ? (
          <div className="chips">
            {lookFor.map((label) => (
              <button
                key={label.slug}
                type="button"
                className="chip"
                aria-pressed={filters.labels.includes(label.slug)}
                onClick={() => onChange({ ...filters, labels: toggle(filters.labels, label.slug) })}
              >
                <LabelIcon label={label} />
                {label.name}
              </button>
            ))}
          </div>
        ) : (
          <div className="checks">
            {lookFor.map((label) => (
              <label key={label.slug} data-label={label.slug}>
                <input
                  type="checkbox"
                  checked={filters.labels.includes(label.slug)}
                  onChange={() =>
                    onChange({ ...filters, labels: toggle(filters.labels, label.slug) })
                  }
                />
                <LabelIcon label={label} />
                {label.name}
              </label>
            ))}
            {slow && (
              <label data-label={slow.slug}>
                <input
                  type="checkbox"
                  checked={filters.notSlow}
                  onChange={(event) => onChange({ ...filters, notSlow: event.target.checked })}
                />
                <LabelIcon label={slow} />
                Niet tijdrovend
              </label>
            )}
          </div>
        )}
        {sheet && slow && (
          <Switch
            label="Niet tijdrovend"
            checked={filters.notSlow}
            onChange={(notSlow) => onChange({ ...filters, notSlow })}
          />
        )}
        {sheet ? (
          <Switch
            label="Telt ook als het kan, zoals “vegan mogelijk”"
            checked={filters.includePossible}
            onChange={(includePossible) => onChange({ ...filters, includePossible })}
          />
        ) : (
          <label className="possible-check" title="Telt ook als het kan, zoals “vegan mogelijk”">
            <input
              type="checkbox"
              checked={filters.includePossible}
              onChange={(event) => onChange({ ...filters, includePossible: event.target.checked })}
            />
            Ook “mogelijk”
          </label>
        )}
      </fieldset>

      {countries.length > 0 && (
        <fieldset className="filter-group">
          <legend>Land</legend>
          <div className={sheet ? "chips" : "checks"}>
            {shownCountries.map((code) =>
              sheet ? (
                <button
                  key={code}
                  type="button"
                  className="chip"
                  aria-pressed={filters.countries.includes(code)}
                  onClick={() =>
                    onChange({ ...filters, countries: toggle(filters.countries, code) })
                  }
                >
                  <span aria-hidden="true">{countryFlag(code)}</span>
                  {countryName(code)}
                </button>
              ) : (
                <label key={code}>
                  <input
                    type="checkbox"
                    checked={filters.countries.includes(code)}
                    onChange={() =>
                      onChange({ ...filters, countries: toggle(filters.countries, code) })
                    }
                  />
                  <span aria-hidden="true">{countryFlag(code)}</span>
                  {countryName(code)}
                </label>
              ),
            )}
            {hiddenCountries > 0 && (
              <button
                type="button"
                className={sheet ? "chip" : "more-link"}
                onClick={() => setAllCountries(true)}
              >
                Alle {countries.length}
              </button>
            )}
          </div>
        </fieldset>
      )}

      <IngredientFilter filters={filters} onChange={onChange} />
    </div>
  );
}

function IngredientFilter({
  filters,
  onChange,
}: {
  filters: Filters;
  onChange: (filters: Filters) => void;
}) {
  const [ingredient, setIngredient] = useState("");

  const add = (event?: FormEvent) => {
    event?.preventDefault();
    const value = ingredient.trim();
    if (value && !filters.ingredients.includes(value)) {
      onChange({ ...filters, ingredients: [...filters.ingredients, value] });
    }
    setIngredient("");
  };

  return (
    <fieldset className="filter-group">
      <legend>Met ingrediënt</legend>
      <form className="tokens" onSubmit={add}>
        {filters.ingredients.map((value) => (
          <span key={value} className="token">
            {value}
            <button
              type="button"
              aria-label={`Verwijder filter ${value}`}
              onClick={() =>
                onChange({
                  ...filters,
                  ingredients: filters.ingredients.filter((item) => item !== value),
                })
              }
            >
              <X {...iconProps} size={14} />
            </button>
          </span>
        ))}
        <input
          aria-label="Ingrediënt toevoegen"
          placeholder={filters.ingredients.length > 0 ? "Nog een…" : "Bijvoorbeeld feta"}
          value={ingredient}
          onChange={(event) => setIngredient(event.target.value)}
          onBlur={() => add()}
        />
      </form>
    </fieldset>
  );
}
