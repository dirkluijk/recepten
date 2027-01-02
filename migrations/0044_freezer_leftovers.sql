-- Migration number: 0044
-- A leftover from the week menu in the freezer (TASK-121): the recipe it is of and the menu day it
-- came from. Like ideas, the link outlives the recipe row: deleting the recipe leaves recipe_id null
-- and the slug, and an import that brings the recipe back links it again.
ALTER TABLE freezer_items ADD COLUMN recipe_id INTEGER REFERENCES recipes (id) ON DELETE SET NULL;
ALTER TABLE freezer_items ADD COLUMN recipe_slug TEXT;
ALTER TABLE freezer_items ADD COLUMN source_date TEXT;

CREATE INDEX freezer_items_recipe ON freezer_items (recipe_id);
