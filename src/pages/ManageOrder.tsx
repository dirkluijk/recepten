import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { type PointerEvent, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import type { Chapter, Recipe } from "../../shared/types.ts";
import { iconProps } from "../components/icons.ts";
import { useHoldUpdate } from "../offline/hold.ts";

/** The list with the item at `from` moved to `to`; unchanged when either is out of range. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from < 0 || from >= list.length || to < 0 || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item as T);
  return next;
}

type Send = (method: string, path: string, body?: unknown) => Promise<void>;
type Run = (action: () => Promise<void>, done: string | (() => string)) => Promise<void>;

const inOrder = (recipes: Recipe[], chapter: string) =>
  recipes
    .filter((recipe) => recipe.chapter === chapter)
    .sort((a, b) => a.position - b.position || a.title.localeCompare(b.title, "nl"));

/**
 * Volgorde in Mijn: the recipes of one chapter in the order of the book and the overview. Drag a
 * recipe by its handle, or move it with the up and down buttons (keyboard and touch), then save.
 */
export function ManageOrder({
  chapters,
  recipes,
  online,
  send,
  run,
}: {
  chapters: Chapter[];
  recipes: Recipe[];
  online: boolean;
  send: Send;
  run: Run;
}) {
  const [params, setParams] = useSearchParams();
  const chapter = chapters.find((item) => item.slug === params.get("hoofdstuk")) ?? chapters[0];
  if (!chapter) return null;
  return (
    <section aria-label="Volgorde" className="manage-order">
      <fieldset className="chips order-chapters">
        <legend className="visually-hidden">Hoofdstuk</legend>
        {chapters.map((item) => (
          <button
            key={item.slug}
            type="button"
            className="chip"
            aria-pressed={item.slug === chapter.slug}
            onClick={() => setParams({ hoofdstuk: item.slug }, { replace: true })}
          >
            {item.name}
          </button>
        ))}
      </fieldset>
      <ChapterOrder
        key={`${chapter.slug} ${inOrder(recipes, chapter.slug)
          .map((recipe) => recipe.id)
          .join(",")}`}
        chapter={chapter}
        recipes={inOrder(recipes, chapter.slug)}
        online={online}
        send={send}
        run={run}
      />
    </section>
  );
}

function ChapterOrder({
  chapter,
  recipes,
  online,
  send,
  run,
}: {
  chapter: Chapter;
  recipes: Recipe[];
  online: boolean;
  send: Send;
  run: Run;
}) {
  const [order, setOrder] = useState(recipes);
  const [said, setSaid] = useState("");
  const [dragging, setDragging] = useState<number | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const changed = order.some((recipe, index) => recipe.id !== recipes[index]?.id);
  useHoldUpdate(changed);

  const move = (from: number, to: number) => {
    const next = moveItem(order, from, to);
    if (next === order) return;
    setOrder(next);
    const recipe = next[to];
    if (recipe) setSaid(`${recipe.title} staat nu op plek ${to + 1} van ${next.length}.`);
  };

  /**
   * Where the dragged row goes: its place among the other rows, by their middles. Leaving the
   * dragged row itself out keeps a drag down from landing one place too low.
   */
  const placeAt = (y: number, dragged: number) => {
    const others = [...(list.current?.children ?? [])].filter((_, index) => index !== dragged);
    const index = others.findIndex((row) => {
      const rect = row.getBoundingClientRect();
      return y < rect.top + rect.height / 2;
    });
    return index === -1 ? others.length : index;
  };

  const drag = {
    down: (index: number) => (event: PointerEvent<HTMLButtonElement>) => {
      event.currentTarget.setPointerCapture?.(event.pointerId);
      setDragging(index);
    },
    move: (event: PointerEvent<HTMLButtonElement>) => {
      if (dragging === null) return;
      const target = placeAt(event.clientY, dragging);
      if (target !== dragging) {
        move(dragging, target);
        setDragging(target);
      }
    },
    up: () => setDragging(null),
  };

  return (
    <>
      <ol ref={list} className="order-list" aria-label={`Recepten in ${chapter.name}`}>
        {order.map((recipe, index) => (
          <li key={recipe.id} data-dragging={dragging === index || undefined}>
            <button
              type="button"
              className="icon-button order-handle"
              aria-label={`Sleep ${recipe.title}`}
              // Pointer only: the buttons next to it move the recipe from the keyboard and screen
              // readers, so the handle is hidden from both.
              tabIndex={-1}
              aria-hidden="true"
              onPointerDown={drag.down(index)}
              onPointerMove={drag.move}
              onPointerUp={drag.up}
              onPointerCancel={drag.up}
            >
              <GripVertical {...iconProps} size={18} />
            </button>
            <span className="order-title">{recipe.title}</span>
            <button
              type="button"
              className="icon-button"
              aria-label={`${recipe.title} omhoog`}
              disabled={index === 0}
              onClick={() => move(index, index - 1)}
            >
              <ArrowUp {...iconProps} size={16} />
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label={`${recipe.title} omlaag`}
              disabled={index === order.length - 1}
              onClick={() => move(index, index + 1)}
            >
              <ArrowDown {...iconProps} size={16} />
            </button>
          </li>
        ))}
      </ol>
      <p role="status" className="visually-hidden">
        {said}
      </p>
      {changed && (
        <div className="order-actions">
          <button
            type="button"
            className="button primary"
            disabled={!online}
            onClick={() =>
              run(
                () =>
                  send("PUT", `/api/edit/chapters/${chapter.slug}/order`, {
                    recipes: order.map((recipe) => recipe.id),
                  }),
                "Volgorde bewaard.",
              )
            }
          >
            Bewaar volgorde
          </button>
          <button type="button" className="button" onClick={() => setOrder(recipes)}>
            Herstel
          </button>
        </div>
      )}
    </>
  );
}
