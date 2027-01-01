import { BookOpen, Check, Lightbulb, Plus, Smile, Snowflake } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ChapterMoment } from "../../shared/schema.ts";
import type { Recipe } from "../../shared/types.ts";
import { iconProps } from "../components/icons.ts";
import { Photo } from "../components/Photo.tsx";
import { useBook } from "../data/book.tsx";
import { momentOf } from "../lib/chapterMoment.ts";
import { prefersReducedMotion } from "../lib/motion.ts";
import { browseRecipes, dishKey, listItems, pantryDish, type Source } from "./browse.ts";
import type { PantryItem, PickedDish } from "./DishPicker.tsx";
import { eatenAgo, today } from "./format.ts";
import { Dice } from "./Surprise.tsx";
import { candidatesFor, pickOne, type RollMoment, rollMoments } from "./surprise.ts";

const sources: [Source, string][] = [
  ["recipes", "Recepten"],
  ["freezer", "Vriezer"],
  ["ideas", "Ideetjes"],
];

const listIcons = { freezer: Snowflake, idea: Lightbulb, easy: Smile };

interface Row {
  key: string;
  dish: PickedDish;
  title: string;
  meta: string | null;
  recipe: Recipe | null;
  kind: PantryItem["kind"] | null;
  saved: boolean;
}

/**
 * Blader, inside the day sheet: browse recipes, Vriezer and Ideetjes for one day and tick what
 * goes on it. Verras me rolls within the open source and ticks what it lands on. Klaar hands the
 * ticked dishes to the day; the day itself still saves.
 */
