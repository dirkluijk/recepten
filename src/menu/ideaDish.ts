import type { MenuIdea } from "../../shared/types.ts";
import type { DraftDish } from "./DayEditor.tsx";

/**
 * The dish an idea or easy dish puts on a day. A recipe put on Ideetjes for later goes on as the
 * recipe itself, so the day links to it; the source still marks the idea as planned and eaten.
 */
export function ideaDish(idea: MenuIdea): Omit<DraftDish, "key"> {
  const source = { kind: idea.kind, id: idea.id, amount: null };
  return idea.recipe
    ? {
        recipe: { slug: idea.recipe.slug, title: idea.recipe.title },
        text: idea.recipe.title,
        url: null,
        source,
      }
    : { recipe: null, text: idea.text, url: idea.url, source };
}
