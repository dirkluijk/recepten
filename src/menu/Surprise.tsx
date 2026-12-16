import { ExternalLink, Lightbulb, Smile } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import type { MenuIdea } from "../../shared/types.ts";
import { addWeeks, isoWeekOf } from "../../shared/week.ts";
import { iconProps } from "../components/icons.ts";
import { Photo } from "../components/Photo.tsx";
import { useBook } from "../data/book.tsx";
import { countryFlag, countryName } from "../lib/country.ts";
import { prefersReducedMotion } from "../lib/motion.ts";
import { useOffline } from "../offline/context.ts";
import { fetchLastEaten, fetchWeek, saveDay } from "./api.ts";
import { celebrateFilledWeek, withSavedDay } from "./celebrate.ts";
import { type DraftDish, dayToDraft, draftToBody } from "./DayEditor.tsx";
import { domain, eatenAgo, today } from "./format.ts";
import { PlanSheet } from "./PlanSheet.tsx";
import { candidatesFor, pickOne, plannedRecipes, type SurpriseItem } from "./surprise.ts";

const rollMs = 700;

function Dice({ face, rolling, size = 40 }: { face: number; rolling: boolean; size?: number }) {
  return (
    <span
      className="dice"
      data-face={face}
      data-rolling={rolling || undefined}
      style={{ "--dice": `${size}px` } as React.CSSProperties}
      aria-hidden="true"
    >
      {Array.from({ length: 9 }, (_, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the nine pip places never move
        <i key={index} />
      ))}
    </span>
  );
}

const title = (item: SurpriseItem) => (item.kind === "recipe" ? item.recipe.title : item.idea.text);

/** "Verras me" at the top of Inspiratie: rolls a recipe, idea or easy dish to put on the menu. */
export function Surprise({ ideas }: { ideas: MenuIdea[] }) {
  const book = useBook();
  const { online } = useOffline();
  const [face, setFace] = useState(5);
  const [rolling, setRolling] = useState(false);
  const [result, setResult] = useState<{ item: SurpriseItem | null; total: number } | null>(null);
  const recent = useRef<string[]>([]);
  const data = useRef<{ lastEaten: Record<string, string>; planned: Set<string> } | null>(null);

  const load = async () => {
    if (data.current) return data.current;
    const thisWeek = isoWeekOf(today());
    const [lastEaten, ...weeks] = await Promise.all([
      fetchLastEaten(today()).catch(() => ({})),
      fetchWeek(thisWeek).catch(() => null),
      fetchWeek(addWeeks(thisWeek, 1)).catch(() => null),
    ]);
    data.current = {
      lastEaten: lastEaten as Record<string, string>,
      planned: plannedRecipes(weeks.filter((week) => week !== null)),
    };
    return data.current;
  };

  const roll = async () => {
    if (rolling) return;
    setRolling(true);
    const still = prefersReducedMotion();
    const ticker = still ? null : setInterval(() => setFace(1 + Math.floor(Math.random() * 6)), 90);
    const [{ lastEaten, planned }] = await Promise.all([
      load(),
      new Promise((done) => setTimeout(done, still ? 0 : rollMs)),
    ]);
    if (ticker) clearInterval(ticker);
    const recipes = book.status === "ready" ? book.recipes : [];
    const items = candidatesFor({ recipes, lastEaten, planned, ideas, now: today() });
    const item = pickOne(items, recent.current);
    if (item) recent.current = [item.key, ...recent.current].slice(0, 3);
    setFace(1 + Math.floor(Math.random() * 6));
    setRolling(false);
    setResult({ item, total: items.length });
  };

  return (
    <>
      <section className="surprise" aria-labelledby="surprise-title">
        <Dice face={face} rolling={rolling} />
        <span className="surprise-text">
          <span className="surprise-title" id="surprise-title">
            Verras me
          </span>
          <span className="surprise-sub">Al even niet gegeten</span>
        </span>
        <button
          type="button"
          className="button primary small"
          disabled={rolling || book.status !== "ready"}
          onClick={() => void roll()}
        >
          Rol
        </button>
      </section>
      {result && (
        <SurpriseSheet
          result={result}
          rolling={rolling}
          online={online}
          face={face}
          onAgain={() => void roll()}
          onClose={() => setResult(null)}
        />
      )}
    </>
  );
}