export function Browse({
  titleId,
  dayLabel,
  recipes,
  pantry,
  lastEaten,
  planned,
  onDone,
}: {
  titleId: string;
  dayLabel: string;
  recipes: Recipe[];
  pantry: PantryItem[];
  lastEaten: Record<string, string>;
  /** Recipe slugs already on the menu, left out of a roll. */
  planned: Set<string>;
  onDone: (dishes: PickedDish[]) => void;
}) {
  const book = useBook();
  const [source, setSource] = useState<Source>("recipes");
  const [moment, setMoment] = useState<RollMoment>("maaltijd");
  const [chapter, setChapter] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<{ key: string; dish: PickedDish }[]>([]);
  const [rolled, setRolled] = useState<{ key: string; title: string } | null>(null);
  const [rolling, setRolling] = useState(false);
  const [face, setFace] = useState(5);
  const alive = useRef(true);
  useEffect(() => {
    // StrictMode mounts twice in dev: set it again after the first cleanup.
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const chapters = book.status === "ready" ? book.chapters : [];
  const moments: Record<string, ChapterMoment> = Object.fromEntries(
    chapters.map((candidate) => [candidate.slug, momentOf(candidate)]),
  );
  const momentChapters = chapters.filter((candidate) => momentOf(candidate) === moment);

  const recipeRow = (recipe: Recipe): Row => ({
    key: `recipe:${recipe.slug}`,
    dish: {
      recipe: { slug: recipe.slug, title: recipe.title },
      text: recipe.title,
      url: null,
      source: null,
    },
    title: recipe.title,
    meta: lastEaten[recipe.slug] ? eatenAgo(lastEaten[recipe.slug] ?? "", today()) : null,
    recipe,
    kind: null,
    saved: false,
  });
  const listRow = (item: PantryItem): Row => {
    const dish = pantryDish(item);
    return {
      key: dishKey(dish),
      dish,
      title: item.text,
      meta:
        item.kind === "freezer"
          ? item.detail
          : `${item.kind === "idea" ? "Ideetje" : "Makkelijk"}${item.recipe ? " · Recept" : ""}`,
      recipe: null,
      kind: item.kind,
      saved: Boolean(item.recipe),
    };
  };

  const rows: Row[] =
    source === "recipes"
      ? browseRecipes(recipes, moments, { moment, chapter, query }).map(recipeRow)
      : listItems(pantry, source, query).map(listRow);

  const isPicked = (key: string) => picked.some((entry) => entry.key === key);
  const toggle = (row: Row) =>
    setPicked((current) =>
      current.some((entry) => entry.key === row.key)
        ? current.filter((entry) => entry.key !== row.key)
        : [...current, { key: row.key, dish: row.dish }],
    );

  const roll = async () => {
    if (rolling) return;
    const pool: Row[] =
      source === "recipes"
        ? candidatesFor({
            recipes: browseRecipes(recipes, moments, { moment, chapter, query: "" }),
            lastEaten,
            planned,
            ideas: [],
            now: today(),
            moment,
            moments,
          }).flatMap((item) => {
            const recipe =
              item.kind === "recipe" ? recipes.find((r) => r.slug === item.recipe.slug) : undefined;
            return recipe ? [{ ...recipeRow(recipe), weight: item.weight }] : [];
          })
        : listItems(pantry, source, "").map((item) => ({ ...listRow(item), weight: 1 }));
    const open = pool.filter((row) => row.key === rolled?.key || !isPicked(row.key));
    const choice = pickOne(
      open.map((row) => ({ ...row, weight: "weight" in row ? (row.weight as number) : 1 })),
      rolled ? [rolled.key] : [],
    );
    const still = prefersReducedMotion();
    setRolling(true);
    // The ticker can still fire after the sheet closed, until the roll ends.
    const ticker = still
      ? null
      : setInterval(() => {
          if (alive.current) setFace(1 + Math.floor(Math.random() * 6));
        }, 90);
    await new Promise((done) => setTimeout(done, still ? 0 : 700));
    if (ticker) clearInterval(ticker);
    if (!alive.current) return;
    setFace(1 + Math.floor(Math.random() * 6));
    setRolling(false);
    if (!choice) {
      setRolled(null);
      return;
    }
    setPicked((current) => [
      ...current.filter((entry) => entry.key !== rolled?.key && entry.key !== choice.key),
      { key: choice.key, dish: choice.dish },
    ]);
    setRolled({ key: choice.key, title: choice.title });
  };

  return (
    <div className="browse">
      <div className="browse-head">
        <h2 id={titleId}>Blader</h2>
        <span className="browse-day">voor {dayLabel}</span>
      </div>
      <fieldset className="segmented browse-sources">
        <legend className="visually-hidden">Waaruit</legend>
        {sources.map(([value, label]) => (
          <button
            key={value}
            type="button"
            className="segment"
            aria-pressed={source === value}
            onClick={() => {
              setSource(value);
              setQuery("");
            }}
          >
            {label}
          </button>
        ))}
      </fieldset>

      <div className="browse-dice">
        <button
          type="button"
          className="browse-roll"
          disabled={rolling}
          aria-label="Verras me"
          onClick={() => void roll()}
        >
          <Dice face={face} rolling={rolling} size={30} />
          <span>Verras me</span>
        </button>
        <span className="browse-rolled" aria-live="polite">
          {rolled && !rolling ? `${rolled.title} erbij` : ""}
        </span>
      </div>

      <input
        className="input browse-search"
        type="search"
        aria-label={`Zoek in ${sources.find(([value]) => value === source)?.[1].toLowerCase()}`}
        placeholder={`Zoek in ${sources.find(([value]) => value === source)?.[1].toLowerCase()}`}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />

      {source === "recipes" && (
        <div className="browse-filters">
          {rollMoments.map(([value, label]) => (
            <button
              key={value}
              type="button"
              className="chip"
              aria-pressed={moment === value}
              onClick={() => {
                setMoment(value);
                setChapter(null);
              }}
            >
              {label}
            </button>
          ))}
          {momentChapters.length > 1 && <span className="browse-divider" aria-hidden="true" />}
          {momentChapters.length > 1 &&
            momentChapters.map((candidate) => (
              <button
                key={candidate.slug}
                type="button"
                className="chip"
                aria-pressed={chapter === candidate.slug}
                onClick={() => setChapter(chapter === candidate.slug ? null : candidate.slug)}
              >
                {candidate.name}
              </button>
            ))}
        </div>
      )}

      {rows.length === 0 ? (
        <p className="menu-empty">Niets gevonden.</p>
      ) : (
        <ul className="browse-list">
          {rows.map((row) => {
            const on = isPicked(row.key);
            const Icon = row.saved ? BookOpen : row.kind ? listIcons[row.kind] : null;
            return (
              <li key={row.key} className="browse-row" data-picked={on || undefined}>
                <span className="browse-thumb" data-kind={row.kind ?? "recipe"}>
                  {row.recipe ? (
                    <Photo photoKey={row.recipe.photoKey} decorative />
                  ) : (
                    Icon && <Icon {...iconProps} size={16} />
                  )}
                </span>
                <span className="browse-text">
                  <span>{row.title}</span>
                  {row.meta && <small>{row.meta}</small>}
                </span>
                <button
                  type="button"
                  className="browse-add"
                  aria-label={`Voeg ${row.title} toe`}
                  aria-pressed={on}
                  onClick={() => toggle(row)}
                >
                  {on ? <Check {...iconProps} size={18} /> : <Plus {...iconProps} size={18} />}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="sheet-actions">
        <button
          type="button"
          className={picked.length > 0 ? "button primary" : "button"}
          onClick={() => onDone(picked.map((entry) => entry.dish))}
        >
          {picked.length > 0 ? `Klaar · ${picked.length} erbij` : "Terug naar de dag"}
        </button>
      </div>
    </div>
  );
}
