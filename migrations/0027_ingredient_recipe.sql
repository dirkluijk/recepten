-- Migration number: 0027
-- An ingredient row can link to another recipe, such as a sauce that has its own recipe (TASK-90).
-- Like comments and ideas, the link outlives the target row: deleting that recipe leaves recipe_id
-- null and the slug, and a recipe that comes back with that slug (an import, a new recipe) links
-- it again. A recipe never links to itself; the app checks that.
ALTER TABLE ingredients ADD COLUMN recipe_id INTEGER REFERENCES recipes (id) ON DELETE SET NULL;
ALTER TABLE ingredients ADD COLUMN recipe_slug TEXT;

CREATE INDEX ingredients_recipe ON ingredients (recipe_id);
CREATE INDEX ingredients_recipe_slug ON ingredients (recipe_slug) WHERE recipe_id IS NULL;
