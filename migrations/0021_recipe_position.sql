-- Migration number: 0021
-- The order of the recipes within their chapter, set by editors. It starts as the order the book
-- showed until now (number, then title), so nothing moves. The number stays the book's page code.
ALTER TABLE recipes ADD COLUMN position INTEGER NOT NULL DEFAULT 0;

UPDATE recipes SET position = 1 + (
  SELECT count(*) FROM recipes other
  WHERE other.chapter_id = recipes.chapter_id
    AND (
      coalesce(other.number, 2147483647) < coalesce(recipes.number, 2147483647)
      OR (
        coalesce(other.number, 2147483647) = coalesce(recipes.number, 2147483647)
        AND (other.title < recipes.title OR (other.title = recipes.title AND other.id < recipes.id))
      )
    )
);

CREATE INDEX recipes_chapter_position ON recipes (chapter_id, position);