function SurpriseSheet({
  result,
  rolling,
  online,
  face,
  onAgain,
  onClose,
}: {
  result: { item: SurpriseItem | null; total: number };
  rolling: boolean;
  online: boolean;
  face: number;
  onAgain: () => void;
  onClose: () => void;
}) {
  const book = useBook();
  const navigate = useNavigate();
  const [planning, setPlanning] = useState(false);
  const { item } = result;
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dialog.current?.focus();
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (planning && item) {
    const dish: Omit<DraftDish, "key"> =
      item.kind === "recipe"
        ? {
            recipe: { slug: item.recipe.slug, title: item.recipe.title },
            text: item.recipe.title,
            url: null,
            source: null,
          }
        : {
            recipe: null,
            text: item.idea.text,
            url: item.idea.url,
            source: { kind: item.kind, id: item.idea.id, amount: null },
          };
    return (
      <PlanSheet
        title={`${title(item)} op het menu`}
        onClose={() => setPlanning(false)}
        onConfirm={async (date, menu) => {
          const day = menu.days.find((candidate) => candidate.date === date);
          if (!day) return;
          const draft = dayToDraft(day);
          const body = draftToBody(
            { ...draft, dishes: [...draft.dishes, { key: "surprise", ...dish }] },
            menu.household,
          );
          await saveDay(date, body);
          celebrateFilledWeek(menu, withSavedDay(menu, date, body));
          onClose();
          navigate(`/weekmenu?week=${menu.week}`);
        }}
      />
    );
  }

  const recipe =
    item?.kind === "recipe" && book.status === "ready"
      ? book.recipes.find((candidate) => candidate.slug === item.recipe.slug)
      : undefined;
  const chapter =
    recipe && book.status === "ready"
      ? book.chapters.find((candidate) => candidate.slug === recipe.chapter)?.name
      : undefined;

  return (
    <div className="sheet-layer">
      <button type="button" className="sheet-backdrop" aria-label="Sluiten" onClick={onClose} />
      <div
        ref={dialog}
        className="sheet surprise-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="surprise-result"
        tabIndex={-1}
      >
        {item ? (
          <div className="surprise-result" data-rolling={rolling || undefined}>
            <span className="surprise-thumb">
              {item.kind === "recipe" ? (
                <Photo photoKey={recipe?.photoKey ?? null} decorative />
              ) : item.kind === "easy" ? (
                <Smile {...iconProps} size={30} />
              ) : (
                <Lightbulb {...iconProps} size={30} />
              )}
            </span>
            <span>
              <span className="surprise-kind">
                {item.kind === "recipe"
                  ? (chapter ?? "Recept")
                  : item.kind === "easy"
                    ? "Makkelijk"
                    : "Ideetje"}
              </span>
              <h2 id="surprise-result" aria-live="polite">
                {title(item)}
              </h2>
              <span className="surprise-meta">
                {item.kind === "recipe"
                  ? [
                      recipe?.countryCode
                        ? `${countryFlag(recipe.countryCode)} ${countryName(recipe.countryCode)}`
                        : null,
                      item.lastEaten
                        ? `laatst gegeten ${eatenAgo(item.lastEaten, today())}`
                        : "nog nooit gegeten",
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : item.idea.url
                    ? domain(item.idea.url)
                    : item.kind === "easy"
                      ? "Zonder recept"
                      : "Nog een keer proberen"}
              </span>
            </span>
          </div>
        ) : (
          <h2 id="surprise-result">Alles is al gepland of net gegeten</h2>
        )}
        <div className="surprise-actions">
          {item && (
            <button
              type="button"
              className="button primary"
              disabled={!online}
              onClick={() => setPlanning(true)}
            >
              Zet op het weekmenu
            </button>
          )}
          {item?.kind === "recipe" && (
            <Link to={`/recept/${item.recipe.slug}`} className="button">
              Bekijk recept
            </Link>
          )}
          {item && item.kind !== "recipe" && item.idea.url && (
            <a className="button" href={item.idea.url} target="_blank" rel="noreferrer">
              <ExternalLink {...iconProps} size={16} />
              Open link
            </a>
          )}
          <button type="button" className="button again" disabled={rolling} onClick={onAgain}>
            <Dice face={face} rolling={rolling} size={22} />
            Nog eens
          </button>
        </div>
        <p className="surprise-from">
          Uit {result.total} {result.total === 1 ? "gerecht" : "gerechten"} · niet gepland en niet
          gegeten in de laatste 3 weken
        </p>
      </div>
    </div>
  );
}
