-- Migration number: 0019
-- Why a version was saved when it was not an edit of the recipe itself, for example
-- "Via Beheer: eenheid el heet nu eetlepel". Null for an edit, create, restore or baseline.
ALTER TABLE recipe_versions ADD COLUMN reason TEXT;
