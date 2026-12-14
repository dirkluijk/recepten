-- Migration number: 0017
-- Every saved state of a recipe, for its history. A version is a full snapshot (JSON, the shape of
-- RecipeInput, the photo only as its key); the diff is made when it is shown. Kinds:
-- baseline: the state before the first edit, for recipes that existed before the history did;
-- create, edit and restore: the state after that save, with the editor who saved it.
-- Everything is kept: deleting a recipe leaves its versions, with recipe_id null and the slug.
CREATE TABLE recipe_versions (
  id INTEGER PRIMARY KEY,
  recipe_id INTEGER REFERENCES recipes (id) ON DELETE SET NULL,
  slug TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('baseline', 'create', 'edit', 'restore')),
  snapshot TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_by TEXT
);

CREATE INDEX recipe_versions_recipe ON recipe_versions (recipe_id, id);
