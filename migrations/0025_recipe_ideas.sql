-- Migration number: 0025
-- An idea can be a recipe from the book, put on Ideetjes for later. Like comments and the version
-- history, it outlives the recipe row: deleting the recipe leaves recipe_id null and the slug, the
-- idea is hidden, and an import that brings the recipe back links it again.
ALTER TABLE menu_ideas ADD COLUMN recipe_id INTEGER REFERENCES recipes (id) ON DELETE SET NULL;
ALTER TABLE menu_ideas ADD COLUMN recipe_slug TEXT;

CREATE INDEX menu_ideas_recipe ON menu_ideas (recipe_id);
