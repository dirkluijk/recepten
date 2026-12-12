import { type FormEvent, useState } from "react";
import type { Chapter, Label, Recipe } from "../../shared/types.ts";
import { countryFlag, countryName } from "../lib/country.ts";
import type { Filters } from "../lib/filter.ts";
import { Icon } from "./Icon.tsx";
import { LabelIcon } from "./Labels.tsx";

interface Props {
  filters: Filters;
  onChange: (filters: Filters) => void;
  chapters: Chapter[];
  labels: Label[];
  recipes: Recipe[];
}

const visibleCountries = 6;

function toggle(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

export function countriesIn(recipes: Recipe[]): string[] {
  const codes = new Set(
    recipes.flatMap((recipe) => (recipe.countryCode ? [recipe.countryCode] : [])),
  );
  return [...codes].sort((a, b) => countryName(a).localeCompare(countryName(b), "nl"));
}

export function FilterPanel({ filters, onChange, chapters, labels, recipes }: Props) {
  const [showAllCountries, setShowAllCountries] = useState(false);
  const [ingredient, setIngredient] = useState("");
  const countries = countriesIn(recipes);
  const shownCountries = showAllCountries
    ? countries
    : countries.filter(
        (code, index) => index < visibleCountries || filters.countries.includes(code),
      );

  const addIngredient = (event: FormEvent) => {
    event.preventDefault();
    const value = ingredient.trim();
    if (value && !filters.ingredients.includes(value)) {
      onChange({ ...filters, ingredients: [...filters.ingredients, value] });
    }
    setIngredient("");
  };

  return (
    <div className="filters">
      <fieldset className="filter-group">
        <legend>Hoofdstuk</legend>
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
      </fieldset>

      <fieldset className="filter-group">
        <legend>Label</legend>
        <div className="chips">
          {labels.map((label) => (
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
        <label className="switch">
          <input
            type="checkbox"
            checked={filters.includePossible}
            onChange={(event) => onChange({ ...filters, includePossible: event.target.checked })}
          />
          Telt ook “mogelijk” mee
        </label>
      </fieldset>

      {countries.length > 0 && (
        <fieldset className="filter-group">
          <legend>Land</legend>
          <div className="chips">
            {shownCountries.map((code) => (
              <button
                key={code}
                type="button"
                className="chip"
                aria-pressed={filters.countries.includes(code)}
                onClick={() => onChange({ ...filters, countries: toggle(filters.countries, code) })}
              >
                <span aria-hidden="true">{countryFlag(code)}</span>
                {countryName(code)}
              </button>
            ))}
            {!showAllCountries && countries.length > shownCountries.length && (
              <button type="button" className="chip" onClick={() => setShowAllCountries(true)}>
                + {countries.length - shownCountries.length}
              </button>
            )}
          </div>
        </fieldset>
      )}

      <fieldset className="filter-group">
        <legend>Met ingrediënt</legend>
        <form className="tokens" onSubmit={addIngredient}>
          {filters.ingredients.map((value) => (
            <span key={value} className="token">
              {value}
              <button
                type="button"
                aria-label={`${value} weghalen`}
                onClick={() =>
                  onChange({
                    ...filters,
                    ingredients: filters.ingredients.filter((item) => item !== value),
                  })
                }
              >
                <Icon name="x" />
              </button>
            </span>
          ))}
          <input
            aria-label="Ingrediënt toevoegen"
            placeholder={filters.ingredients.length > 0 ? "Nog een…" : "Bijvoorbeeld feta"}
            value={ingredient}
            onChange={(event) => setIngredient(event.target.value)}
            onBlur={addIngredient}
          />
        </form>
      </fieldset>
    </div>
  );
}
