-- Migration number: 0043
-- Never order (TASK-116): next to the pantry, a second state per ingredient name. Such a name is
-- left off the shopping list, 'Even checken' and the Picnic preview. One row per name, so it is
-- either pantry or never.
ALTER TABLE shopping_pantry ADD COLUMN state TEXT NOT NULL DEFAULT 'pantry'
  CHECK (state IN ('pantry', 'never'));
