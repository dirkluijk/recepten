-- Migration number: 0020
-- Ingredients linked to a step by hand ('manual') or by an approved or backfilled AI suggestion
-- ('ai'). Cook mode uses these links for an ingredient that has any, and its matcher for the rest.
-- Saving a recipe recreates its steps and ingredients, and with them their links.
CREATE TABLE step_ingredients (
  step_id INTEGER NOT NULL REFERENCES steps (id) ON DELETE CASCADE,
  ingredient_id INTEGER NOT NULL REFERENCES ingredients (id) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK (source IN ('manual', 'ai')),
  PRIMARY KEY (step_id, ingredient_id)
);

CREATE INDEX step_ingredients_ingredient ON step_ingredients (ingredient_id);
